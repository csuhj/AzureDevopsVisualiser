import { UNASSIGNED_LABEL } from '../models/work-item-revision.model';
import { Board, ClassificationNode, SprintIteration, WorkItemUpdate } from './azure-devops.model';
import {
  BoardLayout,
  RevisionSnapshot,
  asOfInstants,
  buildWorkItemIdQuery,
  clipToWindow,
  flattenIterations,
  isUnderAnyPath,
  normalizeOrganizationUrl,
  personalAccessTokensUrl,
  projectBaseUrl,
  replayUpdates,
  resolveBoardColumn,
  sprintWindow,
  toBoardLayout,
  toWorkItemRevisions,
  workItemUrlPrefix,
} from './azure-devops-revisions.util';

/** "Ready" and "In Development" share Active; "For manual testing" holds Resolved stories and Fixed bugs. */
const BOARD: Board = {
  name: 'Stories',
  fields: { columnField: { referenceName: 'WEF_ABC_Kanban.Column' } },
  columns: [
    { name: 'New', columnType: 'incoming', stateMappings: { 'User Story': 'New', Bug: 'New' } },
    { name: 'Ready', stateMappings: { 'User Story': 'Active', Bug: 'Active' } },
    { name: 'In Development', stateMappings: { 'User Story': 'Active', Bug: 'Active' } },
    { name: 'For manual testing', stateMappings: { 'User Story': 'Resolved', Bug: 'Fixed' } },
    {
      name: 'Closed',
      columnType: 'outgoing',
      stateMappings: { 'User Story': 'Closed', Bug: 'Closed' },
    },
  ],
};
const LAYOUT = toBoardLayout(BOARD) as BoardLayout;

function sprint(path: string, start: Date, finish: Date): SprintIteration {
  const name = path.split('\\').pop() ?? path;
  return { path, label: path, name, start, finish };
}

function snapshot(seq: number, timestamp: Date, state: string): RevisionSnapshot {
  return {
    workItemId: 1,
    seq,
    timestamp,
    state,
    reason: '',
    title: 'T',
    iterationPath: 'Proj\\Sprint 1',
    assignedTo: UNASSIGNED_LABEL,
  };
}

describe('normalizeOrganizationUrl', () => {
  it('expands a bare organisation name', () => {
    expect(normalizeOrganizationUrl(' my-org ')).toBe('https://dev.azure.com/my-org');
  });

  it('reduces any dev.azure.com URL to the organisation', () => {
    expect(normalizeOrganizationUrl('https://dev.azure.com/my-org/')).toBe(
      'https://dev.azure.com/my-org',
    );
    expect(normalizeOrganizationUrl('https://dev.azure.com/my-org/Proj/_boards/board')).toBe(
      'https://dev.azure.com/my-org',
    );
    expect(normalizeOrganizationUrl('dev.azure.com/my-org')).toBe('https://dev.azure.com/my-org');
  });

  it('keeps legacy visualstudio.com origins and on-premises collection paths', () => {
    expect(normalizeOrganizationUrl('https://my-org.visualstudio.com/Proj')).toBe(
      'https://my-org.visualstudio.com',
    );
    expect(normalizeOrganizationUrl('https://tfs.example.com/tfs/DefaultCollection/')).toBe(
      'https://tfs.example.com/tfs/DefaultCollection',
    );
  });

  it('rejects a dev.azure.com URL with no organisation', () => {
    expect(() => normalizeOrganizationUrl('https://dev.azure.com')).toThrowError(
      /organisation name/,
    );
  });
});

describe('projectBaseUrl', () => {
  it('keeps the organisation and project from any link inside the project', () => {
    expect(projectBaseUrl('https://dev.azure.com/my-org/My%20Project/_workitems/edit/123')).toBe(
      'https://dev.azure.com/my-org/My%20Project',
    );
    expect(projectBaseUrl('https://dev.azure.com/my-org/My Project/_boards/board/t/Team')).toBe(
      'https://dev.azure.com/my-org/My%20Project',
    );
    expect(projectBaseUrl('dev.azure.com/my-org/Proj/')).toBe('https://dev.azure.com/my-org/Proj');
  });

  it('accepts just the organisation, as a name or a link', () => {
    expect(projectBaseUrl('my-org')).toBe('https://dev.azure.com/my-org');
    expect(projectBaseUrl('https://dev.azure.com/my-org/_settings')).toBe(
      'https://dev.azure.com/my-org',
    );
  });

  it('handles visualstudio.com and on-premises collection links', () => {
    expect(projectBaseUrl('https://my-org.visualstudio.com/Proj/_workitems/edit/5')).toBe(
      'https://my-org.visualstudio.com/Proj',
    );
    expect(projectBaseUrl('https://tfs.example.com/tfs/DefaultCollection/Proj/_boards')).toBe(
      'https://tfs.example.com/tfs/DefaultCollection/Proj',
    );
  });

  it('is empty for empty input and rejects unusable links', () => {
    expect(projectBaseUrl('  ')).toBe('');
    expect(() => projectBaseUrl('https://dev.azure.com/')).toThrowError(/needs the organisation/);
    expect(() => projectBaseUrl('http://[bad/x')).toThrowError(/isn't a valid/);
  });
});

describe('personalAccessTokensUrl', () => {
  it("links to the user's tokens page in the organisation", () => {
    expect(personalAccessTokensUrl('my-org')).toBe(
      'https://dev.azure.com/my-org/_usersSettings/tokens',
    );
    expect(personalAccessTokensUrl('https://dev.azure.com/my-org/Proj/_boards')).toBe(
      'https://dev.azure.com/my-org/_usersSettings/tokens',
    );
    expect(personalAccessTokensUrl('https://my-org.visualstudio.com')).toBe(
      'https://my-org.visualstudio.com/_usersSettings/tokens',
    );
  });

  it('is null until the organisation is usable', () => {
    expect(personalAccessTokensUrl('')).toBeNull();
    expect(personalAccessTokensUrl('https://dev.azure.com/')).toBeNull();
  });
});

describe('workItemUrlPrefix', () => {
  it('appends the work item edit route', () => {
    expect(workItemUrlPrefix('https://dev.azure.com/my-org/Proj/')).toBe(
      'https://dev.azure.com/my-org/Proj/_workitems/edit/',
    );
  });
});

describe('flattenIterations', () => {
  const tree: ClassificationNode = {
    id: 1,
    name: 'Proj',
    children: [
      {
        id: 2,
        name: 'Team A',
        children: [
          {
            id: 3,
            name: 'Sprint 180',
            attributes: { startDate: '2026-10-01T00:00:00Z', finishDate: '2026-10-14T00:00:00Z' },
          },
          {
            id: 4,
            name: 'Sprint 181',
            attributes: { startDate: '2026-10-15T00:00:00Z', finishDate: '2026-10-28T00:00:00Z' },
          },
        ],
      },
      { id: 5, name: 'Backlog' },
    ],
  };

  it('returns only dated iterations, newest first, with work-item-style paths', () => {
    const result = flattenIterations(tree);
    expect(result.map((s) => s.path)).toEqual([
      'Proj\\Team A\\Sprint 181',
      'Proj\\Team A\\Sprint 180',
    ]);
    expect(result[0].label).toBe('Team A\\Sprint 181');
    expect(result[0].name).toBe('Sprint 181');
  });

  it('reads iteration dates as local calendar dates', () => {
    const [, sprint180] = flattenIterations(tree);
    expect(sprint180.start).toEqual(new Date(2026, 9, 1));
    expect(sprint180.finish).toEqual(new Date(2026, 9, 14));
  });
});

describe('isUnderAnyPath', () => {
  it('matches the path itself and children, case-insensitively', () => {
    expect(isUnderAnyPath('Proj\\Sprint 180', ['proj\\sprint 180'])).toBeTrue();
    expect(isUnderAnyPath('Proj\\Sprint 180\\Week 1', ['Proj\\Sprint 180'])).toBeTrue();
  });

  it('does not match a sibling whose name merely starts the same', () => {
    expect(isUnderAnyPath('Proj\\Sprint 180', ['Proj\\Sprint 18'])).toBeFalse();
  });
});

describe('buildWorkItemIdQuery', () => {
  it('ORs the sprint paths, escaping quotes, and limits to stories and bugs', () => {
    const wiql = buildWorkItemIdQuery(
      ['Proj\\Sprint 1', "Proj\\Bob's Sprint"],
      'storiesAndBugs',
      null,
    );
    expect(wiql).toContain(
      "[System.IterationPath] UNDER 'Proj\\Sprint 1' OR [System.IterationPath] UNDER 'Proj\\Bob''s Sprint'",
    );
    expect(wiql).toContain("IN GROUP 'Microsoft.RequirementCategory'");
    expect(wiql).toContain("IN GROUP 'Microsoft.BugCategory'");
    expect(wiql).toContain('[System.TeamProject] = @project');
    expect(wiql).not.toContain('ASOF');
  });

  it('omits the type clause for all types and appends ASOF last', () => {
    const asOf = new Date(Date.UTC(2026, 9, 1, 12));
    const wiql = buildWorkItemIdQuery(['Proj\\Sprint 1'], 'all', asOf);
    expect(wiql).not.toContain('IN GROUP');
    expect(wiql).toMatch(/ORDER BY \[System\.Id\] ASOF '2026-10-01T12:00:00\.000Z'$/);
  });
});

describe('asOfInstants', () => {
  it('samples each day of a finished sprint plus its last moment', () => {
    const s = sprint('Proj\\Sprint 1', new Date(2026, 6, 6), new Date(2026, 6, 8));
    const instants = asOfInstants([s], new Date(2026, 7, 1));
    expect(instants).toEqual([
      new Date(2026, 6, 6),
      new Date(2026, 6, 7),
      new Date(2026, 6, 8),
      new Date(2026, 6, 8, 23, 59, 59),
    ]);
  });

  it('stops at now and asks for the current state when the sprint is still running', () => {
    const s = sprint('Proj\\Sprint 1', new Date(2026, 6, 6), new Date(2026, 6, 17));
    const instants = asOfInstants([s], new Date(2026, 6, 7, 9));
    expect(instants).toEqual([new Date(2026, 6, 6), new Date(2026, 6, 7), null]);
  });

  it('caps the number of queries for long selections', () => {
    const s = sprint('Proj\\Long', new Date(2025, 0, 1), new Date(2025, 11, 31));
    const instants = asOfInstants([s], new Date(2026, 6, 1));
    expect(instants.length).toBeLessThanOrEqual(62);
    expect(instants[0]).toEqual(new Date(2025, 0, 1));
    expect(instants[instants.length - 1]).toEqual(new Date(2025, 11, 31, 23, 59, 59));
  });

  it('de-duplicates instants shared by overlapping sprints', () => {
    const a = sprint('Proj\\A', new Date(2026, 6, 6), new Date(2026, 6, 7));
    const b = sprint('Proj\\B', new Date(2026, 6, 6), new Date(2026, 6, 7));
    expect(asOfInstants([a, b], new Date(2026, 7, 1)).length).toBe(3);
  });
});

describe('sprintWindow', () => {
  const s1 = sprint('Proj\\Sprint 1', new Date(2026, 6, 6), new Date(2026, 6, 17));
  const s2 = sprint('Proj\\Sprint 2', new Date(2026, 6, 20), new Date(2026, 6, 31));

  it('spans from the first sprint start to the end of the last sprint day', () => {
    const w = sprintWindow([s2, s1], new Date(2026, 8, 1));
    expect(w.start).toEqual(new Date(2026, 6, 6));
    expect(w.end).toEqual(new Date(new Date(2026, 7, 1).getTime() - 1));
  });

  it('ends at now for a running sprint', () => {
    const now = new Date(2026, 6, 22, 15);
    expect(sprintWindow([s1, s2], now).end).toEqual(now);
    expect(sprintWindow([s1, s2], now).sprintsEnd).toEqual(now);
  });

  it('extends past the last sprint by the overrun days, keeping the sprints own end', () => {
    const w = sprintWindow([s1, s2], new Date(2026, 8, 1), 7);
    expect(w.sprintsEnd).toEqual(new Date(new Date(2026, 7, 1).getTime() - 1));
    expect(w.end).toEqual(new Date(new Date(2026, 7, 8).getTime() - 1));
  });

  it('caps the overrun at now', () => {
    const now = new Date(2026, 7, 3, 9);
    const w = sprintWindow([s1, s2], now, 7);
    expect(w.end).toEqual(now);
    expect(w.sprintsEnd).toEqual(new Date(new Date(2026, 7, 1).getTime() - 1));
  });
});

describe('replayUpdates', () => {
  const at = (day: number, hour = 9) => new Date(2026, 6, day, hour).toISOString();

  it('rebuilds full snapshots from per-update field deltas', () => {
    const updates: WorkItemUpdate[] = [
      {
        id: 1,
        rev: 1,
        fields: {
          'System.State': { newValue: 'New' },
          'System.Reason': { newValue: 'New' },
          'System.Title': { newValue: 'Add login' },
          'System.IterationPath': { newValue: 'Proj\\Sprint 1' },
          'System.ChangedDate': { newValue: at(1) },
        },
      },
      {
        id: 2,
        rev: 2,
        fields: {
          'System.Description': { newValue: '<p>details</p>' },
          'System.ChangedDate': { oldValue: at(1), newValue: at(2) },
        },
      },
      {
        id: 3,
        rev: 3,
        fields: {
          'System.State': { oldValue: 'New', newValue: 'Active' },
          'System.Reason': { oldValue: 'New', newValue: 'Work started' },
          'System.AssignedTo': {
            newValue: { displayName: 'Bob Jones', uniqueName: 'bob@example.com' },
          },
          'System.ChangedDate': { oldValue: at(2), newValue: at(3) },
        },
      },
      { id: 4, rev: 4 }, // e.g. a link added from the other end
      {
        id: 5,
        rev: 5,
        fields: {
          'System.AssignedTo': { oldValue: { displayName: 'Bob Jones' } },
          'System.ChangedDate': { oldValue: at(3), newValue: at(4) },
        },
      },
    ];

    const snapshots = replayUpdates(42, updates);

    expect(snapshots.length).toBe(3); // description-only and field-less updates are skipped
    expect(snapshots[0]).toEqual(
      jasmine.objectContaining({
        workItemId: 42,
        timestamp: new Date(at(1)),
        state: 'New',
        title: 'Add login',
        iterationPath: 'Proj\\Sprint 1',
        assignedTo: UNASSIGNED_LABEL,
      }),
    );
    expect(snapshots[1]).toEqual(
      jasmine.objectContaining({
        state: 'Active',
        reason: 'Work started',
        assignedTo: 'Bob Jones',
        title: 'Add login',
      }),
    );
    expect(snapshots[2]).toEqual(
      jasmine.objectContaining({
        state: 'Active',
        assignedTo: UNASSIGNED_LABEL,
        timestamp: new Date(at(4)),
      }),
    );
  });

  it('accepts the older "Name <email>" identity format', () => {
    const [s] = replayUpdates(1, [
      {
        id: 1,
        fields: {
          'System.AssignedTo': { newValue: 'Jane Doe <jane@example.com>' },
          'System.ChangedDate': { newValue: at(1) },
        },
      },
    ]);
    expect(s.assignedTo).toBe('Jane Doe');
  });

  it('carries a tracked change from an update with no timestamp into the next snapshot', () => {
    const snapshots = replayUpdates(1, [
      {
        id: 1,
        fields: { 'System.State': { newValue: 'New' }, 'System.ChangedDate': { newValue: at(1) } },
      },
      { id: 2, fields: { 'System.State': { newValue: 'Active' } } },
      {
        id: 3,
        fields: { 'System.Rev': { newValue: 3 }, 'System.ChangedDate': { newValue: at(2) } },
      },
    ]);
    expect(snapshots.map((s) => s.state)).toEqual(['New', 'Active']);
  });
});

describe('toBoardLayout', () => {
  it("keeps the columns in board order and reads the team's own column field", () => {
    expect(LAYOUT.columnField).toBe('WEF_ABC_Kanban.Column');
    expect(LAYOUT.columns.map((c) => c.name)).toEqual([
      'New',
      'Ready',
      'In Development',
      'For manual testing',
      'Closed',
    ]);
    expect(LAYOUT.columns[3].states.get('bug')).toBe('fixed');
  });

  it('falls back to System.BoardColumn, and gives null for a board with no columns', () => {
    expect(toBoardLayout({ ...BOARD, fields: undefined })?.columnField).toBe('System.BoardColumn');
    expect(toBoardLayout({ name: 'Stories', columns: [] })).toBeNull();
  });
});

describe('resolveBoardColumn', () => {
  it('uses the recorded column, telling apart columns that share a state', () => {
    expect(resolveBoardColumn(LAYOUT, 'User Story', 'Active', 'Ready')).toBe('Ready');
    expect(resolveBoardColumn(LAYOUT, 'User Story', 'Active', 'In Development')).toBe(
      'In Development',
    );
  });

  it("maps the state to its first column when there's no usable recorded column", () => {
    // Not on the board yet.
    expect(resolveBoardColumn(LAYOUT, 'User Story', 'Active', '')).toBe('Ready');
    // A column since renamed or removed.
    expect(resolveBoardColumn(LAYOUT, 'Bug', 'Fixed', 'Testing')).toBe('For manual testing');
    // A recorded column that no longer matches the state.
    expect(resolveBoardColumn(LAYOUT, 'User Story', 'Resolved', 'In Development')).toBe(
      'For manual testing',
    );
  });

  it('matches types, states and column names case-insensitively, returning the board spelling', () => {
    expect(resolveBoardColumn(LAYOUT, 'user story', 'resolved', '')).toBe('For manual testing');
    expect(resolveBoardColumn(LAYOUT, 'Bug', 'Active', 'in development')).toBe('In Development');
  });

  it('gives undefined for a state no column holds', () => {
    expect(resolveBoardColumn(LAYOUT, 'User Story', 'Removed', 'In Development')).toBeUndefined();
  });
});

describe('replayUpdates with a board', () => {
  const at = (day: number, hour = 9) => new Date(2026, 6, day, hour).toISOString();
  const updates: WorkItemUpdate[] = [
    {
      id: 1,
      fields: {
        'System.WorkItemType': { newValue: 'Bug' },
        'System.State': { newValue: 'New' },
        'System.ChangedDate': { newValue: at(1) },
      },
    },
    {
      id: 2,
      fields: {
        'System.State': { newValue: 'Active' },
        'WEF_ABC_Kanban.Column': { newValue: 'Ready' },
        'System.ChangedDate': { newValue: at(2) },
      },
    },
    // A drag between two columns that share Active: no state change.
    {
      id: 3,
      fields: {
        'WEF_ABC_Kanban.Column': { newValue: 'In Development' },
        'System.ChangedDate': { newValue: at(3) },
      },
    },
    {
      id: 4,
      fields: {
        'System.State': { newValue: 'Fixed' },
        'WEF_ABC_Kanban.Column': { newValue: 'For manual testing' },
        'System.ChangedDate': { newValue: at(4) },
      },
    },
  ];

  it("records each snapshot's column, including moves that don't change the state", () => {
    expect(replayUpdates(1, updates, LAYOUT).map((s) => [s.state, s.boardColumn])).toEqual([
      ['New', 'New'],
      ['Active', 'Ready'],
      ['Active', 'In Development'],
      ['Fixed', 'For manual testing'],
    ]);
  });

  it('ignores the column field without a board', () => {
    const snapshots = replayUpdates(1, updates);
    expect(snapshots.map((s) => s.state)).toEqual(['New', 'Active', 'Fixed']);
    expect(snapshots.some((s) => 'boardColumn' in s)).toBeFalse();
  });
});

describe('clipToWindow', () => {
  const window = { start: new Date(2026, 6, 6), end: new Date(2026, 6, 17, 23, 59) };

  it('carries the last pre-window snapshot in at the window start and drops later ones', () => {
    const result = clipToWindow(
      [
        snapshot(0, new Date(2025, 0, 1), 'New'),
        snapshot(1, new Date(2026, 5, 1), 'Active'),
        snapshot(2, new Date(2026, 6, 8), 'Code review'),
        snapshot(3, new Date(2026, 6, 20), 'Closed'),
      ],
      window,
    );
    expect(result.map((s) => [s.state, s.timestamp])).toEqual([
      ['Active', window.start],
      ['Code review', new Date(2026, 6, 8)],
    ]);
  });

  it('starts an item created inside the window at its creation', () => {
    const result = clipToWindow([snapshot(0, new Date(2026, 6, 9), 'New')], window);
    expect(result.map((s) => s.timestamp)).toEqual([new Date(2026, 6, 9)]);
    expect(Object.keys(result[0])).not.toContain('stateSince');
  });

  it('keeps when the carried-in item really entered its state and its board lane', () => {
    const [carried, inside] = clipToWindow(
      [
        snapshot(0, new Date(2026, 4, 1), 'New'),
        { ...snapshot(1, new Date(2026, 5, 1), 'Active'), boardColumn: 'Ready' },
        // Same state, new column: the board lane changes, the state doesn't.
        { ...snapshot(2, new Date(2026, 5, 20), 'Active'), boardColumn: 'In Development' },
        // Reassigned and moved into the sprint: neither changes the lane.
        {
          ...snapshot(3, new Date(2026, 6, 2), 'Active'),
          boardColumn: 'In Development',
          assignedTo: 'Alice Smith',
          iterationPath: 'Proj\\Sprint 2',
        },
        { ...snapshot(4, new Date(2026, 6, 8), 'Resolved'), boardColumn: 'For manual testing' },
      ],
      window,
    );
    expect(carried.timestamp).toEqual(window.start);
    expect(carried.assignedTo).toBe('Alice Smith');
    expect(carried.stateSince).toEqual(new Date(2026, 5, 1));
    expect(carried.boardColumnSince).toEqual(new Date(2026, 5, 20));
    // Moves inside the window are already at their real time.
    expect(Object.keys(inside)).not.toContain('stateSince');
    expect(Object.keys(inside)).not.toContain('boardColumnSince');
  });

  it('counts a lane with no board column by its state', () => {
    const [carried] = clipToWindow(
      [
        { ...snapshot(0, new Date(2026, 5, 1), 'Active'), boardColumn: 'Ready' },
        snapshot(1, new Date(2026, 5, 10), 'Removed'),
        snapshot(2, new Date(2026, 5, 15), 'Removed'),
      ],
      window,
    );
    expect(carried.stateSince).toEqual(new Date(2026, 5, 10));
    expect(carried.boardColumnSince).toEqual(new Date(2026, 5, 10));
  });

  it('adds nothing when the item entered its lane exactly as the window opens', () => {
    const [carried] = clipToWindow(
      [snapshot(0, new Date(2026, 5, 1), 'New'), snapshot(1, window.start, 'Active')],
      window,
    );
    expect(carried.state).toBe('Active');
    expect(Object.keys(carried)).not.toContain('stateSince');
    expect(Object.keys(carried)).not.toContain('boardColumnSince');
  });
});

describe('toWorkItemRevisions', () => {
  it('orders by item then sequence and assigns sourceRowIndex', () => {
    const t = new Date(2026, 6, 6);
    const revisions = toWorkItemRevisions([
      { ...snapshot(1, t, 'Active'), workItemId: 2 },
      { ...snapshot(0, t, 'New'), workItemId: 2 },
      { ...snapshot(0, t, 'New'), workItemId: 1 },
    ]);
    expect(revisions.map((r) => [r.workItemId, r.state, r.sourceRowIndex])).toEqual([
      [1, 'New', 0],
      [2, 'New', 1],
      [2, 'Active', 2],
    ]);
    expect(Object.keys(revisions[0])).not.toContain('seq');
  });

  it('carries the board column through only when there is one', () => {
    const t = new Date(2026, 6, 6);
    const [withColumn, without] = toWorkItemRevisions([
      { ...snapshot(0, t, 'Active'), boardColumn: 'Ready' },
      { ...snapshot(1, t, 'Removed') },
    ]);
    expect(withColumn.boardColumn).toBe('Ready');
    expect(Object.keys(without)).not.toContain('boardColumn');
  });

  it('carries when the item entered its lane through only when known', () => {
    const t = new Date(2026, 6, 6);
    const stateSince = new Date(2026, 5, 1);
    const boardColumnSince = new Date(2026, 5, 20);
    const [carried, plain] = toWorkItemRevisions([
      { ...snapshot(0, t, 'Active'), stateSince, boardColumnSince },
      { ...snapshot(1, t, 'Resolved') },
    ]);
    expect(carried.stateSince).toEqual(stateSince);
    expect(carried.boardColumnSince).toEqual(boardColumnSince);
    expect(Object.keys(plain)).not.toContain('stateSince');
    expect(Object.keys(plain)).not.toContain('boardColumnSince');
  });
});

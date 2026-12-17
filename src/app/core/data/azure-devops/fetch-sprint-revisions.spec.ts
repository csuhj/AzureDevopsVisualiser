import { AzureDevOpsReader } from './azure-devops-client';
import {
  Board,
  ClassificationNode,
  SprintIteration,
  WorkItemFieldChange,
  WorkItemUpdate,
} from './azure-devops.model';
import { fetchSprintRevisions } from './fetch-sprint-revisions';

const SPRINT: SprintIteration = {
  path: 'Proj\\Sprint 1',
  label: 'Sprint 1',
  name: 'Sprint 1',
  start: new Date(2026, 6, 6),
  finish: new Date(2026, 6, 10),
};
const NOW = new Date(2026, 7, 1);
const at = (day: number, hour = 9) => new Date(2026, 6, day, hour).toISOString();

function update(id: number, changedDate: string, fields: Record<string, unknown>): WorkItemUpdate {
  const deltas: Record<string, WorkItemFieldChange> = {
    'System.ChangedDate': { newValue: changedDate },
  };
  for (const [ref, value] of Object.entries(fields)) {
    deltas[ref] = { newValue: value };
  }
  return { id, rev: id, fields: deltas };
}

/** Fake reader: canned WIQL results, histories and board (no board unless given one). */
class FakeReader implements AzureDevOpsReader {
  readonly queries: string[] = [];
  readonly fetchedIds: number[] = [];

  constructor(
    private readonly idsForQuery: (wiql: string) => number[],
    private readonly histories: Record<number, WorkItemUpdate[] | null>,
    private readonly board: Board | Error = new Error('Not found: no board.'),
  ) {}

  async getRequirementBoard(): Promise<Board> {
    if (this.board instanceof Error) {
      throw this.board;
    }
    return this.board;
  }

  getIterationTree(): Promise<ClassificationNode> {
    return Promise.reject(new Error('not used'));
  }

  async queryWorkItemIds(wiql: string): Promise<number[]> {
    this.queries.push(wiql);
    return this.idsForQuery(wiql);
  }

  async getWorkItemUpdates(id: number): Promise<WorkItemUpdate[] | null> {
    this.fetchedIds.push(id);
    return this.histories[id] ?? null;
  }
}

describe('fetchSprintRevisions', () => {
  it('collects items seen at any sampled instant, clips them to the sprint, and drops the rest', async () => {
    const reader = new FakeReader(
      // Item 1 is in the sprint from the start; item 2 joins later; 3 was deleted; 4 only appears on the last day.
      (wiql) =>
        wiql.includes(`ASOF '${new Date(2026, 6, 6).toISOString()}'`) ? [1, 3] : [1, 2, 4],
      {
        1: [
          update(1, new Date(2025, 0, 10).toISOString(), {
            'System.State': 'New',
            'System.Title': 'Old story',
            'System.IterationPath': 'Proj\\Sprint 1',
          }),
          update(2, at(7), { 'System.State': 'Active' }),
          update(3, at(20), { 'System.State': 'Closed' }), // after the sprint: dropped
        ],
        2: [
          update(1, at(8), {
            'System.State': 'New',
            'System.Title': 'Mid-sprint bug',
            'System.IterationPath': 'Proj\\Sprint 1',
          }),
        ],
        3: null,
        // Moved into Sprint 1 only after the sprint ended, so never in it during the window.
        4: [
          update(1, at(1), {
            'System.State': 'New',
            'System.Title': 'Late',
            'System.IterationPath': 'Proj',
          }),
          update(2, at(25), { 'System.IterationPath': 'Proj\\Sprint 1' }),
        ],
      },
    );
    const progress: string[] = [];

    const { revisions, range, timeboxes } = await fetchSprintRevisions(
      reader,
      { sprints: [SPRINT], typeScope: 'storiesAndBugs', overrunDays: 0, now: NOW },
      (message) => progress.push(message),
    );

    expect(reader.queries.every((q) => q.includes("UNDER 'Proj\\Sprint 1'"))).toBeTrue();
    expect(reader.fetchedIds.sort()).toEqual([1, 2, 3, 4]);
    expect(revisions.map((r) => [r.workItemId, r.state, r.timestamp, r.sourceRowIndex])).toEqual([
      [1, 'New', SPRINT.start, 0], // carried in at the sprint start, not 2025
      [1, 'Active', new Date(at(7)), 1],
      [2, 'New', new Date(at(8)), 2],
    ]);
    expect(progress[progress.length - 1]).toBe('Fetching history: 4 / 4 work items');
    expect(range).toEqual({
      start: SPRINT.start,
      end: new Date(new Date(2026, 6, 11).getTime() - 1),
    });
    expect(timeboxes).toEqual([
      { label: 'Sprint 1', start: SPRINT.start, end: new Date(2026, 6, 11) },
    ]);
  });

  it('follows the same items into the overrun period without admitting items that join during it', async () => {
    const reader = new FakeReader(() => [1, 2], {
      1: [
        update(1, at(6, 10), {
          'System.State': 'Active',
          'System.Title': 'Overran',
          'System.IterationPath': 'Proj\\Sprint 1',
        }),
        update(2, at(14), { 'System.State': 'Closed' }), // 4 days after the sprint: kept
        update(3, at(20), { 'System.State': 'Removed' }), // past the 7-day overrun: dropped
      ],
      // Moved into the (finished) sprint during the overrun period: not part of the sprint.
      2: [
        update(1, at(1), {
          'System.State': 'New',
          'System.Title': 'Late',
          'System.IterationPath': 'Proj',
        }),
        update(2, at(13), { 'System.IterationPath': 'Proj\\Sprint 1' }),
      ],
    });

    const { revisions, range } = await fetchSprintRevisions(reader, {
      sprints: [SPRINT],
      typeScope: 'all',
      overrunDays: 7,
      now: NOW,
    });

    expect(revisions.map((r) => [r.workItemId, r.state])).toEqual([
      [1, 'Active'],
      [1, 'Closed'],
    ]);
    // Sprint ends after 10 Jul; the window runs on to the end of 17 Jul.
    expect(range?.end).toEqual(new Date(new Date(2026, 6, 18).getTime() - 1));
  });

  it('stops the overrun at now', async () => {
    const now = new Date(2026, 6, 13, 12);
    const reader = new FakeReader(() => [1], {
      1: [update(1, at(7), { 'System.State': 'New', 'System.IterationPath': 'Proj\\Sprint 1' })],
    });
    const { range } = await fetchSprintRevisions(reader, {
      sprints: [SPRINT],
      typeScope: 'all',
      overrunDays: 7,
      now,
    });
    expect(range?.end).toEqual(now);
  });

  it("gives each revision its board column and returns the board's columns", async () => {
    const board: Board = {
      name: 'Stories',
      fields: { columnField: { referenceName: 'WEF_ABC_Kanban.Column' } },
      columns: [
        { name: 'New', stateMappings: { Bug: 'New' } },
        { name: 'Ready', stateMappings: { Bug: 'Active' } },
        { name: 'In Development', stateMappings: { Bug: 'Active' } },
        { name: 'Closed', stateMappings: { Bug: 'Closed' } },
      ],
    };
    const reader = new FakeReader(
      () => [1],
      {
        1: [
          update(1, at(7), {
            'System.WorkItemType': 'Bug',
            'System.State': 'Active',
            'System.IterationPath': 'Proj\\Sprint 1',
            'WEF_ABC_Kanban.Column': 'Ready',
          }),
          update(2, at(8), { 'WEF_ABC_Kanban.Column': 'In Development' }),
        ],
      },
      board,
    );

    const result = await fetchSprintRevisions(reader, {
      sprints: [SPRINT],
      typeScope: 'all',
      overrunDays: 0,
      now: NOW,
    });

    expect(result.boardColumns).toEqual(['New', 'Ready', 'In Development', 'Closed']);
    expect(result.boardColumnsUnavailable).toBeUndefined();
    expect(result.revisions.map((r) => [r.state, r.boardColumn])).toEqual([
      ['Active', 'Ready'],
      ['Active', 'In Development'],
    ]);
  });

  it('keeps when items already in a lane at the sprint start really entered it', async () => {
    const board: Board = {
      name: 'Stories',
      fields: { columnField: { referenceName: 'WEF_ABC_Kanban.Column' } },
      columns: [
        { name: 'Ready', stateMappings: { Bug: 'Active' } },
        { name: 'In Development', stateMappings: { Bug: 'Active' } },
      ],
    };
    const june = (day: number) => new Date(2026, 5, day, 9).toISOString();
    const created = (id: number, iterationPath: string) =>
      update(1, june(1), {
        'System.WorkItemType': 'Bug',
        'System.State': 'Active',
        'System.IterationPath': iterationPath,
        'WEF_ABC_Kanban.Column': 'Ready',
        'System.Title': `Item ${id}`,
      });
    const reader = new FakeReader(
      () => [1, 2, 3],
      {
        // In the sprint all along; moved to In Development on 20 June.
        1: [
          created(1, 'Proj\\Sprint 1'),
          update(2, june(20), { 'WEF_ABC_Kanban.Column': 'In Development' }),
        ],
        // In another sprint, then moved into this one on 8 July without changing column.
        2: [
          created(2, 'Proj\\Sprint 0'),
          update(2, at(8), { 'System.IterationPath': 'Proj\\Sprint 1' }),
        ],
        // Changed column on 7 July while in another sprint, then moved into this one.
        3: [
          created(3, 'Proj\\Sprint 0'),
          update(2, at(7), { 'WEF_ABC_Kanban.Column': 'In Development' }),
          update(3, at(8), { 'System.IterationPath': 'Proj\\Sprint 1' }),
        ],
      },
      board,
    );

    const { revisions } = await fetchSprintRevisions(reader, {
      sprints: [SPRINT],
      typeScope: 'all',
      overrunDays: 0,
      now: NOW,
    });

    expect(
      revisions.map((r) => [
        r.workItemId,
        r.timestamp,
        r.boardColumn,
        r.stateSince ?? null,
        r.boardColumnSince ?? null,
      ]),
    ).toEqual([
      [1, SPRINT.start, 'In Development', new Date(june(1)), new Date(june(20))],
      [2, SPRINT.start, 'Ready', new Date(june(1)), new Date(june(1))],
      [2, new Date(at(8)), 'Ready', null, null],
      [3, SPRINT.start, 'Ready', new Date(june(1)), new Date(june(1))],
      [3, new Date(at(7)), 'In Development', null, null],
      [3, new Date(at(8)), 'In Development', null, null],
    ]);
  });

  it("still loads, with states, when the board can't be read", async () => {
    const reader = new FakeReader(() => [1], {
      1: [update(1, at(7), { 'System.State': 'New', 'System.IterationPath': 'Proj\\Sprint 1' })],
    });

    const result = await fetchSprintRevisions(reader, {
      sprints: [SPRINT],
      typeScope: 'all',
      overrunDays: 0,
      now: NOW,
    });

    expect(result.revisions.length).toBe(1);
    expect(result.boardColumns).toBeUndefined();
    expect(result.boardColumnsUnavailable).toBe('Not found: no board.');
    expect(Object.keys(result.revisions[0])).not.toContain('boardColumn');
  });

  it('explains when no work items match', async () => {
    const reader = new FakeReader(() => [], {});
    await expectAsync(
      fetchSprintRevisions(reader, {
        sprints: [SPRINT],
        typeScope: 'storiesAndBugs',
        overrunDays: 7,
        now: NOW,
      }),
    ).toBeRejectedWithError(/No stories or bugs/);
  });

  it('passes on API errors', async () => {
    const reader = new FakeReader(() => [1], {});
    spyOn(reader, 'getWorkItemUpdates').and.rejectWith(new Error('throttled'));
    await expectAsync(
      fetchSprintRevisions(reader, {
        sprints: [SPRINT],
        typeScope: 'all',
        overrunDays: 7,
        now: NOW,
      }),
    ).toBeRejectedWithError('throttled');
  });
});

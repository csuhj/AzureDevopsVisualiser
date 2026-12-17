import { UNASSIGNED_LABEL, WorkItemRevision } from '../models/work-item-revision.model';
import {
  Board,
  ClassificationNode,
  SprintIteration,
  WorkItemTypeScope,
  WorkItemUpdate,
} from './azure-devops.model';

/** One reconstructed revision of one work item, before `sourceRowIndex` is assigned. */
export interface RevisionSnapshot extends Omit<WorkItemRevision, 'sourceRowIndex'> {
  /** Position in the item's own update sequence; breaks timestamp ties. */
  seq: number;
}

export interface TimeWindow {
  start: Date;
  /** Inclusive. */
  end: Date;
}

export interface SprintWindow extends TimeWindow {
  /** Last moment of the selected sprints themselves, before any overrun period (capped at now). */
  sprintsEnd: Date;
}

/** What revision replay needs from a team's board. */
export interface BoardLayout {
  /** The field recording each card's column in the item's history. */
  columnField: string;
  /** In board order. */
  columns: readonly BoardLayoutColumn[];
}

export interface BoardLayoutColumn {
  name: string;
  /** Lower-cased work item type → lower-cased state that type has in this column. */
  states: ReadonlyMap<string, string>;
}

/** Most ASOF queries to run when finding which items were in the selected sprints. */
const MAX_ASOF_QUERIES = 60;

/** A bare org name becomes its dev.azure.com URL; anything else must parse as a URL. */
function parseOrganizationInput(trimmed: string, original: string): URL {
  if (!trimmed.includes('/') && !trimmed.includes('.')) {
    return new URL(`https://dev.azure.com/${encodeURIComponent(trimmed)}`);
  }
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error(`"${original.trim()}" isn't a valid organisation name or URL.`);
  }
}

/**
 * Accepts an org name (`my-org`), an org URL, or any URL inside the org
 * (e.g. a pasted board link) and returns the org/collection base URL.
 */
export function normalizeOrganizationUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  const url = parseOrganizationInput(trimmed, input);
  if (url.hostname.toLowerCase() === 'dev.azure.com') {
    const org = url.pathname.split('/').filter(Boolean)[0];
    if (!org) {
      throw new Error(
        'The organisation URL needs the organisation name, e.g. https://dev.azure.com/my-org',
      );
    }
    return `${url.origin}/${org}`;
  }
  if (url.hostname.toLowerCase().endsWith('.visualstudio.com')) {
    return url.origin;
  }
  // Azure DevOps Server: keep the collection path, e.g. https://tfs.example.com/tfs/DefaultCollection
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/**
 * Like normalizeOrganizationUrl, but keeps the project when the input has
 * one, so any link pasted from a project (a work item, a board, the project
 * page) gives that project's base URL. Path segments from the first
 * `_`-prefixed one (`_workitems`, `_boards`, …) on are dropped. Empty for
 * empty input.
 */
export function projectBaseUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  const url = parseOrganizationInput(trimmed, input);
  const segments = url.pathname.split('/').filter(Boolean);
  const routeStart = segments.findIndex((segment) => segment.startsWith('_'));
  const beforeRoutes = routeStart === -1 ? segments : segments.slice(0, routeStart);
  const host = url.hostname.toLowerCase();
  if (host === 'dev.azure.com') {
    if (beforeRoutes.length === 0) {
      throw new Error(
        'A dev.azure.com link needs the organisation, e.g. https://dev.azure.com/my-org',
      );
    }
    return [url.origin, ...beforeRoutes.slice(0, 2)].join('/'); // org[/project]
  }
  if (host.endsWith('.visualstudio.com')) {
    return [url.origin, ...beforeRoutes.slice(0, 1)].join('/'); // [project]
  }
  return [url.origin, ...beforeRoutes].join('/'); // collection path[/project]
}

/**
 * The signed-in user's Personal access tokens page for the organisation the
 * user typed, or null until it's a usable organisation name or URL.
 */
export function personalAccessTokensUrl(organization: string): string | null {
  try {
    const base = normalizeOrganizationUrl(organization);
    return base ? `${base}/_usersSettings/tokens` : null;
  } catch {
    return null;
  }
}

/** What a work item's ID is appended to for its page in Azure DevOps. */
export function workItemUrlPrefix(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/_workitems/edit/`;
}

/** ADO iteration dates are date-only values sent as UTC midnight; read them as local calendar dates. */
export function parseIterationDate(value: string | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Local midnight after the sprint's last day (exclusive end). */
export function sprintEndExclusive(sprint: SprintIteration): Date {
  return addDays(sprint.finish, 1);
}

/**
 * Every dated iteration in the tree, newest first. Paths are rebuilt from
 * node names because the node's own `path` has a leading slash and an extra
 * `Iteration` segment that work item iteration paths don't have.
 */
export function flattenIterations(root: ClassificationNode): SprintIteration[] {
  const result: SprintIteration[] = [];
  const visit = (node: ClassificationNode, path: string): void => {
    const start = parseIterationDate(node.attributes?.startDate);
    const finish = parseIterationDate(node.attributes?.finishDate);
    if (start && finish && path !== root.name) {
      result.push({
        path,
        label: path.slice(root.name.length + 1),
        name: node.name,
        start,
        finish,
      });
    }
    for (const child of node.children ?? []) {
      visit(child, `${path}\\${child.name}`);
    }
  };
  visit(root, root.name);
  return result.sort(
    (a, b) => b.start.getTime() - a.start.getTime() || a.label.localeCompare(b.label),
  );
}

/** Same matching as WIQL `UNDER`: the path itself or anything beneath it, case-insensitively. */
export function isUnderAnyPath(path: string, selectedPaths: readonly string[]): boolean {
  const lower = path.toLowerCase();
  return selectedPaths.some((selected) => {
    const s = selected.toLowerCase();
    return lower === s || lower.startsWith(s + '\\');
  });
}

function wiqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** WIQL for the IDs of items under any of `paths`, either now (`asOf` null) or as of a past instant. */
export function buildWorkItemIdQuery(
  paths: readonly string[],
  typeScope: WorkItemTypeScope,
  asOf: Date | null,
): string {
  const pathClause = paths
    .map((path) => `[System.IterationPath] UNDER ${wiqlString(path)}`)
    .join(' OR ');
  // Categories rather than type names, so this works for Agile, Scrum, CMMI and inherited processes.
  const typeClause =
    typeScope === 'storiesAndBugs'
      ? " AND ([System.WorkItemType] IN GROUP 'Microsoft.RequirementCategory'" +
        " OR [System.WorkItemType] IN GROUP 'Microsoft.BugCategory')"
      : '';
  const asOfClause = asOf ? ` ASOF ${wiqlString(asOf.toISOString())}` : '';
  return (
    'SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project' +
    ` AND (${pathClause})${typeClause} ORDER BY [System.Id]${asOfClause}`
  );
}

/**
 * The instants at which to ask "which items are in these sprints?". WIQL
 * only matches an item's iteration path at one moment (there's no "was ever"
 * for iteration paths), so we sample each day of each sprint, plus its last
 * moment, to catch items that were carried over or removed part-way through.
 * `null` means "now", used when a selected sprint is still running.
 */
export function asOfInstants(sprints: readonly SprintIteration[], now: Date): (Date | null)[] {
  const totalDays = sprints.reduce(
    (sum, s) =>
      sum + Math.round((sprintEndExclusive(s).getTime() - s.start.getTime()) / 86_400_000),
    0,
  );
  const stepDays = Math.max(1, Math.ceil(totalDays / MAX_ASOF_QUERIES));
  const instants = new Map<number, Date>();
  let includesNow = false;

  for (const sprint of sprints) {
    const end = sprintEndExclusive(sprint);
    for (let day = 0; ; day += stepDays) {
      const t = addDays(sprint.start, day);
      if (t >= end || t >= now) {
        break;
      }
      instants.set(t.getTime(), t);
    }
    const lastMoment = new Date(end.getTime() - 1000);
    if (lastMoment >= now) {
      includesNow = true;
    } else {
      instants.set(lastMoment.getTime(), lastMoment);
    }
  }

  const sorted = [...instants.values()].sort((a, b) => a.getTime() - b.getTime());
  return includesNow ? [...sorted, null] : sorted;
}

/**
 * From the first selected sprint's start to `overrunDays` after the last
 * one's end (so work finishing late stays visible), or now if that's sooner.
 */
export function sprintWindow(
  sprints: readonly SprintIteration[],
  now: Date,
  overrunDays = 0,
): SprintWindow {
  const start = Math.min(...sprints.map((s) => s.start.getTime()));
  const lastEndExclusive = sprints
    .map(sprintEndExclusive)
    .reduce((latest, end) => (end > latest ? end : latest));
  const nowMs = now.getTime();
  return {
    start: new Date(start),
    end: new Date(Math.min(addDays(lastEndExclusive, overrunDays).getTime() - 1, nowMs)),
    sprintsEnd: new Date(Math.min(lastEndExclusive.getTime() - 1, nowMs)),
  };
}

/** Null when the board has no columns to show. */
export function toBoardLayout(board: Board): BoardLayout | null {
  const columns = (board.columns ?? [])
    .filter((column) => column.name?.trim())
    .map((column) => ({
      name: column.name.trim(),
      states: new Map(
        Object.entries(column.stateMappings ?? {}).map(([type, state]) => [
          type.toLowerCase(),
          String(state).toLowerCase(),
        ]),
      ),
    }));
  if (columns.length === 0) {
    return null;
  }
  // The team's own field: the shared System.BoardColumn can reflect another
  // team's board when area paths overlap.
  const columnField = board.fields?.columnField?.referenceName?.trim() || 'System.BoardColumn';
  return { columnField, columns };
}

/**
 * The board column for one revision: the column recorded in the item's
 * history when it's still on the board and consistent with the item's state;
 * otherwise the first column the item's state maps to (covering history from
 * before the item was on this board, and columns since renamed or removed).
 * Undefined when neither applies, e.g. a Removed item, so the lane falls back
 * to the state.
 */
export function resolveBoardColumn(
  board: BoardLayout,
  workItemType: string,
  state: string,
  recordedColumn: string,
): string | undefined {
  const type = workItemType.toLowerCase();
  const lowerState = state.toLowerCase();
  const recorded = recordedColumn
    ? board.columns.find((c) => c.name.toLowerCase() === recordedColumn.toLowerCase())
    : undefined;
  if (recorded) {
    const mappedState = recorded.states.get(type);
    if (mappedState === undefined || mappedState === lowerState) {
      return recorded.name;
    }
  }
  return board.columns.find((c) => c.states.get(type) === lowerState)?.name;
}

function identityName(value: unknown): string {
  if (value && typeof value === 'object' && 'displayName' in value) {
    const name = (value as { displayName?: unknown }).displayName;
    if (typeof name === 'string' && name.trim()) {
      return name.trim();
    }
  }
  if (typeof value === 'string' && value.trim()) {
    // Older API versions send "Display Name <user@example.com>".
    return value.replace(/\s*<[^>]*>\s*$/, '').trim();
  }
  return UNASSIGNED_LABEL;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

type TrackedField = 'state' | 'reason' | 'title' | 'iterationPath' | 'assignedTo';

/** The work item fields the visualiser uses, and how to read each one's value. */
const TRACKED_FIELDS: readonly [TrackedField, string, (value: unknown) => string][] = [
  ['state', 'System.State', (v) => text(v).trim()],
  ['reason', 'System.Reason', (v) => text(v).trim()],
  ['title', 'System.Title', text],
  ['iterationPath', 'System.IterationPath', (v) => text(v).trim()],
  ['assignedTo', 'System.AssignedTo', identityName],
];

/**
 * Replays an item's update history (each entry holds only the fields that
 * changed) into full snapshots, emitting one whenever a field this app uses
 * changed. Updates that only touch other fields are skipped: they'd never
 * move a card, change its assignee or change its sprint. With a board, each
 * snapshot also gets its board column, and moves between columns that share
 * a state count as changes.
 */
export function replayUpdates(
  workItemId: number,
  updates: readonly WorkItemUpdate[],
  board?: BoardLayout,
): RevisionSnapshot[] {
  const current: Record<TrackedField, string> = {
    state: '',
    reason: '',
    title: '',
    iterationPath: '',
    assignedTo: UNASSIGNED_LABEL,
  };
  let workItemType = '';
  let recordedColumn = '';
  const snapshots: RevisionSnapshot[] = [];
  let pendingChange = false;

  const ordered = [...updates].sort((a, b) => a.id - b.id);
  ordered.forEach((update, seq) => {
    const fields = update.fields;
    if (!fields) {
      return;
    }
    for (const [key, ref, read] of TRACKED_FIELDS) {
      // A cleared field is present with no newValue.
      if (Object.hasOwn(fields, ref)) {
        current[key] = read(fields[ref].newValue);
        pendingChange = true;
      }
    }
    if (board) {
      if (Object.hasOwn(fields, 'System.WorkItemType')) {
        workItemType = text(fields['System.WorkItemType'].newValue).trim();
        pendingChange = true;
      }
      if (Object.hasOwn(fields, board.columnField)) {
        recordedColumn = text(fields[board.columnField].newValue).trim();
        pendingChange = true;
      }
    }

    const changedDate = text(fields['System.ChangedDate']?.newValue);
    const timestamp = changedDate ? new Date(changedDate) : null;
    if (!pendingChange || !timestamp || Number.isNaN(timestamp.getTime())) {
      return;
    }
    const snapshot: RevisionSnapshot = { workItemId, timestamp, seq, ...current };
    const boardColumn =
      board && resolveBoardColumn(board, workItemType, current.state, recordedColumn);
    if (boardColumn) {
      snapshot.boardColumn = boardColumn;
    }
    snapshots.push(snapshot);
    pendingChange = false;
  });

  return snapshots;
}

/** The lane a snapshot is in when lanes show board columns (matching the aggregation's choice). */
function boardLane(snapshot: RevisionSnapshot): string {
  return snapshot.boardColumn || snapshot.state;
}

/**
 * Keeps an item's snapshots inside the window. Its last snapshot before the
 * window opens is carried in at the window start, so items already on the
 * board when the sprint begins appear in their lane from the first frame,
 * without stretching the timeline back to when they were created. The carried
 * snapshot keeps when the item really entered its state and its board lane
 * (`stateSince`, `boardColumnSince`), so time in lane isn't cut short at the
 * window start.
 */
export function clipToWindow(
  snapshots: readonly RevisionSnapshot[],
  window: TimeWindow,
): RevisionSnapshot[] {
  const startMs = window.start.getTime();
  const endMs = window.end.getTime();
  let before: RevisionSnapshot | undefined;
  let stateSince: Date | undefined;
  let boardColumnSince: Date | undefined;
  const inside: RevisionSnapshot[] = [];
  for (const snapshot of snapshots) {
    const t = snapshot.timestamp.getTime();
    if (t <= startMs) {
      if (!before || before.state !== snapshot.state) {
        stateSince = snapshot.timestamp;
      }
      if (!before || boardLane(before) !== boardLane(snapshot)) {
        boardColumnSince = snapshot.timestamp;
      }
      before = snapshot;
    } else if (t <= endMs) {
      inside.push(snapshot);
    }
  }
  if (!before) {
    return inside;
  }
  const carried: RevisionSnapshot = { ...before, timestamp: new Date(startMs) };
  if (stateSince && stateSince.getTime() < startMs) {
    carried.stateSince = stateSince;
  }
  if (boardColumnSince && boardColumnSince.getTime() < startMs) {
    carried.boardColumnSince = boardColumnSince;
  }
  return [carried, ...inside];
}

/** Orders by item then update sequence and assigns `sourceRowIndex`, matching the CSV loader's output. */
export function toWorkItemRevisions(snapshots: readonly RevisionSnapshot[]): WorkItemRevision[] {
  return [...snapshots]
    .sort((a, b) => a.workItemId - b.workItemId || a.seq - b.seq)
    .map((s, index) => ({
      workItemId: s.workItemId,
      timestamp: s.timestamp,
      iterationPath: s.iterationPath,
      title: s.title,
      state: s.state,
      reason: s.reason,
      assignedTo: s.assignedTo,
      ...(s.boardColumn ? { boardColumn: s.boardColumn } : {}),
      ...(s.stateSince ? { stateSince: s.stateSince } : {}),
      ...(s.boardColumnSince ? { boardColumnSince: s.boardColumnSince } : {}),
      sourceRowIndex: index,
    }));
}

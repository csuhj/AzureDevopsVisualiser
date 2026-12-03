/** What the user types into the connection form. */
export interface AzureDevOpsConnection {
  /** Normalized organisation/collection URL, e.g. `https://dev.azure.com/my-org` (no trailing slash). */
  organizationUrl: string;
  project: string;
  pat: string;
}

/** Which work item types to pull. */
export type WorkItemTypeScope = 'storiesAndBugs' | 'all';

/** A dated iteration (sprint) from the project's iteration tree, in local calendar dates. */
export interface SprintIteration {
  /** Work-item-style iteration path, e.g. `MyProject\Team A\Sprint 180` (no leading slash, no `Iteration` segment). */
  path: string;
  /** Path without the project prefix, for display, e.g. `Team A\Sprint 180`. */
  label: string;
  name: string;
  /** Local midnight at the start of the first day. */
  start: Date;
  /** Local midnight at the start of the last day (ADO stores the inclusive finish date). */
  finish: Date;
}

// ---- Raw REST response shapes (only the parts this app reads) ----

/** `GET _apis/wit/classificationnodes/iterations` node. */
export interface ClassificationNode {
  id: number;
  name: string;
  hasChildren?: boolean;
  attributes?: { startDate?: string; finishDate?: string };
  children?: ClassificationNode[];
}

/** `POST _apis/wit/wiql` result for a flat query. */
export interface WiqlResult {
  workItems?: { id: number }[];
}

export interface WorkItemFieldChange {
  oldValue?: unknown;
  newValue?: unknown;
}

/** One entry from `GET _apis/wit/workItems/{id}/updates`: only the fields that changed in that revision. */
export interface WorkItemUpdate {
  /** Sequential update number for this work item. */
  id: number;
  rev?: number;
  fields?: Record<string, WorkItemFieldChange>;
}

/** `GET _apis/work/backlogconfiguration` (the team's backlog levels). */
export interface BacklogConfiguration {
  /** The stories/backlog items level; its `name` (e.g. `Stories`) also identifies its board. */
  requirementBacklog?: { id?: string; name?: string };
}

/** One column of a team's board, from `GET _apis/work/boards/{board}`. */
export interface BoardColumn {
  name: string;
  columnType?: 'incoming' | 'inProgress' | 'outgoing';
  isSplit?: boolean;
  /** Work item type name → the state it has while in this column, e.g. `{ "Bug": "Fixed" }`. */
  stateMappings?: Record<string, string>;
}

/** `GET _apis/work/boards/{board}`: a team's board, columns in board order. */
export interface Board {
  name: string;
  columns?: BoardColumn[];
  fields?: {
    /** The team-specific `WEF_…_Kanban.Column` field that records each card's column. */
    columnField?: { referenceName?: string };
  };
}

export interface ListResponse<T> {
  count: number;
  value: T[];
}

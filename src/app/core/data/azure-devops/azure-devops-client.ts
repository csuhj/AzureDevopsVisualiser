import {
  AzureDevOpsConnection,
  BacklogConfiguration,
  Board,
  ClassificationNode,
  ListResponse,
  WiqlResult,
  WorkItemUpdate,
} from './azure-devops.model';

const API_VERSION = '7.1';
const ITERATION_TREE_DEPTH = 10;
/** Page size for the work item updates endpoint (its maximum). */
export const UPDATES_PAGE_SIZE = 200;
const MAX_RETRIES = 3;
const MAX_RETRY_DELAY_MS = 30_000;

export class AzureDevOpsApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AzureDevOpsApiError';
  }
}

/** The read operations the data source needs; an interface so tests can supply a fake. */
export interface AzureDevOpsReader {
  getIterationTree(): Promise<ClassificationNode>;
  queryWorkItemIds(wiql: string): Promise<number[]>;
  /** Full update history, oldest first, or null if the work item no longer exists (e.g. deleted). */
  getWorkItemUpdates(workItemId: number): Promise<WorkItemUpdate[] | null>;
  /** The project default team's stories (requirements backlog) board. */
  getRequirementBoard(): Promise<Board>;
}

const PAT_REJECTED_MESSAGE =
  "Azure DevOps didn't accept the personal access token. Check it hasn't expired, " +
  'that it was created for this organisation, and that it has the Work Items (Read) scope.';

/**
 * Minimal browser-side Azure DevOps REST client. Calls go straight from the
 * browser to Azure DevOps (it supports CORS for PAT-authenticated requests),
 * so no server of our own is involved and the PAT is only ever sent there.
 */
export class AzureDevOpsClient implements AzureDevOpsReader {
  private readonly authHeader: string;
  private readonly projectUrl: string;

  constructor(
    private readonly connection: AzureDevOpsConnection,
    private readonly fetchFn: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.authHeader = 'Basic ' + btoa(':' + connection.pat.trim());
    this.projectUrl = `${connection.organizationUrl}/${encodeURIComponent(connection.project.trim())}`;
  }

  async getIterationTree(): Promise<ClassificationNode> {
    const url =
      `${this.projectUrl}/_apis/wit/classificationnodes/iterations` +
      `?$depth=${ITERATION_TREE_DEPTH}&api-version=${API_VERSION}`;
    return (await this.requestJson<ClassificationNode>(url))!;
  }

  async queryWorkItemIds(wiql: string): Promise<number[]> {
    // timePrecision lets the ASOF clause use a full date-time rather than a whole day.
    const url = `${this.projectUrl}/_apis/wit/wiql?timePrecision=true&api-version=${API_VERSION}`;
    const result = await this.requestJson<WiqlResult>(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: wiql }),
    });
    return (result?.workItems ?? []).map((item) => item.id);
  }

  async getWorkItemUpdates(workItemId: number): Promise<WorkItemUpdate[] | null> {
    const all: WorkItemUpdate[] = [];
    for (let skip = 0; ; skip += UPDATES_PAGE_SIZE) {
      const url =
        `${this.projectUrl}/_apis/wit/workItems/${workItemId}/updates` +
        `?$top=${UPDATES_PAGE_SIZE}&$skip=${skip}&api-version=${API_VERSION}`;
      const page = await this.requestJson<ListResponse<WorkItemUpdate>>(url, undefined, {
        allowNotFound: true,
      });
      if (page === null) {
        return null;
      }
      all.push(...page.value);
      if (page.value.length < UPDATES_PAGE_SIZE) {
        return all;
      }
    }
  }

  async getRequirementBoard(): Promise<Board> {
    // No team in the URL means the project's default team.
    const config = await this.requestJson<BacklogConfiguration>(
      `${this.projectUrl}/_apis/work/backlogconfiguration?api-version=${API_VERSION}`,
      undefined,
      { allowNotFound: true },
    );
    const backlogName = config?.requirementBacklog?.name;
    if (!backlogName) {
      throw new AzureDevOpsApiError("The project's default team has no stories backlog.");
    }
    // A board can be fetched by its backlog level name, e.g. "Stories".
    const url =
      `${this.projectUrl}/_apis/work/boards/${encodeURIComponent(backlogName)}` +
      `?api-version=${API_VERSION}`;
    const board = await this.requestJson<Board>(url, undefined, { allowNotFound: true });
    if (!board) {
      throw new AzureDevOpsApiError(`The default team's "${backlogName}" board wasn't found.`);
    }
    return board;
  }

  /** Returns null only for a 404 when `allowNotFound` is set. Retries throttling responses. */
  private async requestJson<T>(
    url: string,
    init?: RequestInit,
    options: { allowNotFound?: boolean } = {},
  ): Promise<T | null> {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await this.fetchFn(url, {
          ...init,
          // Never send dev.azure.com cookies: the PAT is the only credential.
          credentials: 'omit',
          headers: { Accept: 'application/json', Authorization: this.authHeader, ...init?.headers },
        });
      } catch (cause) {
        throw new AzureDevOpsApiError(
          `Could not reach Azure DevOps at ${this.connection.organizationUrl}. ` +
            'Check the organisation URL and your network connection. An invalid PAT can also ' +
            'cause this, because the browser hides some error responses. ' +
            `(Browser error: ${cause instanceof Error ? cause.message : String(cause)})`,
        );
      }

      if ((response.status === 429 || response.status === 503) && attempt < MAX_RETRIES) {
        await delay(retryDelayMs(response, attempt));
        continue;
      }
      if (response.status === 404 && options.allowNotFound) {
        return null;
      }
      // ADO answers bad credentials with 401, or with 203 plus an HTML sign-in page.
      if (response.status === 401 || response.status === 203) {
        throw new AzureDevOpsApiError(PAT_REJECTED_MESSAGE, response.status);
      }
      if (!response.ok) {
        throw await toApiError(response);
      }
      if (!(response.headers.get('content-type') ?? '').includes('json')) {
        throw new AzureDevOpsApiError(PAT_REJECTED_MESSAGE, response.status);
      }
      return (await response.json()) as T;
    }
  }
}

async function toApiError(response: Response): Promise<AzureDevOpsApiError> {
  let serverMessage = '';
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === 'string') {
      serverMessage = ` ${body.message}`;
    }
  } catch {
    // Body wasn't JSON; the status alone will have to do.
  }
  const hint =
    response.status === 403
      ? 'Access denied: the PAT may lack the Work Items (Read) scope or access to this project.'
      : response.status === 404
        ? 'Not found: check the organisation URL and project name.'
        : `Azure DevOps request failed (${response.status} ${response.statusText}).`;
  return new AzureDevOpsApiError(hint + serverMessage, response.status);
}

function retryDelayMs(response: Response, attempt: number): number {
  // Retry-After is only readable if ADO exposes it via CORS; otherwise back off exponentially.
  const retryAfterSeconds = Number(response.headers.get('Retry-After'));
  const ms =
    Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
      ? retryAfterSeconds * 1000
      : 2000 * 2 ** attempt;
  return Math.min(ms, MAX_RETRY_DELAY_MS);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

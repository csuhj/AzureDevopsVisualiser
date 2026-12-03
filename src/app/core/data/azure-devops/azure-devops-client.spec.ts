import { AzureDevOpsClient } from './azure-devops-client';

const CONNECTION = {
  organizationUrl: 'https://dev.azure.com/my-org',
  project: 'My Project',
  pat: 'secret',
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

describe('AzureDevOpsClient.getRequirementBoard', () => {
  it("finds the default team's stories backlog, then fetches its board by name", async () => {
    const requested: string[] = [];
    const fetchFn = (async (url: string) => {
      requested.push(url);
      return url.includes('backlogconfiguration')
        ? jsonResponse({
            requirementBacklog: { id: 'Microsoft.RequirementCategory', name: 'Backlog items' },
          })
        : jsonResponse({ name: 'Backlog items', columns: [{ name: 'New' }] });
    }) as typeof fetch;

    const board = await new AzureDevOpsClient(CONNECTION, fetchFn).getRequirementBoard();

    expect(board.columns?.map((c) => c.name)).toEqual(['New']);
    expect(requested).toEqual([
      'https://dev.azure.com/my-org/My%20Project/_apis/work/backlogconfiguration?api-version=7.1',
      'https://dev.azure.com/my-org/My%20Project/_apis/work/boards/Backlog%20items?api-version=7.1',
    ]);
  });

  it('explains when the team has no stories backlog', async () => {
    const fetchFn = (async () => jsonResponse({})) as typeof fetch;
    await expectAsync(
      new AzureDevOpsClient(CONNECTION, fetchFn).getRequirementBoard(),
    ).toBeRejectedWithError(/no stories backlog/);
  });

  it('names the board when it is not found', async () => {
    const fetchFn = (async (url: string) =>
      url.includes('backlogconfiguration')
        ? jsonResponse({ requirementBacklog: { name: 'Stories' } })
        : new Response('{}', { status: 404 })) as typeof fetch;
    await expectAsync(
      new AzureDevOpsClient(CONNECTION, fetchFn).getRequirementBoard(),
    ).toBeRejectedWithError(`The default team's "Stories" board wasn't found.`);
  });
});

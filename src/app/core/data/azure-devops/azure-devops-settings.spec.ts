import { loadCsvProjectLink, saveCsvProjectLink } from './azure-devops-settings';

const KEYS = ['adoVisualiser.connection', 'adoVisualiser.csvProjectLink'];

describe('CSV project link setting', () => {
  let saved: (string | null)[];

  beforeEach(() => {
    saved = KEYS.map((key) => localStorage.getItem(key));
    KEYS.forEach((key) => localStorage.removeItem(key));
  });

  afterEach(() => {
    KEYS.forEach((key, i) =>
      saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i]!),
    );
  });

  it("starts from the connection form's organisation and project", () => {
    localStorage.setItem(
      'adoVisualiser.connection',
      JSON.stringify({ organization: 'my-org', project: 'My Project' }),
    );
    expect(loadCsvProjectLink()).toBe('https://dev.azure.com/my-org/My%20Project');
  });

  it('is empty when there is nothing to start from', () => {
    expect(loadCsvProjectLink()).toBe('');
  });

  it('keeps what was typed, even an emptied field', () => {
    localStorage.setItem(
      'adoVisualiser.connection',
      JSON.stringify({ organization: 'my-org', project: 'Proj' }),
    );
    saveCsvProjectLink('https://dev.azure.com/other-org/Other');
    expect(loadCsvProjectLink()).toBe('https://dev.azure.com/other-org/Other');
    saveCsvProjectLink('');
    expect(loadCsvProjectLink()).toBe('');
  });
});

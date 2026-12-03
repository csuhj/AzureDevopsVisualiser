import {
  clearPat,
  isPatRemembered,
  loadCsvProjectLink,
  loadPat,
  saveCsvProjectLink,
  savePat,
  setPatRemembered,
} from './azure-devops-settings';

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

describe('PAT storage', () => {
  const KEY = 'adoVisualiser.pat';
  let saved: { session: string | null; local: string | null };

  const stored = () => ({ session: sessionStorage.getItem(KEY), local: localStorage.getItem(KEY) });

  beforeEach(() => {
    saved = stored();
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  });

  afterEach(() => {
    for (const [storage, value] of [
      [sessionStorage, saved.session],
      [localStorage, saved.local],
    ] as const) {
      if (value === null) {
        storage.removeItem(KEY);
      } else {
        storage.setItem(KEY, value);
      }
    }
  });

  it('keeps the PAT for this tab only unless asked to remember it', () => {
    savePat('secret', false);
    expect(stored()).toEqual({ session: 'secret', local: null });
    expect(isPatRemembered()).toBeFalse();
    expect(loadPat()).toBe('secret');
  });

  it('remembers the PAT in this browser when asked', () => {
    savePat('secret', true);
    expect(stored()).toEqual({ session: 'secret', local: 'secret' });
    expect(isPatRemembered()).toBeTrue();
  });

  it('loads a remembered PAT in a new tab', () => {
    localStorage.setItem(KEY, 'remembered');
    expect(loadPat()).toBe('remembered');
  });

  it("prefers this tab's PAT to the remembered one", () => {
    localStorage.setItem(KEY, 'remembered');
    sessionStorage.setItem(KEY, 'this tab');
    expect(loadPat()).toBe('this tab');
  });

  it('remembers the PAT in use as soon as the box is ticked', () => {
    savePat('secret', false);
    setPatRemembered(true);
    expect(stored()).toEqual({ session: 'secret', local: 'secret' });
  });

  it('stops remembering at once when the box is unticked, keeping it for this tab', () => {
    localStorage.setItem(KEY, 'remembered');
    setPatRemembered(false);
    expect(stored()).toEqual({ session: 'remembered', local: null });
    expect(isPatRemembered()).toBeFalse();
  });

  it('remembers nothing when ticked with no PAT yet', () => {
    setPatRemembered(true);
    expect(stored()).toEqual({ session: null, local: null });
  });

  it('forgets the PAT everywhere', () => {
    savePat('secret', true);
    clearPat();
    expect(stored()).toEqual({ session: null, local: null });
    expect(loadPat()).toBe('');
  });
});

import { WorkItemTypeScope } from './azure-devops.model';
import { normalizeOrganizationUrl } from './azure-devops-revisions.util';

/** Non-secret connection settings, remembered across visits in localStorage. */
export interface SavedConnectionSettings {
  organization: string;
  project: string;
  typeScope: WorkItemTypeScope;
  selectedSprintPaths: string[];
  /** Days after the last sprint's end to keep showing. */
  overrunDays: number;
}

export const DEFAULT_OVERRUN_DAYS = 7;
export const MAX_OVERRUN_DAYS = 28;

/** Whole days in [0, MAX_OVERRUN_DAYS], or the default for anything unusable. */
export function clampOverrunDays(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  return Number.isFinite(n)
    ? Math.min(Math.max(Math.round(n), 0), MAX_OVERRUN_DAYS)
    : DEFAULT_OVERRUN_DAYS;
}

const SETTINGS_KEY = 'adoVisualiser.connection';
/** What the user typed for linking CSV cards to Azure DevOps (a project link), kept as typed. */
const CSV_LINK_KEY = 'adoVisualiser.csvProjectLink';
/** The PAT lives in sessionStorage only: it's dropped when the tab closes. */
const PAT_KEY = 'adoVisualiser.pat';

const DEFAULT_SETTINGS: SavedConnectionSettings = {
  organization: '',
  project: '',
  typeScope: 'storiesAndBugs',
  selectedSprintPaths: [],
  overrunDays: DEFAULT_OVERRUN_DAYS,
};

export function loadConnectionSettings(): SavedConnectionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<SavedConnectionSettings>) : {};
    return {
      organization: typeof saved.organization === 'string' ? saved.organization : '',
      project: typeof saved.project === 'string' ? saved.project : '',
      typeScope: saved.typeScope === 'all' ? 'all' : 'storiesAndBugs',
      selectedSprintPaths: Array.isArray(saved.selectedSprintPaths)
        ? saved.selectedSprintPaths.filter((p): p is string => typeof p === 'string')
        : [],
      overrunDays: clampOverrunDays(saved.overrunDays),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveConnectionSettings(settings: SavedConnectionSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable (e.g. blocked by browser policy): settings just won't persist.
  }
}

/**
 * The CSV project link as last typed, even if cleared. Before it has ever
 * been set, it starts from the connection form's organisation and project,
 * since a CSV export usually comes from the same project.
 */
export function loadCsvProjectLink(): string {
  try {
    const saved = localStorage.getItem(CSV_LINK_KEY);
    if (saved !== null) {
      return saved;
    }
  } catch {
    return '';
  }
  const { organization, project } = loadConnectionSettings();
  if (!organization.trim() || !project.trim()) {
    return '';
  }
  try {
    return `${normalizeOrganizationUrl(organization)}/${encodeURIComponent(project.trim())}`;
  } catch {
    return '';
  }
}

export function saveCsvProjectLink(link: string): void {
  try {
    localStorage.setItem(CSV_LINK_KEY, link);
  } catch {
    // Storage unavailable: it just won't persist.
  }
}

export function loadPat(): string {
  try {
    return sessionStorage.getItem(PAT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePat(pat: string): void {
  try {
    sessionStorage.setItem(PAT_KEY, pat);
  } catch {
    // As above.
  }
}

export function clearPat(): void {
  try {
    sessionStorage.removeItem(PAT_KEY);
  } catch {
    // As above.
  }
}

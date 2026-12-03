import { DatePipe } from '@angular/common';
import { Component, WritableSignal, computed, inject, signal } from '@angular/core';
import { SprintFilterService } from '../../filters/sprint-filter.service';
import { lastPathSegment } from '../work-item-aggregation.util';
import { WorkItemHistoryService } from '../work-item-history.service';
import { AzureDevOpsApiWorkItemDataSource } from './azure-devops-api-work-item-data-source';
import { AzureDevOpsConnection, SprintIteration, WorkItemTypeScope } from './azure-devops.model';
import {
  isUnderAnyPath,
  normalizeOrganizationUrl,
  sprintEndExclusive,
} from './azure-devops-revisions.util';
import {
  MAX_OVERRUN_DAYS,
  clampOverrunDays,
  clearPat,
  isPatRemembered,
  loadConnectionSettings,
  loadPat,
  saveConnectionSettings,
  savePat,
  setPatRemembered,
} from './azure-devops-settings';
import { PatHelpComponent } from './pat-help.component';

/**
 * Entry point for the live data source: organisation, project and PAT, then
 * a pick-list of the project's sprints. Shown next to the CSV drop zone
 * whenever no data is loaded.
 */
@Component({
  selector: 'app-azure-devops-connection',
  standalone: true,
  imports: [DatePipe, PatHelpComponent],
  template: `
    <section class="panel" aria-labelledby="ado-heading">
      <h2 id="ado-heading">Connect to Azure DevOps</h2>
      <form (submit)="onConnect($event)">
        <label>
          Organisation
          <input
            type="text"
            name="organization"
            placeholder="my-org or https://dev.azure.com/my-org"
            [value]="organization()"
            (input)="onConnectionInput(organization, $event)"
          />
        </label>
        <label>
          Project
          <input
            type="text"
            name="project"
            [value]="project()"
            (input)="onConnectionInput(project, $event)"
          />
        </label>
        <label>
          Personal access token
          <input
            type="password"
            name="pat"
            autocomplete="off"
            spellcheck="false"
            [value]="pat()"
            (input)="pat.set(inputValue($event))"
          />
        </label>
        <label class="remember">
          <input
            type="checkbox"
            name="rememberPat"
            [checked]="rememberPat()"
            (change)="setRememberPat(checkedValue($event))"
          />
          Remember the token in this browser
        </label>
        <p class="note">
          Needs the <strong>Work Items (Read)</strong> scope.
          @if (rememberPat()) {
            Saved in this browser's local storage until you select <strong>Forget PAT</strong>, so
            anyone using this browser profile could read it. Sent only to Azure DevOps.
          } @else {
            Kept in this tab's session storage until the tab closes, and sent only to Azure DevOps.
          }
        </p>
        <app-pat-help
          [organization]="organization()"
          [(pat)]="pat"
          [remember]="rememberPat()"
          (rememberChange)="setRememberPat($event)"
          (tokenConfirmed)="onTokenConfirmed()"
        />
        <div class="actions">
          <button type="submit" [disabled]="!canConnect() || busy()">Load sprints</button>
          @if (pat()) {
            <button type="button" [disabled]="busy()" (click)="forgetPat()">Forget PAT</button>
          }
        </div>
      </form>

      @if (sprints().length > 0) {
        <fieldset [disabled]="busy()">
          <legend>Sprints ({{ selectedSprints().length }} selected)</legend>
          <div class="sprint-list">
            @for (sprint of sprints(); track sprint.path) {
              <label class="sprint" [title]="sprint.path">
                <input
                  type="checkbox"
                  [checked]="selectedPaths().has(sprint.path)"
                  (change)="toggleSprint(sprint.path)"
                />
                <span class="sprint-name">{{ sprint.label }}</span>
                <span class="dates">
                  {{ sprint.start | date: 'd MMM' }} – {{ sprint.finish | date: 'd MMM y' }}
                  @if (isCurrent(sprint)) {
                    (current)
                  }
                </span>
              </label>
            }
          </div>
          <label>
            <input
              type="checkbox"
              [checked]="typeScope() === 'storiesAndBugs'"
              (change)="toggleTypeScope()"
            />
            Stories and bugs only (untick to include tasks and other types)
          </label>
          <label class="overrun">
            Keep showing
            <input
              type="number"
              min="0"
              [max]="maxOverrunDays"
              step="1"
              [value]="overrunDays()"
              (change)="onOverrunDaysChange($event)"
            />
            days after the last sprint ends
          </label>
        </fieldset>
        <div class="actions">
          <button
            type="button"
            [disabled]="selectedSprints().length === 0 || busy()"
            (click)="loadWorkItems()"
          >
            Visualise selected sprints
          </button>
        </div>
      }

      @if (status()) {
        <p class="status" role="status">{{ status() }}</p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: flex;
      }
      .panel {
        width: 100%;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 12px;
        padding: 20px 24px;
      }
      h2 {
        margin: 0 0 12px;
        font-size: 16px;
      }
      form > label {
        display: block;
        margin-bottom: 10px;
        font-size: 13px;
      }
      form > label.remember {
        margin: -4px 0 6px;
      }
      input[type='text'],
      input[type='password'] {
        display: block;
        width: 100%;
        box-sizing: border-box;
        margin-top: 4px;
        padding: 6px 8px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.06);
        color: inherit;
        font: inherit;
      }
      .note,
      .status,
      .dates {
        font-size: 12px;
        opacity: 0.75;
      }
      .actions {
        display: flex;
        gap: 8px;
        margin-top: 12px;
      }
      fieldset {
        margin: 16px 0 0;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 8px;
        font-size: 13px;
      }
      .sprint-list {
        max-height: 260px;
        overflow-y: auto;
        margin-bottom: 10px;
      }
      .sprint {
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding: 2px 0;
      }
      .sprint-name {
        flex: 1 1 auto;
      }
      .overrun {
        display: block;
        margin-top: 6px;
      }
      .overrun input {
        width: 48px;
        margin: 0 4px;
      }
      .error {
        color: #ff8080;
        white-space: pre-wrap;
      }
    `,
  ],
})
export class AzureDevOpsConnectionComponent {
  private readonly dataSource = inject(AzureDevOpsApiWorkItemDataSource);
  private readonly history = inject(WorkItemHistoryService);
  private readonly sprintFilter = inject(SprintFilterService);

  private readonly saved = loadConnectionSettings();
  readonly organization = signal(this.saved.organization);
  readonly project = signal(this.saved.project);
  readonly pat = signal(loadPat());
  /** Keep the PAT in localStorage as well as this tab's session. Off unless the user ticks it. */
  readonly rememberPat = signal(isPatRemembered());
  readonly typeScope = signal<WorkItemTypeScope>(this.saved.typeScope);
  readonly overrunDays = signal(this.saved.overrunDays);
  readonly maxOverrunDays = MAX_OVERRUN_DAYS;
  readonly sprints = signal<SprintIteration[]>([]);
  readonly selectedPaths = signal(new Set(this.saved.selectedSprintPaths));

  private readonly listingSprints = signal(false);
  private readonly listError = signal<string | null>(null);
  /** Which action's error to show: listing sprints, or loading work items. */
  private readonly lastAction = signal<'list' | 'load' | null>(null);

  private readonly isActiveSource = computed(() => this.history.activeSource() === this.dataSource);
  private readonly loadingWorkItems = computed(
    () => this.isActiveSource() && this.history.isLoading(),
  );
  readonly busy = computed(() => this.listingSprints() || this.loadingWorkItems());
  readonly canConnect = computed(
    () => !!(this.organization().trim() && this.project().trim() && this.pat().trim()),
  );
  readonly selectedSprints = computed(() =>
    this.sprints().filter((sprint) => this.selectedPaths().has(sprint.path)),
  );
  readonly status = computed(() => {
    if (this.listingSprints()) {
      return 'Loading sprints…';
    }
    if (this.loadingWorkItems()) {
      return this.dataSource.progress() ?? 'Loading…';
    }
    return null;
  });
  readonly error = computed(() => {
    switch (this.lastAction()) {
      case 'list':
        return this.listError();
      case 'load':
        return this.isActiveSource() ? this.history.loadError() : null;
      default:
        return null;
    }
  });

  constructor() {
    // Returning within the same tab session, or with a remembered PAT: go straight to the sprint list.
    if (this.canConnect()) {
      void this.listSprints();
    }
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  checkedValue(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** From either "Remember" tickbox (form or help dialog); unticking forgets the stored copy at once. */
  setRememberPat(remember: boolean): void {
    this.rememberPat.set(remember);
    setPatRemembered(remember);
  }

  /** Org/project edits make any listed sprints stale. */
  onConnectionInput(field: WritableSignal<string>, event: Event): void {
    field.set(this.inputValue(event));
    this.sprints.set([]);
  }

  onConnect(event: Event): void {
    event.preventDefault();
    if (this.canConnect() && !this.busy()) {
      void this.listSprints();
    }
  }

  /** From the PAT help dialog: go on to list sprints if the rest of the form is filled in. */
  onTokenConfirmed(): void {
    if (this.canConnect() && !this.busy()) {
      void this.listSprints();
    }
  }

  /** Forgets the PAT everywhere, and goes back to not remembering the next one. */
  forgetPat(): void {
    clearPat();
    this.pat.set('');
    this.rememberPat.set(false);
  }

  toggleSprint(path: string): void {
    const next = new Set(this.selectedPaths());
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    this.selectedPaths.set(next);
  }

  onOverrunDaysChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.overrunDays.set(clampOverrunDays(input.value));
    input.value = String(this.overrunDays()); // show the clamped value
  }

  toggleTypeScope(): void {
    this.typeScope.update((scope) => (scope === 'storiesAndBugs' ? 'all' : 'storiesAndBugs'));
  }

  isCurrent(sprint: SprintIteration): boolean {
    const now = Date.now();
    return sprint.start.getTime() <= now && now < sprintEndExclusive(sprint).getTime();
  }

  async loadWorkItems(): Promise<void> {
    const sprints = this.selectedSprints();
    const connection = this.tryBuildConnection();
    if (!connection || sprints.length === 0) {
      return;
    }
    this.persist(connection);
    this.lastAction.set('load');
    this.dataSource.configure({
      connection,
      sprints,
      typeScope: this.typeScope(),
      overrunDays: this.overrunDays(),
    });
    await this.history.load(this.dataSource);

    if (this.history.isLoaded() && this.isActiveSource()) {
      // Start on the board for the chosen sprints: items show only while they're in one of them.
      // Clearing the iteration filter shows everything fetched, including time spent in other iterations.
      const paths = sprints.map((s) => s.path);
      const names = new Set(
        this.history
          .workItems()
          .flatMap((item) => item.allRevisions)
          .filter((revision) => isUnderAnyPath(revision.iterationPath, paths))
          .map((revision) => lastPathSegment(revision.iterationPath)),
      );
      this.sprintFilter.selectedSprints.set(names.size > 0 ? names : null);
    }
  }

  private async listSprints(): Promise<void> {
    const connection = this.tryBuildConnection();
    if (!connection) {
      return;
    }
    this.persist(connection);
    this.lastAction.set('list');
    this.listError.set(null);
    this.listingSprints.set(true);
    try {
      const sprints = await this.dataSource.listSprints(connection);
      this.sprints.set(sprints);
      if (sprints.length === 0) {
        this.listError.set("No dated sprints were found in this project's iterations.");
      }
    } catch (error) {
      this.sprints.set([]);
      this.listError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.listingSprints.set(false);
    }
  }

  /** Builds the connection from the form, or shows why it can't and returns null. */
  private tryBuildConnection(): AzureDevOpsConnection | null {
    try {
      return {
        organizationUrl: normalizeOrganizationUrl(this.organization()),
        project: this.project().trim(),
        pat: this.pat().trim(),
      };
    } catch (error) {
      this.lastAction.set('list');
      this.listError.set(error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  private persist(connection: AzureDevOpsConnection): void {
    savePat(connection.pat, this.rememberPat());
    saveConnectionSettings({
      organization: this.organization().trim(),
      project: connection.project,
      typeScope: this.typeScope(),
      overrunDays: this.overrunDays(),
      // Keep only paths that exist in this project's list (when we have one).
      selectedSprintPaths:
        this.sprints().length > 0
          ? this.selectedSprints().map((s) => s.path)
          : [...this.selectedPaths()],
    });
  }
}

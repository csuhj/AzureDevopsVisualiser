import { Component, ElementRef, computed, input, model, output, viewChild } from '@angular/core';
import { personalAccessTokensUrl } from './azure-devops-revisions.util';

const PAT_GUIDE_URL =
  'https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate';

/**
 * "How do I get a personal access token?": a link that opens a dialog
 * explaining what a PAT is, which scope it needs, and how to create one, with
 * a direct link to the user's tokens page (built from the organisation typed
 * in the form) and its own copies of the token field and "Remember" tickbox,
 * bound to the form's.
 */
@Component({
  selector: 'app-pat-help',
  standalone: true,
  template: `
    <button type="button" class="help-link" (click)="open()">
      How do I get a personal access token?
    </button>

    <dialog #dialog aria-labelledby="pat-help-title">
      <h2 id="pat-help-title">Getting a personal access token</h2>
      <p>
        A personal access token (PAT) is a password-like key that lets this page read your Azure
        DevOps work items as you. You choose what it can do and when it expires.
      </p>
      <ol>
        <li>
          @if (tokensUrl(); as url) {
            Open
            <a [href]="url" target="_blank" rel="noopener noreferrer"
              >your Personal access tokens page</a
            >
            in Azure DevOps (it opens in a new tab).
          } @else {
            In Azure DevOps, open <strong>User settings</strong> (the icon next to your picture, top
            right) and choose <strong>Personal access tokens</strong>. Enter your organisation in
            the form for a direct link.
          }
        </li>
        <li>Select <strong>New Token</strong>.</li>
        <li>
          Give it a name (e.g. "Swimlane visualiser"), check <strong>Organization</strong> is the
          one you're connecting to, and choose when it expires.
        </li>
        <li>
          Under <strong>Scopes</strong>, choose <strong>Custom defined</strong>, then tick
          <strong>Read</strong> under <strong>Work Items</strong>. Nothing else is needed.
        </li>
        <li>
          Select <strong>Create</strong>, then copy the token (Azure DevOps shows it only once) and
          paste it here:
        </li>
      </ol>
      <label class="token">
        Personal access token
        <input
          type="password"
          autocomplete="off"
          spellcheck="false"
          [value]="pat()"
          (input)="pat.set(inputValue($event))"
          (keydown.enter)="$event.preventDefault(); useToken()"
        />
      </label>
      <label class="remember">
        <input
          type="checkbox"
          [checked]="remember()"
          (change)="remember.set(checkedValue($event))"
        />
        Remember the token in this browser
      </label>
      <p class="note">
        @if (remember()) {
          The token will be saved in this browser's local storage until you select
          <strong>Forget PAT</strong>, so anyone using this browser profile could read it: a short
          expiry is wise.
        } @else {
          The token is kept only in this browser tab's session storage, and is forgotten when the
          tab closes or when you select <strong>Forget PAT</strong>.
        }
        It's sent only to Azure DevOps, and you can revoke it at any time from the same tokens page.
        More in
        <a [href]="guideUrl" target="_blank" rel="noopener noreferrer"
          >Microsoft's guide to personal access tokens</a
        >.
      </p>
      <div class="actions">
        <button type="button" (click)="close()">Close</button>
        <button type="button" [disabled]="!pat().trim()" (click)="useToken()">
          Use this token
        </button>
      </div>
    </dialog>
  `,
  styles: [
    `
      .help-link {
        padding: 0;
        border: none;
        background: none;
        color: #8fb8ff;
        font: inherit;
        font-size: 12px;
        text-decoration: underline;
        cursor: pointer;
      }
      dialog {
        max-width: 560px;
        padding: 20px 24px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        border-radius: 10px;
        background: #1b2230;
        color: #e8ecf3;
        font-size: 13px;
        line-height: 1.5;
      }
      dialog::backdrop {
        background: rgba(0, 0, 0, 0.55);
      }
      h2 {
        margin: 0 0 8px;
        font-size: 16px;
      }
      ol {
        padding-left: 20px;
      }
      li {
        margin-bottom: 4px;
      }
      a {
        color: #8fb8ff;
      }
      .token input {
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
      .remember {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 8px;
      }
      .note {
        font-size: 12px;
        opacity: 0.75;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
    `,
  ],
})
export class PatHelpComponent {
  /** What the user typed for the organisation, for the direct link to their tokens page. */
  readonly organization = input('');
  /** The form's token: the dialog's field edits the same value. */
  readonly pat = model.required<string>();
  /** The form's "Remember the token in this browser" choice: the dialog's tickbox edits the same value. */
  readonly remember = model(false);
  /** The user is done: "Use this token" (or Enter in the dialog's field) with a token entered. */
  readonly tokenConfirmed = output<void>();

  readonly guideUrl = PAT_GUIDE_URL;
  readonly tokensUrl = computed(() => personalAccessTokensUrl(this.organization()));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  checkedValue(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  useToken(): void {
    if (!this.pat().trim()) {
      return;
    }
    this.close();
    this.tokenConfirmed.emit();
  }
}

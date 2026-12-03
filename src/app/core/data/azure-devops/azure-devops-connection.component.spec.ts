import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AzureDevOpsConnectionComponent } from './azure-devops-connection.component';

const PAT_KEY = 'adoVisualiser.pat';
const SETTINGS_KEY = 'adoVisualiser.connection';
const STORED: [Storage, string][] = [
  [sessionStorage, PAT_KEY],
  [localStorage, PAT_KEY],
  [localStorage, SETTINGS_KEY],
];

describe('AzureDevOpsConnectionComponent: remembering the PAT', () => {
  let fixture: ComponentFixture<AzureDevOpsConnectionComponent>;
  let el: HTMLElement;
  let saved: (string | null)[];

  const formBox = () => el.querySelector<HTMLInputElement>('form > label.remember input')!;
  const dialogBox = () => el.querySelector<HTMLInputElement>('dialog .remember input')!;
  const patField = () => el.querySelector<HTMLInputElement>('input[name="pat"]')!;
  const note = () => el.querySelector('form > .note')!.textContent!;
  const stored = () => ({
    session: sessionStorage.getItem(PAT_KEY),
    local: localStorage.getItem(PAT_KEY),
  });

  async function render(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [AzureDevOpsConnectionComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    fixture = TestBed.createComponent(AzureDevOpsConnectionComponent);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  }

  function click(input: HTMLInputElement): void {
    input.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    saved = STORED.map(([storage, key]) => storage.getItem(key));
    // No saved organisation, so nothing connects on start.
    STORED.forEach(([storage, key]) => storage.removeItem(key));
  });

  afterEach(() => {
    el.remove();
    STORED.forEach(([storage, key], i) =>
      saved[i] === null ? storage.removeItem(key) : storage.setItem(key, saved[i]!),
    );
  });

  it('is off by default, and the form and dialog tickboxes stay in step', async () => {
    sessionStorage.setItem(PAT_KEY, 'secret');
    await render();
    expect(patField().value).toBe('secret');
    expect(formBox().checked).toBeFalse();
    expect(dialogBox().checked).toBeFalse();
    expect(note()).toContain('session storage');

    click(formBox());
    expect(dialogBox().checked).toBeTrue();
    expect(note()).toContain('local storage');
    expect(stored()).toEqual({ session: 'secret', local: 'secret' });

    click(dialogBox());
    expect(formBox().checked).toBeFalse();
    expect(stored()).toEqual({ session: 'secret', local: null });
  });

  it('starts ticked with a remembered PAT, and Forget PAT clears it everywhere', async () => {
    localStorage.setItem(PAT_KEY, 'remembered');
    await render();
    expect(patField().value).toBe('remembered');
    expect(formBox().checked).toBeTrue();

    const forget = [...el.querySelectorAll<HTMLButtonElement>('form button')].find((b) =>
      b.textContent!.includes('Forget PAT'),
    )!;
    forget.click();
    fixture.detectChanges();
    expect(stored()).toEqual({ session: null, local: null });
    expect(patField().value).toBe('');
    expect(formBox().checked).toBeFalse();
  });
});

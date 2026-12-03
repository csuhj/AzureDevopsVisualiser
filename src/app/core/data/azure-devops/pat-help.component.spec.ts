import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PatHelpComponent } from './pat-help.component';

describe('PatHelpComponent', () => {
  let fixture: ComponentFixture<PatHelpComponent>;
  let el: HTMLElement;

  const dialog = () => el.querySelector('dialog')!;
  const tokenInput = () => el.querySelector<HTMLInputElement>('dialog input')!;
  const useButton = () =>
    [...el.querySelectorAll<HTMLButtonElement>('dialog button')].find((b) =>
      b.textContent!.includes('Use this token'),
    )!;

  function render(organization: string, pat = ''): void {
    fixture.componentRef.setInput('organization', organization);
    fixture.componentRef.setInput('pat', pat);
    fixture.detectChanges();
  }

  function open(): void {
    el.querySelector<HTMLButtonElement>('.help-link')!.click();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatHelpComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    fixture = TestBed.createComponent(PatHelpComponent);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
  });

  afterEach(() => el.remove());

  it('opens a dialog linking to the tokens page for the organisation', () => {
    render('my-org');
    expect(dialog().open).toBeFalse();
    open();
    expect(dialog().open).toBeTrue();
    const link = [...el.querySelectorAll<HTMLAnchorElement>('dialog a')].find((a) =>
      a.textContent!.includes('Personal access tokens page'),
    );
    expect(link?.href).toBe('https://dev.azure.com/my-org/_usersSettings/tokens');
    expect(link?.target).toBe('_blank');
    expect(dialog().textContent).toContain('Custom defined');
  });

  it('explains where to find the page when there is no organisation yet', () => {
    render('');
    open();
    expect(dialog().textContent).toContain('Enter your organisation in the form for a direct link');
  });

  it("edits the form's token and confirms it", () => {
    let confirmed = 0;
    fixture.componentInstance.tokenConfirmed.subscribe(() => confirmed++);
    render('my-org');
    open();
    expect(useButton().disabled).toBeTrue();

    tokenInput().value = ' secret ';
    tokenInput().dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.pat()).toBe(' secret ');
    expect(useButton().disabled).toBeFalse();

    useButton().click();
    expect(confirmed).toBe(1);
    expect(dialog().open).toBeFalse();
  });

  it("edits the form's remember choice, off by default, and says where the token is kept", () => {
    const changes: boolean[] = [];
    fixture.componentInstance.remember.subscribe((value) => changes.push(value));
    render('my-org');
    open();
    const box = el.querySelector<HTMLInputElement>('.remember input')!;
    expect(box.checked).toBeFalse();
    expect(el.querySelector('.note')!.textContent).toContain('session storage');

    box.click();
    fixture.detectChanges();
    expect(changes).toEqual([true]);
    expect(fixture.componentInstance.remember()).toBeTrue();
    expect(el.querySelector('.note')!.textContent).toContain('local storage');

    fixture.componentRef.setInput('remember', false);
    fixture.detectChanges();
    expect(box.checked).toBeFalse();
  });

  it('confirms on Enter in the token field', () => {
    let confirmed = 0;
    fixture.componentInstance.tokenConfirmed.subscribe(() => confirmed++);
    render('my-org', 'secret');
    open();
    tokenInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(confirmed).toBe(1);
    expect(dialog().open).toBeFalse();
  });
});

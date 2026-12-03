import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FilterOption, MultiSelectFilterComponent } from './multi-select-filter.component';

const OPTIONS: FilterOption[] = [
  { value: 'Alice Smith', label: 'Alice Smith' },
  { value: 'Bob Jones', label: 'Bob Jones' },
  { value: 'Unclassified', label: 'Unassigned' },
];

describe('MultiSelectFilterComponent', () => {
  let fixture: ComponentFixture<MultiSelectFilterComponent>;
  let el: HTMLElement;

  function render(selected: ReadonlySet<string> | null): void {
    fixture.componentRef.setInput('label', 'Assignee');
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('hint', 'At the current time.');
    fixture.detectChanges();
  }
  const trigger = () => el.querySelector<HTMLButtonElement>('.trigger')!;
  const popup = () => el.querySelector('.popup');
  const openPopup = () => {
    trigger().click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MultiSelectFilterComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    fixture = TestBed.createComponent(MultiSelectFilterComponent);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
  });

  afterEach(() => el.remove());

  it('summarises the selection on the button', () => {
    render(null);
    expect(el.querySelector('.name')!.textContent).toBe('Assignee:');
    expect(el.querySelector('.summary')!.textContent).toBe('All');
    expect(trigger().classList).not.toContain('active');
    render(new Set(['Unclassified']));
    expect(el.querySelector('.summary')!.textContent).toBe('Unassigned');
    expect(trigger().classList).toContain('active');
    render(new Set(['Bob Jones', 'Alice Smith']));
    expect(el.querySelector('.summary')!.textContent).toBe('Alice Smith +1');
    render(new Set(['Someone gone']));
    expect(el.querySelector('.summary')!.textContent).toBe('1 selected');
  });

  it('opens a list of checkboxes, ticked to match the selection', () => {
    render(new Set(['Bob Jones']));
    expect(popup()).toBeNull();
    openPopup();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    const boxes = [...el.querySelectorAll<HTMLInputElement>('.option input')];
    expect(boxes.map((b) => [b.parentElement!.textContent!.trim(), b.checked])).toEqual([
      ['Alice Smith', false],
      ['Bob Jones', true],
      ['Unassigned', false],
    ]);
    expect(el.querySelector('.hint')!.textContent).toBe('At the current time.');
  });

  it('reports toggles and "show all"', () => {
    const toggled: string[] = [];
    let cleared = 0;
    fixture.componentInstance.toggled.subscribe((value) => toggled.push(value));
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    render(new Set(['Bob Jones']));
    openPopup();
    el.querySelectorAll<HTMLInputElement>('.option input')[2].click();
    el.querySelector<HTMLButtonElement>('.show-all')!.click();
    expect(toggled).toEqual(['Unclassified']);
    expect(cleared).toBe(1);
  });

  it('disables "show all" when nothing is filtered', () => {
    render(null);
    openPopup();
    expect(el.querySelector<HTMLButtonElement>('.show-all')!.disabled).toBeTrue();
  });

  it('stays open for clicks inside and closes for clicks elsewhere', () => {
    render(null);
    openPopup();
    el.querySelector<HTMLElement>('.option')!.click();
    fixture.detectChanges();
    expect(popup()).not.toBeNull();
    document.body.click();
    fixture.detectChanges();
    expect(popup()).toBeNull();
  });

  it('closes on Escape and puts focus back on the button', () => {
    render(null);
    openPopup();
    el.querySelector<HTMLInputElement>('.option input')!.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });
});

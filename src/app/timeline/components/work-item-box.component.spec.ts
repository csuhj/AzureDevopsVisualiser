import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkItemBoxComponent } from './work-item-box.component';

const WORK_ITEM_URL = 'https://dev.azure.com/my-org/Proj/_workitems/edit/42';

describe('WorkItemBoxComponent links', () => {
  let fixture: ComponentFixture<WorkItemBoxComponent>;

  function render(inputs: { compact?: boolean; url?: string | null }): HTMLElement {
    fixture.componentRef.setInput('x', 0);
    fixture.componentRef.setInput('y', 0);
    fixture.componentRef.setInput('workItemId', 42);
    fixture.componentRef.setInput('title', 'Add login');
    fixture.componentRef.setInput('compact', inputs.compact ?? false);
    fixture.componentRef.setInput('url', inputs.url ?? null);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkItemBoxComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkItemBoxComponent);
  });

  it('links the title to the work item in a new tab', () => {
    const link = render({ url: WORK_ITEM_URL }).querySelector<HTMLAnchorElement>('.title a');
    expect(link?.href).toBe(WORK_ITEM_URL);
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toBe('noopener noreferrer');
    expect(link?.textContent?.trim()).toBe('Add login');
  });

  it('shows a plain title when there is no link', () => {
    const el = render({});
    expect(el.querySelector('.title a')).toBeNull();
    expect(el.querySelector('.title')?.textContent?.trim()).toBe('Add login');
  });

  it('opens the work item on double-click in compact mode', () => {
    const open = spyOn(window, 'open');
    render({ compact: true, url: WORK_ITEM_URL }).dispatchEvent(new MouseEvent('dblclick'));
    expect(open).toHaveBeenCalledOnceWith(WORK_ITEM_URL, '_blank', 'noopener,noreferrer');
  });

  it('ignores double-clicks on normal cards and on boxes with no link', () => {
    const open = spyOn(window, 'open');
    render({ url: WORK_ITEM_URL }).dispatchEvent(new MouseEvent('dblclick'));
    render({ compact: true, url: null }).dispatchEvent(new MouseEvent('dblclick'));
    expect(open).not.toHaveBeenCalled();
  });
});

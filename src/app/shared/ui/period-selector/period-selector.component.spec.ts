import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PeriodStore } from '../../../core/periods/period.store';
import { PeriodSelection } from '../../models';
import { PeriodSelectorComponent } from './period-selector.component';

describe('PeriodSelectorComponent', () => {
  let fixture: ComponentFixture<PeriodSelectorComponent>;
  let component: PeriodSelectorComponent;
  let periodStore: PeriodStore;
  const emitted: PeriodSelection[] = [];

  const selection = (overrides: Partial<PeriodSelection> = {}): PeriodSelection => ({
    periodType: 'CALENDAR_MONTH',
    year: 2026,
    month: 12,
    cycleStartDay: 15,
    ...overrides
  });

  function setup(initial: PeriodSelection, options: { nullable?: boolean; cycles?: boolean } = {}): void {
    emitted.length = 0;
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
    TestBed.configureTestingModule({ imports: [PeriodSelectorComponent] });
    periodStore = TestBed.inject(PeriodStore);

    if (options.cycles) {
      periodStore['setState']({
        accountId: 1,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
    }

    fixture = TestBed.createComponent(PeriodSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selection', initial);
    fixture.componentRef.setInput('nullable', options.nullable ?? false);
    component.selection.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
  }

  afterEach(() => {
    jasmine.clock().uninstall();
    TestBed.resetTestingModule();
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const select = (suffix: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(`select[id$="-${suffix}"]`);

  it('shows only the calendar label in calendar mode and hides the cycle option when the account has no cycles', () => {
    setup(selection());

    expect(text()).toContain('Diciembre 2026');
    expect(text()).not.toContain('15 nov');
    const options = Array.from(select('mode')?.options ?? []).map((option) => option.textContent?.trim());
    expect(options).toEqual(['Calendario', 'Retrospectivo']);
  });

  it('offers the financial cycle mode when the account uses cycles', () => {
    setup(selection(), { cycles: true });

    const options = Array.from(select('mode')?.options ?? []).map((option) => option.textContent?.trim());
    expect(options).toEqual(['Calendario', 'Ciclo financiero', 'Retrospectivo']);
  });

  it('renders the label with the range for a retrospective cycle: «Diciembre 2026 (15 nov – 14 dic)»', () => {
    setup(selection({ periodType: 'RETROSPECTIVE_CYCLE' }));

    expect(text()).toContain('Diciembre 2026 (15 nov – 14 dic)');
    expect(text()).toContain('solo lectura');
  });

  it('warns about a transition cycle', () => {
    setup(selection({ periodType: 'FINANCIAL_CYCLE' }), { cycles: true });

    expect(text()).toContain('Diciembre 2026 (1 dic – 14 dic)');
    expect(text()).toContain('Ciclo de transición: dura 14 días');
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('navigates to the previous and next label, crossing the year', () => {
    setup(selection({ year: 2027, month: 1 }));
    const [previous, next] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.ps-step'));

    previous.click();
    expect(emitted.at(-1)).toEqual(jasmine.objectContaining({ year: 2026, month: 12 }));

    fixture.componentRef.setInput('selection', selection({ year: 2026, month: 12 }));
    fixture.detectChanges();
    next.click();
    expect(emitted.at(-1)).toEqual(jasmine.objectContaining({ year: 2027, month: 1 }));
  });

  it('exposes accessible names for navigation and a polite live region for the label', () => {
    setup(selection());
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[aria-label="Período anterior"]')).not.toBeNull();
    expect(root.querySelector('[aria-label="Período siguiente"]')).not.toBeNull();
    expect(root.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(root.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Selector de período');
  });

  it('changes mode and validates the retrospective start day (1..28)', () => {
    setup(selection());
    const mode = select('mode') as HTMLSelectElement;

    mode.value = 'RETROSPECTIVE_CYCLE';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(emitted.at(-1)?.periodType).toBe('RETROSPECTIVE_CYCLE');

    const day = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="number"]') as HTMLInputElement;
    day.value = '20';
    day.dispatchEvent(new Event('change'));
    expect(emitted.at(-1)?.cycleStartDay).toBe(20);

    const count = emitted.length;
    day.value = '31';
    day.dispatchEvent(new Event('change'));
    expect(emitted.length).toBe(count);
  });

  it('supports «Todos» in nullable mode and disables navigation without a month', () => {
    setup(selection({ year: 2026, month: null }), { nullable: true });

    expect(text()).toContain('Todos los meses del año');
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.ps-step'));
    expect(buttons.every((button) => button.disabled)).toBeTrue();
  });

  it('fills the current period when not nullable and the year is cleared', () => {
    setup(selection({ year: 2026, month: 5 }));
    const year = select('year') as HTMLSelectElement;
    year.value = '2027';
    year.dispatchEvent(new Event('change'));

    expect(emitted.at(-1)).toEqual(jasmine.objectContaining({ year: 2027, month: 5 }));
  });
});

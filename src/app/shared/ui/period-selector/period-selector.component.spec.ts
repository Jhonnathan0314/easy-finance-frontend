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
    // un solo modo posible: no hay nada que elegir, así que no se pinta el selector de tipo
    expect(select('mode')).toBeNull();
  });

  it('offers the financial cycle mode when the account uses cycles', () => {
    setup(selection(), { cycles: true });

    const options = Array.from(select('mode')?.options ?? []).map((option) => option.textContent?.trim());
    expect(options).toEqual(['Calendario', 'Ciclo financiero']);
  });

  it('does not offer the retired «Retrospectivo» mode nor a day input (one uniform start day per account)', () => {
    setup(selection(), { cycles: true });

    expect(text()).not.toContain('Retrospectivo');
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="number"]')).toBeNull();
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

  it('normalizes a legacy RETROSPECTIVE_CYCLE selection to the account cycle and keeps year and month', () => {
    setup(selection({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 11 }), { cycles: true });

    expect(emitted.at(-1)).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE', year: 2026, month: 11 }));
    expect(select('mode')?.value).toBe('FINANCIAL_CYCLE');
  });

  it('never offers RETROSPECTIVE_CYCLE, even when a consumer lists it in allowedModes', () => {
    setup(selection(), { cycles: true });
    fixture.componentRef.setInput('allowedModes', ['CALENDAR_MONTH', 'FINANCIAL_CYCLE', 'RETROSPECTIVE_CYCLE']);
    fixture.detectChanges();

    const options = Array.from(select('mode')?.querySelectorAll('option') ?? []).map((o) => o.value);
    expect(options).toEqual(['CALENDAR_MONTH', 'FINANCIAL_CYCLE']);
    expect(text()).not.toContain('Retrospectivo');
  });

  it('a legacy RETROSPECTIVE_CYCLE selection with its own day neither shows nor emits that day: the period is the account cycle', () => {
    setup(selection({ periodType: 'RETROSPECTIVE_CYCLE', year: 2027, month: 1, cycleStartDay: 20 }), { cycles: true });

    expect(emitted.at(-1)).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE', cycleStartDay: 1 }));
    // ciclo de la cuenta (día 15): «15 dic – 14 ene», no el 20 que traía la preferencia heredada
    expect(text()).toContain('15 dic');
    expect(text()).not.toContain('20 dic');
  });

  it('changes the mode between calendar and cycle', () => {
    setup(selection(), { cycles: true });
    const mode = select('mode') as HTMLSelectElement;

    mode.value = 'FINANCIAL_CYCLE';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(emitted.at(-1)?.periodType).toBe('FINANCIAL_CYCLE');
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

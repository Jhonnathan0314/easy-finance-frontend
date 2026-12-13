import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CardPeriodsComponent } from './card-periods.component';
import { period, periods } from './cards.fixtures';

describe('CardPeriodsComponent (EF-11 períodos)', () => {
  let fixture: ComponentFixture<CardPeriodsComponent>;
  const q = (id: string, scope: ParentNode = fixture.nativeElement) => scope.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(view = periods()) {
    TestBed.configureTestingModule({ imports: [CardPeriodsComponent] });
    fixture = TestBed.createComponent(CardPeriodsComponent);
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
  }

  it('separates the four magnitudes and labels each with its basis', () => {
    setup();
    const p1 = q('period-1') as HTMLElement;
    expect(q('period-total-due', p1)?.textContent).toContain('1.000.000');
    expect(q('period-payments-applied', p1)?.textContent).toContain('250.000');
    expect(q('period-pending', p1)?.textContent).toContain('750.000');
    expect(q('period-minimum', p1)?.textContent).toContain('No declarado');
    expect(q('period-fifo', p1)?.textContent).toContain('Aplicación estimada, no confirmada por el banco');
    const bases = Array.from(p1.querySelectorAll('[data-testid="basis-badge"]')).map((b) => (b as HTMLElement).dataset['basis']);
    expect(bases).toEqual(jasmine.arrayContaining(['ESTIMATED', 'DECLARED']));
  });

  it('shows NOT_ESTIMABLE dates as «No estimable» and omitted amounts as «No calculable»', () => {
    setup();
    const p2 = q('period-2') as HTMLElement;
    expect(q('period-cut', p2)?.textContent).toContain('No estimable');
    expect(q('period-due', p2)?.textContent).toContain('No estimable');
    expect(q('period-pending', p2)?.textContent).toContain('No calculable');
    expect((p2.querySelector('[data-basis="NOT_ESTIMABLE"]') as HTMLElement | null)?.textContent).toContain('No estimable');
  });

  it('shows a declared minimum and the declared statement apart from the calculated figures', () => {
    setup(periods({ periods: [period({ minimumKnown: true, minimumPayment: 150_000, declared: { statementId: 9, statementTotal: 1_100_000, paymentTotal: 1_050_000, minimumPayment: 150_000, minimumKnown: true } })] }));
    expect(q('period-minimum')?.textContent).toContain('150.000');
    expect(q('period-declared')?.textContent).toContain('Extracto declarado #9');
    expect(q('period-declared')?.textContent).toContain('se concilia');
  });

  it('renders each overdueKind with text that never claims bank default or computes interest', () => {
    for (const kind of ['BELOW_MINIMUM', 'ABOVE_MINIMUM_BELOW_TOTAL', 'MINIMUM_UNKNOWN'] as const) {
      TestBed.resetTestingModule();
      setup(periods({ periods: [period({ status: 'OVERDUE', overdueKind: kind })] }));
      expect(q('period-overdue-kind')).not.toBeNull();
      const text = q('period-overdue-text')?.textContent ?? '';
      expect(text).withContext(kind).toBeTruthy();
      expect(text.toLowerCase()).not.toContain('mora bancaria');
      expect(q('period-status')?.textContent).toContain('vencida');
    }
  });

  it('shows the opening carry, the flags in Spanish and the empty state', () => {
    setup(periods({ periods: [period({ flags: ['TRANSITION_BILLING_PERIOD', 'CUT_DATE_DIFFERS_FROM_RULE'] })] }));
    expect(q('opening-carry')?.textContent).toContain('300.000');
    expect(q('period-flags')?.textContent).toContain('Período de transición');
    TestBed.resetTestingModule();
    setup(periods({ periods: [], openingCarry: undefined }));
    expect(q('periods-empty')).not.toBeNull();
  });

  it('shows partial coverage with limitations (reuses the EF-08 component)', () => {
    setup(periods({ completeness: 'PARTIAL', limitations: [{ code: 'CARD_TERMS_MISSING' }] }));
    expect(q('warning-coverage-partial')).not.toBeNull();
    expect(q('limitation-CARD_TERMS_MISSING')?.textContent).toContain('No hay condiciones declaradas');
  });
});

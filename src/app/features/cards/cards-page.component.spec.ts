import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';

import { CardsStore } from '../../core/cards/cards.store';
import { CardsPageComponent } from './cards-page.component';
import { cardsProviders, httpError, overview, summary } from './cards.fixtures';

describe('CardsPageComponent (EF-11 vista general)', () => {
  let fixture: ComponentFixture<CardsPageComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(options: Parameters<typeof cardsProviders>[0] = {}, view = overview()) {
    const ctx = cardsProviders(options);
    ctx.api.overview.and.returnValue(of(view));
    TestBed.configureTestingModule({ imports: [CardsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(CardsPageComponent);
    fixture.detectChanges();
    return ctx;
  }

  it('shows per card the declared limit, estimated used, available, next cut and due with their basis', () => {
    setup();
    expect(q('card-13')).not.toBeNull();
    expect(q('card-limit')?.textContent).toContain('10.000.000');
    expect(q('card-used')?.textContent).toContain('3.200.000');
    expect(q('card-available')?.textContent).toContain('6.800.000');
    expect(q('card-next-cut')?.textContent).toContain('2026-12-15');
    expect(q('card-next-due')?.textContent).toContain('2027-01-04');
    const bases = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="card-13"] [data-testid="basis-badge"]')).map((b) => (b as HTMLElement).dataset['basis']);
    expect(bases).toContain('DECLARED');
    expect(bases).toContain('ESTIMATED');
  });

  it('muestra la imagen de la tarjeta solo cuando el nombre es conocido', () => {
    expect(q('card-art-13')).toBeNull();
  });

  it('shows the legend with the FIFO label and the card liability basis', () => {
    setup();
    expect(q('legend-basis')?.textContent).toContain('Calculado');
    expect(q('legend-fifo')?.textContent).toContain('Aplicación estimada, no confirmada por el banco');
    expect(q('legend-liability-basis')?.textContent).toContain('todos los cargos de tarjeta');
  });

  it('marks inactive cards with balance and NOT_ESTIMABLE dates as «No estimable» (never invents a date)', () => {
    setup();
    const inactive = q('card-17') as HTMLElement;
    expect(inactive.querySelector('[data-testid="card-inactive"]')).not.toBeNull();
    expect(inactive.querySelector('[data-testid="inactive-note"]')?.textContent).toContain('deuda residual');
    expect(inactive.querySelector('[data-testid="card-next-cut"]')?.textContent).toContain('No estimable');
    expect(inactive.querySelector('[data-testid="card-limit"]')?.textContent).toContain('No declarado');
    expect(inactive.querySelector('[data-testid="informative-INACTIVE_CARD_WITH_BALANCE"]')?.textContent).toContain('deuda residual');
  });

  it('shows the minimum as «No declarado» (never 0) and the overdue kind without claiming bank default', () => {
    setup(
      {},
      overview({
        cards: [
          summary({
            periodStatus: 'OVERDUE',
            overdueKind: 'MINIMUM_UNKNOWN',
            nextObligation: { financialAccountId: 13, inactive: false, periodIndex: 1, status: 'OVERDUE', overdueKind: 'MINIMUM_UNKNOWN', totalDue: 1_000_000, totalDueBasis: 'ESTIMATED', minimumKnown: false, pending: 750_000, paymentApplication: 'ESTIMATED_FIFO' }
          })
        ]
      })
    );
    expect(q('card-minimum')?.textContent).toContain('No declarado');
    expect(q('card-minimum')?.textContent).not.toContain('0,00');
    expect(q('card-overdue-kind')?.textContent).toContain('Mínimo no declarado');
    expect(q('card-overdue-text')?.textContent).not.toContain('mora bancaria');
    expect(q('card-status')?.textContent).toContain('vencida');
  });

  it('shows an explanatory empty state without inventing figures when no card is configured', () => {
    setup({}, overview({ cards: [], totalLiability: undefined, totalUsed: undefined }));
    expect(q('cards-empty')?.textContent).toContain('Tarjeta de crédito');
    expect(q('cards-empty')?.textContent).toContain('no se inventan');
    expect(q('cards-totals')).toBeNull();
    expect(q('cards-go-liquidity')).not.toBeNull();
  });

  it('shows a Spanish error and the archived note', () => {
    const ctx = cardsProviders({ archived: true });
    ctx.api.overview.and.returnValue(throwError(() => httpError(403, 'FORBIDDEN')));
    TestBed.configureTestingModule({ imports: [CardsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(CardsPageComponent);
    fixture.detectChanges();
    expect(q('cards-error')?.textContent).toContain('No tienes permiso');
    expect(q('cards-archived')).not.toBeNull();
    expect(TestBed.inject(CardsStore).archived()).toBeTrue();
  });

  it('shows the loading state before the overview arrives', () => {
    const ctx = cardsProviders();
    ctx.api.overview.and.returnValue(NEVER);
    TestBed.configureTestingModule({ imports: [CardsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(CardsPageComponent);
    fixture.detectChanges();
    expect(q('cards-loading')?.textContent).toContain('Cargando');
    expect(q('cards-error')).toBeNull();
  });
});

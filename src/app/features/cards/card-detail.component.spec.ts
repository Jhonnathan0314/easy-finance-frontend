import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CardSummaryView } from '../../core/cards/cards.models';
import { DialogService } from '../../shared/dialog/dialog.service';
import { CardDetailComponent } from './card-detail.component';
import { cardsProviders, httpError, MEMBER_PARTICIPANT, summary } from './cards.fixtures';

describe('CardDetailComponent (EF-11 detalle)', () => {
  let fixture: ComponentFixture<CardDetailComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(s: CardSummaryView = summary(), options: Parameters<typeof cardsProviders>[0] = {}) {
    const ctx = cardsProviders(options);
    ctx.api.summary.and.returnValue(of(s));
    TestBed.configureTestingModule({
      imports: [CardDetailComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '13' } } } }, ...ctx.providers]
    });
    fixture = TestBed.createComponent(CardDetailComponent);
    fixture.detectChanges();
    return ctx;
  }

  const obligation = {
    financialAccountId: 13,
    inactive: false,
    periodIndex: 1,
    status: 'BILLED',
    totalDue: 1_000_000,
    totalDueBasis: 'ESTIMATED' as const,
    minimumKnown: false,
    pending: 750_000,
    paymentsApplied: 250_000,
    paymentApplication: 'ESTIMATED_FIFO'
  };

  it('loads the summary and the billing periods of the card route', () => {
    const { api } = setup();
    expect(api.summary).toHaveBeenCalledWith(1, 13);
    expect(api.billingPeriods).toHaveBeenCalledWith(1, 13);
    expect(q('card-detail')?.textContent).toContain('Visa');
    expect(q('card-periods')).not.toBeNull();
  });

  it('shows the four magnitudes as distinct blocks, each with its basis; the minimum is «No declarado» when unknown', () => {
    setup(summary({ nextObligation: obligation }));
    for (const id of ['mag-total-balance', 'mag-minimum', 'mag-total-due', 'mag-pending']) {
      expect(q(id)).withContext(id).not.toBeNull();
      expect(q(id)?.querySelector('[data-testid="basis-badge"]')).withContext(id).not.toBeNull();
    }
    expect(q('mag-total-balance')?.textContent).toContain('3.200.000');
    expect(q('detail-minimum')?.textContent).toContain('No declarado');
    expect(q('mag-minimum')?.textContent).not.toContain('0,00');
    expect(q('mag-total-due')?.textContent).toContain('1.000.000');
    expect(q('mag-pending')?.textContent).toContain('750.000');
  });

  it('explains the four magnitudes in a help dialog instead of a long paragraph', () => {
    setup(summary({ nextObligation: obligation }));
    const informed = spyOn(TestBed.inject(DialogService), 'inform').and.resolveTo();

    expect(q('magnitudes')?.textContent).not.toContain('No son lo mismo');
    q('magnitudes')!.querySelector<HTMLButtonElement>('[data-testid="help-button"]')!.click();
    const message = informed.calls.mostRecent().args[0].message;
    for (const term of ['Saldo total', 'Pago mínimo', 'Pago total facturado', 'Saldo pendiente']) expect(message).toContain(term);
  });

  it('shows a declared minimum when the bank declared it', () => {
    setup(summary({ nextObligation: { ...obligation, minimumKnown: true, minimumPayment: 150_000, minimumBasis: 'DECLARED' } }));
    expect(q('detail-minimum')?.textContent).toContain('150.000');
  });

  it('separates billed vs unbilled, next cut/due with basis and the card liability basis', () => {
    setup();
    expect(q('detail-billed')?.textContent).toContain('1.000.000');
    expect(q('detail-unbilled')?.textContent).toContain('400.000');
    expect(q('detail-next-cut')?.textContent).toContain('2026-12-15');
    expect(q('legend-liability-basis')?.textContent).toContain('todos los cargos de tarjeta');
    expect(q('legend-fifo')?.textContent).toContain('no confirmada por el banco');
  });

  it('shows the limit components with installments, and the declared usage apart from the estimate', () => {
    setup();
    expect(q('detail-limit')?.textContent).toContain('10.000.000');
    expect(q('detail-used')?.textContent).toContain('3.200.000');
    expect(q('used-components')?.textContent).toContain('2.300.000');
    expect(q('used-components')?.textContent).toContain('900.000');
    expect(q('used-components')?.textContent).toContain('4, 5');
    expect(q('declared-usage')?.textContent).toContain('extracto #9');
    expect(q('declared-usage')?.textContent).toContain('no se mezcla');
  });

  it('shows over limit, overdue kind text without bank default and unknown limit', () => {
    setup(summary({ available: { amount: -100_000, basis: 'ESTIMATED', overLimit: true }, periodStatus: 'OVERDUE', overdueKind: 'ABOVE_MINIMUM_BELOW_TOTAL', limit: undefined }));
    expect(q('detail-over-limit')).not.toBeNull();
    expect(q('detail-overdue-kind')?.textContent).toContain('Mínimo cubierto');
    expect(q('detail-overdue-text')?.textContent).toContain('No es mora');
    expect(q('detail-limit')?.textContent).toContain('No declarado');
  });

  it('links the statement payment to the liquidity transfers (no payment is created from Cards)', () => {
    setup();
    expect((q('payment-transfers-link') as HTMLAnchorElement).getAttribute('href')).toBe('/app/accounts/1/liquidity/transfers');
    expect(q('payment-link')?.textContent).toContain('Desde Tarjetas de crédito no se crean pagos');
  });

  it('ADMIN can write everything: forms are present', () => {
    setup();
    expect(q('terms-form')).not.toBeNull();
    expect(q('opening-comp-form')).not.toBeNull();
    expect(q('statement-declare')).not.toBeNull();
    expect(q('movement-form')).not.toBeNull();
  });

  it('MEMBER on a card he does not own: read only, forms hidden with explanation', () => {
    setup(summary({ ownerParticipantId: 7 }), { role: 'ACCOUNT_MEMBER' });
    expect(q('detail-readonly')).not.toBeNull();
    expect(q('terms-form')).toBeNull();
    expect(q('statement-declare')).toBeNull();
    expect(q('movement-form')).toBeNull();
    expect(q('opening-comp-form')).toBeNull();
  });

  it('MEMBER on his own card can write', () => {
    setup(summary({ ownerParticipantId: MEMBER_PARTICIPANT }), { role: 'ACCOUNT_MEMBER' });
    expect(q('detail-readonly')).toBeNull();
    expect(q('terms-form')).not.toBeNull();
    expect(q('movement-form')).not.toBeNull();
  });

  it('archived account: read only even for ADMIN', () => {
    setup(summary(), { archived: true });
    expect(q('detail-archived')).not.toBeNull();
    expect(q('terms-form')).toBeNull();
    expect(q('movement-form')).toBeNull();
  });

  it('marks inactive cards with balance', () => {
    setup(summary({ inactive: true, status: 'INACTIVE' }));
    expect(q('detail-inactive')).not.toBeNull();
    expect(q('detail-inactive-note')?.textContent).toContain('deuda residual');
  });

  it('maps a load error to Spanish', () => {
    const ctx = cardsProviders();
    ctx.api.summary.and.returnValue(throwError(() => httpError(422, 'CARD_ACCOUNT_INVALID')));
    TestBed.configureTestingModule({
      imports: [CardDetailComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '11' } } } }, ...ctx.providers]
    });
    fixture = TestBed.createComponent(CardDetailComponent);
    fixture.detectChanges();
    expect(q('detail-error')?.textContent).toContain('no es una tarjeta de crédito');
  });

  it('reloads the summary after a change from a child section', () => {
    const { api } = setup();
    const before = api.summary.calls.count();
    fixture.componentInstance.onMovementsChanged();
    expect(api.summary.calls.count()).toBe(before + 1);
    expect(fixture.componentInstance.refreshKey()).toBe(1);
  });
});

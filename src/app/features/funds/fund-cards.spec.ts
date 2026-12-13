import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundView } from '../../core/funds/funds.models';
import { card, allAccounts } from '../liquidity/liquidity.fixtures';
import { FundAvailabilityComponent } from './fund-availability.component';
import { FundDetailComponent } from './fund-detail.component';
import { FundFormComponent, cardChange } from './fund-form.component';
import { FundMovementFormComponent } from './fund-movement-form.component';
import { availability, fund, fundsProviders, httpError, movement } from './funds.fixtures';

/** EF-11: ampliaciones aditivas de Fondos/Disponibilidad (obligaciones de tarjeta, reserva de pago, retiro con pago de tarjeta). */
describe('Funds EF-11 additions', () => {
  const q = (fixture: ComponentFixture<unknown>, id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  describe('availability with card obligations', () => {
    function setup(view = availability()) {
      const ctx = fundsProviders();
      ctx.api.availability.and.returnValue(of(view));
      TestBed.configureTestingModule({ imports: [FundAvailabilityComponent], providers: [provideRouter([]), ...ctx.providers] });
      const fixture = TestBed.createComponent(FundAvailabilityComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('shows obligations and freeAfterCardDue as informative, never subtracted from reserved or free', () => {
      const f = setup(
        availability({
          cardObligations: { dueTotal: 1_200_000, minimum: 150_000, basis: 'ESTIMATED', dueDate: { date: '2027-01-04', basis: 'ESTIMATED' }, cards: [{ cardFinancialAccountId: 13, dueTotal: 1_200_000, minimumKnown: true, overdueKind: 'BELOW_MINIMUM' }] },
          freeAfterCardDue: 2_300_000
        })
      );
      expect(q(f, 'card-due-total')?.textContent).toContain('1.200.000');
      expect(q(f, 'card-minimum')?.textContent).toContain('150.000');
      expect(q(f, 'card-due-date')?.textContent).toContain('2027-01-04');
      expect(q(f, 'free-after-card-due')?.textContent).toContain('2.300.000');
      expect(q(f, 'card-obligations-note')?.textContent).toContain('no se restan');
      expect(q(f, 'card-obligations')?.querySelector('[data-basis="ESTIMATED"]')).not.toBeNull();
      expect(q(f, 'card-line-13')?.textContent).toContain('Visa');
      expect(q(f, 'card-line-13')?.textContent).toContain('Por debajo del mínimo declarado');
      // las cifras existentes no cambian
      expect(q(f, 'figure-reserved')?.textContent).toContain('1.500.000');
      expect(q(f, 'figure-free')?.textContent).toContain('3.500.000');
    });

    it('shows «No declarado» when not every card declares a minimum, «No estimable» without dates and «No calculable» when freeAfterCardDue is null', () => {
      const f = setup(availability({ cardObligations: { dueTotal: 800_000, basis: 'ESTIMATED', dueDate: { basis: 'NOT_ESTIMABLE' } } }));
      expect(q(f, 'card-minimum')?.textContent).toContain('No declarado');
      expect(q(f, 'card-due-date')?.textContent).toContain('No estimable');
      expect(q(f, 'free-after-card-due')?.textContent).toContain('No calculable');
    });

    it('keeps NOT_AVAILABLE behaviour and shows no card block when the backend omits cardObligations', () => {
      const f = setup(availability({ availability: 'NOT_AVAILABLE', total: undefined, free: undefined, availableToSpend: undefined, byAccount: [] }));
      expect(q(f, 'not-available')).not.toBeNull();
      expect(q(f, 'card-obligations')).toBeNull();
    });
  });

  describe('fund detail with card payment reserve', () => {
    function setup(f: FundView) {
      const ctx = fundsProviders();
      ctx.api.get.and.returnValue(of(f));
      TestBed.configureTestingModule({ imports: [FundDetailComponent], providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers] });
      const fixture = TestBed.createComponent(FundDetailComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('shows due, balance and the suggested contribution with their basis, informative only', () => {
      const f = setup(fund({ cardFinancialAccountId: 13, cardPaymentReserve: { due: 1_000_000, balance: 300_000, suggested: 700_000, basis: 'ESTIMATED' } }));
      expect(q(f, 'card-reserve-due')?.textContent).toContain('1.000.000');
      expect(q(f, 'card-reserve-balance')?.textContent).toContain('300.000');
      expect(q(f, 'card-reserve-suggested')?.textContent).toContain('700.000');
      expect(q(f, 'card-reserve-note')?.textContent).toContain('no mueve caja');
      expect(q(f, 'fund-card-reserve')?.querySelector('[data-basis="ESTIMATED"]')).not.toBeNull();
    });

    it('shows nothing for funds without a card', () => {
      expect(q(setup(fund()), 'fund-card-reserve')).toBeNull();
    });
  });

  describe('fund form card link', () => {
    function setup(existing: FundView, options: Parameters<typeof fundsProviders>[0] = {}) {
      const ctx = fundsProviders(options);
      ctx.api.update.and.returnValue(of(fund({ version: 4 })));
      TestBed.configureTestingModule({ imports: [FundFormComponent], providers: ctx.providers });
      const fixture = TestBed.createComponent(FundFormComponent);
      fixture.componentRef.setInput('fund', existing);
      fixture.detectChanges();
      return { ...ctx, fixture };
    }

    it('cardChange sends the id only when it changed and clear flag to remove', () => {
      expect(cardChange(fund(), '')).toEqual({});
      expect(cardChange(fund(), '13')).toEqual({ cardFinancialAccountId: 13 });
      expect(cardChange(fund({ cardFinancialAccountId: 13 }), '13')).toEqual({});
      expect(cardChange(fund({ cardFinancialAccountId: 13 }), '')).toEqual({ clearCardFinancialAccount: true });
    });

    it('PATCHes the card with the version and lists only active credit cards', async () => {
      const { api, fixture } = setup(fund());
      const store = (await import('../../core/funds/funds.store')).FundsStore;
      TestBed.inject(store).financialAccounts.set([...allAccounts, { ...card, id: 99, name: 'Inactiva', status: 'INACTIVE' }]);
      fixture.detectChanges();
      const options = Array.from((q(fixture, 'fund-card') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
      expect(options).toEqual(['Ninguna', 'Visa']);
      fixture.componentInstance.form.patchValue({ card: '13' });
      fixture.componentInstance.submit();
      expect(api.update.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ version: 3, cardFinancialAccountId: 13 }));
    });

    it('unlinking sends clearCardFinancialAccount and maps FUND_CARD_ACCOUNT_REFERENCED to Spanish', () => {
      const { api, fixture } = setup(fund({ cardFinancialAccountId: 13 }));
      api.update.and.returnValue(throwError(() => httpError(409, 'FUND_CARD_ACCOUNT_REFERENCED')));
      fixture.componentInstance.form.patchValue({ card: '' });
      fixture.componentInstance.submit();
      fixture.detectChanges();
      expect(api.update.calls.mostRecent().args[2].clearCardFinancialAccount).toBeTrue();
      expect(q(fixture, 'fund-form-error')?.textContent).toContain('retiros activos');
    });

    it('does not offer the card selector when creating', () => {
      const ctx = fundsProviders();
      TestBed.configureTestingModule({ imports: [FundFormComponent], providers: ctx.providers });
      const fixture = TestBed.createComponent(FundFormComponent);
      fixture.detectChanges();
      expect(q(fixture, 'fund-card')).toBeNull();
    });

    it('error messages for the new codes are Spanish', () => {
      for (const code of ['FUND_CARD_ACCOUNT_INVALID', 'FUND_CARD_ACCOUNT_REQUIRED', 'FUND_CARD_ACCOUNT_REFERENCED', 'TRANSFER_REFERENCED_BY_FUND']) {
        expect(fundErrorMessage(httpError(422, code))).withContext(code).not.toContain('English');
      }
    });
  });

  describe('withdrawal that funds a card payment', () => {
    const payment = (transferId: number, amount: number, referenced: number) => ({ transferId, date: '2026-12-10', amount, referenced, remaining: amount - referenced, fromFinancialAccountId: 11, fromFinancialAccountName: 'Bancolombia' });

    function setup(f: FundView, payments = [payment(21, 500_000, 200_000)]) {
      const ctx = fundsProviders();
      ctx.api.eligibleCardPayments.and.returnValue(of({ fundId: 1, cardFinancialAccountId: 13, payments }));
      ctx.api.registerMovement.and.returnValue(of({ movement: movement(), fund: f, replayed: false }));
      TestBed.configureTestingModule({ imports: [FundMovementFormComponent], providers: ctx.providers });
      const fixture = TestBed.createComponent(FundMovementFormComponent);
      fixture.componentRef.setInput('fund', f);
      fixture.componentRef.setInput('presetType', 'WITHDRAWAL');
      fixture.detectChanges();
      return { ...ctx, fixture };
    }

    it('uses eligible-card-payments and shows the server remaining (all funds)', () => {
      const { fixture, api } = setup(fund({ cardFinancialAccountId: 13 }));
      expect(api.eligibleCardPayments).toHaveBeenCalledWith(1, 1, null);
      const options = Array.from((q(fixture, 'movement-card-payment') as HTMLSelectElement).options).map((o) => o.textContent?.trim() ?? '');
      expect(options.length).toBe(2);
      expect(options[1]).toContain('#21');
      expect(options[1]).toContain('300.000');
    });

    it('sends cardPaymentTransferId and blocks an amount above the remaining', () => {
      const { fixture, api } = setup(fund({ cardFinancialAccountId: 13 }));
      fixture.componentInstance.form.patchValue({ amount: 400_000, date: '2026-12-10', cardPayment: '21' });
      fixture.detectChanges();
      expect(q(fixture, 'card-payment-remaining')?.textContent).toContain('todos los fondos');
      expect(q(fixture, 'over-card-payment')).not.toBeNull();
      fixture.componentInstance.submit();
      expect(api.registerMovement).not.toHaveBeenCalled();
      fixture.componentInstance.form.patchValue({ amount: 250_000 });
      fixture.componentInstance.submit();
      expect(api.registerMovement.calls.mostRecent().args[2].cardPaymentTransferId).toBe(21);
    });

    it('shows the empty hint, null id for a plain withdrawal and no selector without a card', () => {
      const { fixture, api } = setup(fund({ cardFinancialAccountId: 13 }), []);
      expect(q(fixture, 'no-card-payments')).not.toBeNull();
      fixture.componentInstance.form.patchValue({ amount: 10_000, date: '2026-12-10' });
      fixture.componentInstance.submit();
      expect(api.registerMovement.calls.mostRecent().args[2].cardPaymentTransferId).toBeNull();
      TestBed.resetTestingModule();
      const none = setup(fund());
      expect(q(none.fixture, 'movement-card-payment')).toBeNull();
      expect(none.api.eligibleCardPayments).not.toHaveBeenCalled();
    });
  });
});

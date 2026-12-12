import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { FundAvailabilityView } from '../../core/funds/funds.models';
import { FundAvailabilityComponent } from './fund-availability.component';
import { availability, fundsProviders, httpError } from './funds.fixtures';

describe('FundAvailabilityComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundAvailabilityComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(view: FundAvailabilityView = availability(), options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    ctx.api.availability.and.returnValue(of(view));
    TestBed.configureTestingModule({ imports: [FundAvailabilityComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundAvailabilityComponent);
    fixture.detectChanges();
    return ctx;
  }

  it('shows availableToSpend as the spendable money and reserved as a reserve, not as available', () => {
    setup();
    expect(q('figure-spendable')?.textContent).toMatch(/3\.500\.000/);
    expect(q('figure-spendable')?.textContent).toContain('único valor que se puede gastar');
    expect(q('figure-reserved')?.textContent).toMatch(/1\.500\.000/);
    expect(q('reserved-label')?.textContent).toContain('Reserva: no es dinero disponible');
    expect(q('figure-total')?.textContent).toMatch(/5\.000\.000/);
    expect(q('figure-free')?.textContent).toContain('Libre');
    expect(q('over-reserved-note')).toBeNull();
  });

  it('falls back to the standard reserve text when reservedLabel is absent', () => {
    setup(availability({ reservedLabel: undefined }));
    expect(q('reserved-label')?.textContent).toContain('no es dinero disponible');
  });

  it('over-reservation: free keeps its negative sign, is not presented as available and warns OVER_RESERVED', () => {
    setup(availability({ total: 1_000_000, reserved: 1_300_000, free: -300_000, availableToSpend: 0, dataWarnings: [{ code: 'OVER_RESERVED', details: { scope: 'TOTAL', free: -300000 } }] }));
    expect(q('figure-free')?.textContent).toContain('Sobre-reserva');
    expect(q('figure-free')?.textContent).toMatch(/-\s?\$?\s?300\.000|-300\.000|\$\s?-300\.000/);
    expect(q('over-reserved-note')).not.toBeNull();
    expect(q('figure-spendable')?.textContent).toMatch(/\$\s?0,00|0,00/);
    expect(q('fund-warning-OVER_RESERVED')?.textContent).toContain('Sobre-reserva');
  });

  it('shows the informative RESERVE_RELEASED_BY_CLOSE warning with fund name and released balance', () => {
    setup(availability({ dataWarnings: [{ code: 'RESERVE_RELEASED_BY_CLOSE', details: { fundId: 1, fundName: 'SOAT 2027', balance: 300000 } }] }));
    const text = q('fund-warning-RESERVE_RELEASED_BY_CLOSE')?.textContent ?? '';
    expect(text).toContain('SOAT 2027');
    expect(text).toContain('dejó de estar reservado');
    expect(text).toMatch(/300\.000/);
  });

  it('per account over-reservation is flagged', () => {
    setup(availability({ byAccount: [{ financialAccountId: 11, name: 'Bancolombia', kind: 'BANK_ACCOUNT', balance: 100_000, reservedHeld: 400_000, free: -300_000, availableToSpend: 0 }] }));
    expect(q('account-row-11')?.textContent).toContain('Sobre-reserva');
  });

  it('NOT_AVAILABLE: no figures of total, free or spendable; explains that financial accounts are required', () => {
    setup({ asOf: '2026-12-12', scope: 'FAMILY', availability: 'NOT_AVAILABLE', reserved: 400_000, familyReserved: 400_000, individualReserved: 0, byAccount: [] });
    expect(q('not-available')?.textContent).toContain('cuentas financieras');
    expect(q('figure-free')).toBeNull();
    expect(q('figure-total')).toBeNull();
    expect(q('figure-spendable')).toBeNull();
    expect(q('by-account')).toBeNull();
    expect(q('figure-reserved')?.textContent).toMatch(/400\.000/);
    expect(q('configure-link')?.getAttribute('href')).toBe('/app/accounts/1/liquidity/accounts');
  });

  it('inherits completeness and limitations (partial is never shown as complete)', () => {
    setup(availability({ completeness: 'PARTIAL', limitations: [{ code: 'UNASSIGNED_MOVEMENTS' }] }));
    expect(fixture.nativeElement.querySelector('[data-testid="warning-coverage-partial"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="limitation-UNASSIGNED_MOVEMENTS"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="warning-coverage-complete"]')).toBeNull();
  });

  it('MEMBER sees the aggregate of others without any fund detail; the parts are labelled as already included', () => {
    setup(availability({ individualReservedAggregate: 700_000, reserved: 2_200_000 }), { role: 'ACCOUNT_MEMBER' });
    expect(q('individual-aggregate')?.textContent).toContain('sin detalle');
    expect(q('individual-aggregate')?.textContent).toMatch(/700\.000/);
    expect(q('reserve-breakdown')?.textContent).toContain('ya están incluidas en el total reservado');
    expect(q('reserve-breakdown')?.textContent).toContain('tuyos');
  });

  it('ADMIN has no aggregate line and can choose the participant for the individual view', () => {
    const { api } = setup();
    expect(q('individual-aggregate')).toBeNull();
    (q('view-individual') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.availability.calls.mostRecent().args[2]).toBe(7);
    expect(q('participant-select')).not.toBeNull();
  });

  it('MEMBER individual view always asks for their own participant and has no participant selector', () => {
    const { api } = setup(availability(), { role: 'ACCOUNT_MEMBER' });
    (q('view-individual') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.availability.calls.mostRecent().args[2]).toBe(9);
    expect(q('participant-select')).toBeNull();
  });

  it('shows a Spanish error with retry when the request fails', () => {
    const ctx = fundsProviders();
    ctx.api.availability.and.returnValue(throwError(() => httpError(422, 'ASOF_IN_FUTURE')));
    TestBed.configureTestingModule({ imports: [FundAvailabilityComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundAvailabilityComponent);
    fixture.detectChanges();
    expect(q('availability-error')?.textContent).toContain('no puede ser futura');
  });
});

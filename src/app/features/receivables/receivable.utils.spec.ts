import { FormControl } from '@angular/forms';

import { ReceivableView } from '../../shared/models';
import { receivable } from './receivables.fixtures';
import {
  IdempotencyKeyHolder,
  MovementFormValue,
  copAmountValidator,
  copText,
  dateForPrecision,
  isFutureDate,
  isValidCopAmount,
  movementErrors,
  partialDateText,
  todayBogota
} from './receivable.utils';

const base: MovementFormValue = {
  capitalAmount: '100',
  interestAmount: '0',
  datePrecision: 'EXACT',
  date: '2026-01-10',
  cashEffect: 'CASH_INFLOW',
  cashNoneReason: '',
  paymentMethodId: '3',
  participantId: '2',
  notes: '',
  referenceKind: '',
  referenceId: '',
  referenceText: ''
};
const TODAY = '2026-12-10';

describe('receivable utils (EF-06)', () => {
  it('models: a ReceivableView keeps outstanding, recovered and interest as separate figures', () => {
    const view: ReceivableView = receivable;
    expect(Object.keys(view.amounts)).toEqual(jasmine.arrayContaining(['outstandingPrincipal', 'recoveredPrincipalRegistered', 'interestCollectedRegistered', 'reportedOriginalPrincipal', 'priorRecoveryInferred']));
  });

  it('shows partial dates as-is and never invents a date', () => {
    expect(partialDateText({ date: null, precision: 'UNKNOWN' })).toBe('Sin fecha');
    expect(partialDateText(null)).toBe('Sin fecha');
    expect(partialDateText({ date: '2024-03-01', precision: 'MONTH' })).toBe('mar 2024 (solo mes)');
    expect(partialDateText({ date: '2024-01-01', precision: 'YEAR' })).toBe('2024 (solo año)');
    expect(partialDateText({ date: '2024-03-15', precision: 'EXACT' })).toBe('2024-03-15');
    expect(partialDateText({ date: '2024-03-01', precision: 'MONTH' })).not.toContain('2024-03-01');
  });

  it('formats COP with two decimals and flags unknown amounts', () => {
    expect(copText(1250000.5)).toMatch(/1\.250\.000,50/);
    expect(copText(0)).toMatch(/0,00/);
    expect(copText(null)).toBe('Sin información');
  });

  it('validates COP amounts: max 2 decimals, range and zero rules, never rounding', () => {
    expect(isValidCopAmount('100.25')).toBeTrue();
    expect(isValidCopAmount('100,25')).toBeTrue();
    expect(isValidCopAmount('100.255')).toBeFalse();
    expect(isValidCopAmount('0')).toBeFalse();
    expect(isValidCopAmount('0', { allowZero: true })).toBeTrue();
    expect(isValidCopAmount('-1')).toBeFalse();
    expect(isValidCopAmount('')).toBeFalse();
    expect(isValidCopAmount('1e3')).toBeFalse();
    expect(isValidCopAmount('999999999999.99')).toBeTrue();
    expect(isValidCopAmount('1000000000000')).toBeFalse();
    expect(copAmountValidator()(new FormControl('1.234'))).toEqual({ amount: true });
    expect(copAmountValidator({ required: false })(new FormControl(''))).toBeNull();
  });

  it('normalizes dates for each precision without future dates', () => {
    expect(dateForPrecision('2026-03', 'MONTH')).toBe('2026-03-01');
    expect(dateForPrecision('2026', 'YEAR')).toBe('2026-01-01');
    expect(dateForPrecision('2026-03-05', 'EXACT')).toBe('2026-03-05');
    expect(dateForPrecision('2026-03-05', 'UNKNOWN')).toBeNull();
    expect(dateForPrecision('', 'EXACT')).toBeNull();
    expect(isFutureDate('2027-01-01', TODAY)).toBeTrue();
    expect(isFutureDate('2026-12', TODAY)).toBeFalse();
    expect(isFutureDate('2027', TODAY)).toBeTrue();
    expect(todayBogota(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-09');
  });

  it('holder keeps its key until renewed', () => {
    const holder = new IdempotencyKeyHolder();
    const first = holder.current;
    expect(holder.current).toBe(first);
    holder.renew();
    expect(holder.current).not.toBe(first);
    expect(first.length).toBeGreaterThanOrEqual(8);
  });

  describe('movementErrors', () => {
    it('accepts a valid cash collection', () => {
      expect(movementErrors(base, 'COLLECTION', TODAY)).toEqual([]);
    });

    it('requires explicit capital and interest in collections, not both zero', () => {
      expect(movementErrors({ ...base, interestAmount: '' }, 'COLLECTION', TODAY).length).toBe(1);
      expect(movementErrors({ ...base, capitalAmount: '0', interestAmount: '0' }, 'COLLECTION', TODAY)[0]).toContain('mayor que cero');
      expect(movementErrors({ ...base, capitalAmount: '0', interestAmount: '5' }, 'COLLECTION', TODAY)).toEqual([]);
    });

    it('rejects future dates and missing dates', () => {
      expect(movementErrors({ ...base, date: '2027-01-01' }, 'COLLECTION', TODAY)).toContain('La fecha no puede ser futura.');
      expect(movementErrors({ ...base, date: '' }, 'COLLECTION', TODAY).length).toBe(1);
    });

    it('requires exact date, payment method and participant for cash effects', () => {
      const errors = movementErrors({ ...base, datePrecision: 'MONTH', date: '2026-01', paymentMethodId: '', participantId: null }, 'COLLECTION', TODAY);
      expect(errors.length).toBe(3);
    });

    it('requires a reason when there is no cash effect, with notes for NON_CASH', () => {
      const none = { ...base, cashEffect: 'NONE' as const, datePrecision: 'UNKNOWN' as const, date: '' };
      expect(movementErrors(none, 'COLLECTION', TODAY)[0]).toContain('por qué');
      expect(movementErrors({ ...none, cashNoneReason: 'NON_CASH' }, 'COLLECTION', TODAY)[0]).toContain('notas');
      expect(movementErrors({ ...none, cashNoneReason: 'NON_CASH', notes: 'en especie' }, 'COLLECTION', TODAY)).toEqual([]);
      expect(movementErrors({ ...none, cashNoneReason: 'HISTORICAL_PRE_REGISTRATION' }, 'COLLECTION', TODAY)).toEqual([]);
    });

    it('requires an explicit reference for ALREADY_RECORDED_ELSEWHERE', () => {
      const none = { ...base, cashEffect: 'NONE' as const, cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE' as const };
      expect(movementErrors(none, 'COLLECTION', TODAY)[0]).toContain('referencia');
      expect(movementErrors({ ...none, referenceKind: 'EXTERNAL_DOCUMENT', referenceText: 'abc' }, 'COLLECTION', TODAY)[0]).toContain('5 y 200');
      expect(movementErrors({ ...none, referenceKind: 'EXTERNAL_DOCUMENT', referenceText: 'Pagaré firmado' }, 'COLLECTION', TODAY)).toEqual([]);
      expect(movementErrors({ ...none, referenceKind: 'EF_EXPENSE', referenceId: 'x' }, 'COLLECTION', TODAY)[0]).toContain('número');
      expect(movementErrors({ ...none, referenceKind: 'EF_INCOME', referenceId: '15' }, 'COLLECTION', TODAY)).toEqual([]);
    });

    it('opening balance only needs a positive amount and a valid date', () => {
      expect(movementErrors({ ...base, datePrecision: 'UNKNOWN', date: '' }, 'OPENING_BALANCE', TODAY)).toEqual([]);
      expect(movementErrors({ ...base, capitalAmount: '' }, 'OPENING_BALANCE', TODAY).length).toBe(1);
    });
  });
});

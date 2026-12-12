import { FundActor, allowedMovementTypes, canCancelOrReplaceMovement, cycleNote, buildTargetPayload, canContribute, canCreateScope, canManageFund, coverageText, heldAccountForeign, isValidAmount, suggestionText, targetDateText } from './funds.utils';

const admin: FundActor = { isAdmin: true, active: true, participantId: 7 };
const member: FundActor = { isAdmin: false, active: true, participantId: 9 };
const archived: FundActor = { isAdmin: true, active: false, participantId: 7 };

describe('funds.utils (EF-10)', () => {
  describe('suggestionText', () => {
    it('explains each status without inventing numbers', () => {
      expect(suggestionText({ status: 'NO_TARGET', approximate: false })).toContain('Sin objetivo');
      expect(suggestionText({ status: 'NO_TARGET_DATE', approximate: false })).toContain('no tiene fecha');
      expect(suggestionText({ status: 'FUNDED', approximate: false })).toContain('cubierto');
      expect(suggestionText({ status: 'OVERDUE', shortfall: 500_000, approximate: false })).toMatch(/venció.*500\.000/);
      expect(suggestionText({ status: 'OK', perCycle: 225_000, remainingCycles: 4, approximate: false })).toMatch(/225\.000.*4 ciclos/);
      expect(suggestionText(null)).toBe('Sin sugerencia');
    });

    it('shows a range when the target date is monthly (approximate)', () => {
      const text = suggestionText({ status: 'OK', perCycle: 300_000, rangeMin: 225_000, rangeMax: 300_000, remainingCycles: 3, remainingCyclesMax: 4, approximate: true });
      expect(text).toMatch(/entre .*225\.000.* y .*300\.000/);
      expect(text).toContain('3 a 4 ciclos');
      expect(text).toContain('fecha aproximada');
    });
  });

  it('formats coverage without a cap and the monthly target date as approximate', () => {
    expect(coverageText(1.25)).toBe('125 %');
    expect(coverageText(0.256)).toBe('25,6 %');
    expect(coverageText(undefined)).toBe('Sin objetivo');
    expect(targetDateText({ date: '2027-03-01', datePrecision: 'MONTH' })).toContain('mes aproximado');
    expect(targetDateText({})).toBe('Sin fecha');
  });

  describe('permissions (backend matrix)', () => {
    const family = { scope: 'FAMILY' as const };
    const mine = { scope: 'INDIVIDUAL' as const, ownerParticipantId: 9 };
    const other = { scope: 'INDIVIDUAL' as const, ownerParticipantId: 7 };

    it('ADMIN does everything; MEMBER creates only INDIVIDUAL', () => {
      expect(canCreateScope(admin, 'FAMILY')).toBeTrue();
      expect(canCreateScope(member, 'FAMILY')).toBeFalse();
      expect(canCreateScope(member, 'INDIVIDUAL')).toBeTrue();
    });

    it('MEMBER manages only own individual funds and only contributes to family funds', () => {
      expect(canManageFund(member, mine)).toBeTrue();
      expect(canManageFund(member, other)).toBeFalse();
      expect(canManageFund(member, family)).toBeFalse();
      expect(canContribute(member, family)).toBeTrue();
      expect(allowedMovementTypes(member, { ...family, state: 'ACTIVE' })).toEqual(['CONTRIBUTION']);
      expect(allowedMovementTypes(member, { ...mine, state: 'ACTIVE' })).toEqual(['CONTRIBUTION', 'WITHDRAWAL', 'UTILIZATION', 'OPENING_BALANCE']);
      expect(allowedMovementTypes(admin, { ...family, state: 'ACTIVE' }).length).toBe(4);
    });

    it('closed funds and archived accounts allow no movements or writes', () => {
      expect(allowedMovementTypes(admin, { ...family, state: 'CLOSED' })).toEqual([]);
      expect(allowedMovementTypes(archived, { ...family, state: 'ACTIVE' })).toEqual([]);
      expect(canManageFund(archived, family)).toBeFalse();
      expect(canCreateScope(archived, 'INDIVIDUAL')).toBeFalse();
    });

    it('MEMBER with a held account of someone else (or without owner) is blocked; ADMIN never', () => {
      const owner = (id: number) => (id === 11 ? 7 : id === 15 ? 9 : null);
      expect(heldAccountForeign(member, { heldFinancialAccountId: 11 }, owner)).toBeTrue();
      expect(heldAccountForeign(member, { heldFinancialAccountId: 15 }, owner)).toBeFalse();
      expect(heldAccountForeign(member, { heldFinancialAccountId: 99 }, owner)).toBeTrue();
      expect(heldAccountForeign(member, { heldFinancialAccountId: 11, held: { ownerParticipantId: 9 } }, owner)).toBeFalse();
      expect(heldAccountForeign(member, {}, owner)).toBeFalse();
      expect(heldAccountForeign(admin, { heldFinancialAccountId: 11 }, owner)).toBeFalse();
    });
  });

  describe('buildTargetPayload', () => {
    const base = { targetAmount: null, precision: 'NONE', date: '', expectedAmount: null, recurrenceMonths: null };

    it('accepts no target at all', () => {
      expect(buildTargetPayload(base, 'CONTINGENCY', '2026-12-12').payload).toEqual({ targetAmount: null, targetDate: null, targetDatePrecision: 'NONE', expectedAmount: null, recurrenceMonths: null });
    });

    it('sends a monthly target as the first day of the month and rejects past dates', () => {
      expect(buildTargetPayload({ ...base, targetAmount: 100, precision: 'MONTH', date: '2027-03' }, 'FUTURE_EXPENSE', '2026-12-12').payload?.targetDate).toBe('2027-03-01');
      expect(buildTargetPayload({ ...base, precision: 'EXACT', date: '2026-12-01' }, 'FUTURE_EXPENSE', '2026-12-12').errors.join()).toContain('pasado');
      expect(buildTargetPayload({ ...base, precision: 'MONTH', date: '2026-12' }, 'FUTURE_EXPENSE', '2026-12-12').payload).not.toBeNull();
      expect(buildTargetPayload({ ...base, precision: 'EXACT', date: '' }, 'FUTURE_EXPENSE', '2026-12-12').errors.join()).toContain('fecha objetivo');
    });

    it('RECURRING needs expected amount, months and next date, and never sends targetAmount', () => {
      expect(buildTargetPayload({ ...base, targetAmount: 50 }, 'RECURRING', '2026-12-12').errors.length).toBe(3);
      const ok = buildTargetPayload({ ...base, targetAmount: 50, expectedAmount: 800_000, recurrenceMonths: 12, precision: 'EXACT', date: '2027-04-01' }, 'RECURRING', '2026-12-12');
      expect(ok.payload).toEqual({ targetAmount: null, targetDate: '2027-04-01', targetDatePrecision: 'EXACT', expectedAmount: 800_000, recurrenceMonths: 12 });
      expect(buildTargetPayload({ ...base, expectedAmount: 800_000, recurrenceMonths: 121, precision: 'EXACT', date: '2027-04-01' }, 'RECURRING', '2026-12-12').errors.join()).toContain('1 a 120');
    });

    it('can skip the past check for an unchanged date', () => {
      expect(buildTargetPayload({ ...base, precision: 'EXACT', date: '2026-01-01' }, 'FUTURE_EXPENSE', '2026-12-12', false).payload).not.toBeNull();
    });
  });

  it('validates amounts like the backend (> 0, max 2 decimals)', () => {
    expect(isValidAmount('100.50')).toBeTrue();
    expect(isValidAmount(0)).toBeFalse();
    expect(isValidAmount('1.234')).toBeFalse();
    expect(isValidAmount(null)).toBeFalse();
  });

  describe('canCancelOrReplaceMovement (D1)', () => {
    const family = { scope: 'FAMILY' as const };
    const own = { movementType: 'CONTRIBUTION' as const, participantId: 9 };
    it('MEMBER: only own CONTRIBUTION in a FAMILY fund', () => {
      expect(canCancelOrReplaceMovement(member, family, own)).toBeTrue();
      expect(canCancelOrReplaceMovement(member, family, { ...own, participantId: 7 })).toBeFalse();
      expect(canCancelOrReplaceMovement(member, family, { movementType: 'WITHDRAWAL', participantId: 9 })).toBeFalse();
      expect(canCancelOrReplaceMovement(member, family, { movementType: 'UTILIZATION', participantId: 9 })).toBeFalse();
      expect(canCancelOrReplaceMovement(member, family, { movementType: 'OPENING_BALANCE', participantId: 9 })).toBeFalse();
      expect(canCancelOrReplaceMovement(member, family, { movementType: 'CONTRIBUTION' })).toBeFalse();
    });
    it('MEMBER: any movement in its own INDIVIDUAL fund, none in a foreign one', () => {
      expect(canCancelOrReplaceMovement(member, { scope: 'INDIVIDUAL', ownerParticipantId: 9 }, { movementType: 'WITHDRAWAL', participantId: 9 })).toBeTrue();
      expect(canCancelOrReplaceMovement(member, { scope: 'INDIVIDUAL', ownerParticipantId: 7 }, own)).toBeFalse();
    });
    it('ADMIN: everything; archived account: nothing', () => {
      expect(canCancelOrReplaceMovement(admin, family, { movementType: 'UTILIZATION', participantId: 3 })).toBeTrue();
      expect(canCancelOrReplaceMovement(archived, family, own)).toBeFalse();
    });
  });

  it('cycleNote shows label, range and source', () => {
    expect(cycleNote(null)).toBeNull();
    expect(cycleNote({ currentCycleLabel: '2026-12', currentCycleStart: '2026-12-01', currentCycleEnd: '2026-12-14', cycleSource: 'ACCOUNT_CONFIG' })).toMatch(/2026-12.*2026-12-01 a 2026-12-14.*configurado en la cuenta/);
    expect(cycleNote({ currentCycleLabel: '2026-12', cycleSource: 'OVERRIDE' })).toContain('manualmente');
  });
});

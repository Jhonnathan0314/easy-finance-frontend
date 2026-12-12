import { bank, card, cash, memberBank, memberCash, shared } from '../../features/liquidity/liquidity.fixtures';
import {
  canTransferBetween,
  compatibleKinds,
  deriveTransferKind,
  hasDataWarning,
  hasStructuralWarning,
  resolveLinkedAccountId,
  unassignedText
} from './liquidity.utils';

describe('liquidity.utils (EF-08)', () => {
  it('derives ASSET_TRANSFER / CASH_WITHDRAWAL / LIABILITY_PAYMENT from the destination', () => {
    expect(deriveTransferKind(bank, cash)).toEqual({ kind: 'ASSET_TRANSFER', subtype: 'CASH_WITHDRAWAL' });
    expect(deriveTransferKind(bank, memberBank)).toEqual({ kind: 'ASSET_TRANSFER', subtype: null });
    expect(deriveTransferKind(cash, bank)).toEqual({ kind: 'ASSET_TRANSFER', subtype: null });
    expect(deriveTransferKind(bank, card)).toEqual({ kind: 'LIABILITY_PAYMENT', subtype: null });
    expect(deriveTransferKind(bank, null)).toBeNull();
  });

  it('ADMIN may transfer between any pair; MEMBER only between accounts they own', () => {
    expect(canTransferBetween('ACCOUNT_ADMIN', 7, bank, memberBank)).toBeTrue();
    expect(canTransferBetween('ACCOUNT_MEMBER', 9, memberBank, memberCash)).toBeTrue();
    expect(canTransferBetween('ACCOUNT_MEMBER', 9, memberBank, bank)).toBeFalse();
    expect(canTransferBetween('ACCOUNT_MEMBER', 9, memberBank, shared)).toBeFalse();
    expect(canTransferBetween('ACCOUNT_MEMBER', null, memberBank, memberCash)).toBeFalse();
    expect(canTransferBetween('ACCOUNT_ADMIN', 7, null, bank)).toBeFalse();
  });

  it('maps payment-method types to compatible financial account kinds', () => {
    expect(compatibleKinds('CASH')).toEqual(['CASH']);
    expect(compatibleKinds('DEBIT_CARD')).toEqual(['BANK_ACCOUNT', 'DIGITAL_WALLET']);
    expect(compatibleKinds('CREDIT_CARD')).toEqual(['CREDIT_CARD']);
    expect(compatibleKinds('OTHER')).toBeNull();
  });

  it('keeps structural and data warnings independent', () => {
    // estructural sin datos
    expect(hasStructuralWarning([{ code: 'SOME_STRUCTURAL' }])).toBeTrue();
    expect(hasDataWarning({ count: 0, amount: 0 }, [])).toBeFalse();
    // datos sin estructural: ya no existe aviso «pendiente de EF-09»; PARTIAL por sí solo no es un aviso estructural
    expect(hasStructuralWarning([])).toBeFalse();
    expect(hasStructuralWarning(null)).toBeFalse();
    expect(hasDataWarning({ count: 2, amount: -10 }, [])).toBeTrue();
    // por lista de avisos
    expect(hasDataWarning(null, [{ code: 'UNASSIGNED_MOVEMENTS' }])).toBeTrue();
  });

  it('formats the unassigned warning as «N movimientos sin cuenta asignada por $X»', () => {
    expect(unassignedText({ count: 3, amount: -45000 })).toMatch(/^3 movimientos sin cuenta asignada por .*45\.000/);
    expect(unassignedText({ count: 1, amount: 100 })).toMatch(/^1 movimiento sin cuenta asignada por/);
  });

  it('resolves the linked account in force at a date (ACTIVE link, inclusive bounds, none otherwise)', () => {
    const link = (id: number, account: number, from: string, to: string | null, status = 'ACTIVE') => ({ id, financialAccountId: account, effectiveFrom: from, effectiveTo: to, status, backdated: false, createdAt: '' });
    const history = [link(1, 11, '2026-01-01', '2026-06-30'), link(2, 15, '2026-07-01', null), link(3, 99, '2026-03-01', null, 'INACTIVE')];
    expect(resolveLinkedAccountId(history, '2026-06-30')).toBe(11);
    expect(resolveLinkedAccountId(history, '2026-07-01')).toBe(15);
    expect(resolveLinkedAccountId(history, '2025-12-31')).toBeNull();
    expect(resolveLinkedAccountId([], '2026-07-01')).toBeNull();
  });
});

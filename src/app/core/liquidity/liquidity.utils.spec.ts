import { bank, card, cash, memberBank, memberCash, shared } from '../../features/liquidity/liquidity.fixtures';
import {
  STRUCTURAL_WARNING_TEXT,
  canTransferBetween,
  compatibleKinds,
  deriveTransferKind,
  hasDataWarning,
  hasStructuralWarning,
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
    expect(hasStructuralWarning('PARTIAL_EF09_PENDING', [])).toBeTrue();
    expect(hasDataWarning({ count: 0, amount: 0 }, [])).toBeFalse();
    // datos sin estructural
    expect(hasStructuralWarning('COMPLETE', [])).toBeFalse();
    expect(hasDataWarning({ count: 2, amount: -10 }, [])).toBeTrue();
    // por lista de avisos
    expect(hasStructuralWarning('COMPLETE', [{ code: 'BALANCE_PARTIAL_EF09_PENDING' }])).toBeTrue();
    expect(hasDataWarning(null, [{ code: 'UNASSIGNED_MOVEMENTS' }])).toBeTrue();
  });

  it('formats the unassigned warning as «N movimientos sin cuenta asignada por $X» and the structural text', () => {
    expect(unassignedText({ count: 3, amount: -45000 })).toMatch(/^3 movimientos sin cuenta asignada por .*45\.000/);
    expect(unassignedText({ count: 1, amount: 100 })).toMatch(/^1 movimiento sin cuenta asignada por/);
    expect(STRUCTURAL_WARNING_TEXT).toContain('Saldo parcial: no incluye préstamos recibidos ni cobros de cuentas por cobrar (EF-09 pendiente)');
  });
});

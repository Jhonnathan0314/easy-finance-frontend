import { asset } from '../../features/assets/assets.fixtures';
import { copText } from './assets.utils';
import { ageText, asList, assetWarningText, canCreateScope, canManageAsset, carryingPreview, disposalOutcome, disposalOutcomeText, percentText, recognitionHint, valueText } from './assets.utils';
import { TREATMENT_DEFINITIONS } from '../../shared/labels/domains/assets.labels';

describe('assets.utils (EF-12)', () => {
  const admin = { isAdmin: true, active: true, participantId: 7 };
  const member = { isAdmin: false, active: true, participantId: 9 };

  it('ADMIN manages every asset; MEMBER only own INDIVIDUAL ones; archived accounts nothing', () => {
    expect(canManageAsset(admin, { scope: 'FAMILY', ownerParticipantId: null })).toBeTrue();
    expect(canManageAsset(member, { scope: 'INDIVIDUAL', ownerParticipantId: 9 })).toBeTrue();
    expect(canManageAsset(member, { scope: 'INDIVIDUAL', ownerParticipantId: 7 })).toBeFalse();
    expect(canManageAsset(member, { scope: 'FAMILY', ownerParticipantId: null })).toBeFalse();
    expect(canManageAsset({ ...admin, active: false }, { scope: 'FAMILY', ownerParticipantId: null })).toBeFalse();
    expect(canCreateScope(member, 'FAMILY')).toBeFalse();
    expect(canCreateScope(member, 'INDIVIDUAL')).toBeTrue();
  });

  it('shows the attributable value for recognised assets and an explicit non-zero text otherwise', () => {
    expect(valueText(asset())).toContain(copText(250_000_000));
    const unrecognised = valueText(asset({ recognition: 'NOT_RECOGNIZED', attributableValue: null }));
    expect(unrecognised).toBe(recognitionHint('NOT_RECOGNIZED'));
    expect(unrecognised).toContain('No es un valor cero');
    expect(valueText(asset({ recognition: 'DISPOSED', attributableValue: null }))).toContain('Vendido');
  });

  it('describes the valuation age and flags stale valuations', () => {
    expect(ageText(null)).toBe('Sin valoración');
    expect(ageText({ valuationDate: '2026-06-01', ageMonths: 6, stale: false })).toContain('hace 6 meses');
    expect(ageText({ valuationDate: '2026-06-01', ageMonths: 1, stale: false })).toContain('hace 1 mes)');
    expect(ageText({ valuationDate: '2025-01-01', ageMonths: 23, stale: true })).toContain('desactualizada');
  });

  it('previews the carrying value as valuation x percent and the recovery vs gain or loss', () => {
    expect(carryingPreview(500_000_000, 20)).toBe(100_000_000);
    expect(carryingPreview(null, 20)).toBeNull();
    expect(carryingPreview(500_000_000, null)).toBeNull();
    expect(disposalOutcome(90_000_000, 100_000_000)).toEqual({ kind: 'LOSS', recovery: 90_000_000, gainLoss: -10_000_000 });
    expect(disposalOutcome(130_000_000, 100_000_000)).toEqual({ kind: 'GAIN', recovery: 100_000_000, gainLoss: 30_000_000 });
    expect(disposalOutcome(100_000_000, 100_000_000).kind).toBe('EVEN');
    expect(disposalOutcomeText({ recoveryOfValue: 100_000_000, gainLoss: 30_000_000 })).toContain('Ganancia');
    expect(disposalOutcomeText({ recoveryOfValue: 90_000_000, gainLoss: -10_000_000 })).toContain('Pérdida');
  });

  it('defines the three treatments in plain language; improvement states it does not raise the commercial value', () => {
    expect(Object.keys(TREATMENT_DEFINITIONS)).toEqual(['ACQUISITION', 'IMPROVEMENT', 'MAINTENANCE']);
    expect(TREATMENT_DEFINITIONS.IMPROVEMENT).toContain('NO sube el valor comercial');
    expect(TREATMENT_DEFINITIONS.MAINTENANCE).toContain('sigue siendo consumo');
  });

  it('formats percentages with comma, tolerates page or array lists and unknown warnings', () => {
    expect(percentText(12.5)).toBe('12,5 %');
    expect(percentText(null)).toBe('Sin información');
    expect(asList([1, 2])).toEqual([1, 2]);
    expect(asList({ content: [3] })).toEqual([3]);
    expect(asList(null)).toEqual([]);
    expect(assetWarningText({ code: 'UNKNOWN' })).toBe('Aviso de datos del activo.');
  });
});

describe('ageText date format', () => {
  it('shows the valuation date as dd/MM/yyyy', () => {
    expect(ageText({ valuationDate: '2026-06-01', ageMonths: 0, stale: true })).toBe('Valoración del 01/06/2026 (de este mes) · desactualizada');
  });
});

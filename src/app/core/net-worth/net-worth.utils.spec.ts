import { changes, netWorth } from '../../features/net-worth/net-worth.fixtures';
import { changeExplanationLabel, changeLines, hasTotal, money, netWorthWarningText } from './net-worth.utils';
import { CHANGE_FLOW_LABELS, CHANGE_VALUATION_LABELS } from '../../shared/labels/domains/net-worth.labels';

describe('net-worth.utils (EF-12)', () => {
  it('has a total only when the backend computes it', () => {
    expect(hasTotal(netWorth())).toBeTrue();
    expect(hasTotal(netWorth({ totalNetWorth: null }))).toBeFalse();
    expect(hasTotal(null)).toBeFalse();
    expect(money(null)).toBe('No calculable');
  });

  it('builds the changes lines from known keys only; zero is shown, absent is hidden and no adjustment line exists', () => {
    const c = changes({ financialByFlows: { operatingIncome: 1, capitalizedInvestment: -2, adjustment: 9 }, assetsByValuation: { recognition: 0, revaluation: 5 } });
    expect(changeLines(c.financialByFlows, CHANGE_FLOW_LABELS).map((l) => l.key)).toEqual(['operatingIncome', 'capitalizedInvestment']);
    expect(changeLines(c.assetsByValuation, CHANGE_VALUATION_LABELS).map((l) => l.key)).toEqual(['recognition', 'revaluation']);
    expect(Object.keys(CHANGE_FLOW_LABELS).concat(Object.keys(CHANGE_VALUATION_LABELS)).some((k) => /adjust(ment)?$/i.test(k) && k !== 'ownershipAdjustment')).toBeFalse();
    expect(changeLines(null, CHANGE_FLOW_LABELS)).toEqual([]);
  });

  it('translates known warnings and explanations and falls back to the server message', () => {
    expect(netWorthWarningText('LIQUIDITY_NOT_COMPUTABLE')).toContain('patrimonio sin liquidez');
    expect(netWorthWarningText({ code: 'NEW_ONE', message: 'texto' })).toBe('texto');
    expect(changeExplanationLabel({ code: 'NON_CASH_MOVEMENTS' })).toContain('sin efecto de caja');
  });
});

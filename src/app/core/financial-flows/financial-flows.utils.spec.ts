import { PeriodSelection } from '../../shared/models';
import { ECONOMIC_CLASS_OPTIONS, FLOWS_ERROR_MESSAGES, bridgeLabel, completenessLabel, dataWarningText, economicClassLabel, flowsErrorMessage, flowsRange, isComplete, isFlowsPath, limitationDetail, limitationText, structuralWarningText } from './financial-flows.utils';
import { LIMITATION_TEXTS, STRUCTURAL_WARNING_TEXTS } from '../../shared/labels/domains/financial-flows.labels';

describe('financial-flows.utils (EF-09)', () => {
  it('has Spanish text for every documented limitation and structural code', () => {
    for (const code of ['UNASSIGNED_MOVEMENTS', 'ACCOUNT_NOT_INITIALIZED', 'UNDATED_FINANCING_MOVEMENTS', 'COVERAGE_BEFORE_OPENING', 'UNRESOLVED_CASH_REFERENCE']) {
      expect(LIMITATION_TEXTS[code]).withContext(code).toBeTruthy();
      expect(limitationText(code)).not.toMatch(/[A-Z]{3,}_[A-Z_]{3,}/);
    }
    expect(structuralWarningText('NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12')).toContain('patrimonio financiero');
    expect(structuralWarningText('NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12')).toContain('activos no financieros');
    expect(structuralWarningText('CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12')).toContain('compras de activos');
    expect(Object.keys(STRUCTURAL_WARNING_TEXTS).length).toBe(2);
  });

  it('treats HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT as informative text', () => {
    expect(dataWarningText('HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT')).toContain('Informativo');
  });

  it('falls back to the server message or a generic Spanish text for unknown codes', () => {
    expect(limitationText({ code: 'NEW_CODE', message: 'texto' })).toBe('texto');
    expect(limitationText({ code: 'NEW_CODE' })).toContain('limitación');
  });

  it('only COMPLETE is complete (PARTIAL, legacy and unknown values are partial)', () => {
    expect(isComplete('COMPLETE')).toBeTrue();
    expect(isComplete('PARTIAL')).toBeFalse();
    expect(isComplete('PARTIAL_EF09_PENDING')).toBeFalse();
    expect(isComplete(null)).toBeFalse();
    expect(completenessLabel('COMPLETE')).toBe('Cobertura completa');
    expect(completenessLabel('PARTIAL')).toBe('Cobertura parcial');
  });

  it('describes a limitation with count and amount only when the backend sends them', () => {
    expect(limitationDetail({ code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 2, amount: 50000000 } })).toMatch(/^2 movimientos · .*50\.000\.000/);
    expect(limitationDetail({ code: 'UNASSIGNED_MOVEMENTS', details: { count: 1 } })).toBe('1 movimiento');
    expect(limitationDetail({ code: 'ACCOUNT_NOT_INITIALIZED' })).toBeNull();
  });

  it('labels economic classes, bridge lines and offers every class as a filter option', () => {
    expect(economicClassLabel('FINANCIAL_COST')).toContain('Costo financiero');
    expect(economicClassLabel('NON_CASH_PRINCIPAL')).toContain('sin caja');
    expect(economicClassLabel('NEW')).toBe('NEW');
    expect(ECONOMIC_CLASS_OPTIONS).toContain('LOAN_PROCEEDS');
    expect(bridgeLabel({ code: 'ECONOMIC_CONSUMPTION', label: 'x' })).toContain('Consumo económico');
    expect(bridgeLabel({ code: 'OTHER', label: 'x' })).toBe('x');
  });

  it('translates EF-09 error codes into Spanish and falls back to the HTTP status text', () => {
    for (const code of Object.keys(FLOWS_ERROR_MESSAGES)) {
      expect(flowsErrorMessage({ status: 422, error: { code, message: 'English server message.' } })).toBe(FLOWS_ERROR_MESSAGES[code]);
    }
    expect(flowsErrorMessage({ status: 422, error: { code: 'TO_IN_FUTURE', message: 'English' } })).not.toContain('English');
    expect(flowsErrorMessage({ status: 500, error: {} })).toContain('servidor');
  });

  it('recognises EF-09 request paths for the global banner', () => {
    expect(isFlowsPath('/api/v1/accounts/1/analytics/financial-flows')).toBeTrue();
    expect(isFlowsPath('/api/v1/accounts/1/analytics/financial-events')).toBeTrue();
    expect(isFlowsPath('/api/v1/accounts/1/analytics/financial-position')).toBeTrue();
    expect(isFlowsPath('/api/v1/accounts/1/analytics/cashflow')).toBeFalse();
    expect(isFlowsPath(undefined)).toBeFalse();
  });

  describe('flowsRange', () => {
    const calendar = (year: number, month: number): PeriodSelection => ({ periodType: 'CALENDAR_MONTH', year, month, cycleStartDay: 15 });

    it('resolves one calendar month with TOTAL and clamps the end to today', () => {
      expect(flowsRange(calendar(2026, 12), [], 'ONE', '2026-12-12')).toEqual({ from: '2026-12-01', to: '2026-12-12', clamped: true, groupBy: 'TOTAL' });
      expect(flowsRange(calendar(2026, 11), [], 'ONE', '2026-12-12')).toEqual({ from: '2026-11-01', to: '2026-11-30', clamped: false, groupBy: 'TOTAL' });
    });

    it('spans the last N periods with groupBy PERIOD', () => {
      expect(flowsRange(calendar(2026, 12), [], 'LAST3', '2026-12-12')).toEqual({ from: '2026-10-01', to: '2026-12-12', clamped: true, groupBy: 'PERIOD' });
    });

    it('uses the retrospective cycle boundaries', () => {
      const range = flowsRange({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 11, cycleStartDay: 15 }, [], 'ONE', '2026-12-12');
      expect(range).toEqual({ from: '2026-10-15', to: '2026-11-14', clamped: false, groupBy: 'TOTAL' });
    });

    it('returns null for a period that has not started or for no selection', () => {
      expect(flowsRange(calendar(2027, 1), [], 'ONE', '2026-12-12')).toBeNull();
      expect(flowsRange({ periodType: 'CALENDAR_MONTH', year: null, month: null, cycleStartDay: 15 }, [], 'ONE', '2026-12-12')).toBeNull();
    });
  });
});

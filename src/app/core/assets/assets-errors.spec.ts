import { httpError } from '../../features/assets/assets.fixtures';
import { ASSET_ERROR_MESSAGES, RECORD_REFERENCED_BY_ASSET_MESSAGE, assetErrorMessage, assetMessage, assetReferenceMessage, isAssetVersionConflict, isAssetsPath } from './assets-errors';

const DOCUMENTED_CODES = [
  'ASSET_KIND_NOT_ALLOWED', 'ASSET_OWNERSHIP_NOT_DEFINED', 'ASSET_VALUATION_DATE_DUPLICATED', 'ASSET_DEBT_ALREADY_LINKED', 'CAPITALIZATION_EXPENSE_NOT_ELIGIBLE', 'CAPITALIZATION_EXCEEDS_RECORD',
  'CAPITALIZATION_EXPENSE_ALREADY_CLASSIFIED', 'ASSET_NOT_ACTIVE', 'DISPOSAL_REQUIRES_VALUATION', 'DISPOSAL_PROCEEDS_NOT_FULLY_REFERENCED', 'DISPOSAL_PERCENT_EXCEEDS_OWNERSHIP', 'CASH_REFERENCE_EXCEEDS_RECORD',
  'RECORD_REFERENCED_BY_ASSET', 'ASSET_HAS_ACTIVE_DISPOSAL', 'IDEMPOTENCY_KEY_REUSED', 'ASSET_VERSION_CONFLICT', 'ASSET_NOT_FOUND', 'ASSET_OPERATION_NOT_ALLOWED', 'FORBIDDEN'
];

describe('assets-errors (EF-12)', () => {
  it('maps every documented code to a Spanish message and never shows the English server text', () => {
    for (const code of DOCUMENTED_CODES) {
      expect(assetMessage(code)).withContext(code).toBeTruthy();
      expect(assetErrorMessage(httpError(422, code))).withContext(code).not.toContain('English');
    }
    expect(Object.keys(ASSET_ERROR_MESSAGES).length).toBeGreaterThanOrEqual(DOCUMENTED_CODES.length);
  });

  it('falls back to the HTTP status text for unknown codes (403 included) and to the generic text otherwise', () => {
    expect(assetErrorMessage(httpError(403, 'SOMETHING_NEW'))).toBe('No tienes permiso para realizar esta acción.');
    expect(assetErrorMessage(httpError(409, 'SOMETHING_NEW'))).toContain('Actualiza la pantalla');
    expect(assetErrorMessage({})).toBeTruthy();
  });

  it('exposes the cross-screen reference blocks and version conflict detection', () => {
    expect(assetReferenceMessage('RECORD_REFERENCED_BY_ASSET')).toBe(RECORD_REFERENCED_BY_ASSET_MESSAGE);
    expect(assetReferenceMessage('OTHER')).toBeNull();
    expect(isAssetVersionConflict(httpError(409, 'ASSET_VERSION_CONFLICT'))).toBeTrue();
    expect(isAssetVersionConflict(httpError(409, 'OTHER'))).toBeFalse();
  });

  it('recognises asset and net-worth API paths only', () => {
    expect(isAssetsPath('/api/v1/accounts/1/assets/3/valuations')).toBeTrue();
    expect(isAssetsPath('/api/v1/accounts/1/assets')).toBeTrue();
    expect(isAssetsPath('/api/v1/accounts/1/analytics/net-worth/changes')).toBeTrue();
    expect(isAssetsPath('/api/v1/accounts/1/analytics/financial-position')).toBeFalse();
    expect(isAssetsPath('/api/v1/accounts/1/funds')).toBeFalse();
  });
});

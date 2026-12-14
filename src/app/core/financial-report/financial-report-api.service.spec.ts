import { TestBed } from '@angular/core/testing';
import { FinancialReportApiService } from './financial-report-api.service';
import { ApiClient } from '../http/api-client';
import { of } from 'rxjs';

describe('FinancialReportApiService', () => {
  it('sends consolidated filters and keeps export as a separate request', () => {
    const api = { get: jasmine.createSpy('get').and.returnValue(of({})), getBlob: jasmine.createSpy('getBlob').and.returnValue(of(new Blob())) };
    TestBed.configureTestingModule({ providers: [FinancialReportApiService, { provide: ApiClient, useValue: api }] });
    const service = TestBed.inject(FinancialReportApiService);
    service.query(1, { from: '2026-01-01', to: '2026-01-31', periodType: 'CALENDAR_MONTH', includeForecast: false }).subscribe();
    expect(api.get).toHaveBeenCalledWith('/accounts/1/reports/financial', jasmine.objectContaining({ from: '2026-01-01', to: '2026-01-31' }));
    service.export(1, { from: '2026-01-01', to: '2026-01-31', periodType: 'CALENDAR_MONTH' }).subscribe();
    expect(api.getBlob).toHaveBeenCalledWith('/accounts/1/reports/financial.xlsx?from=2026-01-01&to=2026-01-31&periodType=CALENDAR_MONTH');
  });
});

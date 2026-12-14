import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';

export interface FinancialReportView {
  metadata: { accountId: number; from: string; to: string; asOf: string; completeness: string; contractVersion: string };
  filters: { period: { periodType: string; cycleStartDay?: number; resolvedFrom: string; resolvedTo: string }; notApplicableSections: string[] };
  economic: { total: { consumption: { total: number | null }; cash: { netLiquidityChange: number | null } } };
  position: { financialNetPosition: number | null; totalNetWorth: number | null };
  sections: Record<string, { status: string; reason?: string; totals: Record<string, unknown>; rows: Record<string, unknown>[] }>;
  forecast?: { completeness: string; warnings: string[] };
  warnings: { code: string; message: string }[];
  completeness: string;
}

@Injectable({ providedIn: 'root' })
export class FinancialReportApiService {
  private readonly api = inject(ApiClient);

  query(accountId: number, params: Record<string, string | number | boolean | null | undefined>): Observable<FinancialReportView> {
    return this.api.get<FinancialReportView>(`/accounts/${accountId}/reports/financial`, params);
  }

  export(accountId: number, params: Record<string, string | number | boolean | null | undefined>): Observable<Blob> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value !== null && value !== undefined && value !== '') query.set(key, String(value)); });
    return this.api.getBlob(`/accounts/${accountId}/reports/financial.xlsx?${query.toString()}`);
  }
}

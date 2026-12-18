import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { BackupStatus, DownloadedFile } from './exports.models';
import { filenameFromContentDisposition } from './file-download';

export const FINANCIAL_REPORT_FALLBACK_FILENAME = 'informe-financiero-easy-finance.xlsx';
export const BACKUP_FALLBACK_FILENAME = 'respaldo-easy-finance.zip';

/**
 * Exportaciones. Usa `HttpClient` directamente porque necesita la respuesta completa (cabecera `Content-Disposition`) y
 * `ApiClient` solo expone el cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class ExportsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}${environment.apiPrefix}`;

  /** Informe financiero general; `from`/`to` (YYYY-MM-DD) son opcionales: sin ellos, todo el histórico. */
  financialReport(accountId: number, from?: string | null, to?: string | null): Observable<DownloadedFile> {
    let params = new HttpParams();
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    return this.blob(`/accounts/${accountId}/exports/financial-report`, FINANCIAL_REPORT_FALLBACK_FILENAME, params);
  }

  backupStatus(): Observable<BackupStatus> {
    return this.http.get<BackupStatus>(`${this.baseUrl}/system/backup/status`);
  }

  backupDownload(): Observable<DownloadedFile> {
    return this.blob('/system/backup/download', BACKUP_FALLBACK_FILENAME);
  }

  private blob(path: string, fallback: string, params?: HttpParams): Observable<DownloadedFile> {
    return this.http.get(`${this.baseUrl}${path}`, { params, observe: 'response', responseType: 'blob' }).pipe(
      map((response: HttpResponse<Blob>) => ({
        blob: response.body as Blob,
        filename: filenameFromContentDisposition(response.headers.get('Content-Disposition'), fallback)
      }))
    );
  }
}

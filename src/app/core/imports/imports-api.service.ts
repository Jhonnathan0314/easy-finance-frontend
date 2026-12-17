import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { ConfirmImportRequest, ImportBatchResponse } from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { IdempotencyKeyService } from '../http/idempotency-key.service';
import { ImportTypeConfig } from './import-types';

/** Cliente genérico de importaciones: la ruta sale de la configuración del tipo (`/accounts/{id}/imports/{path}`). */
@Injectable({ providedIn: 'root' })
export class ImportsApiService {
  private readonly api = inject(ApiClient);
  private readonly keys = inject(IdempotencyKeyService);

  downloadTemplate(accountId: number, type: ImportTypeConfig): Observable<Blob> {
    return this.api.getBlob(`${this.base(accountId, type)}/template`);
  }

  preview(accountId: number, type: ImportTypeConfig, file: File): Observable<ImportBatchResponse> {
    const formData = new FormData();
    formData.append('file', file);

    return this.api.post<ImportBatchResponse, FormData>(`${this.base(accountId, type)}/preview`, formData);
  }

  /**
   * Confirma un lote. La `Idempotency-Key` se genera una vez por intento (cuenta + tipo + lote + opciones) y se reutiliza
   * en los reintentos hasta que la confirmación termina con éxito.
   */
  confirm(accountId: number, type: ImportTypeConfig, batchId: number, request: ConfirmImportRequest): Observable<ImportBatchResponse> {
    const scope = `imports-confirm:${accountId}:${type.key}:${batchId}`;
    const headers = new HttpHeaders({ 'Idempotency-Key': this.keys.key(scope, request) });

    return this.api
      .post<ImportBatchResponse, ConfirmImportRequest>(`${this.base(accountId, type)}/batches/${batchId}/confirm`, request, { headers })
      .pipe(tap({ next: () => this.keys.complete(scope, request) }));
  }

  private base(accountId: number, type: ImportTypeConfig): string {
    return `/accounts/${accountId}/imports/${type.path}`;
  }
}

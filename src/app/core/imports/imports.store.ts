import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

import { ImportBatchResponse, ImportTypeKey } from '../../shared/models';
import { IMPORT_TYPES, MAX_IMPORT_FILE_SIZE_BYTES, importTypeConfig } from './import-types';
import { ImportErrorInfo, IMPORT_ERROR_TEXT, toImportError } from './import-errors';
import { FinancialDataInvalidator } from '../state/financial-data-invalidator';
import { ImportsApiService } from './imports-api.service';

/** Estado completo de un tipo de importación; cada pestaña tiene el suyo (incluido el flag de la plantilla). */
export interface ImportTypeState {
  file: File | null;
  fileError: string | null;
  batch: ImportBatchResponse | null;
  previewing: boolean;
  confirming: boolean;
  downloadingTemplate: boolean;
  error: ImportErrorInfo | null;
  templateError: string | null;
  acceptPossibleDuplicates: boolean;
  omitInvalidRows: boolean;
}

const initialState = (): ImportTypeState => ({
  file: null,
  fileError: null,
  batch: null,
  previewing: false,
  confirming: false,
  downloadingTemplate: false,
  error: null,
  templateError: null,
  acceptPossibleDuplicates: false,
  omitInvalidRows: false
});

const initialStates = (): Record<ImportTypeKey, ImportTypeState> =>
  Object.fromEntries(IMPORT_TYPES.map((type) => [type.key, initialState()])) as Record<ImportTypeKey, ImportTypeState>;

export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

@Injectable({ providedIn: 'root' })
export class ImportsStore {
  private readonly api = inject(ImportsApiService);
  private readonly invalidator = inject(FinancialDataInvalidator);
  private accountId: number | null = null;
  private readonly states = signal<Record<ImportTypeKey, ImportTypeState>>(initialStates());

  /** Lectura reactiva del estado de un tipo. */
  stateOf(type: ImportTypeKey): ImportTypeState {
    return this.states()[type];
  }

  selectFile(accountId: number, type: ImportTypeKey, file: File | null): void {
    this.ensureAccount(accountId);
    if (!file) {
      this.patch(type, { ...initialState() });
      return;
    }
    const problem = validateFile(file);
    this.patch(type, { ...initialState(), file: problem ? null : file, fileError: problem });
  }

  setAcceptPossibleDuplicates(type: ImportTypeKey, value: boolean): void {
    this.patch(type, { acceptPossibleDuplicates: value });
  }

  setOmitInvalidRows(type: ImportTypeKey, value: boolean): void {
    this.patch(type, { omitInvalidRows: value && (this.stateOf(type).batch?.invalidRows ?? 0) > 0 });
  }

  downloadTemplate(accountId: number, type: ImportTypeKey): Observable<Blob> {
    this.ensureAccount(accountId);
    this.patch(type, { downloadingTemplate: true, templateError: null });

    return this.api.downloadTemplate(accountId, importTypeConfig(type)).pipe(
      catchError((error: unknown) => {
        this.patch(type, { templateError: 'No se pudo descargar la plantilla. Inténtalo de nuevo.' });
        return throwError(() => error);
      }),
      finalize(() => this.patch(type, { downloadingTemplate: false }))
    );
  }

  preview(accountId: number, type: ImportTypeKey): Observable<ImportBatchResponse> {
    this.ensureAccount(accountId);
    const file = this.stateOf(type).file;

    if (!file) {
      return this.failLocal(type, 'IMPORT_FILE_REQUIRED');
    }
    this.patch(type, { previewing: true, error: null, batch: null, acceptPossibleDuplicates: false, omitInvalidRows: false });

    return this.api.preview(accountId, importTypeConfig(type), file).pipe(
      tap((batch) => this.patch(type, { batch })),
      catchError((error: unknown) => this.handleError(type, error)),
      finalize(() => this.patch(type, { previewing: false }))
    );
  }

  /** Confirma el lote vigente con las opciones marcadas. Un reintento tras fallo reutiliza la misma Idempotency-Key. */
  confirm(accountId: number, type: ImportTypeKey): Observable<ImportBatchResponse> {
    this.ensureAccount(accountId);
    const state = this.stateOf(type);
    const batch = state.batch;

    if (state.confirming) {
      return this.failLocal(type, 'IMPORT_CONFIRM_IN_PROGRESS', false);
    }
    if (!batch || batch.status !== 'PREVIEW') {
      return this.failLocal(type, 'IMPORT_NOT_CONFIRMABLE');
    }
    // Omitir filas exige autorización explícita: solo se envía true con la casilla marcada y filas inválidas en el lote.
    const omitInvalidRows = state.omitInvalidRows === true && batch.invalidRows > 0;
    this.patch(type, { confirming: true, error: null });

    return this.api
      .confirm(accountId, importTypeConfig(type), batch.batchId, {
        acceptPossibleDuplicates: state.acceptPossibleDuplicates,
        omitInvalidRows
      })
      .pipe(
        tap((confirmed) => {
          this.patch(type, { batch: confirmed });
          if (type === 'incomes') {
            this.invalidator.invalidateAfterIncomeChange();
          }
        }),
        catchError((error: unknown) => this.handleError(type, error)),
        finalize(() => this.patch(type, { confirming: false }))
      );
  }

  /** «Cargar otro archivo»: limpia todo el estado del tipo. */
  reset(type: ImportTypeKey): void {
    this.patch(type, initialState());
  }

  clear(): void {
    this.accountId = null;
    this.states.set(initialStates());
  }

  private ensureAccount(accountId: number): void {
    if (this.accountId !== accountId) {
      this.accountId = accountId;
      this.states.set(initialStates());
    }
  }

  private patch(type: ImportTypeKey, change: Partial<ImportTypeState>): void {
    this.states.update((states) => ({ ...states, [type]: { ...states[type], ...change } }));
  }

  private handleError(type: ImportTypeKey, error: unknown): Observable<never> {
    this.patch(type, { error: toImportError(error) });
    return throwError(() => error);
  }

  private failLocal(type: ImportTypeKey, code: string, show = true): Observable<never> {
    const error = { code, message: IMPORT_ERROR_TEXT[code] };
    if (show) {
      this.patch(type, { error });
    }
    return throwError(() => error);
  }
}

function validateFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    return IMPORT_ERROR_TEXT['IMPORT_FILE_CLIENT_INVALID_TYPE'];
  }
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return `El archivo pesa ${formatFileSize(file.size)} y el máximo permitido es ${formatFileSize(MAX_IMPORT_FILE_SIZE_BYTES)}.`;
  }
  if (file.size === 0) {
    return 'El archivo está vacío.';
  }
  return null;
}

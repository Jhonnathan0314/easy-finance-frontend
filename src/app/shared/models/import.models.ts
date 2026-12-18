/** Tipos de importación (clave interna de pantalla). La ruta del endpoint vive en `core/imports/import-types.ts`. */
export type ImportTypeKey = 'expenses' | 'incomes' | 'debts' | 'budgets' | 'categories' | 'payment-methods';

export type ImportBatchType = 'EXPENSES' | 'INCOMES' | 'DEBTS' | 'BUDGETS' | 'CATEGORIES' | 'PAYMENT_METHODS';
export type ImportBatchStatus = 'PREVIEW' | 'CONFIRMED';

export interface ImportRowIssue {
  column: string | null;
  code: string;
  message: string;
}

export interface ImportRowWarning {
  code: string;
  message: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: ImportRowIssue[];
  warnings: ImportRowWarning[];
  values: Record<string, string>;
}

export interface ImportAlreadyImported {
  batchId: number;
  confirmedAt: string;
}

export interface ImportResultSummary {
  imported: number;
  omitted: number;
  rejected: number;
}

export interface ImportBatchResponse {
  batchId: number;
  importType: ImportBatchType;
  status: ImportBatchStatus;
  fileName: string;
  fileSha256: string;
  createdAt: string;
  expiresAt: string | null;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  possibleDuplicateRows: number;
  alreadyImported: ImportAlreadyImported | null;
  rows: ImportPreviewRow[];
  result: ImportResultSummary | null;
}

export interface ConfirmImportRequest {
  acceptPossibleDuplicates: boolean;
  omitInvalidRows: boolean;
}

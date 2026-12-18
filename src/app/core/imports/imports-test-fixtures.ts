import { ImportBatchResponse, ImportPreviewRow } from '../../shared/models';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function xlsx(name = 'gastos.xlsx', size?: number): File {
  const file = new File(['excel'], name, { type: XLSX_TYPE });
  if (size !== undefined) {
    Object.defineProperty(file, 'size', { value: size });
  }
  return file;
}

export function row(rowNumber: number, overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return { rowNumber, valid: true, errors: [], warnings: [], values: { Fecha: '2026-05-12', Descripción: 'Almuerzo', Monto: '12000', EstadoPago: 'PENDING' }, ...overrides };
}

export function batch(overrides: Partial<ImportBatchResponse> = {}): ImportBatchResponse {
  return {
    batchId: 9,
    importType: 'EXPENSES',
    status: 'PREVIEW',
    fileName: 'gastos.xlsx',
    fileSha256: 'abc',
    createdAt: '2026-12-17T10:00:00Z',
    expiresAt: null,
    totalRows: 1,
    validRows: 1,
    invalidRows: 0,
    possibleDuplicateRows: 0,
    alreadyImported: null,
    rows: [row(2)],
    result: null,
    ...overrides
  };
}

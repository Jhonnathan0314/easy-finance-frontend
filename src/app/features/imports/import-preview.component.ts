import { Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';

import { rowIssueText } from '../../core/imports/import-errors';
import { ImportTypeConfig } from '../../core/imports/import-types';
import { ImportBatchResponse, ImportPreviewRow } from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';

type RowFilter = 'all' | 'valid' | 'invalid' | 'duplicates';

interface IssueItem {
  row: number;
  column: string;
  reason: string;
}

/** Resumen, errores/advertencias y tabla de filas de una previsualización (genérico para todos los tipos). */
@Component({
  selector: 'ef-import-preview',
  standalone: true,
  styleUrl: './import-preview.component.scss',
  template: `
    @let b = batch();
    <section class="panel summary" aria-labelledby="summary-title">
      <h3 id="summary-title" #issuesHeading tabindex="-1">Resumen de la previsualización</h3>
      <p class="muted">Archivo: {{ b.fileName }}</p>
      <dl class="summary-grid">
        <div><dt>Filas totales</dt><dd>{{ b.totalRows }}</dd></div>
        <div><dt>Filas válidas</dt><dd>{{ b.validRows }}</dd></div>
        <div [class.has-errors]="b.invalidRows > 0"><dt>Filas con errores</dt><dd>{{ b.invalidRows }}</dd></div>
        <div [class.has-warnings]="b.possibleDuplicateRows > 0"><dt>Posibles duplicadas</dt><dd>{{ b.possibleDuplicateRows }}</dd></div>
      </dl>
    </section>

    @if (errorItems().length) {
      <section class="panel issues error" aria-labelledby="errors-title">
        <h3 id="errors-title">Errores ({{ errorItems().length }})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th scope="col">Fila</th><th scope="col">Columna</th><th scope="col">Motivo</th></tr></thead>
            <tbody>
              @for (item of errorItems(); track $index) {
                <tr><td>{{ item.row }}</td><td>{{ item.column }}</td><td>{{ item.reason }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }

    @if (warningItems().length) {
      <section class="panel issues warning" aria-labelledby="warnings-title">
        <h3 id="warnings-title">Posibles duplicados ({{ warningItems().length }})</h3>
        <p class="muted">No son errores: son filas que se parecen a información que ya existe.</p>
        <ul>
          @for (item of warningItems(); track $index) {
            <li><strong>Fila {{ item.row }}:</strong> {{ item.reason }}</li>
          }
        </ul>
      </section>
    }

    <section class="panel rows-panel" aria-labelledby="rows-title">
      <div class="rows-heading">
        <h3 id="rows-title">Filas del archivo</h3>
        <div class="filters" role="group" aria-label="Filtrar filas">
          @for (option of filters; track option.key) {
            <button type="button" [attr.aria-pressed]="filter() === option.key" [class.active]="filter() === option.key" (click)="filter.set(option.key)">
              {{ option.label }}
            </button>
          }
        </div>
      </div>
      @if (!visibleRows().length) {
        <p class="muted">No hay filas para este filtro.</p>
      } @else {
        <div class="table-wrap">
          <table>
            <caption class="sr-only">Filas de {{ config().label.toLowerCase() }} y su estado</caption>
            <thead>
              <tr>
                <th scope="col">Fila</th>
                @for (column of columns(); track column.key) {
                  <th scope="col">{{ column.label }}</th>
                }
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (row of visibleRows(); track row.rowNumber) {
                <tr [class.invalid]="!row.valid" [class.duplicate]="row.valid && row.warnings.length">
                  <td>{{ row.rowNumber }}</td>
                  @for (column of columns(); track column.key) {
                    <td>{{ cell(row, column.key) }}</td>
                  }
                  <td>
                    @if (!row.valid) {
                      <span class="badge danger">Con errores</span>
                    } @else if (row.warnings.length) {
                      <span class="badge warn">Posible duplicado</span>
                    } @else {
                      <span class="badge success">Válida</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `
})
export class ImportPreviewComponent {
  readonly batch = input.required<ImportBatchResponse>();
  readonly config = input.required<ImportTypeConfig>();
  readonly filter = signal<RowFilter>('all');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('issuesHeading');

  readonly filters: { key: RowFilter; label: string }[] = [
    { key: 'all', label: 'Todas' },
    { key: 'valid', label: 'Válidas' },
    { key: 'invalid', label: 'Con errores' },
    { key: 'duplicates', label: 'Posibles duplicadas' }
  ];

  readonly visibleRows = computed(() => {
    const rows = this.batch().rows;
    switch (this.filter()) {
      case 'valid':
        return rows.filter((row) => row.valid);
      case 'invalid':
        return rows.filter((row) => !row.valid);
      case 'duplicates':
        return rows.filter((row) => row.warnings.length > 0);
      default:
        return rows;
    }
  });

  /** Columnas configuradas presentes en los datos, más cualquier columna extra que traiga la plantilla. */
  readonly columns = computed(() => {
    const keys = new Set(this.batch().rows.flatMap((row) => Object.keys(row.values ?? {})));
    const configured = this.config().columns.filter((column) => keys.has(column.key));
    const known = new Set(configured.map((column) => column.key));
    const extras = [...keys].filter((key) => !known.has(key)).map((key) => ({ key, label: key }));

    return [...configured.map((column) => ({ key: column.key, label: column.label })), ...extras];
  });

  readonly errorItems = computed<IssueItem[]>(() =>
    this.batch().rows.flatMap((row) =>
      row.errors.map((error) => ({ row: row.rowNumber, column: error.column ? this.columnLabel(error.column) : 'Fila completa', reason: rowIssueText(error.code, error.message) }))
    )
  );

  readonly warningItems = computed<IssueItem[]>(() =>
    this.batch().rows.flatMap((row) =>
      row.warnings.map((warning) => ({ row: row.rowNumber, column: '', reason: rowIssueText(warning.code, warning.message, 'Posible duplicado.') }))
    )
  );

  /** Lleva el foco al resumen para que lectores de pantalla anuncien los errores recién mostrados. */
  focusIssues(): void {
    this.heading()?.nativeElement.focus();
  }

  cell(row: ImportPreviewRow, key: string): string {
    const value = row.values?.[key];
    if (value === undefined || value === null || value === '') {
      return '—';
    }
    return /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$|^(PENDING|PARTIAL|PAID|ACTIVE|CANCELLED|INSTALLMENT)$/.test(value) ? enumLabel(value) : value;
  }

  private columnLabel(key: string): string {
    return this.config().columns.find((column) => column.key === key)?.label ?? key;
  }
}

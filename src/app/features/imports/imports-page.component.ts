import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { ImportsStore } from '../../core/imports/imports.store';
import { AccountStore } from '../../core/state/account.store';
import {
  AnnualBudgetImportResponseDto,
  ApiErrorResponse,
  CategoryImportResponseDto,
  DebtImportResponseDto,
  ExpenseImportRowResponseDto,
  ImportRowErrorDto,
  IncomeImportResponseDto,
  PaymentMethodImportResponseDto
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { DateTimeEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { UNKNOWN_TEXT, formatMoney } from '../../shared/format/format';
import { serverMessageOrGeneric, warningFallback } from '../../core/errors/error-text';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';

type RowFilter = 'all' | 'valid' | 'invalid';
type ImportMode = 'expenses' | 'incomes' | 'categories' | 'paymentMethods' | 'budgets' | 'debts';
type NormalizedImportRowError = { column: string; code: string; message: string };
type StatelessImportResult =
  | IncomeImportResponseDto
  | CategoryImportResponseDto
  | PaymentMethodImportResponseDto
  | AnnualBudgetImportResponseDto
  | DebtImportResponseDto;

export const MAX_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const EXPENSE_IMPORT_TEMPLATE_FILENAME = 'easy-finance-expense-import-template.xlsx';
export const INCOME_IMPORT_TEMPLATE_FILENAME = 'easy-finance-income-import-template.xlsx';
export const CATEGORY_IMPORT_TEMPLATE_FILENAME = 'easy-finance-category-import-template.xlsx';
export const PAYMENT_METHOD_IMPORT_TEMPLATE_FILENAME = 'easy-finance-payment-method-import-template.xlsx';
export const ANNUAL_BUDGET_IMPORT_TEMPLATE_FILENAME = 'easy-finance-annual-budget-import-template.xlsx';
export const DEBT_IMPORT_TEMPLATE_FILENAME = 'easy-finance-debt-import-template.xlsx';

@Component({
  selector: 'ef-imports-page',
  standalone: true,
  imports: [DateTimeEsPipe, MoneyPipe, RouterLink],
  styleUrl: './imports-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Importaciones</h1>
          <p class="page-subtitle">Importaciones de la cuenta {{ accountId() }}.</p>
        </div>
      </div>

      <div class="mode-tabs" role="tablist" aria-label="Tipo de importacion">
        <button type="button" [class.active]="activeMode() === 'expenses'" (click)="activeMode.set('expenses')">Gastos</button>
        <button type="button" [class.active]="activeMode() === 'incomes'" (click)="activeMode.set('incomes')">Ingresos</button>
        <button type="button" [class.active]="activeMode() === 'categories'" (click)="activeMode.set('categories')">Categorías</button>
        <button type="button" [class.active]="activeMode() === 'paymentMethods'" (click)="activeMode.set('paymentMethods')">
          Medios de pago
        </button>
        <button type="button" [class.active]="activeMode() === 'budgets'" (click)="activeMode.set('budgets')">Presupuestos</button>
        <button type="button" [class.active]="activeMode() === 'debts'" (click)="activeMode.set('debts')">Deudas</button>
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las importaciones de gasto están bloqueadas.</div>
      }

      @if (activeMode() === 'expenses') {
      <section class="panel instructions">
        <div>
          <h2>Importar gastos desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of requiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>La plantilla se genera con las categorías de gasto y medios de pago activos de esta cuenta.</p>
          <button type="button" (click)="downloadTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla Excel' }}
          </button>
        </div>
        @if (importsStore.templateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Solo .xlsx, máximo 5MB y máximo 1500 filas.</li>
          <li>La categoría debe existir, estar activa y ser de gasto.</li>
          <li>MedioPago debe existir y estar activo.</li>
          <li>EstadoPago: PENDING, PARTIAL, IN_POCKET, PAID.</li>
          <li>Opcionalmente puedes asociar una fila a pago de deuda con AplicaPagoDeuda, Deuda, TipoPagoDeuda y NotasPagoDeuda.</li>
          <li>Filas invalidas se reportan y no se importan.</li>
          <li>Confirmar importa solo filas validas y registra pagos de deuda cuando aplique.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input #fileInput type="file" accept=".xlsx" (change)="onFileSelected($event)" [disabled]="!canWrite()">
        </label>

        @if (importsStore.selectedFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearFile(fileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (fileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          <button class="button" type="button" (click)="preview()" [disabled]="!canPreview()">
            {{ importsStore.isPreviewing() ? 'Generando preview...' : 'Preview' }}
          </button>
          @if (hasImportState()) {
            <button type="button" (click)="clearImport(fileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error) }}</span>
        </div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (!importsStore.currentBatch() && !importsStore.isPreviewing()) {
        <div class="panel empty-state">
          <h2>Sin preview cargado</h2>
          <p>El preview valida el archivo y muestra que filas se podran importar antes de crear gastos.</p>
        </div>
      }

      @if (importsStore.isLoading()) {
        <div class="panel">Cargando batch...</div>
      }

      @if (importsStore.currentBatch(); as batch) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ batch.originalFilename }}</h2>
              <p>Batch {{ batch.batchId }} - {{ enumLabel(batch.status) }}</p>
            </div>
            @if (batch.confirmedAt) {
              <span class="badge success">Confirmado {{ batch.confirmedAt | dateTimeEs }}</span>
            } @else {
              <span class="badge">{{ enumLabel(batch.status) }}</span>
            }
          </div>

          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ batch.totalRows }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ batch.validRows }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ batch.invalidRows }}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{{ enumLabel(batch.status) }}</dd>
            </div>
          </dl>

          @if (hasCatalogErrors()) {
            <div class="catalog-cta">
              Hay errores frecuentes de categoria o medio de pago.
              <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Revisar catálogos</a>
            </div>
          }

          <div class="confirm-row">
            @if (batch.status === 'PREVIEW') {
              <button class="button btn-success" type="button" (click)="confirm(batch.batchId)" [disabled]="!canConfirm()">
                {{ importsStore.isConfirming() ? 'Confirmando...' : 'Confirmar importacion' }}
              </button>
            } @else if (batch.status === 'CONFIRMED') {
              <span class="badge success">Importacion confirmada</span>
            }
          </div>
        </section>

        <section class="panel rows-panel">
          <div class="rows-heading">
            <h2>Filas del preview</h2>
            <div class="tabs" role="tablist" aria-label="Filtro de filas">
              <button type="button" [class.active]="rowFilter() === 'all'" (click)="rowFilter.set('all')">Todas</button>
              <button type="button" [class.active]="rowFilter() === 'valid'" (click)="rowFilter.set('valid')">Validas</button>
              <button type="button" [class.active]="rowFilter() === 'invalid'" (click)="rowFilter.set('invalid')">Invalidas</button>
            </div>
          </div>

          @if (!filteredRows().length) {
            <p class="muted">No hay filas para este filtro.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fila</th>
                    <th>Fecha</th>
                    <th>Descripción</th>
                    <th>Participante</th>
                    <th>Monto</th>
                    <th>Categoría</th>
                    <th>Medio pago</th>
                    <th>Estado pago</th>
                    <th>Pago deuda</th>
                    <th>Deuda</th>
                    <th>Tipo pago deuda</th>
                    <th>Notas deuda</th>
                    <th>Resultado</th>
                    <th>Valid</th>
                    <th>Errores</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of filteredRows(); track row.id) {
                    <tr [class.invalid]="!row.valid">
                      <td>{{ row.rowNumber }}</td>
                      <td>{{ row.expenseDate || 'Sin información' }}</td>
                      <td>{{ row.description || 'Sin información' }}</td>
                      <td>{{ participantLabel(row, batch.participantId) }}</td>
                      <td>
                        @if (row.amount !== null && row.amount !== undefined) {
                          {{ row.amount | money }}
                        } @else {
                          -
                        }
                      </td>
                      <td>{{ row.categoryName || categoryLabel(row.categoryId) }}</td>
                      <td>{{ row.paymentMethodName || paymentMethodLabel(row.paymentMethodId) }}</td>
                      <td>{{ row.paymentState ? enumLabel(row.paymentState) : 'Sin información' }}</td>
                      <td>
                        <span class="badge" [class.debt]="row.appliesDebtPayment">
                          {{ row.appliesDebtPayment ? 'SI' : 'NO' }}
                        </span>
                      </td>
                      <td>{{ debtLabel(row) }}</td>
                      <td>{{ row.debtPaymentType ? enumLabel(row.debtPaymentType) : 'Sin información' }}</td>
                      <td>{{ row.debtPaymentNotes || 'Sin información' }}</td>
                      <td>
                        @if (row.createdDebtPaymentId) {
                          <span class="badge success">Pago deuda #{{ row.createdDebtPaymentId }}</span>
                        } @else if (row.createdExpenseId) {
                          <span class="badge success">Gasto #{{ row.createdExpenseId }}</span>
                        } @else {
                          -
                        }
                      </td>
                      <td>
                        <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                          {{ row.valid ? 'VALID' : 'INVALID' }}
                        </span>
                      </td>
                      <td>
                        @if (rowErrors(row).length) {
                          <ul class="row-errors">
                            @for (error of rowErrors(row); track error.column + error.code + error.message) {
                              <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                            }
                          </ul>
                        } @else {
                          -
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
      } @else if (activeMode() === 'incomes') {
      <section class="panel instructions">
        <div>
          <h2>Importar ingresos desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of incomeRequiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>La plantilla se genera con las categorías de ingreso activas de esta cuenta.</p>
          <button type="button" (click)="downloadIncomeTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla de ingresos' }}
          </button>
        </div>
        @if (importsStore.incomeTemplateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Solo .xlsx, máximo 5MB y máximo 1000 filas.</li>
          <li>Columnas requeridas: Fecha, Descripción, Categoría, Monto.</li>
          <li>Si alguna fila es invalida, no se crea ningun ingreso.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input #incomeFileInput type="file" accept=".xlsx" (change)="onIncomeFileSelected($event)" [disabled]="!canWrite()">
        </label>

        @if (importsStore.selectedIncomeFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearIncomeFile(incomeFileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (incomeFileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          @if (!importsStore.currentIncomeImportPreview()) {
            <button class="button" type="button" (click)="previewIncomes()" [disabled]="!canPreviewIncomes()">
              {{ importsStore.isPreviewingIncome() ? 'Generando preview...' : 'Preview' }}
            </button>
          }
          @if (hasIncomeImportState()) {
            <button type="button" (click)="clearIncomeImport(incomeFileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.incomeError(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyIncomeError(error) }}</span>
        </div>
      }

      @if (incomeSuccessMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (incomePreviewView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Preview de ingresos' }}</h2>
              <p>Previsualización de ingresos. No guarda ningún dato.</p>
            </div>
            <span class="badge">Previsualizar</span>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ validRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>
          <div class="confirm-row">
            <button class="button btn-success" type="button" (click)="importIncomes()" [disabled]="!canImportIncomes()">
              {{ importsStore.isImportingIncome() ? 'Confirmando...' : 'Confirmar importacion' }}
            </button>
          </div>
        </section>

        <section class="panel rows-panel">
          <h2>Filas del preview</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Fecha</th>
                  <th>Descripción</th>
                  <th>Participante</th>
                  <th>Monto</th>
                  <th>Categoría</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['incomeDate', 'Fecha', 'fecha']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>{{ amountLabel(row, ['amount', 'Monto', 'monto']) }}</td>
                    <td>{{ displayValue(row, ['categoryName', 'Categoría', 'Categoría', 'categoria'], categoryLabel(row.categoryId)) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (incomeResultView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Importacion de ingresos' }}</h2>
              <p>Resultado de importacion de ingresos</p>
            </div>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Creados</dt>
              <dd>{{ createdCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidos</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>

          @if (invalidRows(view.result) > 0) {
            <div class="panel warning-panel">
              No se creo ningun ingreso. Corrige el archivo y vuelve a cargarlo.
            </div>
          }
        </section>

        <section class="panel rows-panel">
          <h2>Filas procesadas</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Fecha</th>
                  <th>Descripción</th>
                  <th>Participante</th>
                  <th>Monto</th>
                  <th>Categoría</th>
                  <th>Resultado</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['incomeDate', 'Fecha', 'fecha']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>{{ amountLabel(row, ['amount', 'Monto', 'monto']) }}</td>
                    <td>{{ displayValue(row, ['categoryName', 'Categoría', 'Categoría', 'categoria'], categoryLabel(row.categoryId)) }}</td>
                    <td>
                      @if (row.createdIncomeId) {
                        <span class="badge success">Ingreso #{{ row.createdIncomeId }}</span>
                      } @else {
                        -
                      }
                    </td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else if (!importsStore.isImportingIncome() && !importsStore.isPreviewingIncome()) {
        <div class="panel empty-state">
          <h2>Sin importacion de ingresos</h2>
          <p>Sube un Excel, genera un preview y luego importa los ingresos.</p>
        </div>
      }
      } @else if (activeMode() === 'categories') {
      <section class="panel instructions">
        <div>
          <h2>Importar categorías desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of categoryRequiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>La plantilla se genera para importar categorías de gasto e ingreso.</p>
          <button type="button" (click)="downloadCategoryTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla de categorías' }}
          </button>
        </div>
        @if (importsStore.categoryTemplateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Solo .xlsx, máximo 5MB y máximo 1000 filas.</li>
          <li>Columnas requeridas: Nombre y Tipo.</li>
          <li>Tipo acepta: Gasto, Ingreso, EXPENSE o INCOME.</li>
          <li>Si alguna fila es invalida, no se crea ninguna categoría.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input
            #categoryFileInput
            type="file"
            accept=".xlsx"
            (change)="onCategoryFileSelected($event)"
            [disabled]="!canWrite()"
          >
        </label>

        @if (importsStore.selectedCategoryFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearCategoryFile(categoryFileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (categoryFileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          @if (!importsStore.currentCategoryImportPreview()) {
            <button class="button" type="button" (click)="previewCategories()" [disabled]="!canPreviewCategories()">
              {{ importsStore.isPreviewingCategory() ? 'Generando preview...' : 'Preview' }}
            </button>
          }
          @if (hasCategoryImportState()) {
            <button type="button" (click)="clearCategoryImport(categoryFileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.categoryError(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyCategoryError(error) }}</span>
        </div>
      }

      @if (categorySuccessMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (categoryPreviewView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Preview de categorías' }}</h2>
              <p>Previsualización de categorías. No guarda ningún dato.</p>
            </div>
            <span class="badge">Previsualizar</span>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ validRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>
          <div class="confirm-row">
            <button class="button btn-success" type="button" (click)="importCategories()" [disabled]="!canImportCategories()">
              {{ importsStore.isImportingCategory() ? 'Confirmando...' : 'Confirmar importacion' }}
            </button>
          </div>
        </section>

        <section class="panel rows-panel">
          <h2>Filas del preview</h2>
          <div class="table-wrap compact-table">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th>Tipo</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ enumDisplayValue(row, ['type', 'Tipo', 'tipo']) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (categoryResultView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Importacion de categorías' }}</h2>
              <p>Resultado de importacion de categorías</p>
            </div>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Creadas</dt>
              <dd>{{ createdCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>

          @if (invalidRows(view.result) > 0) {
            <div class="panel warning-panel">
              No se creo ninguna categoria. Corrige el archivo y vuelve a cargarlo.
            </div>
          }
        </section>

        <section class="panel rows-panel">
          <h2>Filas procesadas</h2>
          <div class="table-wrap compact-table">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th>Tipo</th>
                  <th>Resultado</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ enumDisplayValue(row, ['type', 'Tipo', 'tipo']) }}</td>
                    <td>
                      @if (row.createdCategoryId) {
                        <span class="badge success">Categoría #{{ row.createdCategoryId }}</span>
                      } @else {
                        -
                      }
                    </td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else if (!importsStore.isImportingCategory() && !importsStore.isPreviewingCategory()) {
        <div class="panel empty-state">
          <h2>Sin importacion de categorías</h2>
          <p>Sube un Excel, genera un preview y luego importa las categorías.</p>
        </div>
      }
      } @else if (activeMode() === 'paymentMethods') {
      <section class="panel instructions">
        <div>
          <h2>Importar medios de pago desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of paymentMethodRequiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>La plantilla se genera para importar medios de pago de la cuenta.</p>
          <button type="button" (click)="downloadPaymentMethodTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla de medios de pago' }}
          </button>
        </div>
        @if (importsStore.paymentMethodTemplateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Solo .xlsx, máximo 5MB y máximo 1000 filas.</li>
          <li>Columnas requeridas: Nombre y Tipo.</li>
          <li>Si alguna fila tiene error, no se crea ningun medio de pago.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input
            #paymentMethodFileInput
            type="file"
            accept=".xlsx"
            (change)="onPaymentMethodFileSelected($event)"
            [disabled]="!canWrite()"
          >
        </label>

        @if (importsStore.selectedPaymentMethodFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearPaymentMethodFile(paymentMethodFileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (paymentMethodFileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          @if (!importsStore.currentPaymentMethodImportPreview()) {
            <button class="button" type="button" (click)="previewPaymentMethods()" [disabled]="!canPreviewPaymentMethods()">
              {{ importsStore.isPreviewingPaymentMethod() ? 'Generando preview...' : 'Preview' }}
            </button>
          }
          @if (hasPaymentMethodImportState()) {
            <button type="button" (click)="clearPaymentMethodImport(paymentMethodFileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.paymentMethodError(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyPaymentMethodError(error) }}</span>
        </div>
      }

      @if (paymentMethodSuccessMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (paymentMethodPreviewView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Preview de medios de pago' }}</h2>
              <p>Previsualización de medios de pago. No guarda ningún dato.</p>
            </div>
            <span class="badge">Previsualizar</span>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ validRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>
          <div class="confirm-row">
            <button class="button btn-success" type="button" (click)="importPaymentMethods()" [disabled]="!canImportPaymentMethods()">
              {{ importsStore.isImportingPaymentMethod() ? 'Confirmando...' : 'Confirmar importacion' }}
            </button>
          </div>
        </section>

        <section class="panel rows-panel">
          <h2>Filas del preview</h2>
          <div class="table-wrap compact-table">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th>Tipo</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ enumDisplayValue(row, ['type', 'Tipo', 'tipo']) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (paymentMethodResultView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Importacion de medios de pago' }}</h2>
              <p>Resultado de importacion de medios de pago</p>
            </div>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Creados</dt>
              <dd>{{ createdCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidos</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>

          @if (invalidRows(view.result) > 0) {
            <div class="panel warning-panel">
              No se creo ningun medio de pago. Corrige el archivo y vuelve a cargarlo.
            </div>
          }
        </section>

        <section class="panel rows-panel">
          <h2>Filas procesadas</h2>
          <div class="table-wrap compact-table">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th>Tipo</th>
                  <th>Resultado</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ displayValue(row, ['description', 'Descripción', 'Descripción', 'descripcion']) }}</td>
                    <td>{{ enumDisplayValue(row, ['type', 'Tipo', 'tipo']) }}</td>
                    <td>
                      @if (row.createdPaymentMethodId) {
                        <span class="badge success">Medio #{{ row.createdPaymentMethodId }}</span>
                      } @else {
                        -
                      }
                    </td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else if (!importsStore.isImportingPaymentMethod() && !importsStore.isPreviewingPaymentMethod()) {
        <div class="panel empty-state">
          <h2>Sin importacion de medios de pago</h2>
          <p>Sube un Excel, genera un preview y luego importa los medios de pago.</p>
        </div>
      }
      } @else if (activeMode() === 'budgets') {
      <section class="panel instructions">
        <div>
          <h2>Importar presupuesto anual desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of annualBudgetRequiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>Usa Mes = Todos para aplicar a todo el año. Usa un mes especifico para reemplazar ese valor solo en ese mes.</p>
          <button type="button" (click)="downloadAnnualBudgetTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla de presupuestos' }}
          </button>
        </div>
        @if (importsStore.annualBudgetTemplateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Columnas: Año, Mes, NombrePresupuesto, Categoría, NombreSubpresupuesto, Valor.</li>
          <li>Si alguna fila tiene error, no se crea ningun presupuesto.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input
            #annualBudgetFileInput
            type="file"
            accept=".xlsx"
            (change)="onAnnualBudgetFileSelected($event)"
            [disabled]="!canWrite()"
          >
        </label>

        @if (importsStore.selectedAnnualBudgetFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearAnnualBudgetFile(annualBudgetFileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (annualBudgetFileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          @if (!importsStore.currentAnnualBudgetImportPreview()) {
            <button class="button" type="button" (click)="previewAnnualBudget()" [disabled]="!canPreviewAnnualBudget()">
              {{ importsStore.isPreviewingAnnualBudget() ? 'Generando preview...' : 'Preview' }}
            </button>
          }
          @if (hasAnnualBudgetImportState()) {
            <button type="button" (click)="clearAnnualBudgetImport(annualBudgetFileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.annualBudgetError(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyAnnualBudgetError(error) }}</span>
        </div>
      }

      @if (annualBudgetSuccessMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (annualBudgetPreviewView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Preview de presupuesto anual' }}</h2>
              <p>Previsualización de presupuesto anual. No guarda ningún dato.</p>
            </div>
            <span class="badge">Previsualizar</span>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ validRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>
          <div class="confirm-row">
            <button class="button btn-success" type="button" (click)="importAnnualBudget()" [disabled]="!canImportAnnualBudget()">
              {{ importsStore.isImportingAnnualBudget() ? 'Confirmando...' : 'Confirmar importacion' }}
            </button>
          </div>
        </section>

        <section class="panel rows-panel">
          <h2>Filas del preview</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>AÃ±o</th>
                  <th>Mes</th>
                  <th>Meses aplicados</th>
                  <th>Presupuesto</th>
                  <th>Categoría</th>
                  <th>Subpresupuesto</th>
                  <th>Participante</th>
                  <th>Valor</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['year', 'AÃ±o', 'Ano', 'anio']) }}</td>
                    <td>{{ displayValue(row, ['month', 'Mes', 'mes']) }}</td>
                    <td>{{ appliedMonthsLabel(row) }}</td>
                    <td>{{ displayValue(row, ['budgetName', 'NombrePresupuesto', 'nombrePresupuesto']) }}</td>
                    <td>{{ displayValue(row, ['categoryName', 'Categoría', 'CategorÃ­a', 'categoria'], categoryLabel(row.categoryId)) }}</td>
                    <td>{{ displayValue(row, ['subBudgetName', 'NombreSubpresupuesto', 'nombreSubpresupuesto']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>{{ amountLabel(row, ['plannedAmount', 'Valor', 'valor']) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (annualBudgetResultView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Importacion de presupuesto anual' }}</h2>
              <p>Resultado de importacion de presupuesto anual</p>
            </div>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Presupuestos creados</dt>
              <dd>{{ createdBudgetsCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Subpresupuestos creados</dt>
              <dd>{{ createdSubBudgetsCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidos</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>

          @if (invalidRows(view.result) > 0) {
            <div class="panel warning-panel">
              No se creo ningun presupuesto. Corrige el archivo y vuelve a cargarlo.
            </div>
          }
        </section>

        <section class="panel rows-panel">
          <h2>Filas procesadas</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Año</th>
                  <th>Mes</th>
                  <th>Presupuesto</th>
                  <th>Categoría</th>
                  <th>Subpresupuesto</th>
                  <th>Participante</th>
                  <th>Valor</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['year', 'AÃ±o', 'Ano', 'anio']) }}</td>
                    <td>{{ displayValue(row, ['month', 'Mes', 'mes']) }}</td>
                    <td>{{ displayValue(row, ['budgetName', 'NombrePresupuesto', 'nombrePresupuesto']) }}</td>
                    <td>{{ displayValue(row, ['categoryName', 'Categoría', 'CategorÃ­a', 'categoria'], categoryLabel(row.categoryId)) }}</td>
                    <td>{{ displayValue(row, ['subBudgetName', 'NombreSubpresupuesto', 'nombreSubpresupuesto']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>{{ amountLabel(row, ['plannedAmount', 'Valor', 'valor']) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else if (!importsStore.isImportingAnnualBudget() && !importsStore.isPreviewingAnnualBudget()) {
        <div class="panel empty-state">
          <h2>Sin importacion de presupuestos</h2>
          <p>Sube un Excel, genera un preview y luego importa el presupuesto anual.</p>
        </div>
      }
      } @else if (activeMode() === 'debts') {
      <section class="panel instructions">
        <div>
          <h2>Importar deudas desde Excel</h2>
          <p>Usa un archivo .xlsx con estas cabeceras exactas:</p>
          <div class="headers-list">
            @for (header of debtRequiredHeaders; track header) {
              <span>{{ header }}</span>
            }
          </div>
        </div>
        <div class="template-download">
          <p>La plantilla incluye los participantes activos de esta cuenta como lista desplegable.</p>
          <button type="button" (click)="downloadDebtTemplate()" [disabled]="importsStore.isDownloadingTemplate()">
            {{ importsStore.isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla de deudas' }}
          </button>
        </div>
        @if (importsStore.debtTemplateDownloadError(); as templateError) {
          <p class="form-error" role="alert">{{ templateError }}</p>
        }
        <ul>
          <li>Solo .xlsx, máximo 5MB y máximo 1000 filas.</li>
          <li>Columnas requeridas: Nombre, Capital, FechaInicio. El resto son opcionales.</li>
          <li>NumeroCuotas y ValorCuota deben completarse juntos, o ambos vacios.</li>
          <li>SaldoPendiente es opcional: representa cuanto queda pendiente hoy, util al migrar una deuda que ya se viene pagando. Si se deja vacio, la deuda inicia con el capital completo pendiente.</li>
          <li>Solo crea deudas manuales. Las deudas derivadas de gastos en cuotas no se pueden importar.</li>
          <li>Si alguna fila es invalida, no se crea ninguna deuda.</li>
        </ul>
      </section>

      <section class="panel upload-panel">
        <label class="file-field">
          <span>Archivo Excel</span>
          <input #debtFileInput type="file" accept=".xlsx" (change)="onDebtFileSelected($event)" [disabled]="!canWrite()">
        </label>

        @if (importsStore.selectedDebtFile(); as file) {
          <div class="selected-file">
            <strong>{{ file.name }}</strong>
            <span>{{ fileSizeLabel(file.size) }}</span>
            <button class="btn-danger" type="button" (click)="clearDebtFile(debtFileInput)">Quitar</button>
          </div>
        } @else {
          <p class="muted">Selecciona un archivo .xlsx para generar el preview.</p>
        }

        @if (debtFileError(); as error) {
          <p class="form-error" role="alert">{{ error }}</p>
        }

        <div class="actions">
          @if (!importsStore.currentDebtImportPreview()) {
            <button class="button" type="button" (click)="previewDebts()" [disabled]="!canPreviewDebts()">
              {{ importsStore.isPreviewingDebt() ? 'Generando preview...' : 'Preview' }}
            </button>
          }
          @if (hasDebtImportState()) {
            <button type="button" (click)="clearDebtImport(debtFileInput)">Cargar otro archivo</button>
          }
        </div>
      </section>

      @if (importsStore.debtError(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyDebtError(error) }}</span>
        </div>
      }

      @if (debtSuccessMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (debtPreviewView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Preview de deudas' }}</h2>
              <p>Previsualización de deudas. No guarda ningún dato.</p>
            </div>
            <span class="badge">Previsualizar</span>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Validas</dt>
              <dd>{{ validRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>
          <div class="confirm-row">
            <button class="button btn-success" type="button" (click)="importDebtsAction()" [disabled]="!canImportDebts()">
              {{ importsStore.isImportingDebt() ? 'Confirmando...' : 'Confirmar importacion' }}
            </button>
          </div>
        </section>

        <section class="panel rows-panel">
          <h2>Filas del preview</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Capital</th>
                  <th>Saldo pendiente</th>
                  <th>Cuotas</th>
                  <th>Fecha inicio</th>
                  <th>Participante</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ amountLabel(row, ['totalAmount', 'Capital', 'capital']) }}</td>
                    <td>{{ amountLabel(row, ['remainingBalance', 'SaldoPendiente', 'saldoPendiente']) }}</td>
                    <td>{{ displayValue(row, ['installmentCount', 'NumeroCuotas', 'numeroCuotas']) }}</td>
                    <td>{{ displayValue(row, ['startDate', 'FechaInicio', 'fechaInicio']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (debtResultView(); as view) {
        <section class="panel batch-summary">
          <div class="summary-heading">
            <div>
              <h2>{{ view.result.originalFilename || 'Importacion de deudas' }}</h2>
              <p>Resultado de importacion de deudas</p>
            </div>
          </div>
          <dl class="summary-grid">
            <div>
              <dt>Total filas</dt>
              <dd>{{ totalRows(view.result) }}</dd>
            </div>
            <div>
              <dt>Creadas</dt>
              <dd>{{ createdCount(view.result) }}</dd>
            </div>
            <div>
              <dt>Invalidas</dt>
              <dd>{{ invalidRows(view.result) }}</dd>
            </div>
          </dl>

          @if (invalidRows(view.result) > 0) {
            <div class="panel warning-panel">
              No se creo ninguna deuda. Corrige el archivo y vuelve a cargarlo.
            </div>
          }
        </section>

        <section class="panel rows-panel">
          <h2>Filas procesadas</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Nombre</th>
                  <th>Capital</th>
                  <th>Saldo pendiente</th>
                  <th>Cuotas</th>
                  <th>Fecha inicio</th>
                  <th>Participante</th>
                  <th>Resultado</th>
                  <th>Valid</th>
                  <th>Errores</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view.result.rows; track row.rowNumber) {
                  <tr [class.invalid]="!row.valid">
                    <td>{{ row.rowNumber }}</td>
                    <td>{{ displayValue(row, ['name', 'Nombre', 'nombre']) }}</td>
                    <td>{{ amountLabel(row, ['totalAmount', 'Capital', 'capital']) }}</td>
                    <td>{{ amountLabel(row, ['remainingBalance', 'SaldoPendiente', 'saldoPendiente']) }}</td>
                    <td>{{ displayValue(row, ['installmentCount', 'NumeroCuotas', 'numeroCuotas']) }}</td>
                    <td>{{ displayValue(row, ['startDate', 'FechaInicio', 'fechaInicio']) }}</td>
                    <td>{{ participantLabel(row, view.result.participantId) }}</td>
                    <td>
                      @if (row.createdDebtId) {
                        <span class="badge success">Deuda #{{ row.createdDebtId }}</span>
                      } @else {
                        -
                      }
                    </td>
                    <td>
                      <span class="badge" [class.success]="row.valid" [class.danger]="!row.valid">
                        {{ row.valid ? 'VALID' : 'INVALID' }}
                      </span>
                    </td>
                    <td>
                      @if (rowErrors(row).length) {
                        <ul class="row-errors">
                          @for (error of rowErrors(row); track error.column + error.code + error.message) {
                            <li><strong>{{ error.column }}</strong>: {{ rowErrorMessage(error) }}</li>
                          }
                        </ul>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else if (!importsStore.isImportingDebt() && !importsStore.isPreviewingDebt()) {
        <div class="panel empty-state">
          <h2>Sin importacion de deudas</h2>
          <p>Sube un Excel, genera un preview y luego importa las deudas.</p>
        </div>
      }
      }
    </section>
  `
})
export class ImportsPageComponent {
  rowErrorMessage(error: { code?: string; message?: string }): string {
    return warningFallback(error.code, error.message, 'Dato inválido en esta fila');
  }

  protected readonly importsStore = inject(ImportsStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;

  readonly rowFilter = signal<RowFilter>('all');
  readonly activeMode = signal<ImportMode>('expenses');
  readonly fileError = signal<string | null>(null);
  readonly incomeFileError = signal<string | null>(null);
  readonly categoryFileError = signal<string | null>(null);
  readonly paymentMethodFileError = signal<string | null>(null);
  readonly annualBudgetFileError = signal<string | null>(null);
  readonly debtFileError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly incomeSuccessMessage = signal<string | null>(null);
  readonly categorySuccessMessage = signal<string | null>(null);
  readonly paymentMethodSuccessMessage = signal<string | null>(null);
  readonly annualBudgetSuccessMessage = signal<string | null>(null);
  readonly debtSuccessMessage = signal<string | null>(null);
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canWrite = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly incomePreviewView = computed(() =>
    this.importsStore.currentIncomeImportResult() ? null : this.statelessView(this.importsStore.currentIncomeImportPreview(), false)
  );
  readonly incomeResultView = computed(() => this.statelessView(this.importsStore.currentIncomeImportResult(), true));
  readonly categoryPreviewView = computed(() =>
    this.importsStore.currentCategoryImportResult() ? null : this.statelessView(this.importsStore.currentCategoryImportPreview(), false)
  );
  readonly categoryResultView = computed(() => this.statelessView(this.importsStore.currentCategoryImportResult(), true));
  readonly paymentMethodPreviewView = computed(() =>
    this.importsStore.currentPaymentMethodImportResult()
      ? null
      : this.statelessView(this.importsStore.currentPaymentMethodImportPreview(), false)
  );
  readonly paymentMethodResultView = computed(() => this.statelessView(this.importsStore.currentPaymentMethodImportResult(), true));
  readonly annualBudgetPreviewView = computed(() =>
    this.importsStore.currentAnnualBudgetImportResult()
      ? null
      : this.statelessView(this.importsStore.currentAnnualBudgetImportPreview(), false)
  );
  readonly annualBudgetResultView = computed(() => this.statelessView(this.importsStore.currentAnnualBudgetImportResult(), true));
  readonly debtPreviewView = computed(() =>
    this.importsStore.currentDebtImportResult() ? null : this.statelessView(this.importsStore.currentDebtImportPreview(), false)
  );
  readonly debtResultView = computed(() => this.statelessView(this.importsStore.currentDebtImportResult(), true));
  readonly hasImportState = computed(
    () =>
      Boolean(this.importsStore.selectedFile()) ||
      Boolean(this.importsStore.currentBatch()) ||
      Boolean(this.importsStore.error()) ||
      Boolean(this.importsStore.templateDownloadError()) ||
      Boolean(this.fileError()) ||
      Boolean(this.successMessage())
  );
  readonly hasIncomeImportState = computed(
    () =>
      Boolean(this.importsStore.selectedIncomeFile()) ||
      Boolean(this.importsStore.currentIncomeImportPreview()) ||
      Boolean(this.importsStore.currentIncomeImportResult()) ||
      Boolean(this.importsStore.incomeError()) ||
      Boolean(this.importsStore.incomeTemplateDownloadError()) ||
      Boolean(this.incomeFileError()) ||
      Boolean(this.incomeSuccessMessage())
  );
  readonly hasCategoryImportState = computed(
    () =>
      Boolean(this.importsStore.selectedCategoryFile()) ||
      Boolean(this.importsStore.currentCategoryImportPreview()) ||
      Boolean(this.importsStore.currentCategoryImportResult()) ||
      Boolean(this.importsStore.categoryError()) ||
      Boolean(this.importsStore.categoryTemplateDownloadError()) ||
      Boolean(this.categoryFileError()) ||
      Boolean(this.categorySuccessMessage())
  );
  readonly hasPaymentMethodImportState = computed(
    () =>
      Boolean(this.importsStore.selectedPaymentMethodFile()) ||
      Boolean(this.importsStore.currentPaymentMethodImportPreview()) ||
      Boolean(this.importsStore.currentPaymentMethodImportResult()) ||
      Boolean(this.importsStore.paymentMethodError()) ||
      Boolean(this.importsStore.paymentMethodTemplateDownloadError()) ||
      Boolean(this.paymentMethodFileError()) ||
      Boolean(this.paymentMethodSuccessMessage())
  );
  readonly hasAnnualBudgetImportState = computed(
    () =>
      Boolean(this.importsStore.selectedAnnualBudgetFile()) ||
      Boolean(this.importsStore.currentAnnualBudgetImportPreview()) ||
      Boolean(this.importsStore.currentAnnualBudgetImportResult()) ||
      Boolean(this.importsStore.annualBudgetError()) ||
      Boolean(this.importsStore.annualBudgetTemplateDownloadError()) ||
      Boolean(this.annualBudgetFileError()) ||
      Boolean(this.annualBudgetSuccessMessage())
  );
  readonly hasDebtImportState = computed(
    () =>
      Boolean(this.importsStore.selectedDebtFile()) ||
      Boolean(this.importsStore.currentDebtImportPreview()) ||
      Boolean(this.importsStore.currentDebtImportResult()) ||
      Boolean(this.importsStore.debtError()) ||
      Boolean(this.importsStore.debtTemplateDownloadError()) ||
      Boolean(this.debtFileError()) ||
      Boolean(this.debtSuccessMessage())
  );
  readonly filteredRows = computed(() => {
    const rows = this.importsStore.currentBatch()?.rows ?? [];

    if (this.rowFilter() === 'valid') {
      return rows.filter((row) => row.valid);
    }

    if (this.rowFilter() === 'invalid') {
      return rows.filter((row) => !row.valid);
    }

    return rows;
  });
  readonly requiredHeaders = ['Fecha', 'Descripción', 'Monto', 'Categoría', 'MedioPago', 'EstadoPago'];
  readonly incomeRequiredHeaders = ['Fecha', 'Descripción', 'Categoría', 'Monto'];
  readonly categoryRequiredHeaders = ['Nombre', 'Tipo'];
  readonly paymentMethodRequiredHeaders = ['Nombre', 'Tipo'];
  readonly annualBudgetRequiredHeaders = ['Año', 'Mes', 'NombrePresupuesto', 'Categoría', 'NombreSubpresupuesto', 'Valor'];
  readonly debtRequiredHeaders = ['Nombre', 'Capital', 'FechaInicio'];

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.fileError.set(null);
    this.successMessage.set(null);

    if (!file) {
      this.importsStore.clearFile();
      this.fileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearFile();
      this.fileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectFile(file);
  }

  onIncomeFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.incomeFileError.set(null);
    this.incomeSuccessMessage.set(null);

    if (!file) {
      this.importsStore.clearIncomeFile();
      this.incomeFileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearIncomeFile();
      this.incomeFileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectIncomeFile(file);
  }

  onCategoryFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.categoryFileError.set(null);
    this.categorySuccessMessage.set(null);

    if (!file) {
      this.importsStore.clearCategoryFile();
      this.categoryFileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearCategoryFile();
      this.categoryFileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectCategoryFile(file);
  }

  onPaymentMethodFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.paymentMethodFileError.set(null);
    this.paymentMethodSuccessMessage.set(null);

    if (!file) {
      this.importsStore.clearPaymentMethodFile();
      this.paymentMethodFileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearPaymentMethodFile();
      this.paymentMethodFileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectPaymentMethodFile(file);
  }

  onAnnualBudgetFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.annualBudgetFileError.set(null);
    this.annualBudgetSuccessMessage.set(null);

    if (!file) {
      this.importsStore.clearAnnualBudgetFile();
      this.annualBudgetFileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearAnnualBudgetFile();
      this.annualBudgetFileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectAnnualBudgetFile(file);
  }

  onDebtFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.debtFileError.set(null);
    this.debtSuccessMessage.set(null);

    if (!file) {
      this.importsStore.clearDebtFile();
      this.debtFileError.set('Selecciona un archivo .xlsx.');
      return;
    }

    const validationError = validateImportFile(file);

    if (validationError) {
      this.importsStore.clearDebtFile();
      this.debtFileError.set(validationError);
      input.value = '';
      return;
    }

    this.importsStore.selectDebtFile(file);
  }

  clearFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearFile();
    this.fileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clear();
    this.fileError.set(null);
    this.successMessage.set(null);
    this.rowFilter.set('all');

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearIncomeFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearIncomeFile();
    this.incomeFileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearIncomeImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clearIncomeImportState();
    this.incomeFileError.set(null);
    this.incomeSuccessMessage.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearCategoryFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearCategoryFile();
    this.categoryFileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearCategoryImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clearCategoryImportState();
    this.categoryFileError.set(null);
    this.categorySuccessMessage.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearPaymentMethodFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearPaymentMethodFile();
    this.paymentMethodFileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearPaymentMethodImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clearPaymentMethodImportState();
    this.paymentMethodFileError.set(null);
    this.paymentMethodSuccessMessage.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearAnnualBudgetFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearAnnualBudgetFile();
    this.annualBudgetFileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearAnnualBudgetImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clearAnnualBudgetImportState();
    this.annualBudgetFileError.set(null);
    this.annualBudgetSuccessMessage.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearDebtFile(fileInput?: HTMLInputElement): void {
    this.importsStore.clearDebtFile();
    this.debtFileError.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  clearDebtImport(fileInput?: HTMLInputElement): void {
    this.importsStore.clearDebtImportState();
    this.debtFileError.set(null);
    this.debtSuccessMessage.set(null);

    if (fileInput) {
      fileInput.value = '';
    }
  }

  preview(): void {
    this.successMessage.set(null);
    this.fileError.set(null);

    if (!this.canWrite()) {
      this.fileError.set('La cuenta archivada no permite preview.');
      return;
    }

    const file = this.importsStore.selectedFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.fileError.set(validationError);
      return;
    }

    this.importsStore.preview(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  confirm(batchId: number): void {
    if (!this.canConfirm()) {
      return;
    }

    this.successMessage.set(null);
    this.importsStore.confirm(this.accountId(), batchId).pipe(take(1)).subscribe({
      next: () => this.successMessage.set('Importacion confirmada. Los gastos validos fueron creados.'),
      error: () => undefined
    });
  }

  downloadTemplate(): void {
    this.importsStore.downloadTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob),
      error: () => undefined
    });
  }

  downloadIncomeTemplate(): void {
    this.importsStore.downloadIncomeTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob, INCOME_IMPORT_TEMPLATE_FILENAME),
      error: () => undefined
    });
  }

  downloadCategoryTemplate(): void {
    this.importsStore.downloadCategoryTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob, CATEGORY_IMPORT_TEMPLATE_FILENAME),
      error: () => undefined
    });
  }

  downloadPaymentMethodTemplate(): void {
    this.importsStore.downloadPaymentMethodTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob, PAYMENT_METHOD_IMPORT_TEMPLATE_FILENAME),
      error: () => undefined
    });
  }

  downloadAnnualBudgetTemplate(): void {
    this.importsStore.downloadAnnualBudgetTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob, ANNUAL_BUDGET_IMPORT_TEMPLATE_FILENAME),
      error: () => undefined
    });
  }

  previewIncomes(): void {
    this.incomeSuccessMessage.set(null);
    this.incomeFileError.set(null);

    if (!this.canWrite()) {
      this.incomeFileError.set('La cuenta archivada no permite preview de ingresos.');
      return;
    }

    const file = this.importsStore.selectedIncomeFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.incomeFileError.set(validationError);
      return;
    }

    this.importsStore.previewIncomeFile(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  importIncomes(): void {
    this.incomeSuccessMessage.set(null);
    this.incomeFileError.set(null);

    if (!this.canWrite()) {
      this.incomeFileError.set('La cuenta archivada no permite importar ingresos.');
      return;
    }

    const file = this.importsStore.selectedIncomeFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.incomeFileError.set(validationError);
      return;
    }

    this.importsStore.importIncomeFile(this.accountId()).pipe(take(1)).subscribe({
      next: (result) => {
        if (result.invalidRows > 0) {
          this.incomeSuccessMessage.set('No se creo ningun ingreso. Corrige el archivo y vuelve a cargarlo.');
          return;
        }

        this.incomeSuccessMessage.set(`Se importaron ${result.createdCount} ingresos.`);
      },
      error: () => undefined
    });
  }

  previewCategories(): void {
    this.categorySuccessMessage.set(null);
    this.categoryFileError.set(null);

    if (!this.canWrite()) {
      this.categoryFileError.set('La cuenta archivada no permite preview de categorías.');
      return;
    }

    const file = this.importsStore.selectedCategoryFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.categoryFileError.set(validationError);
      return;
    }

    this.importsStore.previewCategoryFile(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  importCategories(): void {
    this.categorySuccessMessage.set(null);
    this.categoryFileError.set(null);

    if (!this.canWrite()) {
      this.categoryFileError.set('La cuenta archivada no permite importar categorías.');
      return;
    }

    const file = this.importsStore.selectedCategoryFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.categoryFileError.set(validationError);
      return;
    }

    this.importsStore.importCategoryFile(this.accountId()).pipe(take(1)).subscribe({
      next: (result) => {
        if (result.invalidRows > 0) {
          this.categorySuccessMessage.set('No se creo ninguna categoría. Corrige el archivo y vuelve a cargarlo.');
          return;
        }

        this.categorySuccessMessage.set(`Se importaron ${result.createdCount} categorías.`);
      },
      error: () => undefined
    });
  }

  previewPaymentMethods(): void {
    this.paymentMethodSuccessMessage.set(null);
    this.paymentMethodFileError.set(null);

    if (!this.canWrite()) {
      this.paymentMethodFileError.set('La cuenta archivada no permite preview de medios de pago.');
      return;
    }

    const file = this.importsStore.selectedPaymentMethodFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.paymentMethodFileError.set(validationError);
      return;
    }

    this.importsStore.previewPaymentMethodFile(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  importPaymentMethods(): void {
    this.paymentMethodSuccessMessage.set(null);
    this.paymentMethodFileError.set(null);

    if (!this.canWrite()) {
      this.paymentMethodFileError.set('La cuenta archivada no permite importar medios de pago.');
      return;
    }

    const file = this.importsStore.selectedPaymentMethodFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.paymentMethodFileError.set(validationError);
      return;
    }

    this.importsStore.importPaymentMethodFile(this.accountId()).pipe(take(1)).subscribe({
      next: (result) => {
        if (result.invalidRows > 0) {
          this.paymentMethodSuccessMessage.set('No se creo ningun medio de pago. Corrige el archivo y vuelve a cargarlo.');
          return;
        }

        this.paymentMethodSuccessMessage.set(`Se importaron ${result.createdCount} medios de pago.`);
      },
      error: () => undefined
    });
  }

  previewAnnualBudget(): void {
    this.annualBudgetSuccessMessage.set(null);
    this.annualBudgetFileError.set(null);

    if (!this.canWrite()) {
      this.annualBudgetFileError.set('La cuenta archivada no permite preview de presupuestos.');
      return;
    }

    const file = this.importsStore.selectedAnnualBudgetFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.annualBudgetFileError.set(validationError);
      return;
    }

    this.importsStore.previewAnnualBudgetFile(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  importAnnualBudget(): void {
    this.annualBudgetSuccessMessage.set(null);
    this.annualBudgetFileError.set(null);

    if (!this.canWrite()) {
      this.annualBudgetFileError.set('La cuenta archivada no permite importar presupuestos.');
      return;
    }

    const file = this.importsStore.selectedAnnualBudgetFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.annualBudgetFileError.set(validationError);
      return;
    }

    this.importsStore.importAnnualBudgetFile(this.accountId()).pipe(take(1)).subscribe({
      next: (result) => {
        if (result.invalidRows > 0) {
          this.annualBudgetSuccessMessage.set('No se creo ningun presupuesto. Corrige el archivo y vuelve a cargarlo.');
          return;
        }

        this.annualBudgetSuccessMessage.set(
          result.createdBudgetsCount === 12
            ? 'Se crearon 12 presupuestos.'
            : `Se crearon ${result.createdBudgetsCount} presupuestos.`
        );
      },
      error: () => undefined
    });
  }

  downloadDebtTemplate(): void {
    this.importsStore.downloadDebtTemplate(this.accountId()).pipe(take(1)).subscribe({
      next: (blob) => this.saveTemplateBlob(blob, DEBT_IMPORT_TEMPLATE_FILENAME),
      error: () => undefined
    });
  }

  previewDebts(): void {
    this.debtSuccessMessage.set(null);
    this.debtFileError.set(null);

    if (!this.canWrite()) {
      this.debtFileError.set('La cuenta archivada no permite preview de deudas.');
      return;
    }

    const file = this.importsStore.selectedDebtFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.debtFileError.set(validationError);
      return;
    }

    this.importsStore.previewDebtFile(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  importDebtsAction(): void {
    this.debtSuccessMessage.set(null);
    this.debtFileError.set(null);

    if (!this.canWrite()) {
      this.debtFileError.set('La cuenta archivada no permite importar deudas.');
      return;
    }

    const file = this.importsStore.selectedDebtFile();
    const validationError = file ? validateImportFile(file) : 'Selecciona un archivo .xlsx.';

    if (validationError) {
      this.debtFileError.set(validationError);
      return;
    }

    this.importsStore.importDebtFile(this.accountId()).pipe(take(1)).subscribe({
      next: (result) => {
        if (result.invalidRows > 0) {
          this.debtSuccessMessage.set('No se creo ninguna deuda. Corrige el archivo y vuelve a cargarlo.');
          return;
        }

        this.debtSuccessMessage.set(`Se importaron ${result.createdCount} deudas.`);
      },
      error: () => undefined
    });
  }

  canPreview(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedFile()) && !this.importsStore.isPreviewing();
  }

  canConfirm(): boolean {
    const batch = this.importsStore.currentBatch();

    return (
      this.canWrite() &&
      Boolean(batch) &&
      batch?.status === 'PREVIEW' &&
      (batch?.validRows ?? 0) > 0 &&
      !this.importsStore.isConfirming()
    );
  }

  canImportIncomes(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedIncomeFile()) && !this.importsStore.isImportingIncome();
  }

  canPreviewIncomes(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedIncomeFile()) && !this.importsStore.isPreviewingIncome();
  }

  canImportCategories(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedCategoryFile()) && !this.importsStore.isImportingCategory();
  }

  canPreviewCategories(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedCategoryFile()) && !this.importsStore.isPreviewingCategory();
  }

  canImportPaymentMethods(): boolean {
    return (
      this.canWrite() &&
      Boolean(this.importsStore.selectedPaymentMethodFile()) &&
      !this.importsStore.isImportingPaymentMethod()
    );
  }

  canPreviewPaymentMethods(): boolean {
    return (
      this.canWrite() &&
      Boolean(this.importsStore.selectedPaymentMethodFile()) &&
      !this.importsStore.isPreviewingPaymentMethod()
    );
  }

  canImportAnnualBudget(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedAnnualBudgetFile()) && !this.importsStore.isImportingAnnualBudget();
  }

  canPreviewAnnualBudget(): boolean {
    return (
      this.canWrite() &&
      Boolean(this.importsStore.selectedAnnualBudgetFile()) &&
      !this.importsStore.isPreviewingAnnualBudget()
    );
  }

  canImportDebts(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedDebtFile()) && !this.importsStore.isImportingDebt();
  }

  canPreviewDebts(): boolean {
    return this.canWrite() && Boolean(this.importsStore.selectedDebtFile()) && !this.importsStore.isPreviewingDebt();
  }

  hasCatalogErrors(): boolean {
    const rows = this.importsStore.currentBatch()?.rows ?? [];

    return rows.some((row) =>
      row.errors.some((error) => {
        const normalized = typeof error === 'string' ? error.toUpperCase() : `${error.column} ${error.code}`.toUpperCase();
        return normalized.includes('CATEGORY') || normalized.includes('CATEGORIA') || normalized.includes('PAYMENT');
      })
    );
  }

  fileSizeLabel(size: number): string {
    return `${(size / 1024 / 1024).toFixed(2)} MB`;
  }

  categoryLabel(categoryId?: number | null): string {
    return categoryId ? `Categoría ${categoryId}` : UNKNOWN_TEXT;
  }

  paymentMethodLabel(paymentMethodId?: number | null): string {
    return paymentMethodId ? `Medio ${paymentMethodId}` : UNKNOWN_TEXT;
  }

  participantLabel(row: object, fallbackParticipantId?: number | null): string | number {
    const label = this.displayValue(
      row,
      ['participantLabel', 'participantName', 'participantDisplayName', 'Participante', 'participante'],
      ''
    );

    if (label !== '') {
      return label;
    }

    const participantId = this.rowValue(row, ['participantId', 'participant_id', 'ParticipanteId', 'participanteId']);

    if (participantId !== null && participantId !== undefined && participantId !== '') {
      return `Participante ${participantId}`;
    }

    return fallbackParticipantId ? `Participante ${fallbackParticipantId}` : UNKNOWN_TEXT;
  }

  totalRows(result: StatelessImportResult): number {
    return result.totalRows ?? result.rows.length;
  }

  validRows(result: StatelessImportResult): number {
    return result.rows.filter((row) => row.valid).length;
  }

  invalidRows(result: StatelessImportResult): number {
    return result.invalidRows ?? result.rows.filter((row) => !row.valid).length;
  }

  createdCount(result: IncomeImportResponseDto | CategoryImportResponseDto | PaymentMethodImportResponseDto | DebtImportResponseDto): number {
    return result.createdCount ?? 0;
  }

  createdBudgetsCount(result: AnnualBudgetImportResponseDto): number {
    return result.createdBudgetsCount ?? 0;
  }

  createdSubBudgetsCount(result: AnnualBudgetImportResponseDto): number {
    return result.createdSubBudgetsCount ?? 0;
  }

  displayValue(row: object, keys: string[], fallback: string | number = UNKNOWN_TEXT): string | number {
    const value = this.rowValue(row, keys);

    if (value === null || value === undefined || value === '') {
      return fallback;
    }

    if (typeof value === 'string' || typeof value === 'number') {
      return value;
    }

    return String(value);
  }

  enumDisplayValue(row: object, keys: string[]): string {
    const value = this.displayValue(row, keys);

    return value === UNKNOWN_TEXT ? UNKNOWN_TEXT : enumLabel(String(value));
  }

  amountLabel(row: object, keys: string[]): string {
    const value = this.rowValue(row, keys);

    if (value === null || value === undefined || value === '') {
      return UNKNOWN_TEXT;
    }

    if (typeof value === 'number') {
      return formatMoney(value);
    }

    return String(value);
  }

  rowErrors(row: { errors?: ImportRowErrorDto[] | null }): NormalizedImportRowError[] {
    return (row.errors ?? []).map((error) => {
      if (typeof error === 'string') {
        return { column: 'Fila', code: 'ROW_ERROR', message: error };
      }

      return {
        column: error.column || 'Fila',
        code: error.code || 'ROW_ERROR',
        message: warningFallback(error.code, error.message, 'Error de validación')
      };
    });
  }

  appliedMonthsLabel(row: object): string {
    const appliedMonths = (row as Record<string, unknown>)['appliedMonths'];

    if (!Array.isArray(appliedMonths) || appliedMonths.length === 0) {
      return UNKNOWN_TEXT;
    }

    return appliedMonths.join(', ');
  }

  debtLabel(row: ExpenseImportRowResponseDto): string {
    if (!row.appliesDebtPayment) {
      return UNKNOWN_TEXT;
    }

    return row.debtLabel || (row.debtId ? `Deuda ${row.debtId}` : UNKNOWN_TEXT);
  }

  friendlyError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de 1500 filas.',
      IMPORT_BATCH_NOT_FOUND: 'No se encontró el lote de importación.',
      IMPORT_ALREADY_CONFIRMED: 'Este batch ya fue confirmado.',
      IMPORT_NOT_CONFIRMABLE: 'Este batch no se puede confirmar.',
      IMPORT_CONFIRMATION_FAILED: 'No fue posible confirmar la importacion.',
      IMPORT_NO_VALID_ROWS: 'No hay filas validas para importar.'
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  friendlyIncomeError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de filas.'
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  friendlyCategoryError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de filas.',
      CATEGORY_ALREADY_EXISTS: COMMON_ERROR_TEXT.CATEGORY_ALREADY_EXISTS,
      CATEGORY_TYPE_INVALID: 'El tipo de categoría no es valido.'
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  friendlyPaymentMethodError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de filas.',
      PAYMENT_METHOD_ALREADY_EXISTS: COMMON_ERROR_TEXT.PAYMENT_METHOD_ALREADY_EXISTS,
      PAYMENT_METHOD_TYPE_INVALID: 'El tipo de medio de pago no es valido.'
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  friendlyAnnualBudgetError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de filas.',
      ANNUAL_BUDGET_MONTH_ALREADY_EXISTS: COMMON_ERROR_TEXT.ANNUAL_BUDGET_MONTH_ALREADY_EXISTS
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  friendlyDebtError(error: ApiErrorResponse): string {
    const messages: Record<string, string> = {
      IMPORT_FILE_REQUIRED: 'Selecciona un archivo para importar.',
      IMPORT_FILE_INVALID_TYPE: 'El archivo debe ser .xlsx.',
      IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido.',
      IMPORT_TEMPLATE_INVALID: 'La plantilla no tiene las cabeceras esperadas.',
      IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el límite de filas.'
    };

    return messages[error.code] ?? serverMessageOrGeneric(error.code, error.message);
  }

  private statelessView<T extends StatelessImportResult>(result: T | null, imported: boolean): { result: T; imported: boolean } | null {
    return result ? { result, imported } : null;
  }

  private rowValue(row: object, keys: string[]): unknown {
    const rowValues = row as Record<string, unknown>;

    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(rowValues, key)) {
        return rowValues[key];
      }
    }

    for (const containerKey of ['rawValues', 'originalValues', 'values', 'columns', 'raw']) {
      const container = rowValues[containerKey];

      if (!container || typeof container !== 'object') {
        continue;
      }

      const values = container as Record<string, unknown>;

      for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(values, key)) {
          return values[key];
        }
      }
    }

    return undefined;
  }

  private saveTemplateBlob(blob: Blob, fileName: string = EXPENSE_IMPORT_TEMPLATE_FILENAME): void {
    const url = globalThis.URL.createObjectURL(blob);
    const anchor = globalThis.document.createElement('a');

    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    globalThis.document.body.append(anchor);
    anchor.click();
    anchor.remove();
    globalThis.URL.revokeObjectURL(url);
  }
}

export function validateImportFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    return 'El archivo debe tener extension .xlsx.';
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return 'El archivo no puede superar 5MB.';
  }

  return null;
}

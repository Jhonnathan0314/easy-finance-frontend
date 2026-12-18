import { Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';
import { take } from 'rxjs';

import { saveBlob } from '../../core/exports/file-download';
import { ImportTypeConfig } from '../../core/imports/import-types';
import { ImportsStore, formatFileSize } from '../../core/imports/imports.store';
import { AccountStore } from '../../core/state/account.store';
import { HelpButtonComponent } from '../../shared/dialog/help-button.component';
import { DateTimeEsPipe } from '../../shared/format/format.pipes';
import { ImportPreviewComponent } from './import-preview.component';

export const IMPORT_STEPS = [
  'Descargar plantilla',
  'Diligenciar',
  'Cargar archivo',
  'Validar y previsualizar',
  'Revisar errores y duplicados',
  'Confirmar',
  'Resultado'
] as const;

/** Panel genérico de importación: el mismo flujo para los seis tipos, parametrizado por `config`. */
@Component({
  selector: 'ef-import-panel',
  standalone: true,
  imports: [DateTimeEsPipe, HelpButtonComponent, ImportPreviewComponent],
  styleUrl: './import-panel.component.scss',
  template: `
    <section class="panel intro">
      <div class="intro-heading">
        <h2>{{ config().title }}</h2>
        <ef-help-button [title]="'Columnas de ' + config().label.toLowerCase()" [message]="helpText()" />
      </div>
      <p class="muted">{{ config().description }}</p>

      <ol class="steps" aria-label="Pasos de la importación">
        @for (step of steps; track step; let i = $index) {
          <li [class.done]="i + 1 < currentStep()" [attr.aria-current]="i + 1 === currentStep() ? 'step' : null">
            <span class="step-number">{{ i + 1 }}</span> {{ step }}
          </li>
        }
      </ol>

      <div class="columns">
        <p><strong>Columnas obligatorias:</strong> {{ columnNames(true) }}</p>
        @if (columnNames(false)) {
          <p><strong>Columnas opcionales:</strong> {{ columnNames(false) }}</p>
        }
        <p class="muted">No cambies los nombres de las columnas de la plantilla. Solo se aceptan archivos .xlsx de hasta 5 MB.</p>
        @for (note of config().notes; track note) {
          <p class="muted">{{ note }}</p>
        }
      </div>
    </section>

    @if (blockedReason(); as reason) {
      <div class="panel warning-panel" role="status" data-testid="blocked-reason">{{ reason }}</div>
    }

    <section class="panel step-panel" aria-labelledby="step-template">
      <h3 id="step-template">Descarga la plantilla</h3>
      <p class="muted">Se genera con los datos actuales de esta cuenta. Diligénciala en Excel y guárdala como .xlsx.</p>
      <div class="actions">
        <button type="button" data-testid="download-template" (click)="downloadTemplate()" [disabled]="!!blockedReason() || state().downloadingTemplate">
          {{ state().downloadingTemplate ? 'Descargando plantilla...' : 'Descargar plantilla' }}
        </button>
      </div>
      @if (state().templateError; as templateError) {
        <p class="form-error" role="alert">{{ templateError }}</p>
      }
    </section>

    <section class="panel step-panel" aria-labelledby="step-upload">
      <h3 id="step-upload">Carga el archivo diligenciado</h3>
      <label class="file-field">
        <span>Archivo Excel (.xlsx)</span>
        <input #fileInput type="file" accept=".xlsx" data-testid="file-input" (change)="onFileSelected($event)" [disabled]="!!blockedReason() || state().previewing || state().confirming" />
      </label>
      @if (state().file; as file) {
        <p class="selected-file"><strong>{{ file.name }}</strong> <span class="muted">{{ size(file.size) }}</span></p>
      }
      @if (state().fileError; as fileError) {
        <p class="form-error" role="alert" data-testid="file-error">{{ fileError }}</p>
      }
      <div class="actions">
        <button class="button" type="button" data-testid="preview" (click)="preview()" [disabled]="!canPreview()">
          {{ state().previewing ? 'Validando...' : 'Validar y previsualizar' }}
        </button>
        @if (hasState()) {
          <button type="button" data-testid="reset" (click)="reset(fileInput)" [disabled]="state().previewing || state().confirming">Cargar otro archivo</button>
        }
      </div>
    </section>

    <div class="live" aria-live="polite" role="status" data-testid="live">
      @if (state().previewing) {
        Validando el archivo...
      } @else if (state().confirming) {
        Importando, no cierres esta página...
      }
    </div>

    @if (state().error; as error) {
      <div class="panel error-panel" role="alert" data-testid="import-error">
        @if (state().batch) {
          <strong>La importación no se realizó: no se importó ninguna fila</strong>
          <span>{{ error.message }}</span>
          @if (error.row) {
            <span data-testid="import-error-row">Fila con problema: {{ error.row }}.</span>
          }
          <span class="muted">Tu previsualización sigue aquí. Corrige el archivo y cárgalo de nuevo, o ajusta las opciones y reintenta.</span>
        } @else {
          <strong>No se pudo completar</strong>
          <span>{{ error.message }}</span>
        }
      </div>
    }

    @if (state().batch; as batch) {
      @if (batch.status === 'CONFIRMED' && batch.result; as result) {
        <section class="panel success-panel" aria-labelledby="result-title" data-testid="result">
          <h3 id="result-title" #resultHeading tabindex="-1">Resultado de la importación</h3>
          <dl class="result-grid" aria-live="polite">
            <div><dt>Importadas</dt><dd data-testid="result-imported">{{ result.imported }}</dd></div>
            <div><dt>Omitidas por error</dt><dd data-testid="result-omitted">{{ result.omitted }}</dd></div>
            <div><dt>Rechazadas al revalidar</dt><dd data-testid="result-rejected">{{ result.rejected }}</dd></div>
          </dl>
          <p>Archivo {{ batch.fileName }}: se importaron {{ result.imported }} {{ result.imported === 1 ? 'registro' : 'registros' }} ({{ config().createsLabel }}).</p>
          @if (result.omitted > 0) {
            <p class="warning-panel inline" role="alert" data-testid="result-omitted-notice">
              {{ result.omitted }} filas con errores se omitieron por decisión tuya y NO se importaron. Para incluirlas, corrígelas en el archivo
              y vuelve a cargarlo con «Cargar otro archivo».
            </p>
          }
          @if (result.rejected > 0) {
            <p class="warning-panel inline" role="alert" data-testid="result-rejected-notice">
              {{ result.rejected }} filas dejaron de ser válidas al revalidarlas al confirmar y NO se importaron. Revisa el archivo y vuelve a cargarlo.
            </p>
          }
          <div class="actions">
            <button type="button" data-testid="reset-result" (click)="reset(fileInput)">Cargar otro archivo</button>
          </div>
        </section>
      } @else {
        <ef-import-preview [batch]="batch" [config]="config()" />

        <section class="panel step-panel confirm" aria-labelledby="confirm-title">
          <h3 id="confirm-title">Confirma la importación</h3>
          <p class="atomic-note" data-testid="atomic-note">
            <strong>Por defecto la importación es atómica: se importa todo o nada.</strong>
            Si hay filas con errores y no eliges omitirlas, no se importa ninguna fila.
          </p>

          @if (batch.alreadyImported; as already) {
            <div class="warning-panel inline" role="alert" data-testid="already-imported">
              Este mismo archivo ya se importó el {{ already.confirmedAt | dateTimeEs }}. Para evitar registros repetidos no se puede confirmar de nuevo.
              Si es un archivo distinto, modifícalo y vuelve a cargarlo.
            </div>
          }

          @if (batch.invalidRows > 0) {
            <label class="check">
              <input type="checkbox" data-testid="omit-invalid" [checked]="state().omitInvalidRows" (change)="setOmitInvalid($event)" [disabled]="state().confirming" />
              <span>Omitir las filas con errores: {{ batch.invalidRows }} filas con errores se omitirán y NO se importarán; solo se importarán las {{ batch.validRows }} válidas.</span>
            </label>
          }
          @if (batch.possibleDuplicateRows > 0) {
            <label class="check">
              <input type="checkbox" data-testid="accept-duplicates" [checked]="state().acceptPossibleDuplicates" (change)="setAcceptDuplicates($event)" [disabled]="state().confirming" />
              Entiendo que estas filas podrían estar duplicadas
            </label>
          }

          <p class="summary-line" data-testid="confirm-summary">{{ confirmSummary() }}</p>
          @if (confirmBlockers(); as hint) {
            <p class="muted" data-testid="confirm-hint">{{ hint }}</p>
          }

          <div class="actions">
            <button class="button btn-success" type="button" data-testid="confirm" (click)="confirm()" [disabled]="!canConfirm()">
              {{ state().confirming ? 'Importando...' : confirmLabel() }}
            </button>
          </div>
        </section>
      }
    }
  `
})
export class ImportPanelComponent {
  readonly config = input.required<ImportTypeConfig>();
  readonly accountId = input.required<number>();

  private readonly store = inject(ImportsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly preview$ = viewChild(ImportPreviewComponent);
  private readonly resultHeading = viewChild<ElementRef<HTMLElement>>('resultHeading');

  readonly steps = IMPORT_STEPS;
  readonly state = computed(() => this.store.stateOf(this.config().key));
  readonly size = formatFileSize;

  readonly blockedReason = computed(() => {
    const account = this.accountStore.selectedAccount();
    if (account?.status !== 'ACTIVE') {
      return 'La cuenta está archivada o inactiva: no admite cambios, por eso no se pueden importar datos en ninguna pestaña. Solo puedes consultar la información.';
    }
    if (this.config().requiresAdmin && account.currentUserRole !== 'ACCOUNT_ADMIN') {
      return `Importar ${this.config().label.toLowerCase()} requiere ser administrador de la cuenta. Pide a un administrador que lo haga.`;
    }
    return null;
  });

  readonly currentStep = computed(() => {
    const s = this.state();
    if (s.batch?.status === 'CONFIRMED') {
      return 7;
    }
    if (s.batch) {
      return s.batch.invalidRows > 0 || s.batch.possibleDuplicateRows > 0 || s.batch.alreadyImported ? 5 : 6;
    }
    return s.file ? 4 : 1;
  });

  readonly hasState = computed(() => {
    const s = this.state();
    return !!(s.file || s.batch || s.error || s.fileError);
  });

  readonly canPreview = computed(() => !this.blockedReason() && !!this.state().file && !this.state().previewing && !this.state().confirming);

  readonly confirmBlockers = computed(() => {
    const batch = this.state().batch;
    const s = this.state();
    if (!batch) {
      return null;
    }
    if (batch.alreadyImported) {
      return 'No se puede confirmar: el archivo ya fue importado.';
    }
    if (batch.validRows === 0) {
      return 'No hay filas válidas para importar. Corrige el archivo y cárgalo de nuevo.';
    }
    if (batch.invalidRows > 0 && !s.omitInvalidRows) {
      return 'Hay filas con errores: corrige el archivo o marca «Omitir las filas con errores».';
    }
    if (batch.possibleDuplicateRows > 0 && !s.acceptPossibleDuplicates) {
      return 'Marca que entiendes que hay filas que podrían estar duplicadas para continuar.';
    }
    return null;
  });

  readonly canConfirm = computed(() => !this.blockedReason() && !!this.state().batch && !this.confirmBlockers() && !this.state().confirming);

  readonly confirmSummary = computed(() => {
    const batch = this.state().batch;
    const s = this.state();
    if (!batch) {
      return '';
    }
    const omitted = s.omitInvalidRows ? batch.invalidRows : 0;
    let text = `Se importarán ${batch.validRows} de ${batch.totalRows} filas.`;
    if (omitted > 0) {
      text += ` Se omitirán ${omitted} filas con errores y no se importarán.`;
    }
    if (batch.possibleDuplicateRows > 0 && s.acceptPossibleDuplicates) {
      text += ` Incluye ${batch.possibleDuplicateRows} filas que podrían estar duplicadas.`;
    }
    return text;
  });

  readonly confirmLabel = computed(() => {
    const batch = this.state().batch;
    if (!batch) {
      return 'Confirmar importación';
    }
    const text = `Importar ${batch.validRows} filas`;
    return batch.invalidRows > 0 && this.state().omitInvalidRows ? `${text} y omitir ${batch.invalidRows} con errores` : text;
  });

  readonly helpText = computed(() => {
    const lines = this.config().columns.map((c) => `• ${c.label} (${c.required ? 'obligatoria' : 'opcional'}): ${c.description}`);
    return ['Usa la plantilla descargada: no cambies los nombres de las columnas.', ...lines, ...this.config().notes].join('\n');
  });

  columnNames(required: boolean): string {
    return this.config()
      .columns.filter((column) => column.required === required)
      .map((column) => column.label)
      .join(', ');
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.store.selectFile(this.accountId(), this.config().key, input.files?.[0] ?? null);
    if (this.state().fileError) {
      input.value = '';
    }
  }

  downloadTemplate(): void {
    const config = this.config();
    this.store
      .downloadTemplate(this.accountId(), config.key)
      .pipe(take(1))
      .subscribe({ next: (blob) => saveBlob(blob, config.templateFilename), error: () => undefined });
  }

  preview(): void {
    this.store
      .preview(this.accountId(), this.config().key)
      .pipe(take(1))
      .subscribe({
        next: (batch) => {
          if (batch.invalidRows > 0 || batch.possibleDuplicateRows > 0 || batch.alreadyImported) {
            setTimeout(() => this.preview$()?.focusIssues());
          }
        },
        error: () => undefined
      });
  }

  confirm(): void {
    this.store
      .confirm(this.accountId(), this.config().key)
      .pipe(take(1))
      .subscribe({ next: () => setTimeout(() => this.resultHeading()?.nativeElement.focus()), error: () => undefined });
  }

  reset(input: HTMLInputElement): void {
    this.store.reset(this.config().key);
    input.value = '';
  }

  setOmitInvalid(event: Event): void {
    this.store.setOmitInvalidRows(this.config().key, (event.target as HTMLInputElement).checked);
  }

  setAcceptDuplicates(event: Event): void {
    this.store.setAcceptPossibleDuplicates(this.config().key, (event.target as HTMLInputElement).checked);
  }
}

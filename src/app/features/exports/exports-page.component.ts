import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { catchError, of, take } from 'rxjs';

import { ExportsApiService } from '../../core/exports/exports-api.service';
import { BackupStatus } from '../../core/exports/exports.models';
import { saveBlob } from '../../core/exports/file-download';
import { AccountStore } from '../../core/state/account.store';

type RangeMode = 'all' | 'range';

export const BACKUP_ERROR_BY_STATUS: Record<number, string> = {
  0: 'No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.',
  403: 'No tienes autorización para descargar el respaldo completo.',
  409: 'Ya hay un respaldo en preparación. Espera unos minutos e inténtalo de nuevo.',
  429: 'Se solicitaron demasiados respaldos. Espera unos minutos antes de intentarlo de nuevo.'
};

export const REPORT_ERROR_BY_STATUS: Record<number, string> = {
  0: 'No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.',
  400: 'El rango de fechas no es válido. Revísalo e inténtalo de nuevo.',
  403: 'Solo los administradores de la cuenta pueden descargar el informe financiero.',
  429: 'Se solicitaron demasiadas descargas. Espera un momento e inténtalo de nuevo.'
};

@Component({
  selector: 'ef-exports-page',
  standalone: true,
  styleUrl: './exports-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Exportaciones</h1>
          <p class="page-subtitle">{{ subtitle() }}</p>
        </div>
      </div>

      <div class="export-grid">
        @if (backupAvailable()) {
          <article class="panel export-card" aria-labelledby="backup-title" data-testid="backup-card">
            <div>
              <h2 id="backup-title">Respaldo completo</h2>
              <p>Descarga una copia completa de la información del sistema para recuperación ante pérdida de datos.</p>
              <p class="format">Formato: ZIP</p>
            </div>
            <p class="warning" role="note">
              Contiene información financiera y personal sensible. Guárdalo cifrado o en un lugar seguro y no lo compartas.
            </p>
            @if (backupError(); as error) {
              <p class="form-error" role="alert" data-testid="backup-error">{{ error }}</p>
            }
            <p class="progress" role="status" aria-live="polite">
              @if (backupLoading()) {
                Preparando respaldo, puede tardar varios minutos. No cierres esta página.
              }
            </p>
            <button class="button" type="button" data-testid="backup-download" (click)="downloadBackup()" [disabled]="backupLoading()">
              {{ backupLoading() ? 'Preparando respaldo...' : 'Descargar respaldo' }}
            </button>
          </article>
        }

        <article class="panel export-card" aria-labelledby="report-title" data-testid="report-card">
          <div>
            <h2 id="report-title">Informe financiero general</h2>
            <p>Descarga toda la información financiera autorizada en un Excel organizado y comprensible.</p>
            <p class="format">Formato: XLSX</p>
          </div>

          <fieldset class="range" [disabled]="!isAdmin() || reportLoading()">
            <legend>Período del informe</legend>
            <label class="radio"><input type="radio" name="report-range" value="all" [checked]="mode() === 'all'" (change)="mode.set('all')" /> Todo el histórico</label>
            <label class="radio"><input type="radio" name="report-range" value="range" [checked]="mode() === 'range'" (change)="mode.set('range')" /> Rango de fechas</label>
            @if (mode() === 'range') {
              <div class="dates">
                <label>Desde <input type="date" data-testid="from" [value]="from()" (input)="from.set(value($event))" [attr.aria-invalid]="!!rangeError()" /></label>
                <label>Hasta <input type="date" data-testid="to" [value]="to()" (input)="to.set(value($event))" [attr.aria-invalid]="!!rangeError()" /></label>
              </div>
              @if (rangeError(); as error) {
                <p class="form-error" role="alert" data-testid="range-error">{{ error }}</p>
              }
            }
          </fieldset>

          @if (!isAdmin()) {
            <p class="muted" data-testid="report-admin-note">Solo los administradores de la cuenta pueden descargar el informe financiero.</p>
          }
          @if (reportError(); as error) {
            <p class="form-error" role="alert" data-testid="report-error">{{ error }}</p>
          }
          <p class="progress" role="status" aria-live="polite">
            @if (reportLoading()) {
              Generando el informe...
            }
          </p>
          <button class="button" type="button" data-testid="report-download" (click)="downloadReport()" [disabled]="!canDownloadReport()">
            {{ reportLoading() ? 'Generando informe...' : 'Descargar informe' }}
          </button>
        </article>
      </div>
    </section>
  `
})
export class ExportsPageComponent implements OnInit {
  private readonly api = inject(ExportsApiService);
  private readonly accountStore = inject(AccountStore);

  readonly backupStatus = signal<BackupStatus | null>(null);
  readonly backupLoading = signal(false);
  readonly backupError = signal('');
  readonly reportLoading = signal(false);
  readonly reportError = signal('');
  readonly mode = signal<RangeMode>('all');
  readonly from = signal('');
  readonly to = signal('');

  /**
   * El respaldo solo se muestra con `enabled && authorized`. Si no, la tarjeta no aparece: así no se revela a quien no está
   * autorizado que la función existe ni por qué (el `reason` del backend no se muestra).
   */
  readonly backupAvailable = computed(() => {
    const status = this.backupStatus();
    return !!status && status.enabled && status.authorized;
  });

  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly subtitle = computed(() => {
    const name = this.accountStore.selectedAccount()?.name;
    return name ? `Descargas de la cuenta «${name}».` : 'Descargas de información.';
  });

  readonly rangeError = computed(() => {
    if (this.mode() !== 'range') {
      return '';
    }
    const from = this.from();
    const to = this.to();
    if (!from && !to) {
      return 'Indica al menos una fecha o elige «Todo el histórico».';
    }
    return from && to && from > to ? 'La fecha «desde» no puede ser posterior a la fecha «hasta».' : '';
  });

  readonly canDownloadReport = computed(() => this.isAdmin() && !this.reportLoading() && !this.rangeError() && !!this.accountStore.selectedAccountId());

  ngOnInit(): void {
    this.api
      .backupStatus()
      .pipe(
        take(1),
        catchError(() => of(null))
      )
      .subscribe((status) => this.backupStatus.set(status));
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  downloadReport(): void {
    const id = this.accountStore.selectedAccountId();

    if (!id || !this.canDownloadReport()) {
      return;
    }
    const range = this.mode() === 'range';
    this.reportLoading.set(true);
    this.reportError.set('');

    this.api
      .financialReport(id, range ? this.from() : null, range ? this.to() : null)
      .pipe(take(1))
      .subscribe({
        next: (file) => {
          saveBlob(file.blob, file.filename);
          this.reportLoading.set(false);
        },
        error: (error: { status?: number }) => {
          this.reportError.set(REPORT_ERROR_BY_STATUS[error?.status ?? -1] ?? 'No fue posible generar el informe. Inténtalo de nuevo.');
          this.reportLoading.set(false);
        }
      });
  }

  downloadBackup(): void {
    if (this.backupLoading()) {
      return;
    }
    this.backupLoading.set(true);
    this.backupError.set('');

    this.api
      .backupDownload()
      .pipe(take(1))
      .subscribe({
        next: (file) => {
          saveBlob(file.blob, file.filename);
          this.backupLoading.set(false);
        },
        error: (error: { status?: number }) => {
          this.backupError.set(BACKUP_ERROR_BY_STATUS[error?.status ?? -1] ?? 'No fue posible generar el respaldo. Inténtalo de nuevo.');
          this.backupLoading.set(false);
        }
      });
  }
}

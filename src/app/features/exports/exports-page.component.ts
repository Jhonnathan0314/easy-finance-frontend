import { Component, OnInit, inject, signal } from '@angular/core';
import { map, of, switchMap, take } from 'rxjs';
import { ExportsApiService } from '../../core/exports/exports-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import { PeriodSelection, ResolvedPeriod } from '../../shared/models';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';

@Component({
 selector: 'ef-exports-page',
 standalone: true,
 imports: [PeriodSelectorComponent],
 styleUrl: './exports-page.component.scss',
 template: `
<section class="page-shell">
  <div class="page-header">
    <div>
      <h1 class="page-title">Exportaciones</h1>
      <p class="page-subtitle">Descarga respaldos compatibles con las plantillas de importación.</p>
    </div>
  </div>

  <section class="panel export-filters">
    <div>
      <h2>Filtros de exportación</h2>
      <p>Selecciona el período para ingresos, gastos y presupuestos. Deudas y catálogos se descargan completos.</p>
    </div>
    <ef-period-selector
      [nullable]="true"
      ariaLabel="Período de exportación"
      [selection]="selection()"
      (selectionChange)="selection.set($event)"
    />
  </section>

  @if (error()) { <div class="panel error-panel" role="alert">{{ error() }}</div> }

  <section class="export-grid" aria-label="Módulos exportables">
    @for (item of modules; track item.key) {
      <article class="panel export-card">
        <div>
          <h2>{{ item.label }}</h2>
          <p>{{ item.description }}</p>
        </div>
        <button class="button" type="button" (click)="download(item.key)" [disabled]="loading()">
          {{ loading() ? 'Descargando...' : 'Descargar Excel' }}
        </button>
      </article>
    }
  </section>
</section>`
})
export class ExportsPageComponent implements OnInit {
  private readonly api = inject(ExportsApiService);
  private readonly periodStore = inject(PeriodStore);
  readonly accountStore = inject(AccountStore);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly selection = signal<PeriodSelection>({
    periodType: 'CALENDAR_MONTH',
    year: this.periodStore.labelForToday().year,
    month: null,
    cycleStartDay: 15
  });
  readonly modules = [
    { key: 'incomes', label: 'Ingresos', description: 'Ingresos del año o mes seleccionado.' },
    { key: 'expenses', label: 'Gastos', description: 'Gastos del año o mes seleccionado.' },
    { key: 'debts', label: 'Deudas', description: 'Todas las deudas de la cuenta.' },
    { key: 'categories', label: 'Categorías', description: 'Categorías activas e inactivas.' },
    { key: 'payment-methods', label: 'Medios de pago', description: 'Medios de pago activos e inactivos.' },
    { key: 'budgets', label: 'Presupuestos', description: 'Presupuestos del año o mes seleccionado.' }
  ];

  ngOnInit(): void {
    // Cuentas con ciclos: el período por defecto es el ciclo vigente (etiqueta = mes de cierre).
    if (this.periodStore.usesCycles()) {
      const label = this.periodStore.labelForToday();
      this.selection.set({ periodType: 'FINANCIAL_CYCLE', year: label.year, month: label.month, cycleStartDay: 15 });
    }
  }

  download(module: string): void {
    const id = this.accountStore.selectedAccountId();

    if (!id) {
      return;
    }

    const hasPeriod = module === 'incomes' || module === 'expenses' || module === 'budgets';
    const selection = this.selection();
    const year = hasPeriod ? (selection.year ?? undefined) : undefined;
    const month = hasPeriod && year ? (selection.month ?? undefined) : undefined;
    const cycleMode = hasPeriod && Boolean(month) && selection.periodType !== 'CALENDAR_MONTH';
    this.loading.set(true);
    this.error.set('');

    const resolved$ = cycleMode ? this.periodStore.resolve$(id, selection) : of(null);

    resolved$
      .pipe(
        take(1),
        switchMap((period) =>
          this.api
            .download(id, module, year, month, cycleMode ? selection : undefined)
            .pipe(map((blob) => ({ blob, period })))
        )
      )
      .subscribe({
        next: ({ blob, period }) => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = exportFilename(module, year, month, cycleMode ? period : null);
          a.click();
          URL.revokeObjectURL(a.href);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No fue posible generar la exportación. Verifica que seas administrador.');
          this.loading.set(false);
        }
      });
  }
}

/**
 * Calendario: sin cambios. Ciclo (A.3): `easy-finance-{module}-export-{YYYY}-{MM}-ciclo_{yyyyMMdd}-{yyyyMMdd}.xlsx`.
 */
export function exportFilename(module: string, year?: number, month?: number, cycle?: ResolvedPeriod | null): string {
  let name = `easy-finance-${module}-export`;

  if (year) {
    name += `-${year}`;

    if (month) {
      name += `-${String(month).padStart(2, '0')}`;

      if (cycle) {
        name += `-ciclo_${cycle.start.replaceAll('-', '')}-${cycle.end.replaceAll('-', '')}`;
      }
    }
  }

  return `${name}.xlsx`;
}

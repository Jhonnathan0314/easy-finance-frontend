import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FinancialReportApiService, FinancialReportView } from '../../core/financial-report/financial-report-api.service';
import { labelFor } from '../../shared/labels/labels';
import { MoneyPipe } from '../../shared/format/format.pipes';
import { warningFallback } from '../../core/errors/error-text';

@Component({
  selector: 'ef-analytics-page',
  standalone: true,
  imports: [MoneyPipe],
  template: `
    <section class="page-shell">
      <div>
        <h1 class="page-title">Consulta financiera</h1>
        <p class="page-subtitle">Cifras consolidadas de la cuenta {{ accountId() }}.</p>
      </div>
      <form class="panel ef-form" (submit)="$event.preventDefault(); load()">
        <label class="field"><span>Desde</span><input name="from" type="date" [value]="from()" (input)="from.set($any($event.target).value)" required></label>
        <label class="field"><span>Hasta</span><input name="to" type="date" [value]="to()" (input)="to.set($any($event.target).value)" required></label>
        <label class="field"><span>Período</span>
          <select name="periodType" [value]="periodType()" (change)="periodType.set($any($event.target).value)">
            <option value="CALENDAR_MONTH">Mes calendario</option><option value="FINANCIAL_CYCLE">Ciclo financiero</option><option value="RETROSPECTIVE_CYCLE">Ciclo retrospectivo</option>
          </select>
        </label>
        <label class="field"><span>Categorías</span><select name="categoryScope" [value]="categoryScope()" (change)="categoryScope.set($any($event.target).value)"><option value="">Sin filtro</option><option value="LEAF">Hoja</option><option value="ROOT">Raíz</option><option value="TREE">Árbol</option></select></label>
        <label class="field"><span>ID categoría</span><input name="categoryId" type="number" min="1" [value]="categoryId()" (input)="categoryId.set($any($event.target).value)" placeholder="Opcional"></label>
        <label class="field"><span>ID participante</span><input name="participantId" type="number" min="1" [value]="participantId()" (input)="participantId.set($any($event.target).value)" placeholder="Opcional"></label>
        <div class="ef-form-actions">
          <button class="button" type="submit" [disabled]="loading()" [attr.aria-busy]="loading() ? 'true' : null">{{ loading() ? 'Consultando…' : 'Aplicar filtros' }}</button>
          <button class="button secondary" type="button" (click)="download()" [disabled]="loading()">Exportar XLSX</button>
        </div>
      </form>
      @if (error()) { <div class="panel ef-alert error" role="alert">{{ error() }}</div> }
      @if (report(); as value) {
        <section class="panel" aria-label="Resumen financiero">
          <h2>Resumen</h2>
          <p>Completitud: {{ labelFor('completeness', value.completeness) }}</p>
          <div class="ef-card-grid"><div><span>Consumo</span><strong>{{ value.economic.total.consumption.total | money }}</strong></div><div><span>Posición financiera</span><strong>{{ value.position.financialNetPosition | money }}</strong></div><div><span>Total patrimonio</span><strong>{{ value.position.totalNetWorth | money }}</strong></div></div>
        </section>
        @if (value.warnings.length) { <section class="panel" role="status"><h2>Advertencias</h2><ul>@for (warning of value.warnings; track warning.code) { <li>{{ warningText(warning) }}</li> }</ul></section> }
        <section class="panel"><h2>Secciones</h2>@for (entry of sectionEntries(value); track entry[0]) { <p><strong>{{ labelFor('reportSection', entry[0]) }}</strong>: {{ labelFor('reportSectionStatus', entry[1].status) }}{{ entry[1].reason ? ' — ' + entry[1].reason : '' }}</p> }</section>
      }
    </section>
  `
})
export class AnalyticsPageComponent {
  protected readonly labelFor = labelFor;
  protected warningText(warning: { code: string; message?: string | null }): string { return warningFallback(warning.code, warning.message, 'Advertencia del reporte'); }
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(FinancialReportApiService);
  readonly accountId = computed(() => this.route.snapshot.paramMap.get('accountId'));
  readonly from = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  readonly to = signal(new Date().toISOString().slice(0, 10));
  readonly periodType = signal('CALENDAR_MONTH');
  readonly categoryScope = signal('');
  readonly categoryId = signal('');
  readonly participantId = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly report = signal<FinancialReportView | null>(null);

  load(): void {
    const id = Number(this.accountId()); if (!id) return;
    this.loading.set(true); this.error.set('');
    this.api.query(id, { from: this.from(), to: this.to(), periodType: this.periodType(), categoryScope: this.categoryScope(), categoryId: this.categoryId(), participantId: this.participantId() }).subscribe({
      next: value => { this.report.set(value); this.loading.set(false); }, error: () => { this.error.set('No fue posible consultar el informe financiero.'); this.loading.set(false); }
    });
  }
  download(): void {
    const id = Number(this.accountId()); if (!id) return;
    this.api.export(id, { from: this.from(), to: this.to(), periodType: this.periodType(), categoryScope: this.categoryScope(), categoryId: this.categoryId(), participantId: this.participantId() }).subscribe({ next: blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'easy-finance-financial-report.xlsx'; a.click(); URL.revokeObjectURL(a.href); }, error: () => this.error.set('La exportación requiere permisos de administrador.') });
  }
  sectionEntries(value: FinancialReportView): [string, FinancialReportView['sections'][string]][] { return Object.entries(value.sections); }
}

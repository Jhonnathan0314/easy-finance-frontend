import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, asList, carryingPreview, disposalOutcome, disposalOutcomeText, isFutureDate, isValidAmount, money, percentText, statusLabel, todayBogota } from '../../core/assets/assets.utils';
import { IncomeApiService } from '../../core/income/income-api.service';
import { AccountStore } from '../../core/state/account.store';
import { AssetView, DisposalIncomeRef, DisposalView, IncomeResponseDto, ValuationView } from '../../shared/models';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { ASSETS_STYLES } from './assets-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-12: venta total o parcial. Lo recibido sale de ingresos YA registrados (uno o más); dejan de ser ingreso operativo.
 * Vista previa: valor en libros = última valoración activa en o antes de la fecha × % vendido (el servidor congela el suyo). Tras la venta se muestra
 * la recuperación de valor frente a la ganancia o pérdida.
 */
@Component({
  selector: 'ef-asset-disposals',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, ReasonBoxComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="adis-title" data-testid="disposals-section">
      <h2 id="adis-title">Ventas</h2>
      <p class="hint">Una venta referencia ingresos que ya registraste: esa parte deja de contar como ingreso operativo. No se crea dinero nuevo.</p>
      @if (message(); as text) { <p class="success" role="status" data-testid="disposal-message">{{ text }}</p> }
      @if (lastResult(); as d) { <p class="info" role="status" data-testid="disposal-result">{{ outcomeText(d) }}</p> }
      @if (listError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (canManage() && asset().state === 'ACTIVE' && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="disposal-new" (click)="openForm()">Registrar venta</button></div> }
      @if (formOpen()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid" data-testid="disposal-form" aria-label="Registrar venta">
          <label class="field"><span>Fecha de venta (exacta, no futura)</span><input type="date" [max]="today" formControlName="date" data-testid="disposal-date"></label>
          <label class="field"><span>Porcentaje vendido (máx. {{ percent(asset().ownershipPercent) }})</span><input type="number" min="0.01" [max]="asset().ownershipPercent ?? 100" step="0.01" formControlName="percent" data-testid="disposal-percent"></label>
          <label class="field wide"><span>Notas (opcional)</span><input type="text" maxlength="500" formControlName="notes" data-testid="disposal-notes"></label>

          <fieldset class="wide" data-testid="disposal-incomes">
            <legend>Ingresos que respaldan lo recibido</legend>
            <div class="toolbar">
              <label class="field"><span>Desde</span><input type="date" formControlName="from" data-testid="inc-from"></label>
              <label class="field"><span>Hasta</span><input type="date" formControlName="to" data-testid="inc-to"></label>
              <button type="button" class="button btn-info" data-testid="inc-search" [disabled]="incLoading()" (click)="searchIncomes()" [attr.aria-busy]="incLoading() ? 'true' : null">{{ incLoading() ? 'Buscando…' : 'Buscar ingresos' }}</button>
            </div>
            @if (incError(); as text) { <p class="form-error" role="alert" data-testid="inc-error">{{ text }}</p> }
            @if (searched() && incomes().length === 0 && !incError()) { <p class="meta" data-testid="inc-empty">No hay ingresos vigentes con esos filtros.</p> }
            @for (i of incomes(); track i.id) {
              <div class="pick" [attr.data-testid]="'inc-row-' + i.id">
                <input type="checkbox" [attr.aria-label]="'Usar ingreso ' + i.description" [checked]="isChosen(i.id)" [attr.data-testid]="'inc-check-' + i.id" (change)="toggle(i, $any($event.target).checked)">
                <span>{{ i.description }} · {{ i.incomeDate | dateEs }} · {{ money(i.amount) }}</span>
                @if (isChosen(i.id)) {
                  <input type="number" min="0.01" step="0.01" class="inc-amount" [attr.aria-label]="'Importe de ' + i.description" [attr.data-testid]="'inc-amount-' + i.id" [value]="amountOf(i.id)" (input)="setAmount(i.id, $any($event.target).value)">
                }
              </div>
            }
          </fieldset>

          <section class="info wide stack" data-testid="disposal-preview" aria-live="polite">
            <strong>Vista previa</strong>
            <p data-testid="preview-carrying">Valor en libros de lo vendido: @if (carrying() != null) { <strong>{{ money(carrying()) }}</strong> (valoración {{ money(valuationAmount()) }} × {{ percent(percentValue()) }}) } @else { no disponible: el activo no tiene valoración reconocida. }</p>
            <p data-testid="preview-proceeds">Lo recibido (suma de ingresos elegidos): <strong>{{ money(proceeds()) }}</strong></p>
            @if (outcome(); as o) {
              <p data-testid="preview-outcome">Recuperación de valor: {{ money(o.recovery) }} · {{ o.kind === 'GAIN' ? 'Ganancia: ' + money(o.gainLoss) : o.kind === 'LOSS' ? 'Pérdida: ' + money(-o.gainLoss) : 'Sin ganancia ni pérdida' }}</p>
            }
            <p class="hint">Estimado con la última valoración vigente en la fecha elegida; el servidor congela ese resultado al registrar la venta.</p>
          </section>

          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="disposal-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="disposal-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Registrar venta' }}</button>
            <button class="button secondary" type="button" data-testid="disposal-cancel-form" (click)="formOpen.set(false)">Cancelar</button>
          </div>
        </form>
      }
      @if (items().length === 0) {
        <p class="meta" data-testid="disposals-empty">Este activo no tiene ventas registradas.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="disposals-table">
            <caption class="sr-only">Ventas del activo</caption>
            <thead><tr><th scope="col">Fecha</th><th scope="col" class="num">% vendido</th><th scope="col" class="num">Recibido</th><th scope="col" class="num">Valor en libros</th><th scope="col">Resultado</th><th scope="col">Estado</th><th scope="col"></th></tr></thead>
            <tbody>
              @for (d of items(); track d.id) {
                <tr [attr.data-testid]="'disposal-row-' + d.id" [class.cancelled]="d.status !== 'ACTIVE'">
                  <td>{{ d.disposalDate | dateEs }}</td>
                  <td class="num">{{ percent(d.disposedPercent) }}</td>
                  <td class="num">{{ money(d.proceedsAmount) }}</td>
                  <td class="num">{{ money(d.carryingValue) }}<br><small class="hint">{{ money(d.valuationAmount) }} × {{ percent(d.disposedPercent) }}</small></td>
                  <td data-testid="disposal-outcome">{{ outcomeText(d) }}</td>
                  <td>{{ status(d.status) }}@if (d.cancelReason) { <br><small class="hint">Motivo: {{ d.cancelReason }}</small> }</td>
                  <td>@if (canManage() && d.status === 'ACTIVE') { <button type="button" class="button secondary" [attr.data-testid]="'disposal-cancel-' + d.id" (click)="cancelling.set(d)">Anular</button> }</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (cancelling(); as target) {
        <ef-reason-box data-testid="disposal-cancel-box" heading="Anular venta" description="Los ingresos referenciados quedan libres (vuelven a contar como ingreso operativo) y se elimina la versión de participación de la venta."
          confirmLabel="Anular venta" [submitting]="cancelBusy()" [error]="cancelError()" (confirmed)="confirmCancel(target, $event.reason)" (dismissed)="cancelling.set(null)" />
      }
    </section>
  `
})
export class AssetDisposalsComponent implements OnInit {
  readonly asset = input.required<AssetView>();
  readonly canManage = input(false);
  readonly assetChanged = output<AssetView>();

  private readonly api = inject(AssetsApiService);
  private readonly incomesApi = inject(IncomeApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<DisposalView[]>([]);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly lastResult = signal<DisposalView | null>(null);
  readonly formOpen = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<DisposalView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly incomes = signal<IncomeResponseDto[]>([]);
  readonly incLoading = signal(false);
  readonly incError = signal<string | null>(null);
  readonly searched = signal(false);
  /** Ingresos elegidos: incomeId → importe asignado (texto, editable). */
  readonly chosen = signal<ReadonlyMap<number, string>>(new Map());
  readonly percentValue = signal<number | null>(null);

  protected readonly today = todayBogota();
  protected readonly money = money;
  protected readonly percent = percentText;
  protected readonly status = statusLabel;
  protected readonly outcomeText = disposalOutcomeText;

  /** Valoración que el servidor puede usar para la fecha elegida, usada solo para la vista previa. */
  readonly valuations = signal<ValuationView[]>([]);
  protected readonly valuation = computed(() => {
    const asOf = this.form.controls.date.value;
    const candidates = this.valuations().filter((v) => v.status === 'ACTIVE' && v.valuationDate <= asOf);
    return candidates.sort((a, b) => b.valuationDate.localeCompare(a.valuationDate))[0] ?? null;
  });
  protected readonly valuationAmount = computed(() => this.valuation()?.amount ?? this.asset().commercialValue?.amount ?? null);
  protected readonly carrying = computed(() => carryingPreview(this.valuationAmount(), this.percentValue()));
  protected readonly proceeds = computed(() => [...this.chosen().values()].reduce((sum, value) => sum + (Number(value) || 0), 0));
  protected readonly outcome = computed(() => {
    const carrying = this.carrying();

    return carrying == null || this.chosen().size === 0 ? null : disposalOutcome(this.proceeds(), carrying);
  });

  readonly form = new FormGroup({
    date: new FormControl(todayBogota(), { nonNullable: true }),
    percent: new FormControl<number | null>(null),
    notes: new FormControl('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true })
  });

  ngOnInit(): void {
    this.reload();
    this.form.controls.percent.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.percentValue.set(v == null || (v as unknown) === '' ? null : Number(v)));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.renewKey());
  }

  reload(): void {
    this.api.listDisposals(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => {
        this.listError.set(null);
        this.items.set(asList(list));
      },
      error: (error: unknown) => this.listError.set(assetErrorMessage(error))
    });
    this.api.listValuations(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => this.valuations.set(asList(list)),
      error: () => this.valuations.set([])
    });
  }

  openForm(): void {
    this.form.reset({ date: todayBogota(), percent: this.asset().ownershipPercent, notes: '', from: '', to: '' });
    this.percentValue.set(this.asset().ownershipPercent);
    this.chosen.set(new Map());
    this.incomes.set([]);
    this.searched.set(false);
    this.error.set(null);
    this.formOpen.set(true);
  }

  searchIncomes(): void {
    const raw = this.form.getRawValue();
    this.incLoading.set(true);
    this.incError.set(null);
    this.incomesApi.listIncomes(this.accountId(), { from: raw.from || null, to: raw.to || null, status: 'ACTIVE', size: 50, sort: 'incomeDate,desc' }).pipe(take(1)).subscribe({
      next: (page) => {
        this.incLoading.set(false);
        this.searched.set(true);
        this.incomes.set(page.content ?? []);
      },
      error: (error: unknown) => {
        this.incLoading.set(false);
        this.incomes.set([]);
        this.incError.set(assetErrorMessage(error));
      }
    });
  }

  isChosen(id: number): boolean {
    return this.chosen().has(id);
  }

  amountOf(id: number): string {
    return this.chosen().get(id) ?? '';
  }

  toggle(income: IncomeResponseDto, checked: boolean): void {
    const next = new Map(this.chosen());
    if (checked) {
      next.set(income.id, String(income.amount));
    } else {
      next.delete(income.id);
    }
    this.chosen.set(next);
    this.renewKey();
  }

  setAmount(id: number, value: string): void {
    this.chosen.set(new Map(this.chosen()).set(id, value));
    this.renewKey();
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    const raw = this.form.getRawValue();
    const percent = raw.percent == null || (raw.percent as unknown) === '' ? NaN : Number(raw.percent);
    const max = this.asset().ownershipPercent ?? 100;
    const refs: DisposalIncomeRef[] = [];

    if (!raw.date || isFutureDate(raw.date)) {
      this.error.set('La fecha de venta es obligatoria y no puede ser futura.');
      return;
    }
    if (!(percent > 0 && percent <= max)) {
      this.error.set(`El porcentaje vendido debe ser mayor que 0 y como máximo tu participación actual (${percentText(max)}).`);
      return;
    }
    if (this.chosen().size === 0) {
      this.error.set('Elige uno o más ingresos ya registrados que respalden lo recibido por la venta.');
      return;
    }
    for (const [incomeId, text] of this.chosen()) {
      if (!isValidAmount(text)) {
        this.error.set('Cada ingreso elegido necesita un importe mayor que cero con a lo sumo 2 decimales.');
        return;
      }
      refs.push({ incomeId, amount: Number(text) });
    }
    this.saving.set(true);
    this.api.dispose(this.accountId(), this.asset().id, { disposalDate: raw.date, disposedPercent: percent, incomes: refs, notes: raw.notes.trim() || null, idempotencyKey: this.key.current }).pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.key.renew();
        this.formOpen.set(false);
        this.message.set('Venta registrada.');
        this.lastResult.set(result.disposal);
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(assetErrorMessage(error));
      }
    });
  }

  confirmCancel(d: DisposalView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelDisposal(this.accountId(), this.asset().id, d.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.lastResult.set(null);
        this.message.set('Venta anulada.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }

  private renewKey(): void {
    if (!this.saving()) {
      this.key.renew();
    }
  }
}

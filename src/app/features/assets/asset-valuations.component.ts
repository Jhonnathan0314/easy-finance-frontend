import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, VALUATION_METHODS, asList, isFutureDate, isValidAmount, methodLabel, money, statusLabel, todayBogota } from '../../core/assets/assets.utils';
import { VALUATION_METHOD_LABELS } from '../../shared/labels/domains/assets.labels';
import { AccountStore } from '../../core/state/account.store';
import { AssetView, ValuationMethod, ValuationResult, ValuationView } from '../../shared/models';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { ASSETS_STYLES } from './assets-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-12: valoraciones declaradas (crear / anular / reemplazar). Cada valoración es un «escalón»: rige hasta la siguiente; no se interpola. */
@Component({
  selector: 'ef-asset-valuations',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, ReasonBoxComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="av-title" data-testid="valuations-section">
      <h2 id="av-title">Valoraciones</h2>
      <p class="hint">La valoración vigente a una fecha es la última con fecha igual o anterior. Antes de la primera valoración el activo queda «sin reconocer» (no vale cero).</p>
      @if (message(); as text) { <p class="success" role="status" data-testid="valuation-message">{{ text }}</p> }
      @if (listError(); as text) { <p class="error" role="alert" data-testid="valuation-list-error">{{ text }}</p> }
      @if (canManage() && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="valuation-new" (click)="openNew()">Registrar valoración</button></div> }
      @if (formOpen()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid" data-testid="valuation-form" [attr.aria-label]="replacing() ? 'Reemplazar valoración' : 'Registrar valoración'">
          @if (replacing(); as old) { <p class="info wide" data-testid="valuation-replace-note">Reemplazas la valoración del {{ old.valuationDate | dateEs }}: se anula y se registra la nueva en una sola operación.</p> }
          <label class="field"><span>Fecha de la valoración (exacta, no futura)</span><input type="date" [max]="today" formControlName="date" data-testid="valuation-date"></label>
          <label class="field"><span>Valor comercial (COP)</span><input type="number" min="0" step="0.01" formControlName="amount" data-testid="valuation-amount"></label>
          <label class="field">
            <span>Método</span>
            <select formControlName="method" data-testid="valuation-method">
              @for (m of methods; track m) { <option [value]="m">{{ methodLabels[m] }}</option> }
            </select>
          </label>
          <label class="field wide"><span>Fuente o nota (opcional)</span><input type="text" maxlength="500" formControlName="note" data-testid="valuation-note"></label>
          @if (replacing()) { <label class="field wide"><span>Motivo del reemplazo (5 a 500 caracteres)</span><input type="text" maxlength="500" formControlName="reason" data-testid="valuation-reason"></label> }
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="valuation-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="valuation-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : replacing() ? 'Reemplazar valoración' : 'Guardar valoración' }}</button>
            <button class="button secondary" type="button" data-testid="valuation-cancel-form" (click)="closeForm()">Cancelar</button>
          </div>
        </form>
      }
      @if (items().length === 0) {
        <p class="meta" data-testid="valuations-empty">Aún no hay valoraciones.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="valuations-table">
            <caption class="sr-only">Valoraciones del activo</caption>
            <thead><tr><th scope="col">Fecha</th><th scope="col" class="num">Valor</th><th scope="col">Método</th><th scope="col">Estado</th><th scope="col"></th></tr></thead>
            <tbody>
              @for (v of items(); track v.id) {
                <tr [attr.data-testid]="'valuation-row-' + v.id" [class.cancelled]="v.status !== 'ACTIVE'">
                  <td>{{ v.valuationDate | dateEs }}</td>
                  <td class="num">{{ money(v.amount) }}</td>
                  <td>{{ method(v.method) }}@if (v.sourceNote) { <br><small class="hint">{{ v.sourceNote }}</small> }</td>
                  <td>{{ status(v.status) }}@if (v.cancelReason) { <br><small class="hint">Motivo: {{ v.cancelReason }}</small> }</td>
                  <td>
                    @if (canManage() && v.status === 'ACTIVE') {
                      <div class="actions">
                        <button type="button" class="button secondary" [attr.data-testid]="'valuation-replace-' + v.id" (click)="openReplace(v)">Reemplazar</button>
                        <button type="button" class="button secondary" [attr.data-testid]="'valuation-cancel-' + v.id" (click)="cancelling.set(v)">Anular</button>
                      </div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (cancelling(); as target) {
        <ef-reason-box data-testid="valuation-cancel-box" heading="Anular valoración" description="La valoración deja de regir; el activo vuelve a la valoración anterior (o queda sin reconocer si era la única)."
          confirmLabel="Anular valoración" [submitting]="cancelBusy()" [error]="cancelError()" (confirmed)="confirmCancel(target, $event.reason)" (dismissed)="cancelling.set(null)" />
      }
    </section>
  `
})
export class AssetValuationsComponent implements OnInit {
  readonly asset = input.required<AssetView>();
  readonly canManage = input(false);
  readonly assetChanged = output<AssetView>();

  private readonly api = inject(AssetsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<ValuationView[]>([]);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly replacing = signal<ValuationView | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<ValuationView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);

  protected readonly today = todayBogota();
  protected readonly methods = VALUATION_METHODS;
  protected readonly methodLabels = VALUATION_METHOD_LABELS;
  protected readonly money = money;
  protected readonly method = methodLabel;
  protected readonly status = statusLabel;

  readonly form = new FormGroup({
    date: new FormControl(todayBogota(), { nonNullable: true }),
    amount: new FormControl<number | null>(null),
    method: new FormControl<ValuationMethod>('COMMERCIAL_ESTIMATE', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
    reason: new FormControl('', { nonNullable: true })
  });

  ngOnInit(): void {
    this.reload();
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  reload(): void {
    this.api.listValuations(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => {
        this.listError.set(null);
        this.items.set(asList(list));
      },
      error: (error: unknown) => this.listError.set(assetErrorMessage(error))
    });
  }

  openNew(): void {
    this.replacing.set(null);
    this.form.reset({ date: todayBogota(), amount: null, method: 'COMMERCIAL_ESTIMATE', note: '', reason: '' });
    this.error.set(null);
    this.formOpen.set(true);
  }

  openReplace(v: ValuationView): void {
    this.replacing.set(v);
    this.form.reset({ date: v.valuationDate, amount: v.amount, method: v.method as ValuationMethod, note: v.sourceNote ?? '', reason: '' });
    this.error.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.replacing.set(null);
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    const raw = this.form.getRawValue();
    const amount = raw.amount == null || (raw.amount as unknown) === '' ? NaN : Number(raw.amount);
    const old = this.replacing();
    const reason = raw.reason.trim();

    if (!raw.date || isFutureDate(raw.date)) {
      this.error.set('La fecha de la valoración es obligatoria y no puede ser futura.');
      return;
    }
    if (!(amount === 0 || isValidAmount(amount))) {
      this.error.set('El valor debe ser un importe de 0 o más con a lo sumo 2 decimales.');
      return;
    }
    if (old && (reason.length < 5 || reason.length > 500)) {
      this.error.set('Escribe el motivo del reemplazo (5 a 500 caracteres).');
      return;
    }
    const body = { valuationDate: raw.date, amount, method: raw.method, sourceNote: raw.note.trim() || null, idempotencyKey: this.key.current };
    const accountId = this.accountId();
    const assetId = this.asset().id;
    this.run(old ? this.api.replaceValuation(accountId, assetId, old.id, { ...body, reason }) : this.api.createValuation(accountId, assetId, body), old ? 'Valoración reemplazada.' : 'Valoración registrada.');
  }

  confirmCancel(v: ValuationView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelValuation(this.accountId(), this.asset().id, v.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.message.set('Valoración anulada.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }

  private run(request$: Observable<ValuationResult>, done: string): void {
    this.saving.set(true);
    request$.pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.key.renew();
        this.closeForm();
        this.message.set(done);
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(assetErrorMessage(error));
      }
    });
  }
}

import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, asList, isFutureDate, labelOf, percentText, statusLabel, todayBogota } from '../../core/assets/assets.utils';
import { ORIGIN_LABELS } from '../../shared/labels/domains/assets.labels';
import { AccountStore } from '../../core/state/account.store';
import { AssetView, OwnershipResult, OwnershipVersionView } from '../../shared/models';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { ASSETS_STYLES } from './assets-styles';

/** EF-12: versiones de participación del hogar en el activo (ajustar / anular / reemplazar). Las de origen «Venta» se anulan anulando la venta. */
@Component({
  selector: 'ef-asset-ownership',
  standalone: true,
  imports: [ReactiveFormsModule, ReasonBoxComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="ao-title" data-testid="ownership-section">
      <h2 id="ao-title">Participación</h2>
      <p class="hint">Tu porcentaje de propiedad rige desde su fecha. El valor del activo en tu patrimonio es la valoración por este porcentaje.</p>
      @if (message(); as text) { <p class="success" role="status" data-testid="ownership-message">{{ text }}</p> }
      @if (listError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (canManage() && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="ownership-new" (click)="openNew()">Ajustar participación</button></div> }
      @if (formOpen()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid" data-testid="ownership-form" [attr.aria-label]="replacing() ? 'Reemplazar participación' : 'Ajustar participación'">
          @if (replacing(); as old) { <p class="info wide">Reemplazas la versión del {{ old.effectiveFrom }} ({{ percent(old.percent) }}).</p> }
          <label class="field"><span>Vigente desde (exacta, no futura)</span><input type="date" [max]="today" formControlName="from" data-testid="ownership-from"></label>
          <label class="field"><span>Participación (%)</span><input type="number" min="0" max="100" step="0.01" formControlName="percent" data-testid="ownership-percent"></label>
          <label class="field wide"><span>Motivo{{ replacing() ? ' (obligatorio, 5 a 500 caracteres)' : ' (opcional)' }}</span><input type="text" maxlength="500" formControlName="reason" data-testid="ownership-reason"></label>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="ownership-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="ownership-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Guardar' }}</button>
            <button class="button secondary" type="button" (click)="closeForm()">Cancelar</button>
          </div>
        </form>
      }
      @if (items().length === 0) {
        <p class="meta" data-testid="ownership-empty">Sin versiones de participación.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="ownership-table">
            <caption class="sr-only">Versiones de participación</caption>
            <thead><tr><th scope="col">Desde</th><th scope="col" class="num">Participación</th><th scope="col">Origen</th><th scope="col">Estado</th><th scope="col"></th></tr></thead>
            <tbody>
              @for (o of items(); track o.id) {
                <tr [attr.data-testid]="'ownership-row-' + o.id" [class.cancelled]="o.status !== 'ACTIVE'">
                  <td>{{ o.effectiveFrom }}</td>
                  <td class="num">{{ percent(o.percent) }}</td>
                  <td>{{ origin(o.origin) }}@if (o.reason) { <br><small class="hint">{{ o.reason }}</small> }</td>
                  <td>{{ status(o.status) }}@if (o.cancelReason) { <br><small class="hint">Motivo: {{ o.cancelReason }}</small> }</td>
                  <td>
                    @if (canManage() && o.status === 'ACTIVE' && o.origin !== 'DISPOSAL') {
                      <div class="actions">
                        <button type="button" class="button secondary" [attr.data-testid]="'ownership-replace-' + o.id" (click)="openReplace(o)">Reemplazar</button>
                        <button type="button" class="button secondary" [attr.data-testid]="'ownership-cancel-' + o.id" (click)="cancelling.set(o)">Anular</button>
                      </div>
                    } @else if (o.origin === 'DISPOSAL' && o.status === 'ACTIVE') {
                      <small class="hint">Se anula anulando la venta.</small>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (cancelling(); as target) {
        <ef-reason-box data-testid="ownership-cancel-box" heading="Anular versión de participación" description="La participación vuelve a la versión anterior desde esa fecha."
          confirmLabel="Anular versión" [submitting]="cancelBusy()" [error]="cancelError()" (confirmed)="confirmCancel(target, $event.reason)" (dismissed)="cancelling.set(null)" />
      }
    </section>
  `
})
export class AssetOwnershipComponent implements OnInit {
  readonly asset = input.required<AssetView>();
  readonly canManage = input(false);
  readonly assetChanged = output<AssetView>();

  private readonly api = inject(AssetsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<OwnershipVersionView[]>([]);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly replacing = signal<OwnershipVersionView | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<OwnershipVersionView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);

  protected readonly today = todayBogota();
  protected readonly percent = percentText;
  protected readonly status = statusLabel;
  protected readonly origin = (v: string) => labelOf(ORIGIN_LABELS, v);

  readonly form = new FormGroup({
    from: new FormControl(todayBogota(), { nonNullable: true }),
    percent: new FormControl<number | null>(null),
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
    this.api.listOwnership(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => {
        this.listError.set(null);
        this.items.set(asList(list));
      },
      error: (error: unknown) => this.listError.set(assetErrorMessage(error))
    });
  }

  openNew(): void {
    this.replacing.set(null);
    this.form.reset({ from: todayBogota(), percent: this.asset().ownershipPercent, reason: '' });
    this.error.set(null);
    this.formOpen.set(true);
  }

  openReplace(o: OwnershipVersionView): void {
    this.replacing.set(o);
    this.form.reset({ from: o.effectiveFrom, percent: o.percent, reason: '' });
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
    const percent = raw.percent == null || (raw.percent as unknown) === '' ? NaN : Number(raw.percent);
    const reason = raw.reason.trim();
    const old = this.replacing();

    if (!raw.from || isFutureDate(raw.from)) {
      this.error.set('La fecha es obligatoria y no puede ser futura.');
      return;
    }
    if (!(percent >= 0 && percent <= 100)) {
      this.error.set('La participación debe estar entre 0 y 100 %.');
      return;
    }
    if (old && (reason.length < 5 || reason.length > 500)) {
      this.error.set('Escribe el motivo del reemplazo (5 a 500 caracteres).');
      return;
    }
    const body = { effectiveFrom: raw.from, percent, reason: reason || null, idempotencyKey: this.key.current };
    const accountId = this.accountId();
    const assetId = this.asset().id;
    this.run(old ? this.api.replaceOwnership(accountId, assetId, old.id, body) : this.api.adjustOwnership(accountId, assetId, body), old ? 'Participación reemplazada.' : 'Participación ajustada.');
  }

  confirmCancel(o: OwnershipVersionView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelOwnership(this.accountId(), this.asset().id, o.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.message.set('Versión de participación anulada.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }

  private run(request$: Observable<OwnershipResult>, done: string): void {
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

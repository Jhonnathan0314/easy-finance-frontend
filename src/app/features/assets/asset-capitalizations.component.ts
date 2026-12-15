import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, TREATMENT_OPTIONS, asList, isValidAmount, money, statusLabel, treatmentLabel } from '../../core/assets/assets.utils';
import { TREATMENT_DEFINITIONS, TREATMENT_LABELS } from '../../shared/labels/domains/assets.labels';
import { AccountStore } from '../../core/state/account.store';
import { AssetView, CapitalizationCandidate, CapitalizationResult, CapitalizationTreatment, CapitalizationView } from '../../shared/models';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { ASSETS_STYLES } from './assets-styles';

/**
 * EF-12: capitalizaciones (gasto → activo). Adquisición y mejora reclasifican el consumo; mantenimiento solo asocia el gasto.
 * Los gastos elegibles vienen de `capitalization-candidates` (solo lectura) con su importe sin clasificar.
 */
@Component({
  selector: 'ef-asset-capitalizations',
  standalone: true,
  imports: [ReactiveFormsModule, ReasonBoxComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="ac-title" data-testid="capitalizations-section">
      <h2 id="ac-title">Capitalizaciones</h2>
      <ul class="definitions" data-testid="treatment-definitions">
        @for (t of treatments; track t) { <li [attr.data-testid]="'definition-' + t">{{ definitions[t] }}</li> }
      </ul>
      @if (message(); as text) { <p class="success" role="status" data-testid="cap-message">{{ text }}</p> }
      @if (listError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (canManage() && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="cap-new" (click)="openNew()">Capitalizar un gasto</button></div> }
      @if (formOpen()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid" data-testid="cap-form" [attr.aria-label]="replacing() ? 'Reemplazar capitalización' : 'Capitalizar un gasto'">
          @if (replacing(); as old) { <p class="info wide" data-testid="cap-replace-note">Reemplazas la capitalización #{{ old.id }}: se anula y se registra la nueva en una sola operación.</p> }
          <label class="field wide">
            <span>Tratamiento</span>
            <select formControlName="treatment" data-testid="cap-treatment">
              @for (t of treatments; track t) { <option [value]="t">{{ labels[t] }}</option> }
            </select>
          </label>
          <p class="hint wide" data-testid="cap-treatment-hint">{{ definitions[currentTreatment()] }}</p>

          <fieldset class="wide" data-testid="cap-candidates">
            <legend>Gasto a capitalizar</legend>
            <div class="toolbar">
              <label class="field"><span>Desde</span><input type="date" formControlName="from" data-testid="cand-from"></label>
              <label class="field"><span>Hasta</span><input type="date" formControlName="to" data-testid="cand-to"></label>
              <label class="field"><span>Importe mínimo</span><input type="number" min="0" step="0.01" formControlName="minAmount" data-testid="cand-min"></label>
              <button type="button" class="button btn-info" data-testid="cand-search" [disabled]="candLoading()" (click)="searchCandidates()" [attr.aria-busy]="candLoading() ? 'true' : null">{{ candLoading() ? 'Buscando…' : 'Buscar gastos' }}</button>
            </div>
            @if (candError(); as text) { <p class="form-error" role="alert" data-testid="cand-error">{{ text }}</p> }
            @if (searched() && candidates().length === 0 && !candError()) { <p class="meta" data-testid="cand-empty">No hay gastos elegibles con esos filtros.</p> }
            @if (candidates().length) {
              <div class="table-wrap">
                <table data-testid="cand-table">
                  <caption class="sr-only">Gastos elegibles</caption>
                  <thead><tr><th scope="col">Gasto</th><th scope="col">Fecha</th><th scope="col" class="num">Importe</th><th scope="col" class="num">Sin clasificar</th><th scope="col"></th></tr></thead>
                  <tbody>
                    @for (c of candidates(); track c.expenseId) {
                      <tr [attr.data-testid]="'cand-row-' + c.expenseId">
                        <th scope="row">{{ c.description || 'Gasto #' + c.expenseId }}</th>
                        <td>{{ c.expenseDate || 'Sin información' }}</td>
                        <td class="num">{{ c.effectiveAmount != null ? money(c.effectiveAmount) : 'Sin información' }}</td>
                        <td class="num" data-testid="cand-unclassified">{{ money(c.unclassifiedAmount) }}</td>
                        <td><button type="button" class="button secondary" [attr.data-testid]="'cand-pick-' + c.expenseId" (click)="pick(c)">Elegir</button></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (selected(); as s) {
              <p class="info" data-testid="cand-selected">Gasto elegido: <strong>{{ s.description || 'Gasto #' + s.expenseId }}</strong> · sin clasificar {{ money(s.unclassifiedAmount) }}. Puedes capitalizar hasta ese importe.</p>
            } @else if (expenseIdValue()) {
              <p class="info" data-testid="cand-selected-id">Gasto #{{ expenseIdValue() }}</p>
            }
          </fieldset>

          <label class="field"><span>Importe a capitalizar (COP)</span><input type="number" min="0.01" step="0.01" formControlName="amount" data-testid="cap-amount"></label>
          <label class="field wide"><span>Motivo{{ replacing() ? ' (obligatorio, 5 a 500 caracteres)' : ' (opcional)' }}</span><input type="text" maxlength="500" formControlName="reason" data-testid="cap-reason"></label>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="cap-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="cap-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : replacing() ? 'Reemplazar' : 'Capitalizar' }}</button>
            <button class="button secondary" type="button" data-testid="cap-cancel-form" (click)="closeForm()">Cancelar</button>
          </div>
        </form>
      }
      @if (items().length === 0) {
        <p class="meta" data-testid="caps-empty">Aún no hay gastos capitalizados en este activo.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="caps-table">
            <caption class="sr-only">Capitalizaciones del activo</caption>
            <thead><tr><th scope="col">Gasto</th><th scope="col">Tratamiento</th><th scope="col">Fecha</th><th scope="col" class="num">Importe</th><th scope="col">Estado</th><th scope="col"></th></tr></thead>
            <tbody>
              @for (c of items(); track c.id) {
                <tr [attr.data-testid]="'cap-row-' + c.id" [class.cancelled]="c.status !== 'ACTIVE'">
                  <th scope="row">{{ c.expenseDescription || 'Gasto #' + c.expenseId }}</th>
                  <td>{{ treatment(c.treatment) }}</td>
                  <td>{{ c.capitalizationDate || 'Sin información' }}</td>
                  <td class="num">{{ money(c.amount) }}</td>
                  <td>{{ status(c.status) }}@if (c.cancelReason) { <br><small class="hint">Motivo: {{ c.cancelReason }}</small> }</td>
                  <td>
                    @if (canManage() && c.status === 'ACTIVE') {
                      <div class="actions">
                        <button type="button" class="button secondary" [attr.data-testid]="'cap-replace-' + c.id" (click)="openReplace(c)">Reemplazar</button>
                        <button type="button" class="button secondary" [attr.data-testid]="'cap-cancel-' + c.id" (click)="cancelling.set(c)">Anular</button>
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
        <ef-reason-box data-testid="cap-cancel-box" heading="Anular capitalización" description="El gasto vuelve a contar como consumo (si era adquisición o mejora) y deja de estar asociado al activo."
          confirmLabel="Anular capitalización" [submitting]="cancelBusy()" [error]="cancelError()" (confirmed)="confirmCancel(target, $event.reason)" (dismissed)="cancelling.set(null)" />
      }
    </section>
  `
})
export class AssetCapitalizationsComponent implements OnInit {
  readonly asset = input.required<AssetView>();
  readonly canManage = input(false);
  readonly assetChanged = output<AssetView>();

  private readonly api = inject(AssetsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<CapitalizationView[]>([]);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly replacing = signal<CapitalizationView | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<CapitalizationView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly candidates = signal<CapitalizationCandidate[]>([]);
  readonly candLoading = signal(false);
  readonly candError = signal<string | null>(null);
  readonly searched = signal(false);
  readonly selected = signal<CapitalizationCandidate | null>(null);
  readonly expenseIdValue = signal<number | null>(null);
  readonly currentTreatment = signal<CapitalizationTreatment>('IMPROVEMENT');

  protected readonly treatments = TREATMENT_OPTIONS;
  protected readonly labels = TREATMENT_LABELS;
  protected readonly definitions = TREATMENT_DEFINITIONS;
  protected readonly money = money;
  protected readonly treatment = treatmentLabel;
  protected readonly status = statusLabel;

  readonly form = new FormGroup({
    treatment: new FormControl<CapitalizationTreatment>('IMPROVEMENT', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    minAmount: new FormControl<number | null>(null),
    amount: new FormControl<number | null>(null),
    reason: new FormControl('', { nonNullable: true })
  });

  ngOnInit(): void {
    this.reload();
    this.form.controls.treatment.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((t) => this.currentTreatment.set(t));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  reload(): void {
    this.api.listCapitalizations(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => {
        this.listError.set(null);
        this.items.set(asList(list));
      },
      error: (error: unknown) => this.listError.set(assetErrorMessage(error))
    });
  }

  openNew(): void {
    this.replacing.set(null);
    this.resetPicker();
    this.form.reset({ treatment: 'IMPROVEMENT', from: '', to: '', minAmount: null, amount: null, reason: '' });
    this.currentTreatment.set('IMPROVEMENT');
    this.error.set(null);
    this.formOpen.set(true);
  }

  openReplace(c: CapitalizationView): void {
    this.replacing.set(c);
    this.resetPicker();
    this.expenseIdValue.set(c.expenseId);
    this.form.reset({ treatment: c.treatment, from: '', to: '', minAmount: null, amount: c.amount, reason: '' });
    this.currentTreatment.set(c.treatment);
    this.error.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.replacing.set(null);
  }

  searchCandidates(): void {
    const raw = this.form.getRawValue();
    this.candLoading.set(true);
    this.candError.set(null);
    this.api
      .capitalizationCandidates(this.accountId(), { from: raw.from || null, to: raw.to || null, minAmount: raw.minAmount == null || (raw.minAmount as unknown) === '' ? null : Number(raw.minAmount) })
      .pipe(take(1))
      .subscribe({
        next: (page) => {
          this.candLoading.set(false);
          this.searched.set(true);
          this.candidates.set(asList(page));
        },
        error: (error: unknown) => {
          this.candLoading.set(false);
          this.candidates.set([]);
          this.candError.set(assetErrorMessage(error));
        }
      });
  }

  pick(c: CapitalizationCandidate): void {
    this.selected.set(c);
    this.expenseIdValue.set(c.expenseId);
    this.form.controls.amount.setValue(c.unclassifiedAmount);
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    const raw = this.form.getRawValue();
    const amount = raw.amount == null || (raw.amount as unknown) === '' ? NaN : Number(raw.amount);
    const expenseId = this.expenseIdValue();
    const old = this.replacing();
    const reason = raw.reason.trim();
    const limit = this.selected()?.unclassifiedAmount ?? null;

    if (expenseId == null) {
      this.error.set('Busca y elige el gasto que quieres capitalizar.');
      return;
    }
    if (!isValidAmount(amount)) {
      this.error.set('El importe debe ser mayor que cero y tener a lo sumo 2 decimales.');
      return;
    }
    if (limit != null && amount > limit) {
      this.error.set(`El importe supera lo que queda sin clasificar de ese gasto (${money(limit)}).`);
      return;
    }
    if (old && (reason.length < 5 || reason.length > 500)) {
      this.error.set('Escribe el motivo del reemplazo (5 a 500 caracteres).');
      return;
    }
    const body = { treatment: raw.treatment, expenseId, amount, reason: reason || null, idempotencyKey: this.key.current };
    const accountId = this.accountId();
    const assetId = this.asset().id;
    this.run(
      old ? this.api.replaceCapitalization(accountId, assetId, old.id, { ...body, reason }) : this.api.capitalize(accountId, assetId, body),
      old ? 'Capitalización reemplazada.' : 'Gasto capitalizado.'
    );
  }

  confirmCancel(c: CapitalizationView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelCapitalization(this.accountId(), this.asset().id, c.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.message.set('Capitalización anulada.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }

  private resetPicker(): void {
    this.candidates.set([]);
    this.searched.set(false);
    this.selected.set(null);
    this.expenseIdValue.set(null);
    this.candError.set(null);
  }

  private run(request$: Observable<CapitalizationResult>, done: string): void {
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

import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, asList, money, statusLabel } from '../../core/assets/assets.utils';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { AccountStore } from '../../core/state/account.store';
import { AssetView, DebtLinkView, DebtResponseDto } from '../../shared/models';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { ASSETS_STYLES } from './assets-styles';

/** EF-12: vínculo informativo asset ↔ deuda (p. ej. hipoteca). No cambia el patrimonio total; solo muestra deuda vinculada y patrimonio neto del activo. */
@Component({
  selector: 'ef-asset-debt-links',
  standalone: true,
  imports: [ReactiveFormsModule, ReasonBoxComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="ad-title" data-testid="debt-links-section">
      <h2 id="ad-title">Deuda vinculada</h2>
      <p class="hint">El vínculo es informativo: muestra cuánta deuda respalda este activo y su patrimonio neto. La deuda ya se resta en el patrimonio, vinculada o no.</p>
      @if (message(); as text) { <p class="success" role="status" data-testid="link-message">{{ text }}</p> }
      @if (listError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (canManage() && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="link-new" (click)="openForm()">Vincular deuda</button></div> }
      @if (formOpen()) {
        <form class="form-grid" (submit)="$event.preventDefault(); submit()" data-testid="link-form" aria-label="Vincular deuda">
          <label class="field wide">
            <span>Deuda</span>
            <select [formControl]="debt" data-testid="link-debt">
              <option value="">Selecciona</option>
              @for (d of debts(); track d.id) { <option [value]="d.id">{{ d.name }} · pendiente {{ money(d.remainingAmount) }}</option> }
            </select>
          </label>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="link-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="link-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Vincular' }}</button>
            <button class="button secondary" type="button" (click)="formOpen.set(false)">Cancelar</button>
          </div>
        </form>
      }
      @if (items().length === 0) {
        <p class="meta" data-testid="links-empty">Este activo no tiene deuda vinculada.</p>
      } @else {
        <ul class="plain">
          @for (l of items(); track l.id) {
            <li [attr.data-testid]="'link-row-' + l.id" [class.cancelled]="l.status !== 'ACTIVE'">
              <strong>{{ l.debtName || 'Deuda #' + l.debtId }}</strong>@if (l.remainingAmount != null) { · pendiente {{ money(l.remainingAmount) }} } · {{ status(l.status) }}
              @if (l.cancelReason) { · motivo: {{ l.cancelReason }} }
              @if (canManage() && l.status === 'ACTIVE') { <button type="button" class="button secondary" [attr.data-testid]="'link-cancel-' + l.id" (click)="cancelling.set(l)">Anular vínculo</button> }
            </li>
          }
        </ul>
      }
      @if (cancelling(); as target) {
        <ef-reason-box data-testid="link-cancel-box" heading="Anular vínculo con la deuda" description="La deuda sigue existiendo y restándose del patrimonio; solo deja de estar asociada a este activo."
          confirmLabel="Anular vínculo" [submitting]="cancelBusy()" [error]="cancelError()" (confirmed)="confirmCancel(target, $event.reason)" (dismissed)="cancelling.set(null)" />
      }
    </section>
  `
})
export class AssetDebtLinksComponent implements OnInit {
  readonly asset = input.required<AssetView>();
  readonly canManage = input(false);
  readonly assetChanged = output<AssetView>();

  private readonly api = inject(AssetsApiService);
  private readonly debtsApi = inject(DebtsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<DebtLinkView[]>([]);
  readonly debts = signal<DebtResponseDto[]>([]);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<DebtLinkView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly debt = new FormControl('', { nonNullable: true });

  protected readonly money = money;
  protected readonly status = statusLabel;

  ngOnInit(): void {
    this.reload();
    this.debt.valueChanges.subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  reload(): void {
    this.api.listDebtLinks(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: (list) => {
        this.listError.set(null);
        this.items.set(asList(list));
      },
      error: (error: unknown) => this.listError.set(assetErrorMessage(error))
    });
  }

  openForm(): void {
    this.debt.setValue('');
    this.error.set(null);
    this.formOpen.set(true);
    this.debtsApi.listDebts(this.accountId(), { state: 'ACTIVE', size: 100 }).pipe(take(1)).subscribe({
      next: (page) => {
        const linked = new Set(this.items().filter((l) => l.status === 'ACTIVE').map((l) => l.debtId));
        this.debts.set(page.content.filter((d) => !linked.has(d.id)));
      },
      error: () => this.debts.set([])
    });
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    const debtId = Number(this.debt.value);
    if (!debtId) {
      this.error.set('Elige la deuda que quieres vincular.');
      return;
    }
    this.error.set(null);
    this.saving.set(true);
    this.api.linkDebt(this.accountId(), this.asset().id, { debtId, idempotencyKey: this.key.current }).pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.key.renew();
        this.formOpen.set(false);
        this.message.set('Deuda vinculada.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(assetErrorMessage(error));
      }
    });
  }

  confirmCancel(link: DebtLinkView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelDebtLink(this.accountId(), this.asset().id, link.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.message.set('Vínculo anulado.');
        this.assetChanged.emit(result.asset);
        this.reload();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }
}

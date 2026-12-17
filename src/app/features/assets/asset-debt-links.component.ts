import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { IdempotencyKeyHolder, asList, money, statusLabel } from '../../core/assets/assets.utils';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { AccountStore } from '../../core/state/account.store';
import { AssetFinancingView, AssetView, DebtLinkView, DebtResponseDto } from '../../shared/models';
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
      <h2 id="ad-title">Deudas vinculadas</h2>
      <p class="hint">Consulta histórica de financiación. Vincular o desvincular no crea ni modifica pagos, gastos ni movimientos.</p>
      @if (financing(); as f) {
        <dl class="summary" data-testid="financing-summary">
          <div class="figure"><dt>Capital financiado</dt><dd>{{ money(f.summary.capitalFinanced) }}</dd></div>
          <div class="figure"><dt>Capital amortizado</dt><dd>{{ money(f.summary.capitalAmortized) }}</dd></div>
          <div class="figure"><dt>Intereses pagados</dt><dd>{{ money(f.summary.interestPaid) }}</dd></div>
          <div class="figure"><dt>Excedentes reales</dt><dd>{{ money(f.summary.excessPaid) }}</dd></div>
          <div class="figure"><dt>Total pagado (capital + intereses)</dt><dd>{{ money(f.summary.totalPaid) }}</dd></div>
          <div class="figure liability"><dt>Capital pendiente</dt><dd>{{ money(f.summary.capitalPending) }}</dd></div>
          <div class="figure net"><dt>Patrimonio neto del activo</dt><dd>{{ f.summary.netWorth != null ? money(f.summary.netWorth) : 'Sin información' }}</dd></div>
        </dl>
        @if (!f.historicalDataComplete) {
          <p class="notice">La información histórica de financiación está incompleta; no se inventan pagos faltantes.</p>
          @for (limitation of f.historicalLimitations ?? []; track limitation) { <p class="meta">{{ limitation }}</p> }
        }
        @for (d of f.debts; track d.debtId) {
          <details class="info" [attr.data-testid]="'financing-debt-' + d.debtId">
            <summary><strong>{{ d.name }}</strong> · {{ status(d.state) }} · pendiente {{ money(d.capitalPending) }}</summary>
            <p class="meta">Financiado {{ money(d.financedCapital) }} · amortizado {{ money(d.capitalAmortized) }} · intereses {{ money(d.interestPaid) }} · excedentes {{ money(excessFor(d)) }} · total pagado (capital + intereses) {{ money(d.totalPaid) }}</p>
            @if (linkFor(d.debtId); as link) {
              @if (canManage() && link.status === 'ACTIVE') { <button type="button" class="button secondary" (click)="cancelling.set(link)">Desvincular deuda</button> }
            }
            <ul class="plain">
              @for (p of d.payments; track p.paymentId) {
                <li><strong>{{ p.paymentDate }}</strong> · {{ money(p.amount) }} (capital {{ money(p.capitalAmount) }}, intereses {{ money(p.interestAmount) }})
                  @if (p.excessAmount > 0) { · excedente real {{ money(p.excessAmount) }} }
                  @if (p.visibleExpenseId) { · gasto #{{ p.visibleExpenseId }} } @else { · sin gasto asociado }
                  <button type="button" class="button secondary" (click)="openPayment(d.debtId, p.paymentId)">Consultar / editar pago</button>
                </li>
              }
            </ul>
          </details>
        }
      } @else if (financingError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (message(); as text) { <p class="success" role="status" data-testid="link-message">{{ text }}</p> }
      @if (listError(); as text) { <p class="error" role="alert">{{ text }}</p> }
      @if (canManage() && !formOpen()) { <div class="actions"><button type="button" class="button btn-success" data-testid="link-new" (click)="openForm()">Vincular deuda</button></div> }
      @if (formOpen()) {
        <form class="ef-form" (submit)="$event.preventDefault(); submit()" data-testid="link-form" aria-label="Vincular deuda">
          <label class="field wide">
            <span>Deuda</span>
            <input type="search" [formControl]="debtSearch" placeholder="Buscar por nombre" aria-label="Buscar deuda" />
            <select [formControl]="debtState" aria-label="Estado de deuda">
              <option value="ALL">Todos los estados</option><option value="ACTIVE">Vigentes</option><option value="PAID">Pagadas</option>
            </select>
            <select [formControl]="debt" data-testid="link-debt">
              <option value="">Selecciona</option>
              @for (d of filteredDebts(); track d.id) { <option [value]="d.id">{{ d.name }} · {{ status(d.state) }} · pendiente {{ money(d.remainingAmount) }}</option> }
            </select>
          </label>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="link-error">{{ text }}</p> }
          <div class="actions wide">
            <button class="button btn-success" type="submit" data-testid="link-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Vincular' }}</button>
            <button class="button secondary" type="button" (click)="formOpen.set(false)">Cancelar</button>
          </div>
        </form>
      }
      @if (financing()?.debts?.length === 0) {
        <p class="meta" data-testid="links-empty">Este activo no tiene deuda vinculada.</p>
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
  private readonly router = inject(Router);
  private readonly debtsApi = inject(DebtsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly items = signal<DebtLinkView[]>([]);
  readonly debts = signal<DebtResponseDto[]>([]);
  readonly financing = signal<AssetFinancingView | null>(null);
  readonly financingError = signal<string | null>(null);
  readonly listError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelling = signal<DebtLinkView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly debt = new FormControl('', { nonNullable: true });
  readonly debtSearch = new FormControl('', { nonNullable: true });
  readonly debtState = new FormControl('ALL', { nonNullable: true });
  readonly debtSearchValue = signal('');
  readonly debtStateValue = signal('ALL');
  readonly filteredDebts = computed(() => {
    const text = this.debtSearchValue().trim().toLowerCase();
    const state = this.debtStateValue();
    return this.debts().filter(d => (!text || d.name.toLowerCase().includes(text)) && (state === 'ALL' || d.state === state));
  });

  protected readonly money = money;
  protected readonly status = statusLabel;

  linkFor(debtId: number): DebtLinkView | undefined {
    return this.items().find(link => link.debtId === debtId && link.status === 'ACTIVE');
  }

  excessFor(debt: AssetFinancingView['debts'][number]): number {
    return debt.payments.reduce((total, payment) => total + payment.excessAmount, 0);
  }

  openPayment(debtId: number, paymentId: number): void {
    this.router.navigate(['/app/accounts', this.accountId(), 'debts'], { queryParams: { openDebtId: debtId, openPaymentId: paymentId } });
  }

  ngOnInit(): void {
    this.reload();
    this.loadFinancing();
    this.debt.valueChanges.subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
    this.debtSearch.valueChanges.subscribe(value => this.debtSearchValue.set(value));
    this.debtState.valueChanges.subscribe(value => this.debtStateValue.set(value));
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

  private loadFinancing(): void {
    this.api.financing(this.accountId(), this.asset().id).pipe(take(1)).subscribe({
      next: value => { this.financing.set(value); this.financingError.set(null); },
      error: error => this.financingError.set(assetErrorMessage(error))
    });
  }

  openForm(): void {
    this.debt.setValue('');
    this.error.set(null);
    this.formOpen.set(true);
    this.loadDebtStates(['ACTIVE', 'PAID'], 0, []);
  }

  private loadDebtStates(states: Array<'ACTIVE' | 'PAID'>, stateIndex: number, all: DebtResponseDto[]): void {
    if (stateIndex >= states.length) {
      const linked = new Set(this.items().map((l) => l.debtId));
      this.debts.set(all.filter((d) => d.state !== 'CANCELLED' && !linked.has(d.id)));
      return;
    }
    this.loadDebtPage(states, stateIndex, 0, all);
  }

  private loadDebtPage(states: Array<'ACTIVE' | 'PAID'>, stateIndex: number, page: number, all: DebtResponseDto[]): void {
    const state = states[stateIndex];
    this.debtsApi.listDebts(this.accountId(), { page, size: 100, state }).pipe(take(1)).subscribe({
      next: (result) => {
        const combined = [...all, ...result.content];
        if (page + 1 < result.totalPages) {
          this.loadDebtPage(states, stateIndex, page + 1, combined);
          return;
        }
        this.loadDebtStates(states, stateIndex + 1, combined);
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
        this.loadFinancing();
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
        this.loadFinancing();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(assetErrorMessage(error));
      }
    });
  }
}

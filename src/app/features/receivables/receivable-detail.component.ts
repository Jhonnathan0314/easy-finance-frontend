import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { MovementResult, RecMovementType, RecMovementView } from '../../shared/models';
import { MovementFormComponent } from './movement-form.component';
import { Option } from './movement-fields.component';
import { loadFormOptions } from './receivable-catalogs';
import { receivableErrorMessage, warningMessage } from './receivable-errors';
import { ReceivableTermsComponent } from './receivable-terms.component';
import { ReasonBoxComponent } from './reason-box.component';
import { CASH_GENERAL_FLOW_NOTICE, NOT_LIQUIDITY_NOTICE, copText, partialDateText, stateLabel } from './receivable.utils';
import { CASH_EFFECT_LABELS, CASH_NONE_REASON_LABELS, CASH_REFERENCE_LABELS, MOVEMENT_TYPE_LABELS } from '../../shared/labels/domains/receivables.labels';

type DetailTab = 'movements' | 'terms';

@Component({
  selector: 'ef-receivable-detail',
  standalone: true,
  imports: [RouterLink, MovementFormComponent, ReceivableTermsComponent, ReasonBoxComponent],
  styles: `
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; margin: 0; }
    .figure { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
    .figure dt { color: var(--color-text-secondary); font-size: 0.85rem; }
    .figure dd { margin: 0.15rem 0 0; font-weight: 700; overflow-wrap: anywhere; }
    .figure.main { grid-column: 1 / -1; border-color: var(--color-accent); }
    .figure.main dd { font-size: 1.7rem; }
    .figure.info dd { font-weight: 500; }
    .meta, .hint { color: var(--color-text-secondary); font-size: 0.85rem; margin: 0; }
    .notice { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
    .progress { display: grid; gap: 0.3rem; }
    .bar { height: 0.6rem; border-radius: 999px; background: var(--color-border); overflow: hidden; }
    .bar > span { display: block; height: 100%; background: var(--color-success-solid); }
    .actions, .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .tabs button[aria-selected='true'] { border-color: var(--color-accent); background: var(--color-info-bg); color: var(--color-info-text); font-weight: 700; }
    .mv-list { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .mv-item { display: grid; gap: 0.3rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
    .mv-item.inactive { opacity: 0.7; }
    .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.1rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
    .badge.inactive { background: var(--color-border); color: var(--color-text-secondary); }
    .form-error { color: var(--color-error-text); margin: 0; }
    h2, h3 { margin: 0; }
  `,
  template: `
    <section class="page-shell" aria-labelledby="rd-title">
      <p class="meta"><a routerLink="..">Volver a Cuentas por cobrar</a></p>

      @if (loading() && !receivable()) {
        <p class="meta" role="status" aria-live="polite">Cargando cuenta por cobrar…</p>
      } @else if (loadError(); as text) {
        <div class="panel ef-alert error" role="alert">{{ text }} <button class="button secondary rd-retry" type="button" (click)="load()">Reintentar</button></div>
      } @else if (receivable(); as item) {
        <header>
          <h1 id="rd-title" class="page-title">{{ item.name }}</h1>
          <p class="page-subtitle">{{ item.counterpartyName }} · <span class="badge" [class.inactive]="item.state !== 'ACTIVE'">{{ stateLabel(item.state) }}</span></p>
          <p class="meta">Origen: {{ partialDateText(item.originated) }}</p>
          @if (item.state === 'CANCELLED') {
            <p class="meta">Anulada: {{ item.cancelReason }}</p>
          }
        </header>
        <p class="notice" role="note">{{ notLiquidity }}</p>

        @if (successMessage(); as text) {
          <div class="panel ef-alert success" role="status" aria-live="polite">{{ text }}</div>
        }
        @if (warnings().length) {
          <ul class="notice" role="status">
            @for (warning of warnings(); track warning) {
              <li>{{ warningMessage(warning) }}</li>
            }
          </ul>
        }

        <dl class="figures" aria-label="Cifras registradas">
          <div class="figure main"><dt>Capital pendiente actual</dt><dd class="fig-outstanding">{{ copText(item.amounts.outstandingPrincipal) }}</dd></div>
          <div class="figure"><dt>Saldo de apertura</dt><dd>{{ copText(item.amounts.openingPrincipal) }}</dd></div>
          <div class="figure"><dt>Desembolsos registrados</dt><dd>{{ copText(item.amounts.disbursedPrincipalRegistered) }}</dd></div>
          <div class="figure"><dt>Capital recuperado desde el registro</dt><dd class="fig-recovered">{{ copText(item.amounts.recoveredPrincipalRegistered) }}</dd></div>
          <div class="figure"><dt>Intereses cobrados (registrados)</dt><dd class="fig-interest">{{ copText(item.amounts.interestCollectedRegistered) }}</dd></div>
          <div class="figure info"><dt>Capital original reportado (informativo)</dt><dd>{{ copText(item.amounts.reportedOriginalPrincipal) }}</dd></div>
          @if (item.amounts.priorRecoveryInferred; as prior) {
            <div class="figure info"><dt>Diferencia histórica inferida — no confirmada</dt><dd>{{ copText(prior.amount) }}</dd><dd class="meta">Solo informativa: no es un cobro registrado ni se suma al saldo.</dd></div>
          }
        </dl>

        <div class="progress">
          @if (progress() === null) {
            <p class="meta rd-no-progress">Aún sin cobros registrados</p>
          } @else {
            <span class="meta">Recuperado desde el registro: {{ progressText() }}</span>
            <div class="bar" role="progressbar" aria-label="Recuperado desde el registro" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="progress()"><span [style.width.%]="progress()"></span></div>
          }
        </div>

        @if (hasCashEffect()) {
          <p class="notice rd-cash-notice" role="note">{{ cashNotice }}</p>
        }

        @if (canWrite() && item.state !== 'CANCELLED' && !form()) {
          <div class="actions">
            @if (item.state === 'ACTIVE') {
              <button id="rd-collect" class="button btn-success" type="button" (click)="openForm('COLLECTION')">Registrar cobro</button>
              <button id="rd-disburse" class="button btn-info" type="button" (click)="openForm('DISBURSEMENT')">Registrar desembolso</button>
            }
            @if (!cancelling()) {
              <button id="rd-cancel" class="btn-danger" type="button" (click)="askCancelReceivable()">Anular cuenta por cobrar</button>
            }
          </div>
        }

        @if (cancelling()) {
          <ef-reason-box
            heading="Anular cuenta por cobrar"
            description="Se anula toda la cuenta y deja de contar en los saldos. Solo es posible si no tiene cobros activos. El historial se conserva."
            confirmLabel="Confirmar anulación"
            [submitting]="submitting()"
            [error]="actionError()"
            (confirmed)="confirmCancelReceivable($event)"
            (dismissed)="cancelling.set(false)" />
        }

        @if (form(); as current) {
          <ef-movement-form
            [accountId]="accountId()"
            [receivable]="item"
            [mode]="current.replacing ? 'replace' : 'register'"
            [type]="current.type"
            [replacing]="current.replacing"
            [paymentMethods]="paymentMethods()"
            [participants]="participants()"
            (done)="onMovementDone($event)"
            (cancelled)="closeForm()" />
        }

        <div class="tabs" role="tablist" aria-label="Detalle de la cuenta por cobrar">
          <button role="tab" id="rd-tab-movements" type="button" [attr.aria-selected]="tab() === 'movements'" aria-controls="rd-panel" (click)="tab.set('movements')">Movimientos</button>
          <button role="tab" id="rd-tab-terms" type="button" [attr.aria-selected]="tab() === 'terms'" aria-controls="rd-panel" (click)="tab.set('terms')">Condiciones</button>
        </div>
        <div id="rd-panel" role="tabpanel" [attr.aria-labelledby]="'rd-tab-' + tab()">
          @if (tab() === 'movements') {
            <h2>Movimientos</h2>
            @if (movementsLoading()) {
              <p class="meta" role="status" aria-live="polite">Cargando movimientos…</p>
            } @else if (movementsError(); as text) {
              <p class="form-error" role="alert">{{ text }}</p>
            } @else if (!store.movements().length) {
              <p class="meta rd-empty">Aún no hay movimientos registrados.</p>
            } @else {
              <ul class="mv-list">
                @for (movement of store.movements(); track movement.id) {
                  <li class="mv-item" [class.inactive]="movement.status === 'CANCELLED'">
                    <span>
                      <strong>{{ typeLabel(movement.type) }}</strong> · {{ partialDateText(movement.date) }}
                      <span class="badge" [class.inactive]="movement.status === 'CANCELLED'">{{ statusText(movement) }}</span>
                    </span>
                    <span>Capital {{ copText(movement.capitalAmount) }}@if (movement.type === 'COLLECTION') { · Interés {{ copText(movement.interestAmount ?? 0) }} }</span>
                    <span class="meta">{{ cashText(movement) }}</span>
                    @if (referenceText(movement); as ref) {
                      <span class="meta mv-reference">{{ ref }}</span>
                    }
                    @if (movement.notes) {
                      <span class="meta">Notas: {{ movement.notes }}</span>
                    }
                    @if (movement.replacesMovementId) {
                      <span class="meta">Reemplaza el movimiento {{ movement.replacesMovementId }}.</span>
                    }
                    @if (movement.status === 'CANCELLED' && movement.cancelReason) {
                      <span class="meta">Motivo: {{ movement.cancelReason }}</span>
                    }
                    @if (canWrite() && item.state !== 'CANCELLED' && movement.status === 'ACTIVE' && !form()) {
                      @if (movementForeign(movement)) {
                        <span class="form-error" role="note" data-testid="movement-foreign-note">Este movimiento usó una cuenta financiera ajena: solo su titular puede reemplazarlo o anularlo.</span>
                      }
                      <div class="actions">
                        <button class="button secondary mv-replace" type="button" [disabled]="movementForeign(movement)" [attr.aria-label]="'Reemplazar ' + typeLabel(movement.type) + ' ' + movement.id" (click)="openReplace(movement)">Reemplazar</button>
                        @if (movement.type !== 'OPENING_BALANCE') {
                          <button class="btn-danger mv-cancel" type="button" [disabled]="movementForeign(movement)" [attr.aria-label]="'Anular ' + typeLabel(movement.type) + ' ' + movement.id" (click)="askCancelMovement(movement)">Anular</button>
                        }
                      </div>
                    }
                    @if (cancellingMovement()?.id === movement.id) {
                      <ef-reason-box
                        heading="Anular movimiento"
                        [description]="cancelDescription(movement)"
                        confirmLabel="Confirmar anulación"
                        [submitting]="submitting()"
                        [error]="actionError()"
                        (confirmed)="confirmCancelMovement($event)"
                        (dismissed)="cancellingMovement.set(null)" />
                    }
                  </li>
                }
              </ul>
            }
          } @else {
            <ef-receivable-terms [accountId]="accountId()" [receivable]="item" [canWrite]="canWrite() && item.state !== 'CANCELLED'" (changed)="reloadDetail()" />
          }
        </div>
      }
    </section>
  `
})
export class ReceivableDetailComponent {
  protected readonly store = inject(ReceivablesStore);
  private readonly accountStore = inject(AccountStore);
  private readonly liquidityStore = inject(LiquidityStore);
  private readonly route = inject(ActivatedRoute);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);

  protected readonly notLiquidity = NOT_LIQUIDITY_NOTICE;
  protected readonly cashNotice = CASH_GENERAL_FLOW_NOTICE;
  protected readonly copText = copText;
  protected readonly partialDateText = partialDateText;
  protected readonly stateLabel = stateLabel;
  protected readonly warningMessage = warningMessage;

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly receivableId = Number(this.route.snapshot.paramMap.get('receivableId'));
  readonly receivable = computed(() => this.store.selected());
  readonly canWrite = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly tab = signal<DetailTab>('movements');
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly movementsLoading = signal(false);
  readonly movementsError = signal<string | null>(null);
  readonly form = signal<{ type: RecMovementType; replacing: RecMovementView | null } | null>(null);
  readonly cancelling = signal(false);
  readonly cancellingMovement = signal<RecMovementView | null>(null);
  readonly submitting = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly warnings = signal<string[]>([]);
  readonly participants = signal<Option[]>([]);
  readonly paymentMethods = signal<Option[]>([]);

  readonly hasCashEffect = computed(() => this.store.movements().some((m) => m.status === 'ACTIVE' && m.cashEffect !== null && m.cashEffect !== 'NONE'));
  /** Recuperado / (apertura + desembolsos). Sin cobros registrados no hay barra (null). El capital original reportado no entra. */
  readonly progress = computed<number | null>(() => {
    const amounts = this.receivable()?.amounts;
    const base = amounts ? amounts.openingPrincipal + amounts.disbursedPrincipalRegistered : 0;
    if (!amounts || amounts.recoveredPrincipalRegistered <= 0 || base <= 0) {
      return null;
    }
    return Math.min(100, Math.round((amounts.recoveredPrincipalRegistered / base) * 1000) / 10);
  });
  readonly progressText = computed(() => `${this.progress()} %`);

  constructor() {
    effect(() => {
      const accountId = this.accountId();
      if (!accountId) {
        return;
      }
      untracked(() => {
        this.load();
        loadFormOptions(this.accountsApi, this.catalogsApi, accountId)
          .pipe(take(1))
          .subscribe((options) => {
            this.participants.set(options.participants);
            this.paymentMethods.set(options.paymentMethods);
            this.liquidityStore.loadMethodAccess(accountId, options.paymentMethods.map((method) => method.id));
          });
      });
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.store
      .loadDetail(this.accountId(), this.receivableId)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.loadMovements();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(receivableErrorMessage(error, 'No se pudo cargar la cuenta por cobrar.'));
        }
      });
  }

  loadMovements(): void {
    this.movementsLoading.set(true);
    this.movementsError.set(null);
    this.store
      .loadMovements(this.accountId(), this.receivableId)
      .pipe(take(1))
      .subscribe({
        next: () => this.movementsLoading.set(false),
        error: (error: unknown) => {
          this.movementsLoading.set(false);
          this.movementsError.set(receivableErrorMessage(error, 'No se pudieron cargar los movimientos.'));
        }
      });
  }

  reloadDetail(): void {
    this.store.loadDetail(this.accountId(), this.receivableId).pipe(take(1)).subscribe({ error: () => undefined });
  }

  typeLabel(type: string): string {
    return MOVEMENT_TYPE_LABELS[type] ?? type;
  }

  statusText(movement: RecMovementView): string {
    if (movement.status === 'ACTIVE') {
      return 'Activo';
    }
    return movement.cancelKind === 'REPLACED' ? 'Reemplazado' : 'Anulado';
  }

  cashText(movement: RecMovementView): string {
    if (movement.type === 'OPENING_BALANCE') {
      return 'Saldo de apertura: sin efecto de caja.';
    }
    const effect = CASH_EFFECT_LABELS[movement.cashEffect ?? 'NONE'];
    const reason = movement.cashNoneReason ? ` (${CASH_NONE_REASON_LABELS[movement.cashNoneReason]})` : '';
    const flow = movement.cashEffect && movement.cashEffect !== 'NONE' ? ' · aún no incluido en el flujo de caja general' : '';
    return `${effect}${reason}${flow}`;
  }

  /** Referencia de «ya registrado en otro lugar». La externa se presenta como declarada, no verificada. */
  referenceText(movement: RecMovementView): string | null {
    if (!movement.cashReferenceKind) {
      return null;
    }
    const label = CASH_REFERENCE_LABELS[movement.cashReferenceKind];
    if (movement.cashReferenceKind === 'EXTERNAL_DOCUMENT') {
      return `${label} (declarado, no verificado): ${movement.cashReferenceText ?? ''}`;
    }
    return `${label} n.º ${movement.cashReferenceId}`;
  }

  /** EF-09 (D4): MEMBER no puede reemplazar/anular un movimiento que movió una cuenta financiera ajena (403 como protección). */
  movementForeign(movement: RecMovementView): boolean {
    const exact = movement.date?.precision === 'EXACT' ? movement.date.date : null;

    return !!movement.cashEffect && movement.cashEffect !== 'NONE' && this.liquidityStore.isMethodForeign(movement.paymentMethodId, exact);
  }

  cancelDescription(movement: RecMovementView): string {
    return movement.type === 'COLLECTION'
      ? 'Se anula este cobro: el capital pendiente aumentará por el capital cobrado y, si la cuenta estaba saldada, se reabrirá.'
      : 'Se anula este movimiento: el capital pendiente disminuirá. No es posible si ya hay cobros posteriores que dependen de él.';
  }

  openForm(type: RecMovementType): void {
    this.resetFeedback();
    this.form.set({ type, replacing: null });
  }

  openReplace(movement: RecMovementView): void {
    this.resetFeedback();
    this.form.set({ type: movement.type, replacing: movement });
  }

  closeForm(): void {
    this.form.set(null);
    setTimeout(() => document.getElementById('rd-collect')?.focus());
  }

  onMovementDone(result: MovementResult): void {
    this.form.set(null);
    this.warnings.set(result.warnings ?? []);
    this.successMessage.set(result.replaced ? 'Movimiento reemplazado.' : 'Movimiento registrado.');
    this.loadMovements();
  }

  askCancelReceivable(): void {
    this.resetFeedback();
    this.cancelling.set(true);
  }

  askCancelMovement(movement: RecMovementView): void {
    this.resetFeedback();
    this.cancellingMovement.set(movement);
  }

  confirmCancelReceivable(event: { reason: string; idempotencyKey: string }): void {
    if (this.submitting()) {
      return;
    }
    this.submitting.set(true);
    this.actionError.set(null);
    this.store
      .cancelReceivable(this.accountId(), this.receivableId, event.idempotencyKey, event.reason)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.cancelling.set(false);
          this.successMessage.set('Cuenta por cobrar anulada.');
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.actionError.set(receivableErrorMessage(error, 'No se pudo anular la cuenta por cobrar.'));
        }
      });
  }

  confirmCancelMovement(event: { reason: string; idempotencyKey: string }): void {
    const movement = this.cancellingMovement();
    if (!movement || this.submitting()) {
      return;
    }
    this.submitting.set(true);
    this.actionError.set(null);
    this.store
      .cancelMovement(this.accountId(), this.receivableId, movement.id, event.idempotencyKey, event.reason)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.cancellingMovement.set(null);
          this.successMessage.set('Movimiento anulado.');
          this.loadMovements();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.actionError.set(receivableErrorMessage(error, 'No se pudo anular el movimiento.'));
        }
      });
  }

  private resetFeedback(): void {
    this.successMessage.set(null);
    this.warnings.set([]);
    this.actionError.set(null);
    this.cancelling.set(false);
    this.cancellingMovement.set(null);
  }
}

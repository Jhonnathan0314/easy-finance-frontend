import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { FundsApiService } from '../../core/funds/funds-api.service';
import { fundErrorDetails, fundErrorMessage, fundWarningText, isCloseRequiresConfirmation } from '../../core/funds/funds-errors';
import { FundMovementType, FundMovementView, FundTargetHistoryView, FundView } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { CYCLE_TRANSITION_NOTE, VIRTUAL_NOTICE, allowedMovementTypes, canManageFund, copText, coverageText, cycleNote, heldAccountForeign, kindLabel, movementTypeLabel, scopeLabel, stateBadgeClass, stateLabel, suggestionText, targetDateText, targetText } from '../../core/funds/funds.utils';
import { FUNDING_MODE_LABELS, HISTORY_CHANGE_LABELS } from '../../shared/labels/domains/funds.labels';
import { AccountStore } from '../../core/state/account.store';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { FundFormComponent } from './fund-form.component';
import { FundMovementFormComponent } from './fund-movement-form.component';
import { FundRenewFormComponent } from './fund-renew-form.component';
import { FundWarningsComponent } from './fund-warnings.component';
import { BasisBadgeComponent } from '../cards/card-shared.component';
import { FUNDS_STYLES } from './funds-styles';
import { RECONCILIATION_STATUS_LABELS } from '../../shared/labels/domains/liquidity.labels';
import { labelFor } from '../../shared/labels/labels';
import { DateEsPipe } from '../../shared/format/format.pipes';

type StateAction = 'close' | 'reopen' | 'archive';
type Tab = 'movements' | 'contribute' | 'withdraw' | 'utilize' | 'opening' | 'history' | 'edit' | 'archive' | 'close' | 'renew';
const TAB_MOVEMENT_TYPE: Partial<Record<Tab, FundMovementType>> = { contribute: 'CONTRIBUTION', withdraw: 'WITHDRAWAL', utilize: 'UTILIZATION', opening: 'OPENING_BALANCE' };
const MOVEMENT_TYPE_TAB: Record<string, Tab> = { CONTRIBUTION: 'contribute', WITHDRAWAL: 'withdraw', UTILIZATION: 'utilize', OPENING_BALANCE: 'opening' };

const STATE_ACTION_TEXT: Record<StateAction, { title: string; help: string; button: string }> = {
  close: { title: 'Cerrar fondo', help: 'Conserva los movimientos y el saldo, pero el fondo deja de reservar dinero. Puedes reabrirlo o renovarlo.', button: 'Cerrar fondo' },
  reopen: { title: 'Reabrir fondo', help: 'Vuelve a reservar su saldo conservado.', button: 'Reabrir fondo' },
  archive: { title: 'Archivar fondo', help: 'Es definitivo y solo se permite con saldo cero.', button: 'Archivar fondo' }
};

/** EF-10: detalle de un fondo: saldo, objetivo, aporte sugerido, cuenta retenida y conciliación, movimientos, historial de objetivos y operaciones. */
@Component({
  selector: 'ef-fund-detail',
  standalone: true,
  imports: [DateEsPipe, RouterLink, ReasonBoxComponent, FundFormComponent, FundMovementFormComponent, FundRenewFormComponent, FundWarningsComponent, BasisBadgeComponent],
  styles: [FUNDS_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="fd-title" data-testid="fund-detail">
      <nav class="actions" aria-label="Navegación de fondos"><a class="button secondary" routerLink="..">Volver a Fondos</a></nav>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="fund-error">{{ text }} <button type="button" (click)="reload()">Reintentar</button></p>
      } @else if (loading() && !fund()) {
        <p class="meta" role="status" aria-live="polite">Cargando fondo…</p>
      } @else if (fund(); as f) {
        <header>
          <h1 id="fd-title" class="page-title">{{ f.name }}</h1>
          <p class="page-subtitle">
            <span class="badge" data-testid="fund-kind">{{ kind(f.kind) }}</span>
            <span class="badge muted" data-testid="fund-scope">{{ scope(f.scope) }}@if (f.scope === 'INDIVIDUAL') { · {{ store.participantName(f.ownerParticipantId) }} }</span>
            <span [class]="stateClass(f.state)" data-testid="fund-state">{{ state(f.state) }}</span>
            @if (f.renewalCount > 0) { <span class="badge muted" data-testid="fund-renewals">Renovado {{ f.renewalCount }} {{ f.renewalCount === 1 ? 'vez' : 'veces' }}</span> }
          </p>
        </header>
        @if (store.archived()) { <p class="info" role="status" data-testid="archived-note">La cuenta está archivada: solo puedes consultar el fondo.</p> }
        @if (message(); as text) { <p class="success" role="status" data-testid="fund-message">{{ text }}</p> }
        @if (actionError(); as text) { <p class="error" role="alert" data-testid="action-error">{{ text }}</p> }
        <ef-fund-warnings [warnings]="f.dataWarnings" />
        @if (f.state === 'CLOSED' && f.balance > 0) { <p class="info" role="note" data-testid="reserve-released-note">{{ releasedText(f) }}</p> }

        <dl class="summary" data-testid="fund-figures">
          <div class="figure"><dt>Saldo del fondo</dt><dd data-testid="fund-balance">{{ money(f.balance) }}</dd><small>Reserva derivada de sus movimientos; no es dinero disponible.</small></div>
          <div class="figure"><dt>Objetivo</dt><dd data-testid="fund-target">{{ targetLabel(f) }}</dd><small data-testid="fund-target-date">{{ targetDate(f) }}</small></div>
          <div class="figure"><dt>Faltante</dt><dd data-testid="fund-shortfall">{{ f.shortfall != null ? money(f.shortfall) : 'Sin objetivo' }}</dd></div>
          <div class="figure">
            <dt>Cobertura</dt><dd data-testid="fund-coverage">{{ coverage(f.coverage) }}</dd>
            @if (f.coverage != null) { <div class="meter" aria-hidden="true"><span [style.width.%]="meter(f.coverage)"></span></div> }
            @if (f.overFunded) { <small data-testid="fund-overfunded"><span class="badge warn">Sobrefinanciado</span> El saldo supera el objetivo.</small> }
          </div>
          @if (f.declaredOpeningBalance != null) { <div class="figure"><dt>Saldo inicial declarado</dt><dd data-testid="fund-opening">{{ money(f.declaredOpeningBalance) }}</dd><small>Declarado por el usuario; no se reconstruye.</small></div> }
          <div class="figure" data-testid="fund-suggestion">
            <dt>Aporte sugerido por ciclo</dt>
            <dd class="compact" [attr.data-testid]="'suggestion-' + (f.suggestedContribution?.status ?? 'NONE')">{{ suggestion(f) }}</dd>
            @if (cycle(f); as note) { <small data-testid="fund-cycle">{{ note }}</small> }
            @if (f.suggestedContribution?.cycleTransition) { <small data-testid="cycle-transition">{{ transitionNote }}</small> }
          </div>
          @if (f.heldFinancialAccountId != null) {
            <div class="figure" data-testid="fund-held">
              <dt>Cuenta donde se guarda</dt>
              <dd class="compact">{{ f.held?.name ?? store.financialAccountName(f.heldFinancialAccountId) }}@if (f.held?.accountStatus; as st) { · {{ st }} }</dd>
              @if (f.held?.reconciliation; as r) {
                <small data-testid="fund-reconciliation">
                  Conciliación informativa (no se ajusta nada): saldo de la cuenta {{ r.accountBalance != null ? money(r.accountBalance) : 'no disponible' }},
                  parte esperada para este fondo {{ r.expectedAccountShare != null ? money(r.expectedAccountShare) : 'no disponible' }}@if (r.difference != null) {, diferencia {{ money(r.difference) }} }.
                  @if (r.status) { Estado: {{ reconciliationStatus(r.status) }}. }
                  @if (r.note) { {{ r.note }} }
                </small>
              }
            </div>
          } @else {
            <div class="figure">
              <dt>Cuenta donde se guarda</dt>
              <dd class="compact">Sin cuenta vinculada</dd>
              <small data-testid="fund-virtual">{{ virtualNotice }}</small>
            </div>
          }
        </dl>

        @if (f.cardFinancialAccountId != null) {
          <section class="panel stack" aria-labelledby="fd-card-title" data-testid="fund-card-reserve">
            <h2 id="fd-card-title">Reserva para el pago de la tarjeta</h2>
            <p>Tarjeta: <strong>{{ store.financialAccountName(f.cardFinancialAccountId) }}</strong>.</p>
            @if (f.cardPaymentReserve; as r) {
              <dl class="summary">
                <div class="figure"><dt>Obligación de pago <ef-basis [basis]="r.basis" /></dt><dd data-testid="card-reserve-due">{{ r.due != null ? money(r.due) : 'No calculable' }}</dd></div>
                <div class="figure"><dt>Saldo de los fondos de esta tarjeta</dt><dd data-testid="card-reserve-balance">{{ r.balance != null ? money(r.balance) : 'No calculable' }}</dd></div>
                <div class="figure net"><dt>Aporte sugerido <ef-basis [basis]="r.basis" /></dt><dd data-testid="card-reserve-suggested">{{ r.suggested != null ? money(r.suggested) : 'No calculable' }}</dd></div>
              </dl>
            }
            <p class="hint" data-testid="card-reserve-note">Informativo: no mueve caja ni cambia el consumo. Cuando pagues la tarjeta en Cuentas financieras, registra un retiro de este fondo que referencie ese pago para liberar la reserva.</p>
          </section>
        }
        @if (f.notes) { <p class="meta" data-testid="fund-notes">Notas: {{ f.notes }}</p> }

        @if (heldBlocked()) { <p class="notice" role="note" data-testid="held-blocked">La cuenta financiera de este fondo no es tuya: no puedes registrar movimientos en él.</p> }
        <div class="tabs" role="tablist" aria-label="Operaciones del fondo" data-testid="fund-actions" (keydown)="onTabKey($event)">
          <button type="button" role="tab" class="tab" id="ft-movements" data-testid="tab-movements" [class.active]="tab() === 'movements'" [attr.aria-selected]="tab() === 'movements'" [attr.tabindex]="tab() === 'movements' ? 0 : -1" (click)="select('movements')">Movimientos</button>
          @if (!heldBlocked()) {
            @if (types().includes('CONTRIBUTION')) { <button type="button" role="tab" class="tab" id="ft-contribute" data-testid="action-contribute" [class.active]="tab() === 'contribute'" [attr.aria-selected]="tab() === 'contribute'" [attr.tabindex]="tab() === 'contribute' ? 0 : -1" (click)="select('contribute')">Aportar</button> }
            @if (types().includes('WITHDRAWAL')) { <button type="button" role="tab" class="tab" id="ft-withdraw" data-testid="action-withdraw" [class.active]="tab() === 'withdraw'" [attr.aria-selected]="tab() === 'withdraw'" [attr.tabindex]="tab() === 'withdraw' ? 0 : -1" (click)="select('withdraw')">Retirar</button> }
            @if (types().includes('UTILIZATION')) { <button type="button" role="tab" class="tab" id="ft-utilize" data-testid="action-utilize" [class.active]="tab() === 'utilize'" [attr.aria-selected]="tab() === 'utilize'" [attr.tabindex]="tab() === 'utilize' ? 0 : -1" (click)="select('utilize')">Utilizar</button> }
            @if (types().includes('OPENING_BALANCE')) { <button type="button" role="tab" class="tab" id="ft-opening" data-testid="action-opening" [class.active]="tab() === 'opening'" [attr.aria-selected]="tab() === 'opening'" [attr.tabindex]="tab() === 'opening' ? 0 : -1" (click)="select('opening')">Declarar saldo inicial</button> }
          }
          <button type="button" role="tab" class="tab" id="ft-history" data-testid="tab-history" [class.active]="tab() === 'history'" [attr.aria-selected]="tab() === 'history'" [attr.tabindex]="tab() === 'history' ? 0 : -1" (click)="select('history')">Historial de objetivos</button>
          @if (canManage()) {
            @if (f.state !== 'ARCHIVED') { <button type="button" role="tab" class="tab" id="ft-edit" data-testid="action-edit" [class.active]="tab() === 'edit'" [attr.aria-selected]="tab() === 'edit'" [attr.tabindex]="tab() === 'edit' ? 0 : -1" (click)="select('edit')">Editar</button> }
            @if (f.state !== 'ARCHIVED') { <button type="button" role="tab" class="tab" id="ft-archive" data-testid="action-archive" [class.active]="tab() === 'archive'" [attr.aria-selected]="tab() === 'archive'" [attr.tabindex]="tab() === 'archive' ? 0 : -1" [disabled]="f.balance !== 0" [attr.title]="f.balance !== 0 ? archiveBlockedText : null" (click)="select('archive')">Archivar</button> }
            @if (f.state === 'ACTIVE') { <button type="button" role="tab" class="tab" id="ft-close" data-testid="action-close" [class.active]="tab() === 'close'" [attr.aria-selected]="tab() === 'close'" [attr.tabindex]="tab() === 'close' ? 0 : -1" (click)="select('close')">Cerrar</button> }
            @if (f.state === 'CLOSED') { <button type="button" role="tab" class="tab" id="ft-close" data-testid="action-reopen" [class.active]="tab() === 'close'" [attr.aria-selected]="tab() === 'close'" [attr.tabindex]="tab() === 'close' ? 0 : -1" (click)="select('close')">Reabrir</button> }
            @if (f.state !== 'ARCHIVED') { <button type="button" role="tab" class="tab" id="ft-renew" data-testid="action-renew" [class.active]="tab() === 'renew'" [attr.aria-selected]="tab() === 'renew'" [attr.tabindex]="tab() === 'renew' ? 0 : -1" (click)="select('renew')">Renovar</button> }
          }
        </div>
        @if (canManage() && f.state !== 'ARCHIVED' && f.balance !== 0) { <small class="hint" data-testid="archive-disabled-note">{{ archiveBlockedText }}</small> }
        @if (!store.archived() && f.state !== 'ACTIVE') { <p class="hint" data-testid="inactive-note">Un fondo {{ state(f.state).toLowerCase() }} no admite movimientos{{ f.state === 'CLOSED' ? ': reábrelo o renuévalo.' : '.' }}</p> }
        @if (!store.isAdmin() && !store.archived()) { <p class="hint" data-testid="member-note">Como miembro operas tus fondos individuales; en los familiares solo puedes aportar.</p> }

        @if (stateAction(); as action) {
          <section class="panel stack" role="alertdialog" aria-labelledby="fd-state-title" data-testid="state-box">
            <h2 id="fd-state-title">{{ stateText[action].title }}</h2>
            <p>{{ stateText[action].help }}</p>
            @if (action === 'archive' && f.balance !== 0) { <p class="notice" data-testid="archive-nonzero">El saldo es {{ money(f.balance) }}: solo se puede archivar con saldo cero.</p> }
            @if (action === 'close' && needsConfirm()) {
              <p class="notice" role="alert" data-testid="close-balance-warning">
                Este fondo tiene un saldo de <strong>{{ money(closeBalance() ?? f.balance) }}</strong>. Al cerrarlo, ese dinero dejará de estar reservado y pasará a contar como dinero libre.
                El saldo y los movimientos se conservan; si reabres el fondo, la reserva se restaura.
              </p>
            }
            <label class="field"><span>{{ action === 'close' && needsConfirm() ? 'Motivo (obligatorio)' : 'Motivo (opcional)' }}</span><input type="text" maxlength="500" data-testid="state-reason" [required]="action === 'close' && needsConfirm()" (input)="stateReason.set($any($event.target).value)"></label>
            <div class="actions">
              <button type="button" class="button btn-success" data-testid="state-confirm" [disabled]="saving() || (action === 'archive' && f.balance !== 0)" (click)="confirmState(action)" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Procesando…' : action === 'close' && needsConfirm() ? 'Cerrar y liberar la reserva' : stateText[action].button }}</button>
              <button type="button" class="button secondary" (click)="select('movements')">Volver</button>
            </div>
          </section>
        }

        @if (tab() === 'edit') {
          <ef-fund-form [fund]="f" (saved)="onSaved($event)" (conflict)="onConflict()" (cancelled)="select('movements')" />
        } @else if (tab() === 'renew') {
          <ef-fund-renew-form [fund]="f" (renewed)="onRenewed($event.fund)" (cancelled)="select('movements')" />
        } @else if (movementType$(); as movementKind) {
          <ef-fund-movement-form [fund]="f" [presetType]="movementKind" [replacing]="replacing()" (done)="onMovement($event.fund)" (cancelled)="closeMovement()" />
        }

        @if (tab() === 'movements') {
        <section class="panel stack" aria-labelledby="fd-mov-title" data-testid="fund-movements">
          <h2 id="fd-mov-title">Movimientos</h2>
          @if (movementsError(); as text) {
            <p class="error" role="alert" data-testid="movements-error">{{ text }}</p>
          } @else if (movements().length === 0) {
            <p class="meta" data-testid="movements-empty">El fondo aún no tiene movimientos.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Modo</th><th scope="col">Participante</th><th scope="col">Referencia</th><th scope="col" class="num">Monto</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
                <tbody>
                  @for (m of movements(); track m.id) {
                    <tr [attr.data-testid]="'movement-row-' + m.id" [class.cancelled]="m.status === 'CANCELLED'">
                      <td>{{ m.movementDate | dateEs }}</td>
                      <td>{{ movementType(m.movementType) }}</td>
                      <td>{{ m.fundingMode === 'TRANSFERRED' ? 'Transferido' : 'Virtual' }}</td>
                      <td>{{ m.participantId != null ? store.participantName(m.participantId) : 'Sin información' }}</td>
                      <td>
                        @if (m.transferId != null) { Transferencia #{{ m.transferId }} }
                        @if (m.expenseId != null) { Gasto #{{ m.expenseId }} }
                        @if (m.reason) { <br><small class="hint">{{ m.reason }}</small> }
                        @if (m.replacesMovementId != null) { <br><small class="hint">Reemplaza el movimiento #{{ m.replacesMovementId }}</small> }
                      </td>
                      <td class="num">{{ sign(m) }}{{ money(m.amount) }}</td>
                      <td>
                        <span class="badge" [class.muted]="m.status === 'CANCELLED'">{{ m.status === 'ACTIVE' ? 'Vigente' : 'Anulado' }}</span>
                        @if (m.cancelReason) { <br><small class="hint">Motivo: {{ m.cancelReason }}</small> }
                      </td>
                      <td>
                        @if (m.status === 'ACTIVE' && store.canCancelOrReplace(f, m) && !heldBlocked() && f.state === 'ACTIVE') {
                          <button type="button" class="button secondary" [attr.data-testid]="'movement-replace-' + m.id" (click)="startReplace(m)">Reemplazar</button>
                          <button type="button" class="button secondary" [attr.data-testid]="'movement-cancel-' + m.id" (click)="cancelling.set(m)">Anular</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @if (cancelling(); as target) {
            <ef-reason-box
              data-testid="movement-cancel-box"
              heading="Anular movimiento"
              description="El movimiento deja de contar en el saldo del fondo, que no puede quedar negativo en ninguna fecha. Queda en el historial con tu motivo."
              confirmLabel="Anular movimiento"
              [submitting]="cancelBusy()"
              [error]="cancelError()"
              (confirmed)="confirmCancel(target, $event.reason)"
              (dismissed)="cancelling.set(null)" />
          }
        </section>

        }

        @if (tab() === 'history') {
        <section class="panel stack" aria-labelledby="fd-hist-title" data-testid="fund-history">
          <h2 id="fd-hist-title">Historial de objetivos</h2>
          @if (historyError(); as text) {
            <p class="error" role="alert">{{ text }}</p>
          } @else if (history().length === 0) {
            <p class="meta" data-testid="history-empty">Aún no hay cambios de objetivo.</p>
          } @else {
            <ul class="plain">
              @for (h of history(); track h.id) {
                <li [attr.data-testid]="'history-row-' + h.id">
                  <strong>{{ changeLabel(h.changeType) }} #{{ h.sequenceNumber }}</strong>
                  @if (h.changedAt) { · {{ h.changedAt.slice(0, 10) }} }
                  — antes: {{ targetText(h.previousTarget) }} ({{ targetDate2(h.previousTarget) }}), ahora: {{ targetText(h.newTarget) }} ({{ targetDate2(h.newTarget) }})
                  @if (h.balanceAtChange != null) { · saldo en ese momento {{ money(h.balanceAtChange) }} }
                  @if (h.reason) { · motivo: {{ h.reason }} }
                </li>
              }
            </ul>
          }
        </section>
        }
      }
    </section>
  `
})
export class FundDetailComponent {
  private readonly api = inject(FundsApiService);
  protected readonly store = inject(FundsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly route = inject(ActivatedRoute);
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  private readonly fundId = Number(this.route.snapshot.paramMap.get('fundId'));

  readonly fund = signal<FundView | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly movements = signal<FundMovementView[]>([]);
  readonly movementsError = signal<string | null>(null);
  readonly history = signal<FundTargetHistoryView[]>([]);
  readonly historyError = signal<string | null>(null);
  /** Opción seleccionada del detalle: por defecto Movimientos; solo se muestra el contenido de la activa. */
  readonly tab = signal<Tab>('movements');
  protected readonly movementType$ = computed(() => TAB_MOVEMENT_TYPE[this.tab()] ?? null);
  readonly replacing = signal<FundMovementView | null>(null);
  readonly stateAction = signal<StateAction | null>(null);
  readonly stateReason = signal('');
  /** Saldo informado por el 422 FUND_CLOSE_REQUIRES_CONFIRMATION (el saldo cambió desde la última carga). */
  readonly closeBalance = signal<number | null>(null);
  readonly saving = signal(false);
  readonly cancelling = signal<FundMovementView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);

  protected readonly stateText = STATE_ACTION_TEXT;
  protected readonly transitionNote = CYCLE_TRANSITION_NOTE;
  protected readonly archiveBlockedText = 'Solo se puede archivar un fondo con saldo cero. Retira o utiliza el saldo, o ciérralo para liberar la reserva.';
  protected readonly cycle = (f: FundView) => cycleNote(f.suggestedContribution);
  protected readonly needsConfirm = computed(() => (this.fund()?.balance ?? 0) > 0 || (this.closeBalance() ?? 0) > 0);
  protected readonly virtualNotice = VIRTUAL_NOTICE;
  protected readonly money = copText;
  protected readonly reconciliationStatus = (status: string | null | undefined) => (status && RECONCILIATION_STATUS_LABELS[status]) || labelFor('completeness', status);
  protected readonly kind = kindLabel;
  protected readonly scope = scopeLabel;
  protected readonly state = stateLabel;
  protected readonly stateClass = stateBadgeClass;
  protected readonly coverage = coverageText;
  protected readonly targetText = targetText;
  protected readonly targetDate2 = targetDateText;
  protected readonly movementType = movementTypeLabel;
  protected readonly fundingLabels = FUNDING_MODE_LABELS;

  protected readonly canManage = computed(() => {
    const f = this.fund();

    return !!f && canManageFund(this.store.actor(), f);
  });
  protected readonly types = computed(() => {
    const f = this.fund();

    return f ? allowedMovementTypes(this.store.actor(), f) : [];
  });
  protected readonly heldBlocked = computed(() => {
    const f = this.fund();

    return !!f && heldAccountForeign(this.store.actor(), f, (id) => this.store.financialAccountOwner(id));
  });

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.reload();
        });
      }
    });
  }

  targetLabel(f: FundView): string {
    return f.kind === 'RECURRING' && f.target?.expectedAmount != null ? `${copText(f.target.expectedAmount)} cada ${f.target.recurrenceMonths ?? '?'} meses` : targetText(f.target);
  }

  targetDate(f: FundView): string {
    return `Fecha objetivo: ${targetDateText(f.target)}`;
  }

  releasedText(f: FundView): string {
    return fundWarningText({ code: 'RESERVE_RELEASED_BY_CLOSE', details: { fundName: f.name, balance: f.balance } });
  }

  suggestion(f: FundView): string {
    return suggestionText(f.suggestedContribution);
  }

  meter(coverage: number): number {
    return Math.max(0, Math.min(100, coverage * 100));
  }

  sign(m: FundMovementView): string {
    return m.movementType === 'WITHDRAWAL' || m.movementType === 'UTILIZATION' ? '− ' : '+ ';
  }

  changeLabel(type: string): string {
    return HISTORY_CHANGE_LABELS[type] ?? 'Cambio de objetivo';
  }

  reload(): void {
    const accountId = this.accountId();
    if (!accountId || !this.fundId) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    this.api.get(accountId, this.fundId).pipe(take(1)).subscribe({
      next: (fund) => {
        this.fund.set(fund);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.fund.set(null);
        this.loadError.set(fundErrorMessage(error));
        this.loading.set(false);
      }
    });
    this.loadMovements();
    this.loadHistory();
  }

  private loadMovements(): void {
    this.movementsError.set(null);
    this.api.listMovements(this.accountId(), this.fundId).pipe(take(1)).subscribe({
      next: (page) => this.movements.set(page.content),
      error: (error: unknown) => {
        this.movements.set([]);
        this.movementsError.set(fundErrorMessage(error));
      }
    });
  }

  private loadHistory(): void {
    this.historyError.set(null);
    this.api.targetHistory(this.accountId(), this.fundId).pipe(take(1)).subscribe({
      next: (list) => this.history.set(list),
      error: (error: unknown) => {
        this.history.set([]);
        this.historyError.set(fundErrorMessage(error));
      }
    });
  }

  /** Selecciona una opción: solo la muestra (no ejecuta nada). Cerrar/Archivar abren su confirmación existente. */
  select(tab: Tab): void {
    this.message.set(null);
    this.actionError.set(null);
    this.cancelling.set(null);
    if (!(tab in TAB_MOVEMENT_TYPE) || this.tab() !== tab) {
      this.replacing.set(null);
    }
    if (tab === 'close') {
      this.openState(this.fund()?.state === 'CLOSED' ? 'reopen' : 'close');
    } else if (tab === 'archive') {
      this.openState('archive');
    } else {
      this.stateAction.set(null);
    }
    this.tab.set(tab);
  }

  /** Navegación por teclado del selector (flechas, Inicio, Fin). */
  onTabKey(event: KeyboardEvent): void {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) {
      return;
    }
    const tabs = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'));
    const current = tabs.findIndex((t) => t === document.activeElement);
    if (current < 0) {
      return;
    }
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
  }

  startReplace(movement: FundMovementView): void {
    this.message.set(null);
    this.actionError.set(null);
    this.stateAction.set(null);
    this.replacing.set(movement);
    this.tab.set(MOVEMENT_TYPE_TAB[movement.movementType] ?? 'contribute');
  }

  closeMovement(): void {
    this.tab.set('movements');
    this.replacing.set(null);
  }

  onSaved(fund: FundView): void {
    this.fund.set(fund);
    this.tab.set('movements');
    this.message.set('Fondo actualizado.');
    this.loadHistory();
  }

  /** 409 FUND_VERSION_CONFLICT: se recarga el fondo con su versión actual y el formulario se reabre con esos datos. */
  onConflict(): void {
    this.tab.set('movements');
    this.reload();
    setTimeout(() => this.tab.set('edit'));
  }

  onRenewed(fund: FundView): void {
    this.fund.set(fund);
    this.tab.set('movements');
    this.message.set('Fondo renovado: conserva sus movimientos y su saldo remanente.');
    this.loadHistory();
    this.loadMovements();
  }

  onMovement(fund: FundView): void {
    this.fund.set(fund);
    this.closeMovement();
    this.message.set('Movimiento registrado.');
    this.loadMovements();
  }

  openState(action: StateAction): void {
    this.actionError.set(null);
    this.stateReason.set('');
    this.closeBalance.set(null);
    this.stateAction.set(action);
  }

  confirmState(action: StateAction): void {
    const f = this.fund();
    if (!f) {
      return;
    }
    const reason = this.stateReason().trim();
    const confirmRelease = action === 'close' && this.needsConfirm();
    if (confirmRelease && !reason) {
      this.actionError.set('Escribe el motivo del cierre: es obligatorio porque el fondo tiene saldo y su reserva se liberará.');
      return;
    }
    this.saving.set(true);
    this.actionError.set(null);
    this.api.changeState(this.accountId(), f.id, action, reason || null, confirmRelease).pipe(take(1)).subscribe({
      next: (fund) => {
        this.saving.set(false);
        this.fund.set(fund);
        this.stateAction.set(null);
        this.tab.set('movements');
        this.stateReason.set('');
        this.closeBalance.set(null);
        this.message.set(action === 'close' ? 'Fondo cerrado.' : action === 'reopen' ? 'Fondo reabierto.' : 'Fondo archivado.');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (isCloseRequiresConfirmation(error)) {
          const balance = Number(fundErrorDetails(error)['balance']);
          this.closeBalance.set(Number.isFinite(balance) && balance > 0 ? balance : f.balance > 0 ? f.balance : 1);
        }
        this.actionError.set(fundErrorMessage(error));
      }
    });
  }

  confirmCancel(movement: FundMovementView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelMovement(this.accountId(), this.fundId, movement.id, reason).pipe(take(1)).subscribe({
      next: (result) => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.fund.set(result.fund);
        this.message.set('Movimiento anulado.');
        this.loadMovements();
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(fundErrorMessage(error));
      }
    });
  }
}

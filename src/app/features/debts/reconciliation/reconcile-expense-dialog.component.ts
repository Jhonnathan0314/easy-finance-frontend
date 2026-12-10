import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import {
  DebtPaymentReconciliation,
  DebtPaymentResponseDto,
  DebtResponseDto,
  ProposedPayment,
  ReconcileExpenseRequest,
  ReconciliationAcknowledgement,
  ReconciliationCandidate,
  ReconciliationDifferenceTreatment,
  ReconciliationPreview
} from '../../../shared/models';
import {
  acknowledgementLabel,
  addDays,
  apiErrorCode,
  apiErrorMessage,
  reconciliationReasonText,
  treatmentOptionLabel
} from './reconciliation-messages';

/**
 * EF-03 dialog to link an EXISTING expense to a debt payment.
 *
 * - `payment` set: links to an already registered payment and calls the PUT endpoint on confirm (`reconciled`).
 * - `proposedPayment` set (no `payment`): registration flow. Nothing is persisted here; on confirm the selection is
 *   emitted (`selected`) and sent together with the payment registration request.
 *
 * Candidates are NEVER presented as confirmed duplicates and nothing is linked automatically.
 */
@Component({
  selector: 'ef-reconcile-expense-dialog',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  styleUrl: './reconciliation-dialog.scss',
  template: `
    <div class="modal-backdrop" (click)="requestClose()">
      <div class="modal-panel reconcile-panel" role="dialog" aria-modal="true" aria-labelledby="reconcile-title" (click)="$event.stopPropagation()">
        <h2 id="reconcile-title">{{ isRegistration() ? 'Seleccionar gasto existente' : 'Vincular gasto existente' }}</h2>
        <p class="hint reconcile-notice"><strong>Conciliar no elimina registros ni modifica el saldo de la deuda.</strong></p>
        <p class="hint">
          Se conservan el gasto y el pago, con su capital, intereses, fechas, categoría, participante y medio de pago. Solo se
          evita contar dos veces la misma salida de caja. Los gastos listados son candidatos, no duplicados confirmados: usted decide cuál corresponde.
        </p>
        <dl class="reclassify-summary">
          <div><dt>Deuda</dt><dd>{{ debt().name }}</dd></div>
          <div><dt>Fecha del pago</dt><dd>{{ paymentInfo().paymentDate }}</dd></div>
          <div><dt>Importe del pago</dt><dd>{{ paymentInfo().amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
        </dl>

        @if (!selectedCandidate()) {
          <form class="candidate-search" (submit)="$event.preventDefault(); search()">
            <label class="field"><span>Gastos desde</span><input type="date" name="from" [(ngModel)]="from"></label>
            <label class="field"><span>Gastos hasta</span><input type="date" name="to" [(ngModel)]="to"></label>
            <button type="submit" [disabled]="loadingCandidates()">Buscar gastos</button>
            <button type="button" class="btn-secondary" [disabled]="loadingCandidates()" (click)="widenRange()">Ampliar rango (±10 días)</button>
          </form>
          @if (loadingCandidates()) {
            <p class="muted">Buscando gastos...</p>
          }
          @for (reason of paymentBlockingReasons(); track reason) {
            <p class="form-error" role="alert">{{ reasonText(reason) }}</p>
          }
          @if (searched() && !loadingCandidates() && !candidates().length) {
            <p class="muted">No hay gastos en ese rango de fechas.</p>
          }
          <ul class="candidate-list">
            @for (candidate of candidates(); track candidate.expense.id) {
              <li class="candidate" [class.ineligible]="!candidate.eligible">
                <div class="candidate-main">
                  <strong>#{{ candidate.expense.id }} · {{ candidate.expense.description }}</strong>
                  <span>{{ candidate.expense.expenseDate }} · {{ candidate.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</span>
                  <span>
                    {{ categoryName(candidate.expense.categoryId) }} · {{ paymentMethodName(candidate.expense.paymentMethodId) }} ·
                    {{ participantName(candidate.expense.participantId) }}
                  </span>
                </div>
                <ul class="differences">
                  <li [class.differs]="candidate.amountDifference !== 0">
                    Importe: {{ signedAmount(candidate.amountDifference) }} respecto al pago
                  </li>
                  <li [class.differs]="candidate.daysDifference !== 0">
                    Fecha: {{ candidate.daysDifference === 0 ? 'mismo día' : signedDays(candidate.daysDifference) }}
                    @if (candidate.monthDifferent) { <strong> (mes distinto)</strong> }
                  </li>
                  <li [class.differs]="!candidate.sameParticipant">Participante: {{ candidate.sameParticipant ? 'igual' : 'distinto' }}</li>
                  <li [class.differs]="candidate.samePaymentMethod === false">Medio de pago: {{ candidate.samePaymentMethod === null ? 'no comparable' : candidate.samePaymentMethod ? 'igual' : 'distinto' }}</li>
                </ul>
                @if (!candidate.eligible) {
                  <ul class="reasons">
                    @for (reason of candidate.blockingReasons; track reason) {
                      <li class="form-error">{{ reasonText(reason) }}</li>
                    }
                  </ul>
                }
                <button type="button" [disabled]="!candidate.eligible || paymentBlockingReasons().length > 0 || loadingPreview()" (click)="selectCandidate(candidate)">
                  Seleccionar este gasto
                </button>
              </li>
            }
          </ul>
        } @else {
          @let candidate = selectedCandidate()!;
          <p class="selected-expense">
            Gasto seleccionado: <strong>#{{ candidate.expense.id }} · {{ candidate.expense.description }}</strong>
            ({{ candidate.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}, {{ candidate.expense.expenseDate }})
            <button type="button" (click)="clearSelection()">Elegir otro</button>
          </p>

          @if (loadingPreview()) {
            <p class="muted">Calculando vista previa...</p>
          }

          @if (preview(); as p) {
            @for (reason of p.blockingReasons; track reason) {
              <p class="form-error" role="alert">{{ reasonText(reason) }}</p>
            }
            <section class="preview" aria-label="Vista previa de la conciliación">
              <h3>Vista previa calculada por el servidor</h3>
              @if (isProvisional(p)) {
                <p class="hint provisional-note" role="note">
                  Impacto provisional: elija abajo cómo se trata la diferencia de importe para ver el impacto en caja y en gasto conceptual.
                </p>
                <dl class="reclassify-summary">
                  <div><dt>Diferencia de importe (gasto − pago)</dt><dd>{{ signedAmount(p.differences.amountDifference) }}</dd></div>
                  <div><dt>Diferencia de fecha</dt><dd>{{ p.differences.daysDifference === 0 ? 'mismo día' : signedDays(p.differences.daysDifference) }}</dd></div>
                </dl>
              } @else {
              <dl class="reclassify-summary">
                <div><dt>Diferencia de importe (gasto − pago)</dt><dd>{{ signedAmount(p.differences.amountDifference) }}</dd></div>
                <div><dt>Diferencia de fecha</dt><dd>{{ p.differences.daysDifference === 0 ? 'mismo día' : signedDays(p.differences.daysDifference) }}</dd></div>
                <div><dt>Salida de caja conciliada</dt><dd>{{ p.amounts.cashOutflowAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} el {{ p.impact.paymentCashDate }}</dd></div>
                @if (p.amounts.excessCashAmount > 0) {
                  <div><dt>Excedente de caja</dt><dd>{{ p.amounts.excessCashAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} el {{ p.impact.excessCashDate }}</dd></div>
                }
                @if (p.amounts.recordDifferenceAmount > 0) {
                  <div><dt>Diferencia de registro descartada</dt><dd>{{ p.amounts.recordDifferenceAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
                }
                @if (p.amounts.paymentAboveExpenseAmount > 0) {
                  <div><dt>Pago mayor que el gasto (queda en caja y servicio de deuda)</dt><dd>{{ p.amounts.paymentAboveExpenseAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
                }
                <div><dt>Duplicidad de caja eliminada</dt><dd>{{ p.amounts.cashDuplicateRemovedAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
              </dl>

              <table class="impact-table">
                <caption>Impacto por periodo (solo esta operación)</caption>
                <thead>
                  <tr><th>Periodo</th><th>Caja antes</th><th>Caja después</th><th>Gasto conceptual antes</th><th>Gasto conceptual después</th></tr>
                </thead>
                <tbody>
                  @for (period of p.impact.periods; track period.period) {
                    <tr>
                      <td>{{ period.period }}{{ periodTag(p, period.period) }}</td>
                      <td>{{ period.cashBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td>{{ period.cashAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td>{{ period.conceptualBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td>{{ period.conceptualAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr>
                    <th>Rango completo</th>
                    <th>{{ p.impact.range.cashBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</th>
                    <th>{{ p.impact.range.cashAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</th>
                    <th>{{ p.impact.range.conceptualBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</th>
                    <th>{{ p.impact.range.conceptualAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</th>
                  </tr>
                </tfoot>
              </table>
              <p class="hint">
                Presupuesto: {{ p.impact.budget.changes ? 'cambia' : 'sin cambios' }}. El gasto conserva su ejecución de
                {{ p.impact.budget.executionAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} en {{ p.impact.budget.period }}.
                {{ p.impact.budget.note }}
              </p>
              }
            </section>

            @if (p.treatmentRequired) {
              <fieldset class="treatment">
                <legend>¿Cómo se trata la diferencia de importe?</legend>
                @for (option of p.allowedTreatments; track option) {
                  <label class="radio-field">
                    <input type="radio" name="treatment" [value]="option" [checked]="treatment() === option" (change)="chooseTreatment(option)">
                    <span>{{ optionLabel(option) }}</span>
                  </label>
                }
                @if (p.differences.amountDifference < 0) {
                  <p class="hint">El pago es mayor que el gasto: se conserva el importe completo del pago en caja y la diferencia no se convierte en un gasto.</p>
                }
                @if (!treatment()) {
                  <p class="form-error">Elija una opción para continuar.</p>
                }
              </fieldset>
            }

            @if (p.requiredAcknowledgements.length) {
              <fieldset class="acknowledgements">
                <legend>Confirme cada diferencia</legend>
                @for (ack of p.requiredAcknowledgements; track ack) {
                  <label class="checkbox-field">
                    <input type="checkbox" [checked]="acknowledged().has(ack)" (change)="toggleAcknowledgement(ack)">
                    <span>{{ ackLabel(ack) }}</span>
                  </label>
                }
              </fieldset>
            }

            <label class="field">
              <span>Motivo (5 a 500 caracteres)</span>
              <textarea rows="3" maxlength="500" name="reason" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
            </label>
            @if (reason().length > 0 && !reasonValid()) {
              <p class="form-error">El motivo es obligatorio y debe tener entre 5 y 500 caracteres.</p>
            }
          }

          @if (errorMessage(); as message) {
            <p class="form-error" role="alert">{{ message }}</p>
          }
        }

        <div class="form-actions">
          @if (selectedCandidate() && preview()) {
            <button class="button btn-success" type="button" [disabled]="!canConfirm()" (click)="confirm()">
              {{ isRegistration() ? 'Usar este gasto en el pago' : 'Confirmar conciliación' }}
            </button>
          }
          <button type="button" [disabled]="debtsStore.isSaving()" (click)="requestClose()">Cancelar</button>
        </div>
      </div>
    </div>
  `
})
export class ReconcileExpenseDialogComponent implements OnInit {
  protected readonly debtsStore = inject(DebtsStore);

  readonly accountId = input.required<number>();
  readonly debt = input.required<DebtResponseDto>();
  /** Existing payment to link. Mutually exclusive with `proposedPayment`. */
  readonly payment = input<DebtPaymentResponseDto | null>(null);
  /** Payment not yet registered (registration flow). */
  readonly proposedPayment = input<ProposedPayment | null>(null);
  readonly categoryNames = input<Record<number, string>>({});
  readonly paymentMethodNames = input<Record<number, string>>({});
  readonly participantNames = input<Record<number, string>>({});

  readonly closed = output<void>();
  readonly reconciled = output<DebtPaymentReconciliation>();
  readonly selected = output<ReconcileExpenseRequest>();

  protected from = '';
  protected to = '';
  readonly candidates = signal<ReconciliationCandidate[]>([]);
  readonly paymentBlockingReasons = signal<string[]>([]);
  readonly searched = signal(false);
  readonly loadingCandidates = signal(false);
  readonly loadingPreview = signal(false);
  readonly selectedCandidate = signal<ReconciliationCandidate | null>(null);
  readonly preview = signal<ReconciliationPreview | null>(null);
  readonly treatment = signal<ReconciliationDifferenceTreatment | null>(null);
  readonly acknowledged = signal<Set<ReconciliationAcknowledgement>>(new Set());
  readonly reason = signal('');
  readonly errorMessage = signal<string | null>(null);

  readonly isRegistration = computed(() => !this.payment());
  readonly paymentInfo = computed(() => {
    const payment = this.payment();
    const proposed = this.proposedPayment();

    return payment
      ? { paymentDate: payment.paymentDate, amount: payment.amount }
      : { paymentDate: proposed?.paymentDate ?? '', amount: (proposed?.capitalAmount ?? 0) + (proposed?.interestAmount ?? 0) };
  });
  readonly reasonValid = computed(() => {
    const length = this.reason().trim().length;

    return length >= 5 && length <= 500;
  });
  readonly canConfirm = computed(() => {
    const p = this.preview();

    if (!p || !p.eligible || this.loadingPreview() || this.debtsStore.isSaving() || !this.reasonValid()) {
      return false;
    }

    if (p.treatmentRequired && (!this.treatment() || p.differenceTreatment !== this.treatment())) {
      return false;
    }

    return p.requiredAcknowledgements.every((ack) => this.acknowledged().has(ack));
  });

  ngOnInit(): void {
    const date = this.paymentInfo().paymentDate;

    if (date) {
      this.from = addDays(date, -10);
      this.to = addDays(date, 10);
      this.search();
    }
  }

  /** Amplía la ventana de búsqueda 10 días a cada lado y recarga los candidatos desde el servidor. */
  widenRange(): void {
    const base = this.paymentInfo().paymentDate;
    this.from = addDays(this.from || base, -10);
    this.to = addDays(this.to || base, 10);
    this.search();
  }

  search(): void {
    const payment = this.payment();
    this.loadingCandidates.set(true);
    this.errorMessage.set(null);
    this.searched.set(true);

    const proposed = this.proposedPayment();
    const request$ = payment
      ? this.debtsStore.listReconciliationCandidates(this.accountId(), this.debt().id, payment.id, { from: this.from || null, to: this.to || null })
      : this.debtsStore.listProposedPaymentReconciliationCandidates(this.accountId(), this.debt().id, {
          paymentDate: proposed?.paymentDate ?? '',
          capitalAmount: proposed?.capitalAmount ?? 0,
          interestAmount: proposed?.interestAmount ?? null,
          paymentType: proposed?.paymentType ?? null,
          participantId: proposed?.participantId ?? null,
          from: this.from || null,
          to: this.to || null
        });

    request$
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          this.candidates.set(response.candidates);
          this.paymentBlockingReasons.set(response.paymentBlockingReasons ?? []);
          this.loadingCandidates.set(false);
        },
        error: (error: unknown) => {
          this.loadingCandidates.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'No fue posible buscar gastos candidatos.'));
        }
      });
  }

  selectCandidate(candidate: ReconciliationCandidate): void {
    if (!candidate.eligible) {
      return;
    }

    this.selectedCandidate.set(candidate);
    this.treatment.set(null);
    this.acknowledged.set(new Set());
    this.reason.set('');
    this.requestPreview();
  }

  clearSelection(): void {
    this.selectedCandidate.set(null);
    this.preview.set(null);
    this.treatment.set(null);
    this.acknowledged.set(new Set());
    this.errorMessage.set(null);
  }

  chooseTreatment(value: ReconciliationDifferenceTreatment): void {
    this.treatment.set(value);
    this.acknowledged.set(new Set());
    this.requestPreview();
  }

  toggleAcknowledgement(ack: ReconciliationAcknowledgement): void {
    const next = new Set(this.acknowledged());

    if (next.has(ack)) {
      next.delete(ack);
    } else {
      next.add(ack);
    }

    this.acknowledged.set(next);
  }

  /** (Re)asks the server for the preview. Any previous confirmation of differences is discarded. */
  requestPreview(): void {
    const candidate = this.selectedCandidate();

    if (!candidate) {
      return;
    }

    const payment = this.payment();
    const body = { expenseId: candidate.expense.id, differenceTreatment: this.treatment() };
    const request$ = payment
      ? this.debtsStore.previewReconciliation(this.accountId(), this.debt().id, payment.id, body)
      : this.debtsStore.previewDebtReconciliation(this.accountId(), this.debt().id, {
          ...body,
          proposedPayment: this.proposedPayment() as ProposedPayment
        });

    this.loadingPreview.set(true);
    this.errorMessage.set(null);
    request$.pipe(take(1)).subscribe({
      next: (preview) => {
        this.preview.set(preview);
        this.loadingPreview.set(false);
      },
      error: (error: unknown) => {
        this.loadingPreview.set(false);
        this.preview.set(null);
        this.errorMessage.set(apiErrorMessage(error, 'No fue posible calcular la vista previa.'));
      }
    });
  }

  confirm(): void {
    const p = this.preview();
    const candidate = this.selectedCandidate();

    if (!p || !candidate || !this.canConfirm()) {
      return;
    }

    const request: ReconcileExpenseRequest = {
      expenseId: candidate.expense.id,
      reason: this.reason().trim(),
      differenceTreatment: p.treatmentRequired ? this.treatment() : null,
      acknowledgedDifferences: [...p.requiredAcknowledgements],
      previewFingerprint: p.previewFingerprint
    };
    const payment = this.payment();

    if (!payment) {
      this.selected.emit(request);
      return;
    }

    this.errorMessage.set(null);
    this.debtsStore
      .reconcilePayment(this.accountId(), this.debt().id, payment.id, request)
      .pipe(take(1))
      .subscribe({
        next: (reconciliation) => this.reconciled.emit(reconciliation),
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'No fue posible conciliar el gasto con el pago.'));

          if (apiErrorCode(error) === 'RECONCILIATION_PREVIEW_STALE') {
            // Force a fresh review: previous confirmations are discarded together with the stale preview.
            this.acknowledged.set(new Set());
            this.requestPreview();
            this.errorMessage.set('Los datos cambiaron, revise nuevamente la vista previa antes de confirmar.');
          }
        }
      });
  }

  requestClose(): void {
    if (!this.debtsStore.isSaving()) {
      this.closed.emit();
    }
  }

  reasonText(code: string): string {
    return reconciliationReasonText(code);
  }

  ackLabel(ack: ReconciliationAcknowledgement): string {
    return acknowledgementLabel(ack);
  }

  optionLabel(option: ReconciliationDifferenceTreatment): string {
    return treatmentOptionLabel(option);
  }

  /** The server computes amounts/impact as PAYMENT_ONLY until the user picks a treatment: do not present them as final. */
  isProvisional(preview: ReconciliationPreview): boolean {
    return preview.treatmentRequired && !preview.differenceTreatment;
  }

  periodTag(preview: ReconciliationPreview, period: string): string {
    const tags: string[] = [];

    if (period === preview.impact.expensePeriod) {
      tags.push('periodo del gasto');
    }

    if (period === preview.impact.paymentPeriod) {
      tags.push('periodo del pago');
    }

    return tags.length ? ` (${tags.join(' y ')})` : '';
  }

  signedAmount(value: number): string {
    const formatted = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Math.abs(value));

    return value === 0 ? 'sin diferencia' : `${value > 0 ? '+' : '−'}${formatted}`;
  }

  signedDays(value: number): string {
    return `${value > 0 ? '+' : '−'}${Math.abs(value)} día(s)`;
  }

  categoryName(id: number): string {
    return this.categoryNames()[id] ?? `Categoría ${id}`;
  }

  paymentMethodName(id: number): string {
    return this.paymentMethodNames()[id] ?? `Medio ${id}`;
  }

  participantName(id: number): string {
    return this.participantNames()[id] ?? `Participante ${id}`;
  }
}

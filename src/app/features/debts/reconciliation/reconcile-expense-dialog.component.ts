import { CurrencyPipe, formatCurrency } from '@angular/common';
import { Component, ElementRef, LOCALE_ID, OnDestroy, HostListener, Injector, OnInit, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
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
  trapTabKey,
  treatmentOptionDescription,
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
      <div class="dlg reconcile-panel" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="reconcile-title" (click)="$event.stopPropagation()">
        <header class="dlg-header">
          <h2 id="reconcile-title">{{ isRegistration() ? 'Elegir un gasto que ya tengo' : 'Vincular gasto existente' }}</h2>
          <button class="button secondary dlg-close" type="button" aria-label="Cerrar" [disabled]="debtsStore.isSaving()" (click)="requestClose()">✕</button>
        </header>

        <div class="dlg-body">
          <ol class="steps" aria-label="Pasos">
            <li [class.current]="step() === 1" [class.done]="step() > 1">1. Elige el gasto</li>
            <li [class.current]="step() === 2" [class.done]="step() > 2">2. Revisa cómo quedaría</li>
            <li [class.current]="step() === 3">3. Confirma</li>
          </ol>
          <p class="hint reconcile-notice"><strong>Conciliar no elimina registros ni modifica el saldo de la deuda.</strong></p>
          <dl class="summary">
            <div><dt>Deuda</dt><dd>{{ debt().name }}</dd></div>
            <div><dt>Fecha del pago</dt><dd>{{ paymentInfo().paymentDate }}</dd></div>
            <div><dt>Importe del pago</dt><dd>{{ paymentInfo().amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
          </dl>

          @if (!selectedCandidate()) {
            <p class="hint">
              Estos gastos son candidatos, no duplicados confirmados: tú decides cuál corresponde al mismo movimiento. Al elegir uno verás de inmediato cómo quedaría.
            </p>
            <form class="candidate-search" (submit)="$event.preventDefault(); search()">
              <label class="field"><span>Gastos desde</span><input type="date" name="from" [(ngModel)]="from"></label>
              <label class="field"><span>Gastos hasta</span><input type="date" name="to" [(ngModel)]="to"></label>
              <button class="button" type="submit" [disabled]="loadingCandidates()">Buscar gastos</button>
              <button class="button secondary" type="button" [disabled]="loadingCandidates()" (click)="widenRange()">Ampliar rango (±10 días)</button>
            </form>
            @if (loadingCandidates()) {
              <p class="updating"><span class="spinner" aria-hidden="true"></span> Buscando gastos...</p>
            }
            @for (reason of paymentBlockingReasons(); track reason) {
              <p class="form-error" role="alert">{{ reasonText(reason) }}</p>
            }
            @if (searched() && !loadingCandidates() && !candidates().length) {
              <p class="muted">No hay gastos en ese rango de fechas.</p>
            }
            @if (candidates().length) {
              <div class="candidate-filter">
                <label class="field">
                  <span>Filtrar por texto o importe</span>
                  <input type="search" name="filter" placeholder="Descripción, categoría, número o importe" [ngModel]="filter()" (ngModelChange)="setFilter($event)">
                </label>
                <span class="counter" aria-live="polite">Mostrando {{ visibleCandidates().length }} de {{ filteredCandidates().length }}{{ filter() ? ' (filtrados de ' + candidates().length + ')' : '' }} gastos</span>
              </div>
            }
            <ul class="candidate-list">
              @for (candidate of visibleCandidates(); track candidate.expense.id) {
                <li class="candidate" [class.ineligible]="!candidate.eligible">
                  <div class="candidate-main">
                    <strong>#{{ candidate.expense.id }} · {{ candidate.expense.description }}</strong>
                    <span>{{ candidate.expense.expenseDate }} · {{ candidate.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</span>
                    <span>
                      {{ categoryName(candidate.expense.categoryId) }} · {{ paymentMethodName(candidate.expense.paymentMethodId) }} ·
                      {{ participantName(candidate.expense.participantId) }}
                    </span>
                    @if (!candidate.eligible) { <span class="tag">No disponible</span> }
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
                  <button class="button btn-info" type="button" [disabled]="!candidate.eligible || paymentBlockingReasons().length > 0 || loadingPreview()" (click)="selectCandidate(candidate)">
                    Elegir este gasto y ver cómo quedaría
                  </button>
                </li>
              }
            </ul>
            @if (hiddenCount() > 0) {
              <button class="button secondary" type="button" (click)="showMore()">Mostrar más ({{ hiddenCount() }} restantes)</button>
            }
          } @else {
            @let candidate = selectedCandidate()!;
            <p class="selected-expense">
              Gasto elegido: <strong>#{{ candidate.expense.id }} · {{ candidate.expense.description }}</strong>
              ({{ candidate.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}, {{ candidate.expense.expenseDate }})
              <button class="button secondary" type="button" [disabled]="debtsStore.isSaving()" (click)="clearSelection()">Elegir otro</button>
            </p>

            @if (loadingPreview() && !preview()) {
              <p class="updating" role="status"><span class="spinner" aria-hidden="true"></span> Calculando cómo quedaría...</p>
            }

            @if (preview(); as p) {
              @for (reason of p.blockingReasons; track reason) {
                <p class="form-error" role="alert">{{ reasonText(reason) }}</p>
              }
              <section class="preview-card" aria-label="Así quedaría" [attr.aria-busy]="loadingPreview()">
                <h3 tabindex="-1">Así quedaría</h3>
                @if (loadingPreview()) {
                  <p class="updating" role="status"><span class="spinner" aria-hidden="true"></span> Actualizando...</p>
                }
                <dl class="summary">
                  <div><dt>Registraste este gasto por</dt><dd>{{ p.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
                  <div><dt>Registraste este pago de deuda por</dt><dd>{{ p.payment.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
                  <div>
                    <dt>La diferencia es</dt>
                    <dd>{{ p.differences.amountDifference === 0 ? 'ninguna: los importes coinciden' : (absolute(p.differences.amountDifference) | currency: 'COP':'symbol-narrow':'1.0-0') }}</dd>
                  </div>
                  @if (p.differences.daysDifference !== 0) {
                    <div><dt>Diferencia de fecha</dt><dd>{{ signedDays(p.differences.daysDifference) }}</dd></div>
                  }
                </dl>

                @if (p.differences.amountDifference !== 0) {
                  <div class="fixed-explanation">
                    <strong>Qué representa esa diferencia</strong>
                    <p>{{ differenceMeaning(p) }}</p>
                  </div>
                }

                @if (isProvisional(p)) {
                  <p class="hint provisional-note" role="note">
                    Impacto provisional: elige abajo qué representa la diferencia para ver cuánto dinero se contabiliza antes y después.
                  </p>
                } @else {
                  <table class="before-after">
                    <caption>Dinero contabilizado (solo esta operación)</caption>
                    <thead><tr><th></th><th>Antes</th><th>Después</th></tr></thead>
                    <tbody>
                      <tr><td>Caja (salidas de dinero)</td><td>{{ p.impact.range.cashBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</td><td>{{ p.impact.range.cashAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</td></tr>
                      <tr><td>Gasto contabilizado</td><td>{{ p.impact.range.conceptualBefore | currency: 'COP':'symbol-narrow':'1.0-0' }}</td><td>{{ p.impact.range.conceptualAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</td></tr>
                    </tbody>
                  </table>
                  <p><strong>{{ netFlowText(p) }}</strong></p>
                  <p>El saldo y los intereses de la deuda no cambian.</p>
                  <p>{{ p.impact.budget.changes ? 'Tu presupuesto cambia: ' + (p.impact.budget.note || 'revisa la ejecución del periodo.') : 'Tu presupuesto no cambia.' }}</p>

                  <details>
                    <summary>Ver detalle por mes</summary>
                    <dl class="summary">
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
                  </details>
                }
              </section>

              @if (p.treatmentRequired && p.allowedTreatments.length > 1) {
                <fieldset class="treatment">
                  <legend>¿Qué representa la diferencia de importe?</legend>
                  @for (option of p.allowedTreatments; track option) {
                    <label class="option-card" [class.selected]="treatment() === option">
                      <input type="radio" name="treatment" [value]="option" [checked]="treatment() === option" [disabled]="loadingPreview()" (change)="chooseTreatment(option)">
                      <span>
                        <strong>{{ optionLabel(option) }}</strong>
                        <small>{{ optionDescription(option) }}</small>
                      </span>
                    </label>
                  }
                  @if (!treatment()) {
                    <p class="form-error">Elige una opción para ver cómo quedaría.</p>
                  }
                </fieldset>
              } @else if (p.differences.amountDifference < 0) {
                <p class="fixed-explanation">Pagaste más de lo que registraste como gasto; esa diferencia sigue contando en tu caja y en el servicio de la deuda.</p>
              }

              @if (p.requiredAcknowledgements.length) {
                <fieldset class="acknowledgements">
                  <legend>Antes de confirmar</legend>
                  @for (ack of p.requiredAcknowledgements; track ack) {
                    <label class="checkbox-field">
                      <input type="checkbox" [checked]="acknowledged().has(ack)" (change)="toggleAcknowledgement(ack)">
                      <span>{{ ackLabel(ack) }}</span>
                    </label>
                  }
                </fieldset>
              }

              <label class="field">
                <span>¿Por qué son el mismo movimiento? (5 a 500 caracteres)</span>
                <textarea rows="3" maxlength="500" name="reason" placeholder="Ej.: Es la cuota de mi hipoteca; la registré dos veces." [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
              </label>
              @if (reason().length > 0 && !reasonValid()) {
                <p class="form-error">El motivo es obligatorio y debe tener entre 5 y 500 caracteres.</p>
              }
            }

            @if (errorMessage(); as message) {
              <p class="form-error" role="alert">{{ message }}</p>
            }
          }
          @if (!selectedCandidate() && errorMessage(); as message) {
            <p class="form-error" role="alert">{{ message }}</p>
          }
        </div>

        <footer class="dlg-footer">
          @if (selectedCandidate() && preview()) {
            <p class="footer-hint" [class.blocked]="!!confirmBlockReason()" aria-live="polite">{{ confirmBlockReason() ?? 'Todo listo para confirmar.' }}</p>
          }
          <button class="button secondary" type="button" [disabled]="debtsStore.isSaving()" (click)="requestClose()">Cancelar</button>
          @if (selectedCandidate() && preview()) {
            <button class="button btn-success" type="button" [disabled]="!canConfirm()" (click)="confirm()">
              {{ isRegistration() ? 'Usar este gasto en el pago' : 'Confirmar conciliación' }}
            </button>
          }
        </footer>
      </div>
    </div>
  `
})
export class ReconcileExpenseDialogComponent implements OnInit, OnDestroy {
  protected readonly debtsStore = inject(DebtsStore);
  private readonly injector = inject(Injector);
  private readonly locale = inject(LOCALE_ID);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private static readonly pageSize = 10;
  /** Element that opened the dialog: focus goes back to it on close. */
  private readonly opener = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => this.panel()?.focus({ preventScroll: true }), { injector: this.injector });
  }

  ngOnDestroy(): void {
    if (this.opener?.isConnected) {
      this.opener.focus?.({ preventScroll: true });
    }
  }

  private panel(): HTMLElement | null {
    return this.host.nativeElement.querySelector('.dlg');
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    trapTabKey(event, this.panel());
  }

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

  readonly filter = signal('');
  readonly visibleLimit = signal(ReconcileExpenseDialogComponent.pageSize);
  /** Eligible candidates first (server order kept within each group). Nothing is dropped: only filtered by the user's text. */
  readonly filteredCandidates = computed(() => {
    const text = this.filter().trim().toLowerCase();
    const sorted = [...this.candidates()].sort((a, b) => Number(b.eligible) - Number(a.eligible));

    if (!text) {
      return sorted;
    }

    return sorted.filter((candidate) => {
      const e = candidate.expense;
      const haystack = [e.id, e.description, e.amount, e.expenseDate, this.categoryName(e.categoryId), this.paymentMethodName(e.paymentMethodId)]
        .join(' ')
        .toLowerCase();

      return haystack.includes(text);
    });
  });
  readonly visibleCandidates = computed(() => this.filteredCandidates().slice(0, this.visibleLimit()));
  readonly hiddenCount = computed(() => this.filteredCandidates().length - this.visibleCandidates().length);
  readonly step = computed(() => (!this.selectedCandidate() ? 1 : this.canConfirm() ? 3 : 2));
  /** Why "Confirmar" is disabled, in plain Spanish (null when ready). */
  readonly confirmBlockReason = computed<string | null>(() => {
    const p = this.preview();

    if (!p) {
      return null;
    }

    if (this.loadingPreview()) {
      return 'Actualizando la vista previa…';
    }

    if (!p.eligible) {
      return 'Este gasto no se puede conciliar con este pago.';
    }

    if (p.treatmentRequired && !this.treatment()) {
      return 'Falta elegir qué representa la diferencia de importe.';
    }

    if (p.treatmentRequired && p.differenceTreatment !== this.treatment()) {
      return 'Actualizando la vista previa…';
    }

    const missing = p.requiredAcknowledgements.filter((ack) => !this.acknowledged().has(ack));

    if (missing.length) {
      return `Falta confirmar: ${missing.map((ack) => acknowledgementLabel(ack).replace(/^Entiendo que /, '').replace(/\.$/, '')).join('; ')}.`;
    }

    if (!this.reasonValid()) {
      return 'Falta explicar por qué son el mismo movimiento (mínimo 5 caracteres).';
    }

    return null;
  });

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

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.requestClose();
  }

  setFilter(value: string): void {
    this.filter.set(value ?? '');
    this.visibleLimit.set(ReconcileExpenseDialogComponent.pageSize);
  }

  showMore(): void {
    this.visibleLimit.update((limit) => limit + ReconcileExpenseDialogComponent.pageSize);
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
          this.visibleLimit.set(ReconcileExpenseDialogComponent.pageSize);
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
        this.revealPreview();

        // Payment above expense: the server allows a single treatment, so no decision is asked from the user.
        if (preview.treatmentRequired && !preview.differenceTreatment && preview.allowedTreatments.length === 1) {
          this.treatment.set(preview.allowedTreatments[0]);
          this.requestPreview();
        }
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
          this.debtsStore.clearError();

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

  private revealPreview(): void {
    afterNextRender(
      () => {
        const card = this.host.nativeElement.querySelector('.preview-card') as HTMLElement | null;

        card?.scrollIntoView?.({ block: 'start' });
        (card?.querySelector('h3') as HTMLElement | null)?.focus?.({ preventScroll: true });
      },
      { injector: this.injector }
    );
  }

  /** Same COP format as the CurrencyPipe used in the template. */
  private money(value: number): string {
    return formatCurrency(value, this.locale, '$', 'COP', '1.0-0');
  }

  absolute(value: number): number {
    return Math.abs(value);
  }

  /** Plain-language meaning of the difference, from the server's differences and chosen treatment. */
  differenceMeaning(p: ReconciliationPreview): string {
    if (p.differences.amountDifference < 0) {
      return 'Pagaste más de lo que registraste como gasto; esa diferencia sigue contando en tu caja y en el servicio de la deuda.';
    }

    const treatment = p.differenceTreatment ?? this.treatment();

    return treatment ? treatmentOptionDescription(treatment) : 'Elige abajo qué representa esa diferencia.';
  }

  /** Improvement = cash before − cash after of the server's range (only a subtraction of values the server returns). */
  netFlowText(p: ReconciliationPreview): string {
    const improvement = p.impact.range.cashBefore - p.impact.range.cashAfter;
    const formatted = this.money(Math.abs(improvement));

    if (improvement > 0) {
      return `Mejora de tu flujo neto: ${formatted}`;
    }

    return improvement === 0 ? 'Tu flujo neto no cambia.' : `Tu flujo neto baja en ${formatted}`;
  }

  optionDescription(option: ReconciliationDifferenceTreatment): string {
    return treatmentOptionDescription(option);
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
    const formatted = this.money(Math.abs(value));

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

  /** Expenses without participant are shown as "Global" (same convention as budgets). */
  participantName(id: number | null | undefined): string {
    return id == null ? 'Global' : this.participantNames()[id] ?? `Participante ${id}`;
  }
}

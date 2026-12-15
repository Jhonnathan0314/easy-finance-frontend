import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage, cardWarningText } from '../../core/cards/cards-errors';
import { StatementView } from '../../core/cards/cards.models';
import { amountText, minimumText, newStatementReasonValid } from '../../core/cards/cards.utils';
import { BasisBadgeComponent } from './card-shared.component';
import { CardComparisonComponent } from './card-comparison.component';
import { CardStatementFormComponent } from './card-statement-form.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-11: extractos declarados (inmutables): declarar, reemplazar y anular con motivo; abrir la conciliación de un extracto. */
@Component({
  selector: 'ef-card-statements',
  standalone: true,
  imports: [DateEsPipe, FormsModule, BasisBadgeComponent, CardStatementFormComponent, CardComparisonComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="statements-title" data-testid="card-statements">
      <h2 id="statements-title">Extractos declarados <ef-basis basis="DECLARED" /></h2>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="statements-error">{{ text }}</p>
      } @else if (!loaded()) {
        <p class="meta" role="status">Cargando extractos…</p>
      } @else if (statements().length === 0) {
        <p class="meta" data-testid="statements-empty">Aún no hay extractos declarados. Declara el del banco para comparar sus cifras con las calculadas.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="statements-table">
            <caption class="sr-only">Extractos declarados de la tarjeta</caption>
            <thead><tr><th scope="col">Período</th><th scope="col">Pago límite</th><th scope="col" class="num">Total (saldo)</th><th scope="col" class="num">Pago total</th><th scope="col" class="num">Mínimo</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
              @for (s of statements(); track s.id) {
                <tr [attr.data-testid]="'statement-' + s.id">
                  <td>{{ s.periodStart }} → {{ s.cutDate | dateEs }}</td>
                  <td>{{ s.dueDate ?? 'No declarada' }}</td>
                  <td class="num">{{ money(s.statementTotal) }}</td>
                  <td class="num">{{ s.paymentTotal != null ? money(s.paymentTotal) : 'No declarado' }}</td>
                  <td class="num" data-testid="statement-minimum">{{ minimum(s.minimumKnown, s.minimumPayment) }}</td>
                  <td>
                    <span class="badge" [class.muted]="s.status !== 'ACTIVE'">{{ s.status === 'ACTIVE' ? 'Activo' : 'Anulado' }}</span>
                    @if (s.replacesStatementId) { <span class="badge muted">Reemplaza #{{ s.replacesStatementId }}</span> }
                    @for (w of s.warnings ?? []; track w.code) { <span class="badge warn" [attr.data-testid]="'statement-warning-' + w.code" [attr.title]="warning(w)">{{ shortWarning(w.code) }}</span> }
                    @if (s.cancelReason) { <small class="hint">Motivo: {{ s.cancelReason }}</small> }
                  </td>
                  <td class="actions">
                    @if (s.status === 'ACTIVE') {
                      <button type="button" class="button btn-info" [attr.data-testid]="'statement-compare-' + s.id" (click)="selected.set(s.id)">Conciliar</button>
                      @if (canWrite()) {
                        <button type="button" class="button" [attr.data-testid]="'statement-replace-' + s.id" (click)="startReplace(s)">Reemplazar</button>
                        <button type="button" class="button btn-danger" [attr.data-testid]="'statement-cancel-' + s.id" (click)="startCancel(s.id)">Anular</button>
                      }
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (cancelling(); as id) {
        <div class="panel stack" role="group" aria-label="Anular extracto" data-testid="statement-cancel-box">
          <label class="field"><span>Motivo de la anulación del extracto #{{ id }} (5 a 500 caracteres)</span><textarea rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)" data-testid="statement-cancel-reason"></textarea></label>
          @if (actionError(); as text) { <p class="form-error" role="alert" data-testid="statement-cancel-error">{{ text }}</p> }
          <div class="actions">
            <button type="button" class="button btn-danger" data-testid="statement-cancel-confirm" [disabled]="busy()" (click)="confirmCancel(id)">Confirmar anulación</button>
            <button type="button" class="button" (click)="cancelling.set(null)">Cerrar</button>
          </div>
        </div>
      }

      @if (canWrite()) {
        @if (!formOpen()) {
          <div class="actions"><button type="button" class="button btn-success" data-testid="statement-declare" (click)="startDeclare()">Declarar extracto</button></div>
        }
      } @else {
        <p class="hint" data-testid="statements-readonly">Solo el administrador o el titular de la tarjeta pueden declarar, reemplazar o anular extractos.</p>
      }
      @if (formOpen() && canWrite()) {
        <ef-card-statement-form [accountId]="accountId()" [financialAccountId]="financialAccountId()" [replacing]="replacing()" (saved)="onSaved($event)" (closed)="closeForm()" />
      }
      @if (notice(); as text) { <p class="success" role="status" data-testid="statements-notice">{{ text }}</p> }

      @if (selected(); as id) {
        <ef-card-comparison [accountId]="accountId()" [financialAccountId]="financialAccountId()" [statementId]="id" [canWrite]="canWrite()" />
      }
    </section>
  `
})
export class CardStatementsComponent {
  private readonly api = inject(CardsApiService);

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly canWrite = input(false);
  /** Cambia cuando otra sección modifica datos (movimientos): recarga la lista. */
  readonly refreshKey = input(0);
  readonly changed = output<void>();

  readonly statements = signal<StatementView[]>([]);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly replacing = signal<StatementView | null>(null);
  readonly selected = signal<number | null>(null);
  readonly cancelling = signal<number | null>(null);
  readonly reason = signal('');
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  protected readonly money = amountText;
  protected readonly minimum = minimumText;
  protected readonly warning = cardWarningText;
  protected readonly shortWarning = (code: string) => (code === 'STATEMENT_BEFORE_OPENING' ? 'Solo lectura (anterior a la apertura)' : code === 'STATEMENT_COMPONENTS_INCONSISTENT' ? 'Componentes no suman' : 'Aviso');

  constructor() {
    effect(() => {
      const account = this.accountId();
      const card = this.financialAccountId();
      this.refreshKey();
      untracked(() => this.load(account, card));
    });
  }

  load(accountId: number, faId: number): void {
    this.api.listStatements(accountId, faId).pipe(take(1)).subscribe({
      next: (page) => {
        this.statements.set(page.content);
        this.loaded.set(true);
        this.loadError.set(null);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.loadError.set(cardErrorMessage(error));
      }
    });
  }

  startDeclare(): void {
    this.replacing.set(null);
    this.formOpen.set(true);
  }

  startReplace(statement: StatementView): void {
    this.replacing.set(statement);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.replacing.set(null);
  }

  onSaved(result: StatementView): void {
    const warnings = (result.warnings ?? []).length;
    this.notice.set(result.replayed ? 'Este extracto ya estaba declarado (reintento seguro): no se duplicó.' : warnings ? 'Extracto declarado con avisos (no se rechaza: manda el banco).' : 'Extracto declarado.');
    this.closeForm();
    this.load(this.accountId(), this.financialAccountId());
    this.changed.emit();
  }

  startCancel(id: number): void {
    this.reason.set('');
    this.actionError.set(null);
    this.cancelling.set(id);
  }

  confirmCancel(id: number): void {
    if (!newStatementReasonValid(this.reason())) {
      this.actionError.set(cardErrorMessage({ error: { code: 'STATEMENT_REASON_REQUIRED' } }));
      return;
    }
    this.busy.set(true);
    this.api.cancelStatement(this.accountId(), this.financialAccountId(), id, this.reason().trim()).pipe(take(1)).subscribe({
      next: () => {
        this.busy.set(false);
        this.cancelling.set(null);
        if (this.selected() === id) {
          this.selected.set(null);
        }
        this.notice.set('Extracto anulado. Su historial se conserva.');
        this.load(this.accountId(), this.financialAccountId());
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(cardErrorMessage(error));
      }
    });
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { take } from 'rxjs';

import { AutomationApiService } from '../../core/automation/automation-api.service';
import { PendingMovementView, PendingMovementsView, PendingResolutionAction, ResolvePendingResult } from '../../core/automation/automation.models';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';
import { GENERIC_ERROR_TEXT, serverMessageOrGeneric } from '../../core/errors/error-text';
import { AccountStore } from '../../core/state/account.store';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';

export interface PendingNamedOption {
  id: number;
  name: string;
}

type Tone = 'success' | 'notice' | 'error';
interface Message {
  tone: Tone;
  text: string;
}
interface Draft {
  description: string;
  category: string;
  remember: boolean;
}

/** Motivos por los que un movimiento espera confirmación. Los códigos pueden traer un sufijo tras `:`. */
const REASON_TEXT: Readonly<Record<string, string>> = {
  NEW_MERCHANT_OR_PAYEE: 'Comercio o beneficiario nuevo',
  AMBIGUOUS_MERCHANT: 'Comercio ambiguo',
  LIMIT_EXCEEDED_PER_MOVEMENT: 'Supera el límite por movimiento',
  LIMIT_EXCEEDED_DAILY_COUNT: 'Supera la cantidad diaria permitida de movimientos',
  LIMIT_EXCEEDED_DAILY_AMOUNT: 'Supera el monto diario permitido',
  STALE_EMAIL: 'El correo es demasiado antiguo',
  BEFORE_AUTHORIZATION: 'Es anterior a la autorización del registro autónomo',
  POSSIBLE_DUPLICATE_OTHER_PAYMENT_METHOD: 'Posible duplicado en otro medio de pago',
  DUPLICATE_CHECK_INCOMPLETE: 'No se pudo completar la verificación de duplicados',
  INCOME_RULE_NOT_ALLOWED: 'La regla vigente no permite registrar ingresos',
  PRODUCT_NOT_ALLOWED: 'El producto no está permitido',
  PRODUCT_MISSING: 'No se identificó el producto',
  PRODUCT_KIND_MISMATCH: 'El producto no corresponde al tipo de movimiento',
  CATEGORY_NOT_ALLOWED: 'La categoría no está permitida',
  CATEGORY_UNKNOWN_OR_AMBIGUOUS: 'Categoría desconocida o ambigua',
  CATEGORY_MISMATCH: 'La categoría no coincide con el movimiento',
  DATE_IN_THE_FUTURE: 'La fecha es futura',
  WITHDRAWAL: 'Es un retiro',
  INVALID_REQUEST: 'Solicitud no válida',
  AUTH_FAILED: 'Falló la autorización',
  REMEMBER_CATEGORY_NOT_AUTHORIZED: 'Esta categoría no está autorizada para el registro automático. Puedes registrar el movimiento desmarcando la opción Recordar',
  RECIPIENT_UNKNOWN: 'No se pudo identificar al destinatario',
  OWNER_PRODUCT_MISMATCH: 'El destinatario no coincide con el titular del producto bancario',
  NO_ACTIVE_GRANT: 'No hay una autorización vigente para el registro autónomo',
  SHADOW: 'El registro autónomo está en modo de prueba'
};

/** Traduce un código `reason`; si no se conoce, se muestra el código tal cual. */
export function pendingReasonText(reason: string | null | undefined): string {
  if (!reason) {
    return '';
  }

  return REASON_TEXT[reason.split(':')[0]] ?? reason;
}

/** Acciones rápidas · Gastos e ingresos por confirmar (automatización; solo administradores de la cuenta). */
@Component({
  selector: 'ef-qa-pending-movements',
  standalone: true,
  imports: [DateEsPipe, MoneyPipe, ScrollIntoViewDirective],
  styleUrls: ['./qa-flow.scss', './qa-pending-movements.component.scss'],
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-pending-title" data-testid="qa-pending">
      <div class="pm-heading">
        <h2 id="qa-pending-title">Gastos e ingresos por confirmar</h2>
        <button class="button secondary" type="button" (click)="close.emit()">Cerrar</button>
      </div>

      <div aria-live="polite" role="status" data-testid="qa-pending-feedback">
        @if (feedback(); as message) {
          <p [class]="'pm-message ' + message.tone">{{ message.text }}</p>
        }
      </div>

      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="qa-pending-error">{{ text }}</p>
        <div class="actions"><button type="button" data-testid="qa-pending-retry" (click)="load()">Reintentar</button></div>
      }

      @if (loading()) {
        <p class="meta" role="status">Cargando movimientos por confirmar…</p>
      } @else if (view(); as data) {
        @if (data.status === 'DISABLED') {
          <p class="notice" role="status" data-testid="qa-pending-disabled">La automatización está deshabilitada.</p>
        } @else if (data.status === 'UNAVAILABLE') {
          <p class="notice" role="status" data-testid="qa-pending-unavailable">La automatización no está disponible en este momento.</p>
          <div class="actions"><button type="button" data-testid="qa-pending-retry" (click)="load()">Reintentar</button></div>
        } @else {
          @if (data.halted) {
            <p class="notice" role="status" data-testid="qa-pending-halted">La automatización está detenida: no se están procesando movimientos nuevos.</p>
          }
          @if (!data.writeAuthorized) {
            <p class="notice" role="status" data-testid="qa-pending-unauthorized">El registro autónomo no está autorizado: los movimientos aclarados no se registrarán hasta que se autorice.</p>
          }
          @if (!data.items.length) {
            <p class="meta" role="status" data-testid="qa-pending-empty">No hay movimientos por confirmar.</p>
          } @else {
            <ul class="pm-list">
              @for (item of data.items; track item.messageId) {
                <li class="pm-item" data-testid="qa-pending-item">
                  <div class="pm-top">
                    <span class="pm-kind" [class.income]="item.kind === 'INCOME'">{{ kindLabel(item) }}</span>
                    <strong class="pm-amount">{{ item.amount | money }}</strong>
                    <span class="pm-date">{{ item.date | dateEs }}</span>
                  </div>
                  <dl class="pm-details">
                    <div><dt>Participante</dt><dd>{{ participantName(item) }}</dd></div>
                    <div><dt>Medio de pago</dt><dd>{{ paymentName(item) }}</dd></div>
                    <div><dt>Categoría sugerida</dt><dd>{{ item.suggestedCategory ?? '—' }}</dd></div>
                  </dl>
                  <p class="pm-reason"><strong>Pendiente porque:</strong> {{ reasonText(item.reason) }}</p>

                  <label class="field">
                    <span>Descripción</span>
                    <input type="text" maxlength="500" autocomplete="off" [value]="draft(item).description" [disabled]="isBusy(item)" (input)="edit(item, 'description', $any($event.target).value)">
                  </label>
                  @if (item.canRegister) {
                    <label class="field">
                      <span>Categoría</span>
                      <select [disabled]="isBusy(item)" (change)="edit(item, 'category', $any($event.target).value)">
                        <option value="" [selected]="!draft(item).category">Selecciona una categoría</option>
                        @for (category of item.allowedCategories; track category) {
                          <option [value]="category" [selected]="category === draft(item).category">{{ category }}</option>
                        }
                      </select>
                    </label>
                    @if (item.kind === 'EXPENSE') {
                      <label class="pm-remember">
                        <input type="checkbox" [checked]="draft(item).remember" [disabled]="isBusy(item)" (change)="edit(item, 'remember', $any($event.target).checked)">
                        <span>Recordar esta clasificación para movimientos futuros</span>
                      </label>
                    }
                  }

                  @if (itemMessages()[item.messageId]; as message) {
                    <p [class]="'pm-message ' + message.tone" [attr.role]="message.tone === 'error' ? 'alert' : 'status'" data-testid="qa-pending-item-message">{{ message.text }}</p>
                  }

                  <div class="pm-actions">
                    @if (item.canRegister) {
                      <button class="button btn-success" type="button" data-testid="qa-pending-register" [disabled]="isBusy(item) || !canSubmitRegister(item)" [attr.aria-busy]="isBusy(item)" (click)="resolve(item, 'REGISTER')">Clasificar y registrar</button>
                    }
                    <button class="button secondary" type="button" data-testid="qa-pending-dismiss" [disabled]="isBusy(item)" (click)="resolve(item, 'DISMISS')">No registrar</button>
                  </div>
                </li>
              }
            </ul>
          }
        }
      }
    </section>
  `
})
export class QaPendingMovementsComponent implements OnInit {
  readonly participants = input<PendingNamedOption[]>([]);
  readonly paymentMethods = input<PendingNamedOption[]>([]);
  readonly close = output<void>();
  /** Cantidad de pendientes tras cada carga (para la insignia de la tarjeta). */
  readonly countChange = output<number>();

  private readonly api = inject(AutomationApiService);
  private readonly accountStore = inject(AccountStore);

  readonly view = signal<PendingMovementsView | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly feedback = signal<Message | null>(null);
  readonly itemMessages = signal<Record<string, Message>>({});
  private readonly drafts = signal<Record<string, Draft>>({});
  private readonly busy = signal<ReadonlySet<string>>(new Set());
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  protected readonly reasonText = pendingReasonText;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const firstLoad = !this.view();
    this.loading.set(firstLoad);
    this.loadError.set(null);
    this.api
      .getPending(this.accountId())
      .pipe(take(1))
      .subscribe({
        next: (data) => {
          this.view.set(data);
          this.loading.set(false);
          this.countChange.emit(data.status === 'ACTIVE' ? data.pendingCount : 0);
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('No se pudieron cargar los movimientos por confirmar.');
        }
      });
  }

  draft(item: PendingMovementView): Draft {
    return (
      this.drafts()[item.messageId] ?? {
        description: item.description,
        category: item.suggestedCategory && item.allowedCategories.includes(item.suggestedCategory) ? item.suggestedCategory : '',
        remember: false
      }
    );
  }

  edit<K extends keyof Draft>(item: PendingMovementView, field: K, value: Draft[K]): void {
    this.drafts.update((all) => ({ ...all, [item.messageId]: { ...this.draft(item), [field]: value } }));
  }

  isBusy(item: PendingMovementView): boolean {
    return this.busy().has(item.messageId);
  }

  canSubmitRegister(item: PendingMovementView): boolean {
    const draft = this.draft(item);

    return !!draft.category && !!draft.description.trim();
  }

  kindLabel(item: PendingMovementView): string {
    return item.kind === 'EXPENSE' ? 'Gasto' : item.kind === 'INCOME' ? 'Ingreso' : '—';
  }

  participantName(item: PendingMovementView): string {
    return item.participantId == null ? '—' : (this.participants().find((option) => option.id === item.participantId)?.name ?? `Participante n.º ${item.participantId}`);
  }

  paymentName(item: PendingMovementView): string {
    if (item.paymentMethodId != null) {
      return this.paymentMethods().find((option) => option.id === item.paymentMethodId)?.name ?? `Medio de pago n.º ${item.paymentMethodId}`;
    }

    return item.financialAccountId != null ? `Cuenta financiera n.º ${item.financialAccountId}` : '—';
  }

  resolve(item: PendingMovementView, action: PendingResolutionAction): void {
    const id = item.messageId;
    if (this.busy().has(id) || (action === 'REGISTER' && (!item.canRegister || !this.canSubmitRegister(item)))) {
      return;
    }

    const draft = this.draft(item);
    this.busy.update((ids) => new Set(ids).add(id));
    this.setItemMessage(id, null);
    this.feedback.set(null);
    // Sin reintentos: una resolución repetida podría registrar el movimiento dos veces.
    this.api
      .resolve(this.accountId(), id, { action, description: draft.description.trim(), category: draft.category, remember: item.kind === 'EXPENSE' && draft.remember })
      .pipe(take(1))
      .subscribe({
        next: (result) => this.onResult(item, result),
        error: (error: unknown) => this.finish(id, { tone: 'error', text: this.errorText(error) })
      });
  }

  private onResult(item: PendingMovementView, result: ResolvePendingResult): void {
    const id = item.messageId;
    const reason = pendingReasonText(result.reason);

    switch (result.outcome) {
      case 'REGISTERED':
        this.finish(id, null, { tone: 'success', text: 'Movimiento clasificado y registrado.' });
        break;
      case 'DISMISSED':
        this.finish(id, null, { tone: 'success', text: 'Movimiento descartado: no se registrará.' });
        break;
      case 'STILL_PENDING':
        this.finish(id, { tone: 'notice', text: `Sigue pendiente${reason ? `: ${reason}` : ''}.` });
        break;
      case 'NOT_REGISTERED':
        this.finish(id, null, { tone: 'notice', text: `Aclarado pero no registrado${reason ? `: ${reason}` : ''}.` });
        break;
      case 'DUPLICATE':
        this.finish(id, null, { tone: 'notice', text: 'Este movimiento ya estaba registrado; no se creó uno nuevo.' });
        break;
      case 'UNCERTAIN':
        this.removeLocal(id);
        this.finish(id, null, { tone: 'notice', text: 'No se pudo verificar el resultado de este movimiento. No lo repitas: revisa primero en la aplicación si quedó registrado.' });
        break;
      default:
        this.finish(id, { tone: 'error', text: `No se pudo completar la acción${reason ? `: ${reason}` : ''}.` });
    }
  }

  /** Cierra la acción en curso, muestra el mensaje (por movimiento o del panel) y recarga la lista. */
  private finish(id: string, itemMessage: Message | null, panelMessage: Message | null = null): void {
    this.busy.update((ids) => {
      const next = new Set(ids);
      next.delete(id);

      return next;
    });
    this.setItemMessage(id, itemMessage);
    this.feedback.set(panelMessage);
    this.load();
  }

  private setItemMessage(id: string, message: Message | null): void {
    this.itemMessages.update((all) => {
      const { [id]: _removed, ...rest } = all;

      return message ? { ...rest, [id]: message } : rest;
    });
  }

  private removeLocal(id: string): void {
    this.view.update((data) => (data ? { ...data, items: data.items.filter((item) => item.messageId !== id) } : data));
  }

  private errorText(error: unknown): string {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    const body = (error as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    const code = typeof body?.code === 'string' ? body.code : null;
    const message = typeof body?.message === 'string' ? body.message : null;

    if (status === 403) {
      return COMMON_ERROR_TEXT.FORBIDDEN;
    }
    if (status === 404) {
      return 'Este movimiento ya no está en la cola de pendientes.';
    }
    if (status === 422) {
      const rejected = /^Resolution rejected: (\w+)/.exec(message ?? '')?.[1];
      if (rejected && REASON_TEXT[rejected]) {
        return REASON_TEXT[rejected];
      }

      return serverMessageOrGeneric(code, message, 'La resolución no es válida. Revisa la descripción y la categoría.');
    }

    return GENERIC_ERROR_TEXT;
  }
}

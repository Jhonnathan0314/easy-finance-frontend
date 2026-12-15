import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, startWith, switchMap } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { AccountStore } from '../../core/state/account.store';
import { MovementBody, RecCashEffect, RecDatePrecision, RecMovementType } from '../../shared/models';
import { CASH_GENERAL_FLOW_NOTICE, MovementFormValue, dateForPrecision, movementErrors, todayBogota, toAmount } from './receivable.utils';
import { CASH_EFFECT_LABELS, CASH_NONE_REASON_LABELS, CASH_REFERENCE_LABELS } from '../../shared/labels/domains/receivables.labels';

export interface Option {
  id: number;
  label: string;
}

export function buildMovementGroup(type: RecMovementType) {
  return new FormGroup({
    capitalAmount: new FormControl<string>('', { nonNullable: true }),
    interestAmount: new FormControl<string>(type === 'COLLECTION' ? '0' : '', { nonNullable: true }),
    datePrecision: new FormControl<RecDatePrecision>(type === 'OPENING_BALANCE' ? 'UNKNOWN' : 'EXACT', { nonNullable: true }),
    date: new FormControl<string>('', { nonNullable: true }),
    cashEffect: new FormControl<RecCashEffect>(type === 'COLLECTION' ? 'CASH_INFLOW' : type === 'DISBURSEMENT' ? 'CASH_OUTFLOW' : 'NONE', { nonNullable: true }),
    cashNoneReason: new FormControl<string>('', { nonNullable: true }),
    paymentMethodId: new FormControl<string>('', { nonNullable: true }),
    participantId: new FormControl<string>('', { nonNullable: true }),
    notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    referenceKind: new FormControl<string>('', { nonNullable: true }),
    referenceId: new FormControl<string>('', { nonNullable: true }),
    referenceText: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(200)] })
  });
}

export type MovementGroup = ReturnType<typeof buildMovementGroup>;

export function movementFormErrors(group: MovementGroup, type: RecMovementType): string[] {
  return movementErrors(group.getRawValue() as unknown as MovementFormValue, type);
}

/** Cuerpo del contrato (`MovementBody`) a partir del formulario. No redondea: los importes ya se validaron con ≤ 2 decimales. */
export function buildMovementBody(group: MovementGroup, type: RecMovementType): MovementBody {
  const raw = group.getRawValue();
  const date = dateForPrecision(raw.date, raw.datePrecision);
  const notes = raw.notes.trim() || null;

  if (type === 'OPENING_BALANCE') {
    return { type, capitalAmount: toAmount(raw.capitalAmount) ?? 0, date, datePrecision: raw.datePrecision, cashEffect: 'NONE', notes };
  }

  const body: MovementBody = {
    type,
    capitalAmount: toAmount(raw.capitalAmount) ?? 0,
    date,
    datePrecision: raw.datePrecision,
    cashEffect: raw.cashEffect,
    notes
  };

  if (type === 'COLLECTION') {
    body.interestAmount = toAmount(raw.interestAmount) ?? 0;
  }

  if (raw.cashEffect === 'NONE') {
    body.cashNoneReason = (raw.cashNoneReason || null) as MovementBody['cashNoneReason'];

    if (raw.cashNoneReason === 'ALREADY_RECORDED_ELSEWHERE' && raw.referenceKind) {
      body.cashReferenceKind = raw.referenceKind as MovementBody['cashReferenceKind'];
      if (raw.referenceKind === 'EXTERNAL_DOCUMENT') {
        body.cashReferenceText = raw.referenceText.trim();
      } else {
        body.cashReferenceId = Number(raw.referenceId);
      }
    }
  } else {
    body.paymentMethodId = raw.paymentMethodId ? Number(raw.paymentMethodId) : null;
    body.participantId = raw.participantId ? Number(raw.participantId) : null;
  }

  return body;
}

/** Campos de un movimiento (apertura, desembolso o cobro) con efecto de caja y referencia explícita. */
@Component({
  selector: 'ef-movement-fields',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: `
    :host { display: contents; }
    .wide { grid-column: 1 / -1; }
    .hint { color: var(--color-text-secondary); font-size: 0.85rem; }
    .notice { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); border-radius: 8px; padding: 0.6rem 0.75rem; }
    fieldset { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.75rem; min-width: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.85rem; }
    legend { font-weight: 700; padding: 0 0.35rem; }
  `,
  template: `
    <ng-container [formGroup]="group()">
      <label class="field">
        <span>{{ type() === 'COLLECTION' ? 'Capital cobrado (COP)' : type() === 'OPENING_BALANCE' ? 'Capital pendiente de apertura (COP)' : 'Capital desembolsado (COP)' }}</span>
        <input type="text" inputmode="decimal" formControlName="capitalAmount" [attr.id]="prefix() + '-capital'" autocomplete="off" [attr.aria-describedby]="prefix() + '-amount-hint'">
        <small class="hint" [attr.id]="prefix() + '-amount-hint'">Hasta 2 decimales. No se redondea.</small>
      </label>
      @if (type() === 'COLLECTION') {
        <label class="field">
          <span>Interés cobrado (COP)</span>
          <input type="text" inputmode="decimal" formControlName="interestAmount" [attr.id]="prefix() + '-interest'" autocomplete="off">
          <small class="hint">Interés efectivamente recibido; escribe 0 si no hubo.</small>
        </label>
      }
      <label class="field">
        <span>Precisión de la fecha</span>
        <select formControlName="datePrecision" [attr.id]="prefix() + '-precision'">
          <option value="EXACT">Fecha exacta</option>
          <option value="MONTH">Solo mes</option>
          <option value="YEAR">Solo año</option>
          <option value="UNKNOWN">Sin fecha</option>
        </select>
      </label>
      @switch (precision()) {
        @case ('EXACT') {
          <label class="field">
            <span>Fecha</span>
            <input type="date" formControlName="date" [attr.max]="maxDate" [attr.id]="prefix() + '-date'">
          </label>
        }
        @case ('MONTH') {
          <label class="field">
            <span>Mes</span>
            <input type="month" formControlName="date" [attr.max]="maxDate.slice(0, 7)" [attr.id]="prefix() + '-date'">
            <small class="hint">Se guarda como mes aproximado; no se asume un día.</small>
          </label>
        }
        @case ('YEAR') {
          <label class="field">
            <span>Año</span>
            <input type="number" min="1900" [attr.max]="maxDate.slice(0, 4)" step="1" formControlName="date" [attr.id]="prefix() + '-date'">
            <small class="hint">Se guarda como año aproximado; no se asume un mes ni un día.</small>
          </label>
        }
        @default {
          <p class="hint">Sin fecha: no se inventa ninguna fecha.</p>
        }
      }

      @if (type() !== 'OPENING_BALANCE') {
        <fieldset class="wide">
          <legend>Efecto de caja</legend>
          <label class="field">
            <span>Efecto</span>
            <select formControlName="cashEffect" [attr.id]="prefix() + '-cash-effect'">
              @for (effect of effects(); track effect) {
                <option [value]="effect">{{ effectLabel(effect) }}</option>
              }
            </select>
          </label>
          @if (cashEffect() !== 'NONE') {
            <label class="field">
              <span>Medio de pago</span>
              <select formControlName="paymentMethodId" [attr.id]="prefix() + '-payment-method'">
                <option value="">Selecciona…</option>
                @for (method of paymentMethods(); track method.id) {
                  <option [value]="method.id" [disabled]="isForeign(method.id)">{{ method.label }}{{ isForeign(method.id) ? ' (cuenta ajena: no disponible)' : '' }}</option>
                }
              </select>
              @if (hasForeign()) {
                <small class="hint" role="note" data-testid="foreign-method-note">Solo puedes mover cuentas financieras de las que eres titular: los medios vinculados a cuentas ajenas o sin titular no están disponibles. Un medio sin cuenta vinculada sí se puede usar.</small>
              }
            </label>
            <label class="field">
              <span>Participante</span>
              <select formControlName="participantId" [attr.id]="prefix() + '-participant'">
                <option value="">Selecciona…</option>
                @for (participant of participants(); track participant.id) {
                  <option [value]="participant.id">{{ participant.label }}</option>
                }
              </select>
            </label>
            <p class="hint wide">Con efecto de caja la fecha debe ser exacta.</p>
          } @else {
            <label class="field">
              <span>Motivo de «sin efecto de caja»</span>
              <select formControlName="cashNoneReason" [attr.id]="prefix() + '-none-reason'">
                <option value="">Selecciona…</option>
                @for (reason of noneReasons; track reason) {
                  <option [value]="reason">{{ noneReasonLabel(reason) }}</option>
                }
              </select>
              <small class="hint">«Sin efecto de caja» no significa «dato desconocido».</small>
            </label>
            @if (noneReason() === 'ALREADY_RECORDED_ELSEWHERE') {
              <label class="field">
                <span>Tipo de referencia</span>
                <select formControlName="referenceKind" [attr.id]="prefix() + '-ref-kind'">
                  <option value="">Selecciona…</option>
                  @for (kind of referenceKinds; track kind) {
                    <option [value]="kind">{{ referenceLabel(kind) }}</option>
                  }
                </select>
              </label>
              @if (referenceKind() === 'EXTERNAL_DOCUMENT') {
                <label class="field">
                  <span>Descripción del documento (5 a 200 caracteres)</span>
                  <input type="text" maxlength="200" formControlName="referenceText" [attr.id]="prefix() + '-ref-text'">
                  <small class="hint">Referencia declarada, no verificada por Easy Finance.</small>
                </label>
              } @else if (referenceKind()) {
                <label class="field">
                  <span>{{ referenceKind() === 'EF_EXPENSE' ? 'Número del gasto' : 'Número del ingreso' }}</span>
                  <input type="text" inputmode="numeric" formControlName="referenceId" [attr.id]="prefix() + '-ref-id'">
                  <small class="hint">Debe existir en esta cuenta. No hay conciliación automática.</small>
                </label>
              }
            }
          }
        </fieldset>
        <p class="notice wide" role="note">{{ generalFlowNotice }}</p>
      }
      <label class="field wide">
        <span>Notas (opcional{{ noneReason() === 'NON_CASH' && cashEffect() === 'NONE' ? ', obligatorias si no fue en efectivo' : '' }})</span>
        <textarea rows="2" maxlength="1000" formControlName="notes" [attr.id]="prefix() + '-notes'"></textarea>
      </label>
    </ng-container>
  `
})
export class MovementFieldsComponent {
  readonly group = input.required<MovementGroup>();
  readonly type = input.required<RecMovementType>();
  readonly paymentMethods = input<Option[]>([]);
  readonly participants = input<Option[]>([]);
  readonly prefix = input('mv');

  private readonly liquidityStore = inject(LiquidityStore);
  private readonly accountStore = inject(AccountStore);

  constructor() {
    // EF-09 (D4): un MEMBER solo mueve cuentas financieras propias; se carga el vínculo de cada medio para avisar antes del 403.
    effect(() => {
      const methods = this.paymentMethods();
      const accountId = this.accountStore.selectedAccountId();
      if (accountId) {
        untracked(() => this.liquidityStore.loadMethodAccess(accountId, methods.map((method) => method.id)));
      }
    });
  }

  protected isForeign(methodId: number): boolean {
    const date = this.current().datePrecision === 'EXACT' ? this.current().date : null;

    return this.liquidityStore.isMethodForeign(methodId, date);
  }

  protected hasForeign(): boolean {
    return this.paymentMethods().some((method) => this.isForeign(method.id));
  }

  protected readonly maxDate = todayBogota();
  protected readonly noneReasons = ['ALREADY_RECORDED_ELSEWHERE', 'NON_CASH', 'HISTORICAL_PRE_REGISTRATION'];
  protected readonly referenceKinds = ['EF_EXPENSE', 'EF_INCOME', 'EXTERNAL_DOCUMENT'];
  protected readonly generalFlowNotice = CASH_GENERAL_FLOW_NOTICE;
  protected readonly effects = computed<RecCashEffect[]>(() => (this.type() === 'COLLECTION' ? ['CASH_INFLOW', 'NONE'] : ['CASH_OUTFLOW', 'NONE']));

  private readonly rawValue = toSignal(
    toObservable(this.group).pipe(switchMap((group) => group.valueChanges.pipe(startWith(null), map(() => group.getRawValue()))))
  );
  private readonly current = computed(() => this.rawValue() ?? this.group().getRawValue());

  protected precision = computed(() => this.current().datePrecision);
  protected cashEffect = computed(() => this.current().cashEffect);
  protected noneReason = computed(() => this.current().cashNoneReason);
  protected referenceKind = computed(() => this.current().referenceKind);

  protected effectLabel = (effect: string) => CASH_EFFECT_LABELS[effect] ?? effect;
  protected noneReasonLabel = (reason: string) => CASH_NONE_REASON_LABELS[reason] ?? reason;
  protected referenceLabel = (kind: string) => CASH_REFERENCE_LABELS[kind] ?? kind;
}

import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { fundErrorMessage, isFundVersionConflict } from '../../core/funds/funds-errors';
import { FundKind, FundScope, FundView } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { IdempotencyKeyHolder, buildTargetPayload, VIRTUAL_NOTICE } from '../../core/funds/funds.utils';
import { KIND_LABELS, SCOPE_LABELS } from '../../shared/labels/domains/funds.labels';
import { AccountStore } from '../../core/state/account.store';
import { TargetPayload } from '../../core/funds/funds.utils';
import { FUNDS_STYLES } from './funds-styles';
import { FundTargetFieldsComponent, newTargetGroup } from './fund-target-fields.component';

/** EF-10: crear o editar un fondo. La edición envía `version` (409 FUND_VERSION_CONFLICT: se recarga el fondo y se avisa). */
@Component({
  selector: 'ef-fund-form',
  standalone: true,
  imports: [ReactiveFormsModule, FundTargetFieldsComponent],
  styles: [FUNDS_STYLES],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid panel" data-testid="fund-form" [attr.aria-label]="fund() ? 'Editar fondo' : 'Crear fondo'">
      <label class="field wide"><span>Nombre</span><input type="text" maxlength="120" formControlName="name" data-testid="fund-name"></label>
      @if (!fund()) {
        <label class="field">
          <span>Tipo</span>
          <select formControlName="kind" data-testid="fund-kind">
            @for (k of kinds; track k) { <option [value]="k">{{ kindLabels[k] }}</option> }
          </select>
        </label>
        <label class="field">
          <span>Alcance</span>
          <select formControlName="scope" data-testid="fund-scope">
            @for (s of scopes(); track s) { <option [value]="s">{{ scopeLabels[s] }}</option> }
          </select>
        </label>
        @if (form.controls.scope.value === 'INDIVIDUAL' && store.isAdmin()) {
          <label class="field">
            <span>Titular</span>
            <select formControlName="owner" data-testid="fund-owner">
              <option value="">Selecciona</option>
              @for (m of store.activeMembers(); track m.participantId) { <option [value]="m.participantId">{{ m.displayName || m.email }}</option> }
            </select>
          </label>
        }
        <label class="field">
          <span>Cuenta financiera donde se guarda (opcional)</span>
          <select formControlName="held" data-testid="fund-held">
            <option value="">Ninguna: reserva virtual</option>
            @for (a of store.holdableAccounts(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }
          </select>
        </label>
        @if (!store.isAdmin()) { <p class="hint wide" data-testid="member-held-note">Como miembro solo puedes elegir cuentas financieras de las que eres titular.</p> }
        @if (!form.controls.held.value) { <p class="hint wide" data-testid="virtual-note">{{ virtualNotice }}</p> }
      }
      <ef-fund-target-fields [group]="form.controls.target" [kind]="currentKind()" />
      @if (fund()) {
        <label class="field wide">
          <span>Tarjeta de crédito cuyo pago reserva este fondo (opcional)</span>
          <select formControlName="card" data-testid="fund-card">
            <option value="">Ninguna</option>
            @for (a of store.cardAccounts(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }
          </select>
        </label>
        <p class="hint wide" data-testid="fund-card-note">Es informativo: el fondo sugiere cuánto reservar para el pago de la tarjeta. Pagar la tarjeta se registra en Cuentas financieras y se descarga con un retiro del fondo; no se usa «Utilizar» con gastos de crédito.</p>
      }
      <label class="field wide"><span>Notas (opcional)</span><input type="text" maxlength="1000" formControlName="notes" data-testid="fund-notes"></label>
      @if (fund() && hasTarget()) {
        <label class="field wide"><input type="checkbox" formControlName="clearTarget" data-testid="fund-clear-target"> Quitar el objetivo (el fondo queda sin meta; el cambio queda en el historial)</label>
      }
      @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="fund-form-error">{{ text }}</p> }
      <div class="actions wide">
        <button class="button btn-success" type="submit" data-testid="fund-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : fund() ? 'Guardar cambios' : 'Crear fondo' }}</button>
        <button class="button secondary" type="button" data-testid="fund-cancel" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `
})
export class FundFormComponent implements OnInit {
  readonly fund = input<FundView | null>(null);
  readonly saved = output<FundView>();
  /** Conflicto de versión: el padre debe recargar el fondo. */
  readonly conflict = output<void>();
  readonly cancelled = output<void>();

  protected readonly store = inject(FundsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  protected readonly kinds: FundKind[] = ['FUTURE_EXPENSE', 'RECURRING', 'CONTINGENCY'];
  protected readonly kindLabels = KIND_LABELS;
  protected readonly scopeLabels = SCOPE_LABELS;
  protected readonly virtualNotice = VIRTUAL_NOTICE;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    kind: new FormControl<FundKind>('FUTURE_EXPENSE', { nonNullable: true }),
    scope: new FormControl<FundScope>('INDIVIDUAL', { nonNullable: true }),
    owner: new FormControl('', { nonNullable: true }),
    held: new FormControl('', { nonNullable: true }),
    card: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
    clearTarget: new FormControl(false, { nonNullable: true }),
    target: newTargetGroup()
  });
  private readonly kindSignal = signal<string>('FUTURE_EXPENSE');
  protected readonly currentKind = computed(() => this.fund()?.kind ?? this.kindSignal());
  /** Alcances que el usuario puede crear: MEMBER solo INDIVIDUAL (propio); ADMIN ambos. */
  protected readonly scopes = computed<FundScope[]>(() => (this.store.canCreateFamily() ? ['FAMILY', 'INDIVIDUAL'] : ['INDIVIDUAL']));
  protected readonly hasTarget = computed(() => this.fund()?.target?.amount != null || this.fund()?.target?.date != null);

  get idempotencyKey(): string {
    return this.key.current;
  }

  ngOnInit(): void {
    const fund = this.fund();
    if (fund) {
      const t = fund.target;
      this.form.patchValue({
        name: fund.name,
        notes: fund.notes ?? '',
        card: fund.cardFinancialAccountId != null ? String(fund.cardFinancialAccountId) : '',
        target: {
          targetAmount: fund.kind === 'RECURRING' ? null : t?.amount ?? null,
          expectedAmount: t?.expectedAmount ?? null,
          recurrenceMonths: t?.recurrenceMonths ?? null,
          precision: t?.datePrecision ?? 'NONE'
        }
      });
      // la precisión se fija antes de la fecha (cambiarla vacía la fecha)
      this.form.controls.target.controls.date.setValue(t?.datePrecision === 'MONTH' ? (t.date ?? '').slice(0, 7) : t?.date ?? '');
    } else if (!this.store.isAdmin()) {
      this.form.patchValue({ scope: 'INDIVIDUAL' });
    } else {
      this.form.patchValue({ scope: 'FAMILY' });
    }
    this.form.controls.kind.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((kind) => this.kindSignal.set(kind));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    const raw = this.form.getRawValue();
    const fund = this.fund();
    const kind = fund?.kind ?? raw.kind;

    if (!raw.name.trim()) {
      this.error.set('El nombre es obligatorio.');
      return;
    }
    const clear = fund != null && raw.clearTarget;
    const t = fund?.target;
    const sameDate = fund != null && (raw.target.precision === (t?.datePrecision ?? 'NONE')) && (raw.target.precision === 'NONE' || (raw.target.date !== '' && (t?.date ?? '').startsWith(raw.target.date)));
    const built = clear ? null : buildTargetPayload(raw.target, kind, undefined, !sameDate);
    if (built && !built.payload) {
      this.error.set(built.errors.join(' '));
      return;
    }
    const target = built?.payload;
    const accountId = this.accountStore.selectedAccountId() ?? 0;

    if (!fund) {
      const ownerId = raw.scope === 'INDIVIDUAL' ? (this.store.isAdmin() ? Number(raw.owner) || null : this.store.participantId()) : null;
      if (raw.scope === 'FAMILY' && !this.store.canCreateFamily()) {
        this.error.set('Solo el administrador puede crear fondos familiares.');
        return;
      }
      if (raw.scope === 'INDIVIDUAL' && ownerId == null) {
        this.error.set('Elige el titular del fondo individual.');
        return;
      }
      this.run(
        this.store.create(accountId, {
          name: raw.name.trim(),
          kind,
          scope: raw.scope,
          ownerParticipantId: ownerId,
          heldFinancialAccountId: raw.held ? Number(raw.held) : null,
          targetAmount: target?.targetAmount ?? null,
          targetDate: target?.targetDate ?? null,
          targetDatePrecision: target?.targetDatePrecision ?? null,
          expectedAmount: target?.expectedAmount ?? null,
          recurrenceMonths: target?.recurrenceMonths ?? null,
          notes: raw.notes.trim() || null,
          idempotencyKey: this.key.current
        })
      );
      return;
    }
    this.run(
      this.store.update(accountId, fund.id, {
        version: fund.version,
        name: raw.name.trim(),
        notes: raw.notes.trim() || null,
        ...cardChange(fund, raw.card),
        ...(clear
          ? { clearTarget: true }
          : changedTarget(fund, target ?? null))
      })
    );
  }

  private run(request$: ReturnType<FundsStore['create']>): void {
    this.saving.set(true);
    request$.pipe(take(1)).subscribe({
      next: (fund) => {
        this.saving.set(false);
        this.key.renew();
        this.saved.emit(fund);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(fundErrorMessage(error));
        if (isFundVersionConflict(error)) {
          this.conflict.emit();
        }
      }
    });
  }
}

/** EF-11: solo se envía el vínculo con la tarjeta si cambió (`clearCardFinancialAccount` para quitarlo). */
export function cardChange(fund: FundView, selected: string): { cardFinancialAccountId?: number; clearCardFinancialAccount?: boolean } {
  const current = fund.cardFinancialAccountId != null ? String(fund.cardFinancialAccountId) : '';

  if (selected === current) {
    return {};
  }

  return selected === '' ? { clearCardFinancialAccount: true } : { cardFinancialAccountId: Number(selected) };
}

/** PATCH: los campos null no se tocan, así que solo se envía lo que cambió respecto al objetivo vigente. */
function changedTarget(fund: FundView, p: TargetPayload | null): Record<string, number | string | null> {
  if (!p) {
    return {};
  }
  const t = fund.target;
  const dateChanged = p.targetDate !== (t?.date ?? null) || p.targetDatePrecision !== (t?.datePrecision ?? 'NONE');

  return {
    targetAmount: fund.kind !== 'RECURRING' && p.targetAmount != null && p.targetAmount !== t?.amount ? p.targetAmount : null,
    targetDate: dateChanged ? p.targetDate : null,
    targetDatePrecision: dateChanged ? p.targetDatePrecision : null,
    expectedAmount: p.expectedAmount != null && p.expectedAmount !== t?.expectedAmount ? p.expectedAmount : null,
    recurrenceMonths: p.recurrenceMonths != null && p.recurrenceMonths !== t?.recurrenceMonths ? p.recurrenceMonths : null
  };
}

import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage } from '../../core/cards/cards-errors';
import { CutRule, DueRule, TermsListView, TermsView } from '../../core/cards/cards.models';
import { IdempotencyKeyHolder, amountText, termsHints, termsRuleText, todayBogota } from '../../core/cards/cards.utils';
import { CUT_RULE_LABELS, DUE_RULE_LABELS } from '../../shared/labels/domains/cards.labels';
import { BasisBadgeComponent } from './card-shared.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';

/** EF-11: condiciones declaradas con vigencia (cupo, regla de corte y pago, tasas informativas). Una versión nueva cierra la anterior; nunca se calcula interés. */
@Component({
  selector: 'ef-card-terms',
  standalone: true,
  imports: [ReactiveFormsModule, BasisBadgeComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="terms-title" data-testid="card-terms">
      <h2 id="terms-title">Condiciones declaradas <ef-basis basis="DECLARED" /></h2>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="terms-error">{{ text }}</p>
      } @else if (loaded()) {
        @if (current(); as t) {
          <p data-testid="terms-current">
            Vigentes desde <strong>{{ t.effectiveFrom }}</strong>: cupo <strong>{{ t.creditLimit != null ? money(t.creditLimit) : 'No declarado' }}</strong>; {{ rule(t) }}.
            @if (t.eaRate != null || t.monthlyRate != null || t.defaultRate != null) {
              <span class="hint" data-testid="terms-rates"> Tasas informativas declaradas (no se usan para calcular intereses):
                @if (t.eaRate != null) { E.A. {{ t.eaRate }}% } @if (t.monthlyRate != null) { · mensual {{ t.monthlyRate }}% } @if (t.defaultRate != null) { · de mora {{ t.defaultRate }}% }</span>
            }
          </p>
        } @else {
          <p class="notice" data-testid="terms-missing">No hay condiciones declaradas: no se pueden estimar cortes, pagos ni cupo (las fechas serán «No estimable»).</p>
        }
        @if (history().length > 1) {
          <details data-testid="terms-history">
            <summary>Historial de condiciones ({{ history().length }})</summary>
            <ul>
              @for (v of history(); track v.id) {
                <li>{{ v.effectiveFrom }} → {{ v.effectiveTo ?? 'vigente' }} · cupo {{ v.creditLimit != null ? money(v.creditLimit) : 'No declarado' }} · {{ rule(v) }}</li>
              }
            </ul>
          </details>
        }
      } @else {
        <p class="meta" role="status">Cargando condiciones…</p>
      }

      @if (canWrite()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="ef-form" data-testid="terms-form" aria-label="Declarar condiciones de la tarjeta">
          <label class="field"><span>Vigente desde</span><input type="date" formControlName="effectiveFrom" [max]="today" data-testid="terms-from"></label>
          <label class="field"><span>Cupo (COP, opcional)</span><input type="number" step="0.01" min="0" formControlName="creditLimit" data-testid="terms-limit"></label>
          <label class="field"><span>Regla de corte</span>
            <select formControlName="cutRule" data-testid="terms-cut-rule">
              @for (r of cutRules; track r) { <option [value]="r">{{ cutLabels[r] }}</option> }
            </select>
          </label>
          @if (form.controls.cutRule.value === 'FIXED_DAY') {
            <label class="field"><span>Día de corte (1 a 31)</span><input type="number" min="1" max="31" formControlName="cutDay" data-testid="terms-cut-day"></label>
          }
          <label class="field"><span>Regla de pago</span>
            <select formControlName="dueRule" data-testid="terms-due-rule">
              @for (r of dueRules; track r) { <option [value]="r">{{ dueLabels[r] }}</option> }
            </select>
          </label>
          @if (form.controls.dueRule.value === 'DAYS_AFTER_CUT') {
            <label class="field"><span>Días después del corte</span><input type="number" min="1" max="60" formControlName="dueDays" data-testid="terms-due-days"></label>
          }
          @if (form.controls.dueRule.value === 'FIXED_DAY') {
            <label class="field"><span>Día de pago (1 a 31)</span><input type="number" min="1" max="31" formControlName="dueDay" data-testid="terms-due-day"></label>
          }
          <label class="field"><span>Tasa E.A. % (informativa)</span><input type="number" step="0.01" min="0" formControlName="eaRate" data-testid="terms-ea"></label>
          <label class="field"><span>Tasa mensual % (informativa)</span><input type="number" step="0.01" min="0" formControlName="monthlyRate" data-testid="terms-monthly"></label>
          <label class="field"><span>Tasa de mora % (informativa)</span><input type="number" step="0.01" min="0" formControlName="defaultRate" data-testid="terms-default"></label>
          <label class="field wide"><span>Nota (opcional)</span><input type="text" maxlength="500" formControlName="note" data-testid="terms-note"></label>
          @for (hint of hints(); track hint) { <p class="info wide" role="note" data-testid="terms-hint">{{ hint }}</p> }
          <p class="hint wide">Una versión nueva cierra la anterior en su fecha de vigencia. Las tasas son solo informativas: no se calculan intereses ni mora.</p>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="terms-form-error">{{ text }}</p> }
          @if (message(); as text) { <p class="success wide" role="status" data-testid="terms-success">{{ text }}</p> }
          <div class="ef-form-actions"><button class="button btn-success" type="submit" data-testid="terms-save" [disabled]="form.invalid || saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Declarar condiciones' }}</button></div>
        </form>
      } @else {
        <p class="hint" data-testid="terms-readonly">Solo el administrador o el titular de la tarjeta pueden declarar condiciones.</p>
      }
    </section>
  `
})
export class CardTermsComponent {
  private readonly api = inject(CardsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly canWrite = input(false);
  readonly changed = output<void>();

  readonly today = todayBogota();
  readonly cutRules: CutRule[] = ['FIXED_DAY', 'PER_STATEMENT'];
  readonly dueRules: DueRule[] = ['DAYS_AFTER_CUT', 'FIXED_DAY', 'PER_STATEMENT'];
  protected readonly cutLabels = CUT_RULE_LABELS;
  protected readonly dueLabels = DUE_RULE_LABELS;
  protected readonly money = amountText;
  protected readonly rule = termsRuleText;

  readonly data = signal<TermsListView | null>(null);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly current = computed<TermsView | null>(() => this.data()?.current ?? null);
  readonly history = computed<TermsView[]>(() => this.data()?.versions ?? []);

  readonly form = new FormGroup({
    effectiveFrom: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    creditLimit: new FormControl<number | null>(null, [Validators.min(0)]),
    cutRule: new FormControl<CutRule>('FIXED_DAY', { nonNullable: true }),
    cutDay: new FormControl<number | null>(null, [Validators.min(1), Validators.max(31)]),
    dueRule: new FormControl<DueRule>('DAYS_AFTER_CUT', { nonNullable: true }),
    dueDays: new FormControl<number | null>(null, [Validators.min(1), Validators.max(60)]),
    dueDay: new FormControl<number | null>(null, [Validators.min(1), Validators.max(31)]),
    eaRate: new FormControl<number | null>(null, [Validators.min(0)]),
    monthlyRate: new FormControl<number | null>(null, [Validators.min(0)]),
    defaultRate: new FormControl<number | null>(null, [Validators.min(0)]),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] })
  });
  private readonly formValue = signal(this.form.getRawValue());
  readonly hints = computed(() => {
    const v = this.formValue();

    return termsHints({ cutRule: v.cutRule, cutDay: v.cutDay, dueRule: v.dueRule, dueDay: v.dueDay }, this.current()?.cutDay);
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formValue.set(this.form.getRawValue());
      if (!this.saving()) {
        this.key.renew();
      }
    });
    effect(() => {
      const account = this.accountId();
      const card = this.financialAccountId();
      untracked(() => this.load(account, card));
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  load(accountId: number, faId: number): void {
    this.api.termsHistory(accountId, faId).pipe(take(1)).subscribe({
      next: (view) => {
        this.data.set(view);
        this.loaded.set(true);
        this.loadError.set(null);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.loadError.set(cardErrorMessage(error));
      }
    });
  }

  /** Errores de forma antes de llamar al servidor (el backend decide el resto). */
  validationError(): string | null {
    const v = this.form.getRawValue();

    if (v.cutRule === 'FIXED_DAY' && !v.cutDay) {
      return 'Indica el día de corte (1 a 31).';
    }
    if (v.dueRule === 'DAYS_AFTER_CUT' && !v.dueDays) {
      return 'Indica cuántos días después del corte vence el pago.';
    }
    if (v.dueRule === 'FIXED_DAY' && !v.dueDay) {
      return 'Indica el día de pago (1 a 31).';
    }
    if (v.effectiveFrom > this.today) {
      return 'La vigencia no puede ser futura.';
    }

    return null;
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }
    this.error.set(null);
    this.message.set(null);
    const problem = this.validationError();
    if (problem) {
      this.error.set(problem);
      return;
    }
    const v = this.form.getRawValue();

    this.saving.set(true);
    this.api
      .createTerms(this.accountId(), this.financialAccountId(), {
        effectiveFrom: v.effectiveFrom,
        creditLimit: v.creditLimit,
        cutRule: v.cutRule,
        cutDay: v.cutRule === 'FIXED_DAY' ? v.cutDay : null,
        dueRule: v.dueRule,
        dueDays: v.dueRule === 'DAYS_AFTER_CUT' ? v.dueDays : null,
        dueDay: v.dueRule === 'FIXED_DAY' ? v.dueDay : null,
        eaRate: v.eaRate,
        monthlyRate: v.monthlyRate,
        defaultRate: v.defaultRate,
        note: v.note.trim() || null,
        idempotencyKey: this.key.current
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.message.set(result.replayed ? 'Estas condiciones ya estaban declaradas (reintento seguro): no se duplicaron.' : 'Condiciones declaradas. La versión anterior quedó cerrada en su vigencia.');
          this.key.renew();
          this.load(this.accountId(), this.financialAccountId());
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(cardErrorMessage(error));
        }
      });
  }
}

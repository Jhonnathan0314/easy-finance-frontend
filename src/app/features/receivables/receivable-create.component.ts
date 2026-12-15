import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { merge, take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { CreateReceivableRequest, PriorRecoveryEvidence, RecDatePrecision, RecMovementType } from '../../shared/models';
import { MovementFieldsComponent, Option, buildMovementBody, buildMovementGroup, movementFormErrors } from './movement-fields.component';
import { loadFormOptions } from './receivable-catalogs';
import { receivableErrorMessage } from './receivable-errors';
import { IdempotencyKeyHolder, NOT_LIQUIDITY_NOTICE, dateForPrecision, isFutureDate, isValidCopAmount, toAmount, todayBogota } from './receivable.utils';
import { TermsFieldsComponent, buildTermsBody, buildTermsGroup, termsErrors } from './terms-fields.component';

/** Alta de una cuenta por cobrar: tercero, origen (saldo existente o nuevo préstamo), datos históricos y condiciones opcionales. */
@Component({
  selector: 'ef-receivable-create',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MovementFieldsComponent, TermsFieldsComponent],
  styles: `
    .rc { display: grid; gap: 1rem; }
    .rc-section { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.85rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg-panel); }
    .rc-section > * { min-width: 0; }
    .wide { grid-column: 1 / -1; }
    .meta, .hint { color: var(--color-text-secondary); font-size: 0.85rem; margin: 0; }
    .form-error { color: var(--color-error-text); margin: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    legend { font-weight: 700; padding: 0 0.35rem; }
    fieldset.rc-section { margin: 0; }
    .check { display: flex; gap: 0.5rem; align-items: center; }
  `,
  template: `
    <section class="page-shell" aria-labelledby="rc-title">
      <header>
        <p class="meta"><a routerLink="..">Volver a Cuentas por cobrar</a></p>
        <h1 id="rc-title" class="page-title">Nueva cuenta por cobrar</h1>
        <p class="page-subtitle">{{ notLiquidity }}</p>
      </header>

      @if (!canWrite()) {
        <div class="panel ef-alert warning" role="status">La cuenta no está activa: no se pueden crear cuentas por cobrar.</div>
      } @else {
        <form class="rc" [formGroup]="form" [attr.aria-busy]="submitting()" novalidate (ngSubmit)="save()">
          <fieldset class="rc-section">
            <legend>Tercero y datos generales</legend>
            <label class="field">
              <span>Tercero</span>
              <select id="rc-counterparty" formControlName="counterpartyId">
                <option value="">Selecciona…</option>
                @for (item of activeCounterparties(); track item.id) {
                  <option [value]="item.id">{{ item.name }}</option>
                }
              </select>
              @if (!activeCounterparties().length) {
                <small class="hint">No hay terceros activos. <a routerLink="../counterparties">Crear un tercero</a></small>
              }
            </label>
            <label class="field">
              <span>Participante dueño</span>
              <select id="rc-owner" formControlName="ownerParticipantId">
                <option value="">Selecciona…</option>
                @for (participant of participants(); track participant.id) {
                  <option [value]="participant.id">{{ participant.label }}</option>
                }
              </select>
            </label>
            <label class="field">
              <span>Nombre</span>
              <input id="rc-name" type="text" maxlength="150" formControlName="name">
            </label>
            <label class="field">
              <span>Descripción (opcional)</span>
              <input type="text" maxlength="500" formControlName="description">
            </label>
            <label class="field wide">
              <span>Notas (opcional)</span>
              <textarea rows="2" maxlength="1000" formControlName="notes"></textarea>
            </label>
          </fieldset>

          <fieldset class="rc-section">
            <legend>Origen</legend>
            <label class="field wide">
              <span>¿Cómo empieza esta cuenta por cobrar?</span>
              <select id="rc-origin" formControlName="originType">
                <option value="OPENING_BALANCE">Ya existía (saldo pendiente)</option>
                <option value="DISBURSEMENT">Nuevo préstamo</option>
              </select>
              <small class="hint">{{ originType() === 'OPENING_BALANCE' ? 'Registra el capital que aún te deben. No tiene efecto de caja.' : 'Registra el dinero que entregas ahora, con su efecto de caja.' }}</small>
            </label>
            @if (originType() === 'OPENING_BALANCE') {
              <ef-movement-fields class="wide" [group]="openingGroup" type="OPENING_BALANCE" prefix="rco" />
            } @else {
              <ef-movement-fields class="wide" [group]="disbursementGroup" type="DISBURSEMENT" [paymentMethods]="paymentMethods()" [participants]="participants()" prefix="rcd" />
            }
          </fieldset>

          <fieldset class="rc-section">
            <legend>Datos históricos (opcionales)</legend>
            <label class="field">
              <span>Capital original reportado (COP)</span>
              <input id="rc-reported" type="text" inputmode="decimal" formControlName="reportedOriginalPrincipal">
              <small class="hint">Informativo. No altera ningún saldo.</small>
            </label>
            @if (hasReported()) {
              <label class="field">
                <span>Evidencia de recuperación previa</span>
                <select formControlName="priorRecoveryEvidence">
                  <option value="NONE">Sin evidencia</option>
                  <option value="INFERRED">Inferida</option>
                  <option value="DOCUMENTED">Documentada</option>
                </select>
              </label>
            }
            <label class="field">
              <span>Precisión de la fecha de origen</span>
              <select formControlName="originatedPrecision">
                <option value="EXACT">Fecha exacta</option>
                <option value="MONTH">Solo mes</option>
                <option value="YEAR">Solo año</option>
                <option value="UNKNOWN">Sin fecha</option>
              </select>
            </label>
            @switch (originatedPrecision()) {
              @case ('EXACT') {
                <label class="field"><span>Fecha de origen</span><input type="date" formControlName="originatedDate" [attr.max]="maxDate"></label>
              }
              @case ('MONTH') {
                <label class="field"><span>Mes de origen</span><input type="month" formControlName="originatedDate" [attr.max]="maxDate.slice(0, 7)"></label>
              }
              @case ('YEAR') {
                <label class="field"><span>Año de origen</span><input type="number" min="1900" [attr.max]="maxDate.slice(0, 4)" formControlName="originatedDate"></label>
              }
            }
          </fieldset>

          <fieldset class="rc-section">
            <legend>Condiciones originales (opcionales)</legend>
            <label class="check wide"><input type="checkbox" formControlName="withTerms"> Registrar las condiciones originales pactadas</label>
            @if (withTerms()) {
              <ef-terms-fields class="wide" [group]="termsGroup" prefix="rct" />
            }
          </fieldset>

          @if (showErrors() && errors().length) {
            <ul class="form-error" role="alert">
              @for (message of errors(); track message) {
                <li>{{ message }}</li>
              }
            </ul>
          }
          @if (formError(); as text) {
            <p class="form-error" role="alert">{{ text }}</p>
          }
          <div class="actions">
            <button class="button btn-success rc-save" type="submit" [disabled]="submitting()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Creando…' : 'Crear cuenta por cobrar' }}</button>
            <a class="button secondary" routerLink="..">Cancelar</a>
          </div>
        </form>
      }
    </section>
  `
})
export class ReceivableCreateComponent implements OnInit {
  private readonly store = inject(ReceivablesStore);
  private readonly accountStore = inject(AccountStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly notLiquidity = NOT_LIQUIDITY_NOTICE;
  protected readonly maxDate = todayBogota();
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canWrite = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly activeCounterparties = computed(() => this.store.counterparties().filter((item) => item.status === 'ACTIVE'));
  readonly participants = signal<Option[]>([]);
  readonly paymentMethods = signal<Option[]>([]);

  readonly openingGroup = buildMovementGroup('OPENING_BALANCE');
  readonly disbursementGroup = buildMovementGroup('DISBURSEMENT');
  readonly termsGroup = buildTermsGroup();
  readonly form = new FormGroup({
    counterpartyId: new FormControl<string>('', { nonNullable: true }),
    ownerParticipantId: new FormControl<string>('', { nonNullable: true }),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    description: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    originType: new FormControl<RecMovementType>('OPENING_BALANCE', { nonNullable: true }),
    reportedOriginalPrincipal: new FormControl<string>('', { nonNullable: true }),
    priorRecoveryEvidence: new FormControl<PriorRecoveryEvidence>('NONE', { nonNullable: true }),
    originatedPrecision: new FormControl<RecDatePrecision>('UNKNOWN', { nonNullable: true }),
    originatedDate: new FormControl<string>('', { nonNullable: true }),
    withTerms: new FormControl<boolean>(false, { nonNullable: true })
  });

  private readonly formValue = signal(this.form.getRawValue());
  readonly originType = computed(() => this.formValue().originType);
  readonly withTerms = computed(() => this.formValue().withTerms);
  readonly originatedPrecision = computed(() => this.formValue().originatedPrecision);
  readonly hasReported = computed(() => this.formValue().reportedOriginalPrincipal.trim() !== '');
  readonly showErrors = signal(false);
  readonly errors = signal<string[]>([]);
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);
  private readonly key = new IdempotencyKeyHolder();

  get currentIdempotencyKey(): string {
    return this.key.current;
  }

  constructor() {
    effect(() => {
      const accountId = this.accountId();
      if (!accountId) {
        return;
      }
      untracked(() => {
        this.store.loadCounterparties(accountId, 'ACTIVE').pipe(take(1)).subscribe({ error: () => undefined });
        loadFormOptions(this.accountsApi, this.catalogsApi, accountId)
          .pipe(take(1))
          .subscribe((options) => {
            this.participants.set(options.participants);
            this.paymentMethods.set(options.paymentMethods);
          });
      });
    });
  }

  ngOnInit(): void {
    merge(this.form.valueChanges, this.openingGroup.valueChanges, this.disbursementGroup.valueChanges, this.termsGroup.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.formValue.set(this.form.getRawValue());
        // Editar el formulario es un envío distinto: clave nueva (no mientras hay un envío en curso).
        if (!this.submitting()) {
          this.key.renew();
        }
        if (this.showErrors()) {
          this.errors.set(this.collectErrors());
        }
      });
  }

  private collectErrors(): string[] {
    const raw = this.form.getRawValue();
    const errors: string[] = [];
    if (!raw.counterpartyId) {
      errors.push('Elige el tercero.');
    }
    if (!raw.ownerParticipantId) {
      errors.push('Elige el participante dueño.');
    }
    if (!raw.name.trim()) {
      errors.push('Escribe el nombre de la cuenta por cobrar.');
    }
    const group = raw.originType === 'OPENING_BALANCE' ? this.openingGroup : this.disbursementGroup;
    errors.push(...movementFormErrors(group, raw.originType));
    if (raw.reportedOriginalPrincipal.trim() && !isValidCopAmount(raw.reportedOriginalPrincipal)) {
      errors.push('El capital original reportado debe ser mayor que cero, con un máximo de 2 decimales.');
    }
    if (raw.originatedPrecision !== 'UNKNOWN') {
      if (!raw.originatedDate) {
        errors.push('Indica la fecha de origen o elige «Sin fecha».');
      } else if (isFutureDate(raw.originatedDate)) {
        errors.push('La fecha de origen no puede ser futura.');
      }
    }
    if (raw.withTerms) {
      errors.push(...termsErrors(this.termsGroup));
    }
    return errors;
  }

  save(): void {
    if (this.submitting()) {
      return;
    }
    this.showErrors.set(true);
    const errors = this.collectErrors();
    this.errors.set(errors);
    if (errors.length) {
      return;
    }
    const raw = this.form.getRawValue();
    const group = raw.originType === 'OPENING_BALANCE' ? this.openingGroup : this.disbursementGroup;
    const reported = raw.reportedOriginalPrincipal.trim() ? toAmount(raw.reportedOriginalPrincipal) : null;
    const request: CreateReceivableRequest = {
      idempotencyKey: this.key.current,
      counterpartyId: Number(raw.counterpartyId),
      ownerParticipantId: Number(raw.ownerParticipantId),
      name: raw.name.trim(),
      description: raw.description.trim() || null,
      notes: raw.notes.trim() || null,
      reportedOriginalPrincipal: reported,
      priorRecoveryEvidence: reported === null ? null : raw.priorRecoveryEvidence,
      originatedDate: dateForPrecision(raw.originatedDate, raw.originatedPrecision),
      originatedPrecision: raw.originatedPrecision,
      origin: buildMovementBody(group, raw.originType),
      initialTerms: raw.withTerms ? buildTermsBody(this.termsGroup, 'ORIGINAL') : null
    };
    this.formError.set(null);
    this.submitting.set(true);
    this.store
      .createReceivable(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.submitting.set(false);
          this.key.renew();
          void this.router.navigate(['/app/accounts', this.accountId(), 'receivables', result.receivable.id]);
        },
        error: (error: unknown) => {
          // La clave NO se regenera: reintentar el mismo envío no duplica la cuenta por cobrar.
          this.submitting.set(false);
          this.formError.set(receivableErrorMessage(error, 'No se pudo crear la cuenta por cobrar.'));
        }
      });
  }
}

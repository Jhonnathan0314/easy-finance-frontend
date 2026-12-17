import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, take } from 'rxjs';

import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { liquidityErrorMessage } from '../../core/liquidity/liquidity-errors';
import { FinancialAccountKind, FinancialAccountView, LinkView, PaymentMethodLinkView } from '../../core/liquidity/liquidity.models';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { compatibleKinds, kindLabel, ownerLabel } from '../../core/liquidity/liquidity.utils';
import { AccountStore } from '../../core/state/account.store';
import { enumLabel } from '../../shared/ui/enum-labels';
import { LIQUIDITY_STYLES } from './liquidity-styles';

const KINDS: FinancialAccountKind[] = ['CASH', 'BANK_ACCOUNT', 'DIGITAL_WALLET', 'CREDIT_CARD'];

/** Vigente = sin fecha de fin y con cuenta; si hay varios, el de vigencia más reciente. */
export function currentLink(history: LinkView[] | undefined): LinkView | null {
  const open = (history ?? []).filter((link) => link.effectiveTo == null && link.financialAccountId != null);

  return open.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null;
}

/** EF-08: gestión de cuentas financieras y vínculos medio de pago -> cuenta (solo ADMIN escribe; MEMBER solo lee). */
@Component({
  selector: 'ef-financial-accounts',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="fa-title" data-testid="financial-accounts-page">
      <header>
        <h1 id="fa-title" class="page-title">Listado de cuentas financieras</h1>
        <p class="page-subtitle">Contenedores de dinero (efectivo, bancos, billeteras) y tarjetas de crédito como deuda. Cada una tiene un titular o es del hogar.</p>
      </header>
      <nav class="actions" aria-label="Secciones de cuentas financieras">
        <a class="button secondary" routerLink="..">Volver a Cuentas financieras</a>
        <a class="button secondary" routerLink="../transfers">Transferencias</a>
      </nav>

      @if (!store.canWrite()) {
        <p class="info" role="status" data-testid="read-only-notice">
          {{ store.isAdmin() ? 'La cuenta no está activa: solo puedes consultar la información.' : 'Solo el administrador de la cuenta puede crear o modificar cuentas financieras, vínculos y saldos de apertura. Tú puedes consultarlos.' }}
        </p>
      }
      @if (message(); as text) { <p class="success" role="status" data-testid="fa-success">{{ text }}</p> }
      @if (listError() ?? actionError(); as text) { <p class="error" role="alert" data-testid="fa-error">{{ text }}</p> }

      @if (store.canWrite()) {
        <div class="actions">
          <button type="button" class="button btn-success" data-testid="new-account" (click)="startCreate()">Nueva cuenta financiera</button>
        </div>
      }

      @if (formMode(); as mode) {
        <form class="panel ef-form" [formGroup]="form" (ngSubmit)="save()" data-testid="account-form" aria-label="Formulario de cuenta financiera">
          <h2>{{ mode === 'create' ? 'Nueva cuenta financiera' : 'Editar cuenta financiera' }}</h2>
          <label class="field">
            <span>Nombre</span>
            <input type="text" formControlName="name" maxlength="120" data-testid="account-name">
          </label>
          <label class="field">
            <span>Tipo</span>
            <select formControlName="kind" data-testid="account-kind">
              @for (kind of kinds; track kind) { <option [value]="kind">{{ kindName(kind) }}</option> }
            </select>
            @if (mode === 'edit') { <small class="hint">El tipo no se puede cambiar una vez creada.</small> }
          </label>
          <label class="field">
            <span>Titular</span>
            <select formControlName="owner" data-testid="account-owner">
              <option value="">Hogar (compartida)</option>
              @for (member of store.activeMembers(); track member.participantId) {
                <option [value]="member.participantId">{{ member.displayName || member.email }}</option>
              }
            </select>
          </label>
          @if (formError(); as text) { <p class="form-error" role="alert" data-testid="account-form-error">{{ text }}</p> }
          <div class="ef-form-actions">
            <button class="button btn-success" type="submit" data-testid="account-save" [disabled]="form.invalid || store.isSaving()">Guardar</button>
            <button class="btn-danger" type="button" (click)="cancelForm()">Cancelar</button>
          </div>
        </form>
      }

      <section class="panel stack" aria-labelledby="fa-list-title">
        <h2 id="fa-list-title">Cuentas</h2>
        @if (store.isLoading()) {
          <p class="meta" role="status">Cargando cuentas…</p>
        } @else if (store.financialAccounts().length === 0 && !listError()) {
          <p class="meta" data-testid="fa-empty">Aún no hay cuentas financieras. {{ store.canWrite() ? 'Crea la primera con «Nueva cuenta financiera».' : 'El administrador debe crearlas.' }}</p>
        } @else {
          <div class="table-wrap">
            <table data-testid="fa-table">
              <thead><tr><th scope="col">Nombre</th><th scope="col">Tipo</th><th scope="col">Titular</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                @for (account of store.financialAccounts(); track account.id) {
                  <tr [attr.data-testid]="'fa-row-' + account.id">
                    <th scope="row"><a [routerLink]="[account.id]">{{ account.name }}</a></th>
                    <td>{{ kindName(account.kind) }}</td>
                    <td>{{ owner(account.ownerParticipantId) }}</td>
                    <td><span class="badge" [class.muted]="account.status !== 'ACTIVE'">{{ account.status === 'ACTIVE' ? 'Activa' : 'Inactiva' }}</span></td>
                    <td>
                      <div class="actions">
                        <a class="button secondary" [routerLink]="[account.id]" [attr.data-testid]="'fa-open-' + account.id">Saldo y movimientos</a>
                        @if (store.canWrite()) {
                          <button type="button" class="button secondary" [attr.data-testid]="'fa-edit-' + account.id" (click)="startEdit(account)">Editar</button>
                          <button type="button" class="button secondary" [attr.data-testid]="'fa-toggle-' + account.id" (click)="toggleStatus(account)">{{ account.status === 'ACTIVE' ? 'Inactivar' : 'Reactivar' }}</button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="hint">Para inactivar una cuenta su saldo debe ser cero y no debe tener medios de pago activos vinculados ni movimientos sin conciliar.</p>
        }
      </section>

      <section class="panel stack" aria-labelledby="fa-links-title" data-testid="links-section">
        <h2 id="fa-links-title">Medios de pago vinculados a una cuenta</h2>
        <p class="notice" role="note" data-testid="link-notice">
          El vínculo rige <strong>desde hoy</strong> y <strong>no reinterpreta movimientos anteriores</strong>: los gastos hechos con este medio antes del vínculo quedan «sin asignar» y no se imputan a ninguna cuenta.
          Re-vincular a otra cuenta o desvincular también rige desde hoy; el historial conserva los vínculos anteriores.
        </p>
        @if (store.paymentMethods().length === 0) {
          <p class="meta">No hay medios de pago activos. Créalos en el catálogo.</p>
        } @else {
          <div class="table-wrap">
            <table data-testid="links-table">
              <thead><tr><th scope="col">Medio de pago</th><th scope="col">Tipo</th><th scope="col">Cuenta vinculada</th>@if (store.canWrite()) { <th scope="col">Cambiar vínculo</th> }<th scope="col">Historial</th></tr></thead>
              <tbody>
                @for (method of store.paymentMethods(); track method.id) {
                  <tr [attr.data-testid]="'link-row-' + method.id">
                    <th scope="row">{{ method.name }}</th>
                    <td>{{ methodType(method.type) }}</td>
                    <td [attr.data-testid]="'link-current-' + method.id">
                      @if (linkedAccountName(method.id); as name) { {{ name }} } @else { <span class="badge warn">Sin vincular</span> }
                    </td>
                    @if (store.canWrite()) {
                      <td>
                        <div class="actions">
                          <label class="sr-only" [attr.for]="'link-select-' + method.id">Cuenta para {{ method.name }}</label>
                          <select [id]="'link-select-' + method.id" [attr.data-testid]="'link-select-' + method.id" (change)="selectLink(method.id, $any($event.target).value)">
                            <option value="">Sin cuenta (desvincular)</option>
                            @for (account of optionsFor(method.type); track account.id) {
                              <option [value]="account.id" [selected]="isSelected(method.id, account.id)">{{ account.name }}</option>
                            }
                          </select>
                          <button type="button" class="button btn-info" [attr.data-testid]="'link-save-' + method.id" [disabled]="store.isSaving()" (click)="saveLink(method.id)">Guardar vínculo</button>
                        </div>
                        @if (linkErrors()[method.id]; as text) { <p class="form-error" role="alert" [attr.data-testid]="'link-error-' + method.id">{{ text }}</p> }
                      </td>
                    }
                    <td><button type="button" class="button secondary" [attr.data-testid]="'link-history-' + method.id" (click)="toggleHistory(method.id)">{{ openHistory() === method.id ? 'Ocultar' : 'Ver historial' }}</button></td>
                  </tr>
                  @if (openHistory() === method.id) {
                    <tr [attr.data-testid]="'link-history-rows-' + method.id">
                      <td colspan="5">
                        @if ((histories()[method.id] ?? []).length === 0) {
                          <p class="meta">Sin vínculos registrados.</p>
                        } @else {
                          <ul>
                            @for (link of histories()[method.id]; track link.id) {
                              <li>{{ accountName(link.financialAccountId) }}: desde {{ link.effectiveFrom }}{{ link.effectiveTo ? ' hasta ' + link.effectiveTo : ' (vigente)' }}{{ link.backdated ? ' · con vigencia retroactiva auditada' : '' }}</li>
                            }
                          </ul>
                        }
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        }
        @if (linkMessage(); as text) { <p class="success" role="status" data-testid="link-success">{{ text }}</p> }
      </section>
    </section>
  `
})
export class FinancialAccountsComponent {
  protected readonly store = inject(LiquidityStore);
  private readonly api = inject(LiquidityApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly kinds = KINDS;
  readonly formMode = signal<'create' | 'edit' | null>(null);
  readonly editing = signal<FinancialAccountView | null>(null);
  readonly formError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly linkMessage = signal<string | null>(null);
  readonly histories = signal<Partial<Record<number, LinkView[]>>>({});
  readonly linkErrors = signal<Record<number, string>>({});
  readonly openHistory = signal<number | null>(null);
  private readonly selectedLinks = signal<Record<number, string>>({});

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)] }),
    kind: new FormControl<FinancialAccountKind>('BANK_ACCOUNT', { nonNullable: true }),
    owner: new FormControl('', { nonNullable: true })
  });

  readonly listError = computed(() => {
    const error = this.store.loadError();

    return error ? liquidityErrorMessage(error) : null;
  });

  protected readonly kindName = kindLabel;
  protected readonly methodType = (type: string) => enumLabel(type);

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => this.loadAll(id));
      }
    });
  }

  owner(id: number | null): string {
    return ownerLabel(id, this.store.participantNames());
  }

  accountName(id: number | null): string {
    return this.store.accountName(id);
  }

  linkedAccountName(methodId: number): string | null {
    const link = currentLink(this.histories()[methodId]);

    return link ? this.store.accountName(link.financialAccountId) : null;
  }

  /** Cuentas activas compatibles con el tipo del medio (el backend valida: PAYMENT_METHOD_KIND_MISMATCH). */
  optionsFor(methodType: string): FinancialAccountView[] {
    const kinds = compatibleKinds(methodType);

    return this.store.activeFinancialAccounts().filter((account) => !kinds || kinds.includes(account.kind));
  }

  isSelected(methodId: number, accountId: number): boolean {
    const chosen = this.selectedLinks()[methodId];

    return chosen !== undefined ? chosen === String(accountId) : currentLink(this.histories()[methodId])?.financialAccountId === accountId;
  }

  startCreate(): void {
    this.editing.set(null);
    this.formMode.set('create');
    this.formError.set(null);
    this.message.set(null);
    this.form.reset({ name: '', kind: 'BANK_ACCOUNT', owner: '' });
    this.form.controls.kind.enable();
    this.scrollToForm();
  }

  startEdit(account: FinancialAccountView): void {
    this.editing.set(account);
    this.formMode.set('edit');
    this.formError.set(null);
    this.message.set(null);
    this.form.reset({ name: account.name, kind: account.kind, owner: account.ownerParticipantId ? String(account.ownerParticipantId) : '' });
    this.form.controls.kind.disable();
    this.scrollToForm();
  }

  private scrollToForm(): void {
    setTimeout(() => document.querySelector<HTMLElement>('[data-testid="account-form"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  cancelForm(): void {
    this.formMode.set(null);
    this.editing.set(null);
  }

  save(): void {
    if (this.form.invalid || !this.store.canWrite()) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const owner = raw.owner ? Number(raw.owner) : null;
    const editing = this.editing();
    const request$ = editing
      ? this.store.updateFinancialAccount(this.accountId(), editing.id, {
          name: raw.name.trim(),
          ownerParticipantId: owner,
          clearOwner: owner === null && editing.ownerParticipantId !== null ? true : null
        })
      : this.store.createFinancialAccount(this.accountId(), { name: raw.name.trim(), kind: raw.kind, ownerParticipantId: owner });

    this.formError.set(null);
    request$.pipe(take(1)).subscribe({
      next: () => {
        this.message.set(editing ? 'Cuenta financiera actualizada.' : 'Cuenta financiera creada. Registra su saldo de apertura desde «Saldo y movimientos».');
        this.cancelForm();
      },
      error: (error: unknown) => this.formError.set(liquidityErrorMessage(error))
    });
  }

  toggleStatus(account: FinancialAccountView): void {
    const status = account.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.message.set(null);
    this.actionError.set(null);
    this.store.updateFinancialAccount(this.accountId(), account.id, { status }).pipe(take(1)).subscribe({
      next: () => this.message.set(status === 'INACTIVE' ? 'Cuenta financiera inactivada.' : 'Cuenta financiera reactivada.'),
      error: (error: unknown) => this.actionError.set(liquidityErrorMessage(error))
    });
  }

  selectLink(methodId: number, value: string): void {
    this.selectedLinks.update((current) => ({ ...current, [methodId]: value }));
  }

  /** Envía solo `financialAccountId` (null = desvincular): nunca `effectiveFrom`, así rige desde hoy y no reinterpreta el pasado. */
  saveLink(methodId: number): void {
    const chosen = this.selectedLinks()[methodId];
    const accountValue = chosen !== undefined ? chosen : String(currentLink(this.histories()[methodId])?.financialAccountId ?? '');
    const financialAccountId = accountValue ? Number(accountValue) : null;

    this.linkErrors.update((errors) => ({ ...errors, [methodId]: '' }));
    this.linkMessage.set(null);
    this.api.setPaymentMethodLink(this.accountId(), methodId, { financialAccountId }).pipe(take(1)).subscribe({
      next: (result) => {
        this.linkMessage.set(this.linkResultText(result));
        this.loadHistory(methodId);
      },
      error: (error: unknown) => this.linkErrors.update((errors) => ({ ...errors, [methodId]: liquidityErrorMessage(error) }))
    });
  }

  toggleHistory(methodId: number): void {
    this.openHistory.update((current) => (current === methodId ? null : methodId));
  }

  private linkResultText(result: PaymentMethodLinkView): string {
    switch (result.change) {
      case 'CREATED':
        return 'Vínculo creado desde hoy. Los movimientos anteriores siguen sin asignar.';
      case 'CHANGED':
        return 'Vínculo cambiado desde hoy. Los movimientos anteriores conservan el vínculo que regía entonces.';
      case 'REMOVED':
        return 'Medio de pago desvinculado desde hoy. Los movimientos desde hoy quedarán sin asignar.';
      default:
        return 'El vínculo ya era ese: no hubo cambios.';
    }
  }

  private loadHistory(methodId: number): void {
    this.api.getPaymentMethodLinkHistory(this.accountId(), methodId).pipe(take(1)).subscribe({
      next: (history) => {
        this.histories.update((current) => ({ ...current, [methodId]: history }));
        this.selectedLinks.update((current) => {
          const { [methodId]: _removed, ...rest } = current;
          return rest;
        });
      },
      error: () => undefined
    });
  }

  private loadAll(accountId: number): void {
    this.store.loadMembers(accountId).pipe(take(1)).subscribe();
    this.store.loadFinancialAccounts(accountId).pipe(take(1)).subscribe({ error: () => undefined });
    this.store.loadPaymentMethods(accountId).pipe(take(1)).subscribe({
      next: (methods) => {
        if (methods.length === 0) {
          return;
        }
        forkJoin(methods.map((method) => this.api.getPaymentMethodLinkHistory(accountId, method.id).pipe(catchError(() => of([] as LinkView[]))))).pipe(take(1)).subscribe((all) => {
          this.histories.set(Object.fromEntries(methods.map((method, index) => [method.id, all[index]])));
        });
      },
      error: () => undefined
    });
  }
}

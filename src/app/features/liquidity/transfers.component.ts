import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { liquidityErrorMessage, liquidityMessage } from '../../core/liquidity/liquidity-errors';
import { FinancialAccountView, PagedView, TransferKind, TransferView } from '../../core/liquidity/liquidity.models';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { IdempotencyKeyHolder, copText, deriveTransferKind, isLiquidKind, kindLabel, todayBogota } from '../../core/liquidity/liquidity.utils';
import { TRANSFER_KIND_LABELS } from '../../shared/labels/domains/liquidity.labels';
import { AccountStore } from '../../core/state/account.store';
import { ReasonBoxComponent } from '../receivables/reason-box.component';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

export type TransferMode = 'GENERIC' | 'CASH_WITHDRAWAL' | 'CARD_PAYMENT';

/** EF-08: transferencias entre cuentas financieras. No crean gastos ni ingresos; el tipo se deriva del destino. */
@Component({
  selector: 'ef-transfers',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, RouterLink, ReasonBoxComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="tr-title" data-testid="transfers-page">
      <header>
        <h1 id="tr-title" class="page-title">Transferencias</h1>
        <p class="page-subtitle">Mueve dinero entre tus cuentas sin registrarlo como gasto ni ingreso.</p>
      </header>
      <nav class="actions" aria-label="Secciones de cuentas financieras">
        <a class="button secondary" routerLink="..">Volver a Cuentas financieras</a>
        <a class="button secondary" routerLink="../accounts">Cuentas financieras</a>
      </nav>

      @if (!store.isAdmin()) {
        <p class="info" role="note" data-testid="member-transfer-notice">Como miembro solo puedes transferir entre cuentas financieras de las que eres titular.</p>
      }
      @if (!store.canCreateTransfers()) {
        <p class="info" role="status">La cuenta no está activa: solo puedes consultar las transferencias.</p>
      } @else {
        <section class="panel stack" aria-labelledby="tr-new-title">
          <h2 id="tr-new-title">Nueva transferencia</h2>
          <div class="actions" role="group" aria-label="Atajos">
            <button type="button" class="button secondary" data-testid="shortcut-withdrawal" [attr.aria-pressed]="mode() === 'CASH_WITHDRAWAL'" (click)="setMode('CASH_WITHDRAWAL')">Retiro a efectivo</button>
            <button type="button" class="button secondary" data-testid="shortcut-card" [attr.aria-pressed]="mode() === 'CARD_PAYMENT'" (click)="setMode('CARD_PAYMENT')">Pago de tarjeta</button>
            <button type="button" class="button secondary" data-testid="shortcut-generic" [attr.aria-pressed]="mode() === 'GENERIC'" (click)="setMode('GENERIC')">Entre cuentas</button>
          </div>
          <p class="hint" data-testid="mode-help">{{ modeHelp() }}</p>
          <form [formGroup]="form" (ngSubmit)="submit()" class="ef-form" data-testid="transfer-form" aria-label="Formulario de transferencia">
            <label class="field">
              <span>Cuenta origen</span>
              <select formControlName="from" data-testid="transfer-from">
                <option value="">Selecciona</option>
                @for (account of fromOptions(); track account.id) { <option [value]="account.id">{{ account.name }} ({{ kind(account.kind) }})</option> }
              </select>
            </label>
            <label class="field">
              <span>Cuenta destino</span>
              <select formControlName="to" data-testid="transfer-to">
                <option value="">Selecciona</option>
                @for (account of toOptions(); track account.id) { <option [value]="account.id">{{ account.name }} ({{ kind(account.kind) }})</option> }
              </select>
            </label>
            <label class="field"><span>Monto (COP)</span><input type="number" min="0.01" step="0.01" formControlName="amount" data-testid="transfer-amount"></label>
            <label class="field"><span>Fecha</span><input type="date" formControlName="date" [max]="today" data-testid="transfer-date"></label>
            <label class="field wide"><span>Descripción (opcional)</span><input type="text" maxlength="500" formControlName="description" data-testid="transfer-description"></label>
            @if (derived(); as d) {
              <p class="info wide" data-testid="derived-kind">
                Tipo: <strong>{{ kindText(d.kind) }}</strong>{{ d.subtype === 'CASH_WITHDRAWAL' ? ' · retiro a efectivo' : '' }}.
                {{ d.kind === 'LIABILITY_PAYMENT' ? 'Baja tu liquidez y la deuda de la tarjeta en el mismo importe.' : 'La liquidez total no cambia: el dinero solo se mueve entre cuentas.' }}
              </p>
            }
            @if (ownOnlyWarning()) { <p class="notice wide" role="note" data-testid="own-only">Solo puedes transferir entre cuentas de las que eres titular.</p> }
            @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="transfer-error">{{ text }}</p> }
            @if (message(); as text) { <p class="success wide" role="status" data-testid="transfer-success">{{ text }}</p> }
            <div class="ef-form-actions"><button class="button btn-success" type="submit" data-testid="transfer-save" [disabled]="form.invalid || saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Registrar transferencia' }}</button></div>
          </form>
        </section>
      }

      <section class="panel stack" aria-labelledby="tr-list-title">
        <h2 id="tr-list-title">Historial</h2>
        <div class="toolbar" data-testid="transfer-filters">
          <label class="field"><span>Desde</span><input type="date" data-testid="filter-from" [value]="fFrom()" (change)="fFrom.set($any($event.target).value)"></label>
          <label class="field"><span>Hasta</span><input type="date" data-testid="filter-to" [value]="fTo()" (change)="fTo.set($any($event.target).value)"></label>
          <label class="field"><span>Cuenta</span>
            <select data-testid="filter-account" (change)="fAccount.set($any($event.target).value)">
              <option value="">Todas</option>
              @for (account of store.financialAccounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
            </select>
          </label>
          <label class="field"><span>Tipo</span>
            <select data-testid="filter-kind" (change)="fKind.set($any($event.target).value)">
              <option value="">Todos</option>
              <option value="ASSET_TRANSFER">Entre cuentas</option>
              <option value="LIABILITY_PAYMENT">Pago de tarjeta</option>
            </select>
          </label>
          <label class="field"><span>Estado</span>
            <select data-testid="filter-status" (change)="fStatus.set($any($event.target).value)">
              <option value="">Todos</option>
              <option value="ACTIVE">Vigentes</option>
              <option value="CANCELLED">Anuladas</option>
            </select>
          </label>
          <button type="button" class="button btn-info" data-testid="filter-apply" (click)="loadList(0)">Filtrar</button>
        </div>
        @if (listError(); as text) {
          <p class="error" role="alert" data-testid="transfers-error">{{ text }}</p>
        } @else if (loadingList()) {
          <p class="meta" role="status">Cargando transferencias…</p>
        } @else if (list(); as data) {
          @if (data.content.length === 0) {
            <p class="meta" data-testid="transfers-empty">No hay transferencias con esos filtros.</p>
          } @else {
            <div class="table-wrap">
              <table data-testid="transfers-table">
                <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Origen → Destino</th><th scope="col" class="num">Monto</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
                <tbody>
                  @for (t of data.content; track t.id) {
                    <tr [attr.data-testid]="'transfer-row-' + t.id">
                      <td>{{ t.transferDate | dateEs }}</td>
                      <td>{{ kindText(t.transferKind) }}{{ t.transferSubtype === 'CASH_WITHDRAWAL' ? ' (retiro a efectivo)' : '' }}</td>
                      <td>{{ store.accountName(t.fromFinancialAccountId) }} → {{ store.accountName(t.toFinancialAccountId) }}@if (t.description) { <br><small class="hint">{{ t.description }}</small> }</td>
                      <td class="num">{{ money(t.amount) }}</td>
                      <td>
                        <span class="badge" [class.muted]="t.status === 'CANCELLED'">{{ t.status === 'CANCELLED' ? 'Anulada' : 'Vigente' }}</span>
                        @if (t.cancelReason) { <br><small class="hint">Motivo: {{ t.cancelReason }}</small> }
                      </td>
                      <td>
                        @if (t.status === 'ACTIVE' && canCancel(t)) {
                          <button type="button" class="button secondary" [attr.data-testid]="'transfer-cancel-' + t.id" (click)="cancelling.set(t)">Anular</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="pager">
              <button type="button" class="button secondary" data-testid="transfers-prev" [disabled]="data.page <= 0" (click)="loadList(data.page - 1)">Anterior</button>
              <span>Página {{ data.totalPages ? data.page + 1 : 0 }} de {{ data.totalPages }} · {{ data.totalElements }} transferencias</span>
              <button type="button" class="button secondary" data-testid="transfers-next" [disabled]="data.page + 1 >= data.totalPages" (click)="loadList(data.page + 1)">Siguiente</button>
            </div>
          }
        }
        @if (cancelling(); as target) {
          <ef-reason-box
            data-testid="transfer-cancel-box"
            heading="Anular transferencia"
            description="La transferencia deja de afectar los saldos. Queda en el historial con tu motivo."
            confirmLabel="Anular transferencia"
            [submitting]="cancelBusy()"
            [error]="cancelError()"
            (confirmed)="confirmCancel(target, $event.reason)"
            (dismissed)="cancelling.set(null)" />
        }
      </section>
    </section>
  `
})
export class TransfersComponent {
  private readonly api = inject(LiquidityApiService);
  protected readonly store = inject(LiquidityStore);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly today = todayBogota();
  readonly mode = signal<TransferMode>('GENERIC');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly list = signal<PagedView<TransferView> | null>(null);
  readonly loadingList = signal(false);
  readonly listError = signal<string | null>(null);
  readonly cancelling = signal<TransferView | null>(null);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly fFrom = signal('');
  readonly fTo = signal('');
  readonly fAccount = signal('');
  readonly fKind = signal('');
  readonly fStatus = signal('');

  readonly form = new FormGroup({
    from: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    to: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0.01)] }),
    date: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] })
  });
  private readonly formValue = signal(this.form.getRawValue());

  readonly fromAccount = computed(() => this.store.accountById(Number(this.formValue().from) || null));
  readonly toAccount = computed(() => this.store.accountById(Number(this.formValue().to) || null));
  readonly derived = computed(() => deriveTransferKind(this.fromAccount(), this.toAccount()));

  /** Origen: siempre una cuenta líquida (no se transfiere desde una tarjeta). MEMBER: solo las propias. */
  readonly fromOptions = computed(() => {
    const mode = this.mode();

    return this.store.transferableAccounts().filter((account) => isLiquidKind(account.kind) && (mode !== 'CASH_WITHDRAWAL' || account.kind !== 'CASH'));
  });
  readonly toOptions = computed(() => {
    const mode = this.mode();
    const from = Number(this.formValue().from);
    const candidates = this.store.transferableAccounts().filter((account) => account.id !== from);

    if (mode === 'CASH_WITHDRAWAL') {
      return candidates.filter((account) => account.kind === 'CASH');
    }
    if (mode === 'CARD_PAYMENT') {
      return candidates.filter((account) => account.kind === 'CREDIT_CARD');
    }

    return candidates;
  });
  readonly ownOnlyWarning = computed(() => !this.store.isAdmin() && this.store.transferableAccounts().length < 2);
  readonly modeHelp = computed(() => {
    switch (this.mode()) {
      case 'CASH_WITHDRAWAL':
        return 'Retiro a efectivo: del banco o la billetera a una cuenta de efectivo. No lo registres además como gasto.';
      case 'CARD_PAYMENT':
        return 'Pago de tarjeta: de una cuenta líquida a la tarjeta de crédito. Baja tu liquidez y la deuda de la tarjeta.';
      default:
        return 'Entre cuentas: efectivo, bancos, billeteras (también entre titulares).';
    }
  });

  protected readonly money = copText;
  protected readonly kind = kindLabel;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => this.loadAll(id));
      }
    });
    // Cada edición es un intento nuevo (clave nueva); reintentar sin cambios reutiliza la misma clave (reintento seguro).
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formValue.set(this.form.getRawValue());
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  kindText(kind: TransferKind | string): string {
    return TRANSFER_KIND_LABELS[kind] ?? 'Transferencia';
  }

  setMode(mode: TransferMode): void {
    this.mode.set(mode);
    this.form.patchValue({ from: '', to: '' });
    this.error.set(null);
    this.message.set(null);
  }

  canCancel(transfer: TransferView): boolean {
    return this.store.canTransfer(this.store.accountById(transfer.fromFinancialAccountId), this.store.accountById(transfer.toFinancialAccountId));
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }
    const raw = this.form.getRawValue();
    const from: FinancialAccountView | null = this.fromAccount();
    const to: FinancialAccountView | null = this.toAccount();

    this.error.set(null);
    this.message.set(null);
    if (!this.store.canTransfer(from, to)) {
      this.error.set(liquidityMessage('TRANSFER_NOT_ALLOWED'));
      return;
    }
    if (raw.date > this.today) {
      this.error.set(liquidityMessage('TRANSFER_DATE_IN_FUTURE'));
      return;
    }
    if (raw.from === raw.to) {
      this.error.set(liquidityMessage('TRANSFER_SAME_ACCOUNT'));
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(String(raw.amount))) {
      this.error.set('El monto admite como máximo 2 decimales.');
      return;
    }

    this.saving.set(true);
    this.api
      .createTransfer(this.accountId(), {
        fromFinancialAccountId: Number(raw.from),
        toFinancialAccountId: Number(raw.to),
        amount: Number(raw.amount),
        transferDate: raw.date,
        description: raw.description.trim() || null,
        idempotencyKey: this.key.current
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.message.set(result.replayed ? 'Esta transferencia ya estaba registrada (reintento seguro): no se duplicó.' : 'Transferencia registrada.');
          this.key.renew();
          this.form.reset({ from: '', to: '', amount: null, date: this.today, description: '' });
          this.key.renew();
          this.loadList(0);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(liquidityErrorMessage(error));
        }
      });
  }

  loadList(page: number): void {
    this.loadingList.set(true);
    this.listError.set(null);
    this.api
      .listTransfers(this.accountId(), {
        from: this.fFrom() || null,
        to: this.fTo() || null,
        financialAccountId: this.fAccount() ? Number(this.fAccount()) : null,
        kind: (this.fKind() || null) as TransferKind | null,
        status: this.fStatus() || null,
        page,
        size: 20
      })
      .pipe(take(1))
      .subscribe({
        next: (data) => {
          this.list.set(data);
          this.loadingList.set(false);
        },
        error: (error: unknown) => {
          this.list.set(null);
          this.listError.set(liquidityErrorMessage(error));
          this.loadingList.set(false);
        }
      });
  }

  confirmCancel(transfer: TransferView, reason: string): void {
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    this.api.cancelTransfer(this.accountId(), transfer.id, reason).pipe(take(1)).subscribe({
      next: () => {
        this.cancelBusy.set(false);
        this.cancelling.set(null);
        this.loadList(this.list()?.page ?? 0);
      },
      error: (error: unknown) => {
        this.cancelBusy.set(false);
        this.cancelError.set(liquidityErrorMessage(error));
      }
    });
  }

  private loadAll(accountId: number): void {
    this.store.loadMembers(accountId).pipe(take(1)).subscribe();
    this.store.loadFinancialAccounts(accountId).pipe(take(1)).subscribe({ error: () => undefined });
    this.loadList(0);
  }
}

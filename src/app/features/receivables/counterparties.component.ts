import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { CounterpartyRelationship, CounterpartyStatus, CounterpartyView } from '../../shared/models';
import { receivableErrorMessage } from './receivable-errors';
import { IdempotencyKeyHolder, newIdempotencyKey } from './receivable.utils';
import { RELATIONSHIP_LABELS } from '../../shared/labels/domains/receivables.labels';

/** Gestión de contrapartes (terceros): crear, editar, desactivar y reactivar. */
@Component({
  selector: 'ef-counterparties',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  styles: `
    .cp-list { display: grid; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
    .cp-item { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 1rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.75rem; background: var(--color-bg-panel); }
    .cp-item.inactive { opacity: 0.8; }
    .cp-main { display: grid; gap: 0.2rem; min-width: 0; flex: 1 1 14rem; }
    .cp-main strong { overflow-wrap: anywhere; }
    .meta { color: var(--color-text-secondary); font-size: 0.85rem; }
    .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.1rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
    .badge.inactive { background: var(--color-border); color: var(--color-text-secondary); }
    .cp-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.85rem; }
    .cp-form .wide { grid-column: 1 / -1; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: start; }
    .form-error { color: var(--color-error-text); margin: 0; }
    .filters { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
  `,
  template: `
    <section class="page-shell" aria-labelledby="cp-title">
      <header>
        <p class="meta"><a routerLink="..">Volver a Cuentas por cobrar</a></p>
        <h1 id="cp-title" class="page-title">Terceros</h1>
        <p class="page-subtitle">Personas a quienes les prestas o de quienes esperas un cobro.</p>
      </header>

      @if (message(); as text) {
        <div class="panel ef-alert success" role="status" aria-live="polite">{{ text }}</div>
      }
      @if (actionError(); as text) {
        <div class="panel ef-alert error" role="alert">{{ text }}</div>
      }

      @if (canWrite() && !showForm()) {
        <div class="actions"><button id="cp-new" class="button btn-success" type="button" (click)="openCreate()">Nuevo tercero</button></div>
      }

      @if (showForm()) {
        <form class="panel cp-form" [formGroup]="form" [attr.aria-busy]="submitting()" aria-labelledby="cp-form-title" novalidate (ngSubmit)="save()" (keydown.escape)="closeForm()">
          <h2 id="cp-form-title" class="wide" style="margin: 0">{{ editing() ? 'Editar tercero' : 'Nuevo tercero' }}</h2>
          <label class="field">
            <span>Nombre</span>
            <input id="cp-name" type="text" maxlength="150" formControlName="name" [attr.aria-invalid]="showNameError()" aria-describedby="cp-name-error">
          </label>
          <label class="field">
            <span>Relación (opcional)</span>
            <select id="cp-relationship" formControlName="relationship">
              <option value="">Sin indicar</option>
              <option value="FAMILY">Familiar</option>
              <option value="FRIEND">Amistad</option>
              <option value="OTHER">Otro</option>
            </select>
          </label>
          <label class="field wide">
            <span>Notas (opcional)</span>
            <textarea rows="2" maxlength="1000" formControlName="notes"></textarea>
          </label>
          @if (showNameError()) {
            <p id="cp-name-error" class="form-error wide" role="alert">Escribe el nombre del tercero (máximo 150 caracteres).</p>
          }
          @if (formError(); as text) {
            <p class="form-error wide" role="alert">{{ text }}</p>
          }
          <div class="actions wide">
            <button class="button btn-success cp-save" type="submit" [disabled]="submitting()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Guardando…' : 'Guardar' }}</button>
            <button class="button secondary cp-cancel" type="button" [disabled]="submitting()" (click)="closeForm()">Cancelar</button>
          </div>
        </form>
      }

      <div class="filters">
        <label class="field">
          <span>Estado</span>
          <select id="cp-status" [value]="status()" (change)="setStatus($any($event.target).value)">
            <option value="ACTIVE">Activos</option>
            <option value="INACTIVE">Inactivos</option>
            <option value="">Todos</option>
          </select>
        </label>
      </div>

      @if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando terceros…</p>
      } @else if (loadError(); as text) {
        <div class="panel ef-alert error" role="alert">{{ text }} <button class="button secondary" type="button" (click)="reload()">Reintentar</button></div>
      } @else if (!store.counterparties().length) {
        <p class="meta cp-empty">Aún no hay terceros {{ status() === 'INACTIVE' ? 'inactivos' : status() === 'ACTIVE' ? 'activos' : '' }}. Crea uno para registrar una cuenta por cobrar.</p>
      } @else {
        <ul class="cp-list">
          @for (item of store.counterparties(); track item.id) {
            <li class="cp-item" [class.inactive]="item.status === 'INACTIVE'">
              <div class="cp-main">
                <strong>{{ item.name }}</strong>
                <span class="meta">{{ relationshipLabel(item) }}</span>
                @if (item.notes) {
                  <span class="meta">{{ item.notes }}</span>
                }
                <span><span class="badge" [class.inactive]="item.status === 'INACTIVE'">{{ item.status === 'ACTIVE' ? 'Activo' : 'Inactivo' }}</span></span>
              </div>
              @if (canWrite()) {
                <div class="actions">
                  <button class="button secondary cp-edit" type="button" [attr.aria-label]="'Editar ' + item.name" [disabled]="submitting()" (click)="openEdit(item)">Editar</button>
                  @if (item.status === 'ACTIVE') {
                    <button class="btn-warning cp-toggle" type="button" [attr.aria-label]="'Desactivar ' + item.name" [disabled]="submitting()" (click)="toggle(item)">Desactivar</button>
                  } @else {
                    <button class="button btn-info cp-toggle" type="button" [attr.aria-label]="'Reactivar ' + item.name" [disabled]="submitting()" (click)="toggle(item)">Reactivar</button>
                  }
                </div>
              }
            </li>
          }
        </ul>
      }
    </section>
  `
})
export class CounterpartiesComponent implements OnInit {
  protected readonly store = inject(ReceivablesStore);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canWrite = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly status = signal<CounterpartyStatus | ''>('ACTIVE');
  readonly showForm = signal(false);
  readonly editing = signal<CounterpartyView | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly showNameError = signal(false);
  private readonly createKey = new IdempotencyKeyHolder();
  private readonly toggleKeys = new Map<string, string>();

  readonly form = new FormGroup({
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    relationship: new FormControl<CounterpartyRelationship | ''>('', { nonNullable: true }),
    notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(1000)] })
  });

  constructor() {
    effect(() => {
      this.accountId();
      untracked(() => this.reload());
    });
  }

  ngOnInit(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      // Editar el formulario es un envío distinto: clave nueva (solo cambia si no hay un envío en curso).
      if (!this.submitting()) {
        this.createKey.renew();
      }
    });
  }

  reload(): void {
    const accountId = this.accountId();
    if (!accountId) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    this.store
      .loadCounterparties(accountId, this.status() || null)
      .pipe(take(1))
      .subscribe({
        next: () => this.loading.set(false),
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(receivableErrorMessage(error, 'No se pudieron cargar los terceros.'));
        }
      });
  }

  setStatus(value: string): void {
    this.status.set(value as CounterpartyStatus | '');
    this.reload();
  }

  relationshipLabel(item: CounterpartyView): string {
    return item.relationship ? RELATIONSHIP_LABELS[item.relationship] ?? '' : 'Relación sin indicar';
  }

  openCreate(): void {
    this.editing.set(null);
    this.form.reset({ name: '', relationship: '', notes: '' });
    this.createKey.renew();
    this.resetFeedback();
    this.showForm.set(true);
    setTimeout(() => document.getElementById('cp-name')?.focus());
  }

  openEdit(item: CounterpartyView): void {
    this.editing.set(item);
    this.form.reset({ name: item.name, relationship: item.relationship ?? '', notes: item.notes ?? '' });
    this.resetFeedback();
    this.showForm.set(true);
    setTimeout(() => document.getElementById('cp-name')?.focus());
  }

  closeForm(): void {
    if (this.submitting()) {
      return;
    }
    this.showForm.set(false);
    setTimeout(() => document.getElementById('cp-new')?.focus());
  }

  save(): void {
    if (this.submitting()) {
      return;
    }
    this.showNameError.set(false);
    this.formError.set(null);
    const raw = this.form.getRawValue();
    const name = raw.name.trim();
    if (!name || name.length > 150) {
      this.showNameError.set(true);
      return;
    }
    const editing = this.editing();
    this.submitting.set(true);
    const done = () => {
      this.submitting.set(false);
      this.showForm.set(false);
      this.message.set(editing ? 'Tercero actualizado.' : 'Tercero creado.');
      this.reload();
    };
    const fail = (error: unknown) => {
      // La clave de creación NO se regenera: reintentar el mismo envío no duplica el tercero.
      this.submitting.set(false);
      this.formError.set(receivableErrorMessage(error, 'No se pudo guardar el tercero.'));
    };

    if (editing) {
      const patch: { name?: string; relationship?: CounterpartyRelationship; notes?: string } = {};
      if (name !== editing.name) {
        patch.name = name;
      }
      if (raw.relationship && raw.relationship !== editing.relationship) {
        patch.relationship = raw.relationship;
      }
      if (raw.notes !== (editing.notes ?? '')) {
        patch.notes = raw.notes;
      }
      this.store.updateCounterparty(this.accountId(), editing.id, patch).pipe(take(1)).subscribe({ next: done, error: fail });
      return;
    }

    this.store
      .createCounterparty(this.accountId(), {
        idempotencyKey: this.createKey.current,
        name,
        relationship: raw.relationship || null,
        notes: raw.notes.trim() || null
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.createKey.renew();
          done();
        },
        error: fail
      });
  }

  toggle(item: CounterpartyView): void {
    if (this.submitting()) {
      return;
    }
    const action = item.status === 'ACTIVE' ? 'deactivate' : 'reactivate';
    const mapKey = `${item.id}:${action}`;
    const key = this.toggleKeys.get(mapKey) ?? newIdempotencyKey();
    this.toggleKeys.set(mapKey, key);
    this.resetFeedback();
    this.submitting.set(true);
    const request =
      action === 'deactivate'
        ? this.store.deactivateCounterparty(this.accountId(), item.id, key)
        : this.store.reactivateCounterparty(this.accountId(), item.id, key);
    request.pipe(take(1)).subscribe({
      next: () => {
        this.toggleKeys.delete(mapKey);
        this.submitting.set(false);
        this.message.set(action === 'deactivate' ? 'Tercero desactivado.' : 'Tercero reactivado.');
        this.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.actionError.set(receivableErrorMessage(error, 'No se pudo cambiar el estado del tercero.'));
      }
    });
  }

  private resetFeedback(): void {
    this.message.set(null);
    this.actionError.set(null);
    this.formError.set(null);
    this.showNameError.set(false);
  }
}

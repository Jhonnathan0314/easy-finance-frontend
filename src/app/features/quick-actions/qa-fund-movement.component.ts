import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { switchMap, take } from 'rxjs';

import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundView } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { allowedMovementTypes, copText, heldAccountForeign, kindLabel, movementTypeLabel, scopeLabel, stateLabel } from '../../core/funds/funds.utils';
import { AccountStore } from '../../core/state/account.store';
import { isInsideForm } from './qa-paging';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { FundMovementFormComponent } from '../funds/fund-movement-form.component';

/** Acciones rápidas · Movimiento de fondo: selector de fondos que admiten movimientos + formulario oficial del módulo Fondos. */
@Component({
  selector: 'ef-qa-fund-movement',
  standalone: true,
  imports: [ScrollIntoViewDirective, FundMovementFormComponent],
  styleUrl: './qa-flow.scss',
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-fund-title" data-testid="qa-fund-movement" (keydown.escape)="onEscape($event)">
      <h2 id="qa-fund-title">Movimiento de fondo</h2>
      @if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando fondos…</p>
      } @else if (loadError(); as text) {
        <p class="error" role="alert" data-testid="qa-fund-error">{{ text }}</p>
        <div class="actions"><button type="button" (click)="load()">Reintentar</button><button type="button" (click)="closed.emit()">Cancelar</button></div>
      } @else if (!eligible().length) {
        <p class="notice" role="status" data-testid="qa-fund-empty">No hay fondos activos en los que puedas registrar movimientos.</p>
        <div class="actions"><button type="button" (click)="closed.emit()">Cerrar</button></div>
      } @else {
        <label class="field">
          <span>Fondo</span>
          <select data-testid="qa-fund-select" [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            <option value="">Selecciona un fondo</option>
            @for (fund of eligible(); track fund.id) {
              <option [value]="fund.id" [selected]="fund.id === selectedId()">{{ fund.name }} · saldo {{ money(fund.balance) }}</option>
            }
          </select>
        </label>
        @for (fund of selectedList(); track fund.id) {
          <p class="summary" data-testid="qa-fund-summary">
            <span>Saldo: <strong>{{ money(fund.balance) }}</strong></span>
            <span>Estado: <strong>{{ stateText(fund.state) }}</strong></span>
            <span>{{ kindText(fund.kind) }} · {{ scopeText(fund.scope) }}</span>
            <span>Movimientos permitidos: <strong>{{ allowedText(fund) }}</strong></span>
          </p>
          <ef-fund-movement-form [fund]="fund" (done)="onDone()" (cancelled)="closed.emit()" />
        } @empty {
          <div class="actions"><button type="button" (click)="closed.emit()">Cancelar</button></div>
        }
      }
    </section>
  `
})
export class QaFundMovementComponent implements OnInit {
  readonly done = output<string>();
  readonly closed = output<void>();

  private readonly store = inject(FundsStore);
  private readonly accountStore = inject(AccountStore);

  protected readonly money = copText;
  protected readonly stateText = stateLabel;
  protected readonly kindText = kindLabel;
  protected readonly scopeText = scopeLabel;
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly selectedId = signal<number | null>(null);
  /** Misma regla que fund-detail: estado ACTIVE, permisos por tipo (`allowedMovementTypes`) y cuenta retenida no ajena. */
  readonly eligible = computed(() =>
    this.store
      .funds()
      .filter(
        (fund) =>
          allowedMovementTypes(this.store.actor(), fund).length > 0 &&
          !heldAccountForeign(this.store.actor(), fund, (id) => this.store.financialAccountOwner(id))
      )
  );
  readonly selected = computed(() => this.eligible().find((fund) => fund.id === this.selectedId()) ?? null);
  protected readonly selectedList = computed(() => {
    const fund = this.selected();

    return fund ? [fund] : [];
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const accountId = this.accountStore.selectedAccountId() ?? 0;
    this.loading.set(true);
    this.loadError.set(null);
    this.store
      .loadSupport(accountId)
      .pipe(
        switchMap(() => this.store.load(accountId, { state: 'ACTIVE' })),
        take(1)
      )
      .subscribe({
        next: () => this.loading.set(false),
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(fundErrorMessage(error));
        }
      });
  }

  onEscape(event: Event): void {
    if (!isInsideForm(event)) this.closed.emit();
  }

  select(value: string): void {
    this.selectedId.set(value ? Number(value) : null);
  }

  protected allowedText(fund: FundView): string {
    return allowedMovementTypes(this.store.actor(), fund).map((type) => movementTypeLabel(type)).join(', ');
  }

  onDone(): void {
    const accountId = this.accountStore.selectedAccountId() ?? 0;
    // Refresco como el módulo: lista de fondos y resumen (saldos y aporte sugerido).
    this.store.load(accountId, { state: 'ACTIVE' }).pipe(take(1)).subscribe({ error: () => undefined });
    this.store.loadSummary(accountId).pipe(take(1)).subscribe();
    this.done.emit('Movimiento registrado.');
  }
}

import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { assetErrorMessage } from '../../core/assets/assets-errors';
import { AssetsStore } from '../../core/assets/assets.store';
import { ageText, kindLabel, money, percentText, recognitionBadgeClass, recognitionHint, recognitionLabel, scopeLabel, stateLabel, VALUE_NOTE } from '../../core/assets/assets.utils';
import { AccountStore } from '../../core/state/account.store';
import { AssetKind, AssetScope, AssetState, AssetView } from '../../shared/models';
import { AssetFormComponent } from './asset-form.component';
import { ASSETS_STYLES } from './assets-styles';

/**
 * EF-12: lista de activos. El valor mostrado es SIEMPRE la última valoración declarada × la participación (nunca suma mejoras posteriores);
 * la inversión aún no valorada se muestra como nota aparte.
 */
@Component({
  selector: 'ef-assets-page',
  standalone: true,
  imports: [RouterLink, AssetFormComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="as-title" data-testid="assets-page">
      <header>
        <h1 id="as-title" class="page-title">Activos</h1>
        <p class="page-subtitle">Inmuebles, vehículos y otros bienes no financieros. Su valor es el de la última valoración que declaras, por tu participación.</p>
      </header>
      <nav class="actions" aria-label="Secciones de activos">
        <a class="button secondary" [routerLink]="['/app/accounts', accountId(), 'net-worth']" data-testid="nav-net-worth">Patrimonio neto</a>
        @if (store.canCreateAny() && !creating()) { <button type="button" class="button btn-success" data-testid="create-asset" (click)="creating.set(true)">Crear activo</button> }
      </nav>
      <p class="info" role="note" data-testid="value-note">{{ valueNote }}</p>
      @if (store.archived()) { <p class="info" role="status" data-testid="archived-note">La cuenta está archivada: solo puedes consultar los activos.</p> }
      @if (!store.isAdmin() && !store.archived()) { <p class="info" role="note" data-testid="member-note">Como miembro ves los activos familiares y tus activos individuales. Solo gestionas tus activos individuales.</p> }
      @if (message(); as text) { <p class="success" role="status" data-testid="assets-message">{{ text }}</p> }
      @if (creating()) { <ef-asset-form (saved)="onCreated($event)" (cancelled)="creating.set(false)" /> }

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Filtros de activos">
        <label class="field"><span>Tipo</span>
          <select data-testid="filter-kind" (change)="kindFilter.set($any($event.target).value)">
            <option value="">Todos</option><option value="REAL_ESTATE">Inmueble</option><option value="LAND">Lote o terreno</option><option value="VEHICLE">Vehículo</option><option value="MOVABLE">Bien mueble</option><option value="BUSINESS_INTEREST">Participación en un negocio</option><option value="OTHER">Otro</option>
          </select>
        </label>
        <label class="field"><span>Alcance</span>
          <select data-testid="filter-scope" (change)="scopeFilter.set($any($event.target).value)">
            <option value="">Todos</option><option value="FAMILY">Familiar</option><option value="INDIVIDUAL">Individual</option>
          </select>
        </label>
        <label class="field"><span>Estado</span>
          <select data-testid="filter-state" (change)="stateFilter.set($any($event.target).value)">
            <option value="">Todos</option><option value="ACTIVE">Activos</option><option value="DISPOSED">Vendidos</option><option value="ARCHIVED">Archivados</option>
          </select>
        </label>
        <button class="button btn-info" type="submit" data-testid="filter-apply" [disabled]="store.isLoading()">Filtrar</button>
      </form>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="assets-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.isLoading() && store.assets().length === 0) {
        <p class="meta" role="status" aria-live="polite">Cargando activos…</p>
      } @else if (store.assets().length === 0) {
        <section class="panel stack" data-testid="assets-empty">
          <h2>Aún no hay activos</h2>
          <p class="meta">Registra un inmueble, un vehículo u otro bien y declara su valoración para que cuente en tu patrimonio.</p>
        </section>
      } @else {
        <div class="table-wrap">
          <table data-testid="assets-table">
            <caption class="hint">Valor comercial = última valoración declarada × tu participación. Las mejoras posteriores no lo suben.</caption>
            <thead>
              <tr>
                <th scope="col">Activo</th><th scope="col">Alcance</th><th scope="col">Estado</th><th scope="col" class="num">Valor (valoración × participación)</th>
                <th scope="col">Valoración</th><th scope="col" class="num">Participación</th><th scope="col" class="num">Deuda vinculada</th><th scope="col" class="num">Patrimonio neto del activo</th>
              </tr>
            </thead>
            <tbody>
              @for (a of store.assets(); track a.id) {
                <tr [attr.data-testid]="'asset-row-' + a.id">
                  <th scope="row"><a [routerLink]="[a.id]">{{ a.name }}</a><br><small class="hint">{{ kind(a.kind) }}</small></th>
                  <td>{{ scopeText(a.scope) }}@if (a.scope === 'INDIVIDUAL') { <br><small class="hint">{{ store.participantName(a.ownerParticipantId) }}</small> }</td>
                  <td><span [class]="recognitionClass(a.recognition)" data-testid="recognition">{{ recognitionText(a.recognition) }}</span>@if (a.state !== 'ACTIVE') { <br><small class="hint">{{ stateText(a.state) }}</small> }</td>
                  <td class="num" data-testid="asset-value">{{ valueOf(a) }}@if ((a.investmentNotYetValued ?? 0) > 0) { <br><small class="hint" data-testid="not-yet-valued">Inversión aún no valorada: {{ money(a.investmentNotYetValued) }} (no incluida en el valor)</small> }</td>
                  <td>{{ age(a) }}@if (a.commercialValue?.stale) { <br><span class="badge warn" data-testid="stale-badge">Desactualizada</span> }</td>
                  <td class="num">{{ percent(a.ownershipPercent) }}</td>
                  <td class="num">{{ a.linkedDebt ? money(a.linkedDebt.remainingAmount) : 'No aplica' }}@if (a.linkedDebt) { <br><small class="hint">{{ a.linkedDebt.name }}</small> }</td>
                  <td class="num">{{ a.equity != null ? money(a.equity) : 'Sin información' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `
})
export class AssetsPageComponent {
  protected readonly store = inject(AssetsStore);
  private readonly accountStore = inject(AccountStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly creating = signal(false);
  readonly message = signal<string | null>(null);
  readonly kindFilter = signal('');
  readonly scopeFilter = signal('');
  readonly stateFilter = signal('');

  protected readonly errorText = computed(() => (this.store.loadError() ? assetErrorMessage(this.store.loadError()) : null));
  protected readonly valueNote = VALUE_NOTE;
  protected readonly money = money;
  protected readonly percent = percentText;
  protected readonly kind = kindLabel;
  protected readonly scopeText = scopeLabel;
  protected readonly stateText = stateLabel;
  protected readonly recognitionText = recognitionLabel;
  protected readonly recognitionClass = recognitionBadgeClass;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.load();
        });
      }
    });
  }

  load(): void {
    const id = this.accountId();
    if (id) {
      this.store
        .load(id, { kind: (this.kindFilter() || null) as AssetKind | null, scope: (this.scopeFilter() || null) as AssetScope | null, state: (this.stateFilter() || null) as AssetState | null })
        .pipe(take(1))
        .subscribe({ error: () => undefined });
    }
  }

  protected valueOf(a: AssetView): string {
    return a.recognition === 'RECOGNIZED' && a.attributableValue != null ? money(a.attributableValue) : recognitionHint(a.recognition);
  }

  protected age(a: AssetView): string {
    return ageText(a.commercialValue);
  }

  onCreated(asset: AssetView): void {
    this.creating.set(false);
    this.message.set(`Activo «${asset.name}» creado. Registra su primera valoración para que cuente en tu patrimonio.`);
  }
}

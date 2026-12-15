import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { AssetsStore } from '../../core/assets/assets.store';
import { COST_BLOCK_NOTE, VALUE_NOTE, ageText, assetWarningText, kindLabel, methodLabel, money, percentText, recognitionBadgeClass, recognitionHint, recognitionLabel, scopeLabel, stateLabel } from '../../core/assets/assets.utils';
import { AccountStore } from '../../core/state/account.store';
import { AssetView } from '../../shared/models';
import { AssetCapitalizationsComponent } from './asset-capitalizations.component';
import { AssetDebtLinksComponent } from './asset-debt-links.component';
import { AssetDisposalsComponent } from './asset-disposals.component';
import { AssetFormComponent } from './asset-form.component';
import { AssetOwnershipComponent } from './asset-ownership.component';
import { AssetValuationsComponent } from './asset-valuations.component';
import { ASSETS_STYLES } from './assets-styles';

type Tab = 'valuations' | 'ownership' | 'debt' | 'capitalizations' | 'disposals';

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'valuations', label: 'Valoraciones' },
  { id: 'ownership', label: 'Participación' },
  { id: 'debt', label: 'Deuda vinculada' },
  { id: 'capitalizations', label: 'Capitalizaciones' },
  { id: 'disposals', label: 'Ventas' }
];

/**
 * EF-12: detalle de un activo. El bloque de costo muestra TRES cifras separadas (costo de adquisición, mejoras capitalizadas y costo total)
 * y el valor comercial aparte: las mejoras posteriores a la última valoración nunca se suman al valor comercial (§12-J).
 */
@Component({
  selector: 'ef-asset-detail',
  standalone: true,
  imports: [RouterLink, AssetFormComponent, AssetValuationsComponent, AssetOwnershipComponent, AssetDebtLinksComponent, AssetCapitalizationsComponent, AssetDisposalsComponent],
  styles: [ASSETS_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="ad-title-main" data-testid="asset-detail">
      <nav class="actions" aria-label="Navegación de activos"><a class="button secondary" routerLink="..">Volver a Activos</a></nav>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="asset-error">{{ text }} <button type="button" (click)="reload()">Reintentar</button></p>
      } @else if (loading() && !asset()) {
        <p class="meta" role="status" aria-live="polite">Cargando activo…</p>
      } @else if (asset(); as a) {
        <header>
          <h1 id="ad-title-main" class="page-title">{{ a.name }}</h1>
          <p class="page-subtitle">{{ kind(a.kind) }} · {{ scope(a.scope) }}@if (a.scope === 'INDIVIDUAL') { · {{ store.participantName(a.ownerParticipantId) }} } · <span [class]="recognitionClass(a.recognition)" data-testid="asset-recognition">{{ recognition(a.recognition) }}</span>@if (a.state !== 'ACTIVE') { · {{ state(a.state) }} }</p>
        </header>
        @if (message(); as text) { <p class="success" role="status" data-testid="asset-message">{{ text }}</p> }
        @if (!canManage()) { <p class="info" role="note" data-testid="readonly-note">Solo consulta: {{ store.archived() ? 'la cuenta está archivada.' : 'como miembro solo gestionas tus activos individuales.' }}</p> }
        @for (w of a.warnings ?? []; track w.code) { <p class="notice" role="note" [attr.data-testid]="'asset-warning-' + w.code">{{ warningText(w) }}</p> }

        <section class="panel stack" aria-labelledby="ad-value-title" data-testid="value-block">
          <h2 id="ad-value-title">Valor en tu patrimonio</h2>
          <dl class="summary">
            <div class="figure value">
              <dt>Valor comercial declarado</dt>
              <dd data-testid="commercial-value">{{ a.commercialValue ? money(a.commercialValue.amount) : 'Sin valoración' }}</dd>
              <small data-testid="commercial-age">{{ age(a) }}@if (a.commercialValue) { · {{ method(a.commercialValue.method) }} }</small>
              @if (a.commercialValue?.stale) { <small><span class="badge warn" data-testid="stale-badge">Desactualizada</span></small> }
            </div>
            <div class="figure value"><dt>Tu participación</dt><dd data-testid="ownership-percent">{{ percent(a.ownershipPercent) }}</dd></div>
            <div class="figure value net">
              <dt>Valor atribuible (valoración × participación)</dt>
              <dd data-testid="attributable-value">{{ a.recognition === 'RECOGNIZED' && a.attributableValue != null ? money(a.attributableValue) : hint(a.recognition) }}</dd>
              <small>Es lo que este activo suma a tu patrimonio.</small>
            </div>
            @if (a.linkedDebt; as d) {
              <div class="figure liability" data-testid="linked-debt"><dt>Deuda vinculada</dt><dd>{{ money(d.remainingAmount) }}</dd><small>{{ d.name }}</small></div>
              <div class="figure" data-testid="asset-equity"><dt>Patrimonio neto del activo</dt><dd>{{ a.equity != null ? money(a.equity) : 'Sin información' }}</dd><small>Valor atribuible menos la deuda vinculada.</small></div>
            }
          </dl>
          <p class="hint" data-testid="value-note">{{ valueNote }}</p>
          @if ((a.improvementsSinceValuation ?? 0) > 0 || (a.investmentNotYetValued ?? 0) > 0) {
            <section class="info stack" data-testid="not-yet-valued-block" aria-label="Inversión posterior a la última valoración">
              <strong>Aún sin reflejarse en una valoración (informativo; no está en el valor comercial)</strong>
              @if ((a.improvementsSinceValuation ?? 0) > 0) { <p data-testid="improvements-since">Mejoras desde la última valoración: {{ money(a.improvementsSinceValuation) }}</p> }
              @if ((a.investmentNotYetValued ?? 0) > 0) { <p data-testid="investment-not-valued">Inversión aún no valorada: {{ money(a.investmentNotYetValued) }}</p> }
              <p class="hint">Registra una nueva valoración para que el valor comercial las refleje.</p>
            </section>
          }
        </section>

        <section class="panel stack" aria-labelledby="ad-cost-title" data-testid="cost-block">
          <h2 id="ad-cost-title">Costo (informativo)</h2>
          <dl class="summary">
            <div class="figure cost"><dt>Costo de adquisición</dt><dd data-testid="cost-acquisition">{{ a.acquisitionCost?.amount != null ? money(a.acquisitionCost?.amount) : 'No declarado' }}</dd>@if (a.acquisitionCost?.basis === 'DECLARED') { <small>Declarado.</small> } @else if (a.acquisitionCost?.basis) { <small>Suma de adquisiciones capitalizadas.</small> }</div>
            <div class="figure cost"><dt>Mejoras capitalizadas</dt><dd data-testid="cost-improvements">{{ money(a.capitalizedImprovements ?? 0) }}</dd></div>
            <div class="figure cost"><dt>Costo total (adquisición + mejoras)</dt><dd data-testid="cost-basis">{{ a.costBasis != null ? money(a.costBasis) : 'Sin información' }}</dd></div>
          </dl>
          <p class="hint" data-testid="cost-note">{{ costNote }}</p>
        </section>

        <div class="actions">
          @if (canManage() && !editing()) { <button type="button" class="button secondary" data-testid="asset-edit" (click)="editing.set(true)">Editar datos</button> }
          @if (canManage() && a.state === 'ACTIVE') { <button type="button" class="button secondary" data-testid="asset-archive" [disabled]="busy()" (click)="changeState('archive')">Archivar</button> }
          @if (canManage() && a.state === 'ARCHIVED') { <button type="button" class="button secondary" data-testid="asset-reopen" [disabled]="busy()" (click)="changeState('reopen')">Reabrir</button> }
        </div>
        @if (actionError(); as text) { <p class="error" role="alert" data-testid="asset-action-error">{{ text }}</p> }
        @if (editing()) { <ef-asset-form [asset]="a" (saved)="onSaved($event)" (conflict)="reload()" (cancelled)="editing.set(false)" /> }

        <div class="tabs" role="tablist" aria-label="Secciones del activo">
          @for (t of tabs; track t.id) {
            <button type="button" role="tab" class="button secondary" [attr.aria-selected]="tab() === t.id" [attr.data-testid]="'tab-' + t.id" (click)="tab.set(t.id)">{{ t.label }}</button>
          }
        </div>
        @switch (tab()) {
          @case ('valuations') { <ef-asset-valuations [asset]="a" [canManage]="canManage()" (assetChanged)="onAsset($event)" /> }
          @case ('ownership') { <ef-asset-ownership [asset]="a" [canManage]="canManage()" (assetChanged)="onAsset($event)" /> }
          @case ('debt') { <ef-asset-debt-links [asset]="a" [canManage]="canManage()" (assetChanged)="onAsset($event)" /> }
          @case ('capitalizations') { <ef-asset-capitalizations [asset]="a" [canManage]="canManage()" (assetChanged)="onAsset($event)" /> }
          @case ('disposals') { <ef-asset-disposals [asset]="a" [canManage]="canManage()" (assetChanged)="onAsset($event)" /> }
        }
      }
    </section>
  `
})
export class AssetDetailComponent {
  private readonly api = inject(AssetsApiService);
  protected readonly store = inject(AssetsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly route = inject(ActivatedRoute);
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  private readonly assetId = Number(this.route.snapshot.paramMap.get('assetId'));

  readonly asset = signal<AssetView | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly tab = signal<Tab>('valuations');

  protected readonly tabs = TABS;
  protected readonly valueNote = VALUE_NOTE;
  protected readonly costNote = COST_BLOCK_NOTE;
  protected readonly money = money;
  protected readonly percent = percentText;
  protected readonly kind = kindLabel;
  protected readonly scope = scopeLabel;
  protected readonly state = stateLabel;
  protected readonly recognition = recognitionLabel;
  protected readonly recognitionClass = recognitionBadgeClass;
  protected readonly method = methodLabel;
  protected readonly hint = recognitionHint;
  protected readonly warningText = assetWarningText;
  protected readonly age = (a: AssetView) => ageText(a.commercialValue);
  protected readonly canManage = computed(() => {
    const a = this.asset();

    return !!a && this.store.canManage(a);
  });

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.reload();
        });
      }
    });
  }

  reload(): void {
    const id = this.accountId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    this.api.get(id, this.assetId).pipe(take(1)).subscribe({
      next: (asset) => {
        this.loading.set(false);
        this.asset.set(asset);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(assetErrorMessage(error));
      }
    });
  }

  /** Cada operación de una sección devuelve el activo recalculado. */
  onAsset(asset: AssetView): void {
    this.asset.set(asset);
    this.store.upsert(asset);
  }

  onSaved(asset: AssetView): void {
    this.editing.set(false);
    this.message.set('Activo actualizado.');
    this.onAsset(asset);
  }

  changeState(action: 'archive' | 'reopen'): void {
    const a = this.asset();
    if (!a || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    this.api.changeState(this.accountId(), a.id, action, a.version).pipe(take(1)).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.message.set(action === 'archive' ? 'Activo archivado.' : 'Activo reabierto.');
        this.onAsset(updated.asset);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(assetErrorMessage(error));
      }
    });
  }
}

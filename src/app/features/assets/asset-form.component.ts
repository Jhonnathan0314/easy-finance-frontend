import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, take } from 'rxjs';

import { assetErrorMessage, isAssetVersionConflict } from '../../core/assets/assets-errors';
import { AssetsStore } from '../../core/assets/assets.store';
import { ASSET_KINDS, IdempotencyKeyHolder, isFutureDate, isValidAmount, todayBogota } from '../../core/assets/assets.utils';
import { ASSET_KIND_LABELS, SCOPE_LABELS } from '../../shared/labels/domains/assets.labels';
import { AccountStore } from '../../core/state/account.store';
import { AcquisitionDatePrecision, AssetKind, AssetScope, AssetView } from '../../shared/models';
import { ASSETS_STYLES } from './assets-styles';

/** EF-12: crear o editar un activo. La edición envía `version` (409 ASSET_VERSION_CONFLICT: se avisa y el padre recarga). */
@Component({
  selector: 'ef-asset-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: [ASSETS_STYLES],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid panel" data-testid="asset-form" [attr.aria-label]="asset() ? 'Editar activo' : 'Crear activo'">
      <label class="field wide"><span>Nombre</span><input type="text" maxlength="120" formControlName="name" data-testid="asset-name"></label>
      @if (!asset()) {
        <label class="field">
          <span>Tipo</span>
          <select formControlName="kind" data-testid="asset-kind">
            @for (k of kinds; track k) { <option [value]="k">{{ kindLabels[k] }}</option> }
          </select>
        </label>
        <label class="field">
          <span>Alcance</span>
          <select formControlName="scope" data-testid="asset-scope">
            @for (s of scopes(); track s) { <option [value]="s">{{ scopeLabels[s] }}</option> }
          </select>
        </label>
        @if (form.controls.scope.value === 'INDIVIDUAL' && store.isAdmin()) {
          <label class="field">
            <span>Titular</span>
            <select formControlName="owner" data-testid="asset-owner">
              <option value="">Selecciona</option>
              @for (m of store.activeMembers(); track m.participantId) { <option [value]="m.participantId">{{ m.displayName || m.email }}</option> }
            </select>
          </label>
        }
        <label class="field"><span>Tu participación (%)</span><input type="number" min="0.01" max="100" step="0.01" formControlName="percent" data-testid="asset-percent"></label>
        <label class="field"><span>Participación vigente desde</span><input type="date" [max]="today" formControlName="effectiveFrom" data-testid="asset-effective-from"></label>
      }
      <label class="field">
        <span>Precisión de la fecha de adquisición</span>
        <select formControlName="precision" data-testid="asset-precision">
          <option value="EXACT">Fecha exacta</option><option value="MONTH">Solo mes</option><option value="UNKNOWN">Desconocida</option>
        </select>
      </label>
      @if (form.controls.precision.value !== 'UNKNOWN') {
        <label class="field"><span>Fecha de adquisición</span><input type="date" [max]="today" formControlName="acquisitionDate" data-testid="asset-acq-date"></label>
      }
      <label class="field"><span>Costo de adquisición declarado (COP, opcional)</span><input type="number" min="0" step="0.01" formControlName="cost" data-testid="asset-cost"></label>
      <p class="hint wide" data-testid="asset-cost-note">El costo declarado es informativo. El valor del activo en tu patrimonio sale de sus valoraciones, no de este costo.</p>
      <label class="field wide"><span>Notas (opcional)</span><input type="text" maxlength="1000" formControlName="notes" data-testid="asset-notes"></label>
      @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="asset-form-error">{{ text }}</p> }
      <div class="actions wide">
        <button class="button btn-success" type="submit" data-testid="asset-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : asset() ? 'Guardar cambios' : 'Crear activo' }}</button>
        <button class="button secondary" type="button" data-testid="asset-cancel" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `
})
export class AssetFormComponent implements OnInit {
  readonly asset = input<AssetView | null>(null);
  readonly saved = output<AssetView>();
  readonly conflict = output<void>();
  readonly cancelled = output<void>();

  protected readonly store = inject(AssetsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  protected readonly kinds = ASSET_KINDS;
  protected readonly kindLabels = ASSET_KIND_LABELS;
  protected readonly scopeLabels = SCOPE_LABELS;
  protected readonly today = todayBogota();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    kind: new FormControl<AssetKind>('REAL_ESTATE', { nonNullable: true }),
    scope: new FormControl<AssetScope>('INDIVIDUAL', { nonNullable: true }),
    owner: new FormControl('', { nonNullable: true }),
    percent: new FormControl<number | null>(100),
    effectiveFrom: new FormControl(todayBogota(), { nonNullable: true }),
    precision: new FormControl<AcquisitionDatePrecision>('EXACT', { nonNullable: true }),
    acquisitionDate: new FormControl('', { nonNullable: true }),
    cost: new FormControl<number | null>(null),
    notes: new FormControl('', { nonNullable: true })
  });
  protected readonly scopes = computed<AssetScope[]>(() => (this.store.canCreateFamily() ? ['FAMILY', 'INDIVIDUAL'] : ['INDIVIDUAL']));

  get idempotencyKey(): string {
    return this.key.current;
  }

  ngOnInit(): void {
    const asset = this.asset();
    if (asset) {
      this.form.patchValue({
        name: asset.name,
        precision: asset.acquisitionDatePrecision ?? 'EXACT',
        acquisitionDate: asset.acquisitionDate ?? '',
        cost: asset.declaredAcquisitionCost ?? null,
        notes: asset.notes ?? ''
      });
    } else {
      this.form.patchValue({ scope: this.store.canCreateFamily() ? 'FAMILY' : 'INDIVIDUAL' });
    }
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
    const name = raw.name.trim();
    const precision = raw.precision;
    const date = precision === 'UNKNOWN' ? null : raw.acquisitionDate || null;
    const cost = raw.cost == null || (raw.cost as unknown) === '' ? null : Number(raw.cost);
    const problem = this.validate(name, date, precision, cost, raw);

    if (problem) {
      this.error.set(problem);
      return;
    }
    const accountId = this.accountStore.selectedAccountId() ?? 0;
    const existing = this.asset();

    if (existing) {
      this.run(this.store.update(accountId, existing.id, { name, notes: raw.notes.trim() || null, acquisitionDate: date, acquisitionDatePrecision: precision, declaredAcquisitionCost: cost, version: existing.version }));
      return;
    }
    const ownerId = raw.scope === 'INDIVIDUAL' ? (this.store.isAdmin() ? Number(raw.owner) || null : this.store.participantId()) : null;
    this.run(
      this.store.create(accountId, {
        name,
        kind: raw.kind,
        scope: raw.scope,
        ownerParticipantId: ownerId,
        acquisitionDate: date,
        acquisitionDatePrecision: precision,
        declaredAcquisitionCost: cost,
        ownershipPercent: Number(raw.percent),
        ownershipEffectiveFrom: raw.effectiveFrom,
        notes: raw.notes.trim() || null,
        idempotencyKey: this.key.current
      })
    );
  }

  private validate(name: string, date: string | null, precision: AcquisitionDatePrecision, cost: number | null, raw: ReturnType<typeof this.form.getRawValue>): string | null {
    if (!name) {
      return 'El nombre es obligatorio.';
    }
    if (precision === 'EXACT' && date && isFutureDate(date)) {
      return 'La fecha de adquisición exacta no puede ser futura.';
    }
    if (cost != null && !(cost === 0 || isValidAmount(cost))) {
      return 'El costo declarado debe ser un importe válido con a lo sumo 2 decimales.';
    }
    if (this.asset()) {
      return null;
    }
    if (raw.scope === 'FAMILY' && !this.store.canCreateFamily()) {
      return 'Solo el administrador puede crear activos familiares.';
    }
    if (raw.scope === 'INDIVIDUAL' && this.store.isAdmin() && !Number(raw.owner)) {
      return 'Elige el titular del activo individual.';
    }
    const percent = Number(raw.percent);
    if (!(percent > 0 && percent <= 100)) {
      return 'La participación debe ser mayor que 0 y como máximo 100 %.';
    }
    if (!raw.effectiveFrom || isFutureDate(raw.effectiveFrom)) {
      return 'La fecha de la participación es obligatoria y no puede ser futura.';
    }

    return null;
  }

  private run(request$: Observable<unknown>): void {
    this.saving.set(true);
    request$.pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.key.renew();
        this.saved.emit(((result as { asset?: AssetView }).asset ?? result) as AssetView);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(assetErrorMessage(error));
        if (isAssetVersionConflict(error)) {
          this.conflict.emit();
        }
      }
    });
  }
}

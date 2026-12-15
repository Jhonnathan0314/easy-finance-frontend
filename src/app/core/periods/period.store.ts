import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import { Observable, catchError, defer, finalize, map, of, switchMap, tap, throwError } from 'rxjs';

import {
  ApiErrorResponse,
  ApplyUniformCycleRequest,
  PeriodConfigEntryDto,
  PeriodConfigResponseDto,
  PeriodLabel,
  PeriodSelection,
  ResolvedPeriod,
  ResolvedPeriodDto
} from '../../shared/models';
import { CALENDAR_PERIOD_SIGNATURE, FeatureFilterStorageService } from '../filters/feature-filter-storage.service';
import { localIsoDate, monthDateRange } from './period-dates';
import {
  CycleConfigEntry,
  addMonthsToLabel,
  labelForDateOperative,
  listPeriods,
  normalizeConfigs,
  periodFromRange,
  resolveCalendarPeriod,
  resolveOperativePeriod,
  resolveSelectionPeriod,
  spanLastPeriods
} from './period-resolver';
import { isDefinitiveRejection } from './period-errors';
import { PeriodsApiService } from './periods-api.service';

export interface ApplyOperation {
  id: number;
  request: ApplyUniformCycleRequest;
  status: 'IN_FLIGHT' | 'UNCERTAIN';
}

function sameRequest(a: ApplyUniformCycleRequest, b: ApplyUniformCycleRequest): boolean {
  return a.cycleStartDay === b.cycleStartDay && a.previewHash === b.previewHash;
}

export interface PeriodConfigState {
  accountId: number;
  mode: string | null;
  businessDate: string | null;
  currentPeriod: ResolvedPeriodDto | null;
  configs: CycleConfigEntry[];
  pendingConfig: CycleConfigEntry | null;
}

/** Modo calendario cuando el backend nuevo no está desplegado o falla. */
function calendarState(accountId: number): PeriodConfigState {
  return { accountId, mode: null, businessDate: null, currentPeriod: null, configs: [], pendingConfig: null };
}

function toEntry(dto: PeriodConfigEntryDto | null | undefined): CycleConfigEntry | null {
  if (!dto) {
    return null;
  }

  const cycleStartDay = Number(dto.cycleStartDay);
  const effectiveYear = Number(dto.effectiveYear);
  const effectiveMonth = Number(dto.effectiveMonth);

  return Number.isFinite(cycleStartDay) && Number.isFinite(effectiveYear) && Number.isFinite(effectiveMonth)
    ? { cycleStartDay, effectiveYear, effectiveMonth }
    : null;
}

export function toPeriodConfigState(accountId: number, dto: PeriodConfigResponseDto | null | undefined): PeriodConfigState {
  if (!dto || typeof dto !== 'object') {
    return calendarState(accountId);
  }

  return {
    accountId,
    mode: dto.mode ?? null,
    businessDate: dto.businessDate ?? null,
    currentPeriod: dto.currentPeriod ?? null,
    configs: (dto.configs ?? []).map(toEntry).filter((entry): entry is CycleConfigEntry => entry !== null),
    pendingConfig: toEntry(dto.pendingConfig)
  };
}

/**
 * Configuración de ciclos de la cuenta activa y utilidades de período centralizadas (EF-07).
 * Los componentes no deben reimplementar rangos de mes: usan este store.
 */
@Injectable({ providedIn: 'root' })
export class PeriodStore {
  private readonly injector = inject(Injector);
  private readonly filterStorage = inject(FeatureFilterStorageService);
  private readonly state = signal<PeriodConfigState | null>(null);
  private readonly remoteCache = new Map<string, ResolvedPeriod>();

  readonly loading = signal(false);
  readonly error = signal<ApiErrorResponse | null>(null);
  readonly config = this.state.asReadonly();

  /** Vigencias conocidas (iniciadas + pendiente), ordenadas y sin duplicados. */
  readonly entries = computed<CycleConfigEntry[]>(() => {
    const state = this.state();
    return state ? normalizeConfigs([...state.configs, ...(state.pendingConfig ? [state.pendingConfig] : [])]) : [];
  });

  /** true si alguna vigencia usa día de inicio distinto de 1 (o el backend declara modo ciclo). */
  readonly usesCycles = computed(() => {
    const state = this.state();

    if (!state) {
      return false;
    }

    return Boolean(
      state.mode?.toUpperCase().includes('CYCLE') ||
        state.currentPeriod?.periodType === 'FINANCIAL_CYCLE' ||
        this.entries().some((entry) => entry.cycleStartDay > 1)
    );
  });

  /** Firma para versionar los filtros persistidos. */
  readonly signature = computed(() => {
    const entries = this.entries();

    return entries.every((entry) => entry.cycleStartDay === 1)
      ? CALENDAR_PERIOD_SIGNATURE
      : entries.map((entry) => `${entry.cycleStartDay}-${entry.effectiveYear}${String(entry.effectiveMonth).padStart(2, '0')}`).join('_');
  });

  readonly pendingConfig = computed(() => this.state()?.pendingConfig ?? null);

  /** Etiqueta del ciclo vigente (fecha local; el ciclo operativo se calcula con las vigencias). */
  readonly currentLabel = computed<PeriodLabel>(() => this.labelForToday());

  /** Carga la configuración; nunca falla: 404/500/red se tratan como modo calendario. */
  ensureLoaded(accountId: number, force = false): Observable<PeriodConfigState> {
    const current = this.state();

    if (current && current.accountId === accountId && !force) {
      return of(current);
    }

    if (current && current.accountId !== accountId) {
      this.setState(calendarState(accountId));
    }

    this.loading.set(true);
    this.error.set(null);

    return defer(() => this.api().getPeriodConfig(accountId)).pipe(
      map((dto) => toPeriodConfigState(accountId, dto)),
      catchError(() => of(calendarState(accountId))),
      tap((state) => {
        this.setState(state);
        this.loading.set(false);
      })
    );
  }

  /**
   * Aplica el ciclo uniforme (ADMIN). Un error del PUT se propaga sin tocar el estado. Si el PUT tuvo éxito pero la recarga
   * falla, devuelve `reloaded: false` (el cambio ya está hecho; no se trata como modo calendario).
   */
  applyUniformCycle(accountId: number, request: ApplyUniformCycleRequest): Observable<{ reloaded: boolean }> {
    return defer(() => {
      const existing = this.applyOperations()[accountId];

      // Una sola aplicación por cuenta: no se envía otra mientras hay una en vuelo o sin resolver, salvo reintentar la misma solicitud
      // (misma Idempotency-Key) cuando su resultado es incierto.
      if (existing && (existing.status === 'IN_FLIGHT' || !sameRequest(existing.request, request))) {
        return throwError(() => ({ status: 409, error: { code: 'PERIOD_APPLY_PENDING' } }));
      }

      const id = ++this.operationSeq;
      this.setOperation(accountId, { id, request, status: 'IN_FLIGHT' });

      return this.api().applyUniformCycle(accountId, request).pipe(
        // Cada respuesta solo modifica el registro de SU operación (por id). Sin respuesta confiable queda INCIERTA; con éxito o
        // rechazo definitivo se resuelve. Si el llamador cancela la suscripción en vuelo, el resultado también es incierto.
        tap({
          next: () => this.settleOperation(accountId, id, null),
          error: (error: unknown) => this.settleOperation(accountId, id, isDefinitiveRejection(error) ? null : 'UNCERTAIN')
        }),
        finalize(() => this.settleOperation(accountId, id, 'UNCERTAIN', true)),
        switchMap(() => this.refreshConfig(accountId).pipe(map((reloaded) => ({ reloaded }))))
      );
    });
  }

  /** Operaciones de aplicación por cuenta: en vuelo o con resultado incierto (posiblemente confirmadas). */
  readonly applyOperations = signal<Readonly<Record<number, ApplyOperation>>>({});

  /** Solicitudes con resultado incierto, por cuenta. */
  readonly unresolvedApplies = computed<Readonly<Record<number, ApplyUniformCycleRequest>>>(() =>
    Object.fromEntries(
      Object.entries(this.applyOperations())
        .filter(([, operation]) => operation.status === 'UNCERTAIN')
        .map(([accountId, operation]) => [accountId, operation.request])
    )
  );

  private operationSeq = 0;

  private setOperation(accountId: number, operation: ApplyOperation | null): void {
    this.applyOperations.update((current) => {
      const { [accountId]: _previous, ...rest } = current;
      return operation ? { ...rest, [accountId]: operation } : rest;
    });
  }

  /** Cierra la operación `id` (null = resuelta; 'UNCERTAIN' = sin resultado confiable). Si ya no es la vigente o ya terminó, no hace nada. */
  private settleOperation(accountId: number, id: number, outcome: 'UNCERTAIN' | null, onlyIfInFlight = false): void {
    const current = this.applyOperations()[accountId];

    if (!current || current.id !== id || (onlyIfInFlight && current.status !== 'IN_FLIGHT')) {
      return;
    }

    this.setOperation(accountId, outcome ? { ...current, status: outcome } : null);
  }

  /**
   * Recarga estricta de la configuración: a diferencia de `ensureLoaded`, un fallo NO sustituye el estado por modo calendario.
   * Si mientras tanto el store pasó a otra cuenta, la respuesta de esta cuenta no lo sobrescribe.
   */
  refreshConfig(accountId: number): Observable<boolean> {
    return defer(() => this.api().getPeriodConfig(accountId)).pipe(
      map((dto) => {
        const current = this.state();

        if (!current || current.accountId === accountId) {
          this.setState(toPeriodConfigState(accountId, dto));
        }

        return true;
      }),
      catchError(() => of(false))
    );
  }

  clear(): void {
    this.applyOperations.set({});
    this.state.set(null);
    this.remoteCache.clear();
    this.error.set(null);
    this.loading.set(false);
  }

  today(): string {
    return localIsoDate(new Date());
  }

  labelForToday(): PeriodLabel {
    const today = this.today();
    const [year, month] = today.split('-').map(Number);

    if (!this.usesCycles()) {
      return { year, month };
    }

    return labelForDateOperative(today, this.entries()) ?? { year, month };
  }

  /** Resuelve el ciclo operativo de una etiqueta (síncrono, mismas reglas que el backend). */
  resolveOperative(label: PeriodLabel): ResolvedPeriod {
    return resolveOperativePeriod(label, this.entries());
  }

  /** Resolver de la preferencia de la cuenta: ciclo si la cuenta lo usa; si no, calendario. */
  resolveDefault(label: PeriodLabel): ResolvedPeriod {
    return this.usesCycles() ? this.resolveOperative(label) : resolveCalendarPeriod(label);
  }

  currentPeriod(): ResolvedPeriod {
    return this.resolveDefault(this.labelForToday());
  }

  previousPeriod(): ResolvedPeriod {
    return this.resolveDefault(addMonthsToLabel(this.labelForToday(), -1));
  }

  /** Rango de los últimos `count` períodos, terminando en el actual. */
  lastPeriodsRange(count: number): { from: string; to: string } {
    return spanLastPeriods(this.labelForToday(), count, (label) => this.resolveDefault(label));
  }

  /** Rango del período actual (para valores por defecto). */
  currentRange(): { from: string; to: string } {
    if (!this.usesCycles()) {
      const { year, month } = this.labelForToday();
      return monthDateRange(year, month);
    }

    const period = this.currentPeriod();
    return { from: period.start, to: period.end };
  }

  /** Período resuelto cuyo rango coincide exactamente con from/to (para habilitar Presupuesto vs gastos). */
  periodForRange(from: string, to: string): ResolvedPeriod | null {
    const resolvers = this.usesCycles()
      ? [(label: PeriodLabel) => this.resolveOperative(label), resolveCalendarPeriod]
      : [resolveCalendarPeriod];

    for (const resolve of resolvers) {
      const period = periodFromRange(from, to, resolve);

      if (period) {
        return period;
      }
    }

    return null;
  }

  upcomingPeriods(count: number, from: PeriodLabel = this.labelForToday()): ResolvedPeriod[] {
    return listPeriods(from, count, (label) => this.resolveDefault(label));
  }

  /** Resolución síncrona local de una selección (presentación). */
  resolveLocal(selection: PeriodSelection): ResolvedPeriod | null {
    return resolveSelectionPeriod(selection, this.entries());
  }

  /**
   * Resuelve una selección. Con ciclo operativo y vigencias configuradas consulta `periods/resolve`
   * (fuente de verdad) y cae al resolver local si la API falla; calendario y retrospectivo son locales.
   */
  resolve$(accountId: number, selection: PeriodSelection): Observable<ResolvedPeriod | null> {
    const local = this.resolveLocal(selection);

    if (!local || selection.periodType !== 'FINANCIAL_CYCLE' || !this.usesCycles() || !selection.year || !selection.month) {
      return of(local);
    }

    const key = `${accountId}|${this.signature()}|${selection.year}-${selection.month}`;
    const cached = this.remoteCache.get(key);

    if (cached) {
      return of(cached);
    }

    return defer(() =>
      this.api().resolvePeriod(accountId, { year: selection.year as number, month: selection.month as number, periodType: 'FINANCIAL_CYCLE' })
    )
      .pipe(
        map((dto) => normalizeResolved(dto, local)),
        tap((period) => this.remoteCache.set(key, period)),
        catchError(() => of(local))
      );
  }

  private setState(state: PeriodConfigState): void {
    this.remoteCache.clear();
    this.state.set(state);
    this.filterStorage.setPeriodSignature(state.accountId, this.signature());
  }

  private api(): PeriodsApiService {
    return this.injector.get(PeriodsApiService);
  }
}

function normalizeResolved(dto: ResolvedPeriodDto, fallback: ResolvedPeriod): ResolvedPeriod {
  if (!dto || !dto.start || !dto.end) {
    return fallback;
  }

  return {
    year: dto.year ?? fallback.year,
    month: dto.month ?? fallback.month,
    start: dto.start,
    end: dto.end,
    days: dto.days ?? fallback.days,
    periodType: dto.periodType ?? fallback.periodType,
    transition: dto.transition ?? fallback.transition
  };
}

export function toApiError(error: unknown): ApiErrorResponse {
  if (error && typeof error === 'object' && 'error' in error) {
    const maybeHttpError = error as { error?: unknown; status?: number; statusText?: string; url?: string | null };
    const body = maybeHttpError.error;

    if (body && typeof body === 'object' && 'code' in body && 'message' in body) {
      return body as ApiErrorResponse;
    }

    return {
      timestamp: new Date().toISOString(),
      status: maybeHttpError.status ?? 0,
      error: maybeHttpError.statusText ?? 'Error',
      code: 'HTTP_ERROR',
      message: 'No fue posible completar la solicitud.',
      path: maybeHttpError.url ?? '',
      correlationId: null,
      details: []
    };
  }

  return {
    timestamp: new Date().toISOString(),
    status: 0,
    error: 'Error',
    code: 'UNKNOWN_ERROR',
    message: 'No fue posible completar la solicitud.',
    path: '',
    correlationId: null,
    details: []
  };
}

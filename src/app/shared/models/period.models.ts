/** Tipos de período (Anexo A.1). CALENDAR_MONTH es el valor histórico por defecto. */
export type PeriodType = 'CALENDAR_MONTH' | 'FINANCIAL_CYCLE' | 'RETROSPECTIVE_CYCLE';

export interface PeriodLabel {
  year: number;
  month: number;
}

/** Período resuelto: etiqueta (mes de cierre) + rango inclusivo YYYY-MM-DD. */
export interface ResolvedPeriod extends PeriodLabel {
  start: string;
  end: string;
  days: number;
  periodType: PeriodType;
  transition: boolean;
}

/** Forma del backend (campos opcionales por compatibilidad). */
export interface ResolvedPeriodDto extends PeriodLabel {
  start: string;
  end: string;
  days?: number | null;
  periodType?: PeriodType | null;
  transition?: boolean | null;
}

export interface PeriodConfigEntryDto {
  id?: number | null;
  cycleStartDay: number;
  effectiveYear: number;
  effectiveMonth: number;
  createdAt?: string | null;
}

export interface PeriodConfigResponseDto {
  accountId?: number;
  mode?: string | null;
  businessDate?: string | null;
  currentPeriod?: ResolvedPeriodDto | null;
  configs?: PeriodConfigEntryDto[] | null;
  pendingConfig?: PeriodConfigEntryDto | null;
}

/** CICLOS-01 F2: un único día de inicio para todo el historial; `previewHash` viene de la vista previa. */
export interface ApplyUniformCycleRequest {
  cycleStartDay: number;
  previewHash: string;
}

export interface UniformBudgetWindowChange {
  budgetId: number;
  year: number;
  month: number;
  fromType: PeriodType | string;
  fromStart: string;
  fromEnd: string;
  toType: PeriodType | string;
  toStart: string;
  toEnd: string;
}

export interface UniformImpactMove {
  impactId: number;
  debtId: number;
  /** ACTIVE, PAID o CANCELLED. */
  status: string;
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  targetBudgetExists: boolean;
  installmentDate: string;
  /** COHERENCE: su presupuesto no contenía la fecha de la cuota. REANCHORED: se reubica por el nuevo ciclo. */
  reason: 'COHERENCE' | 'REANCHORED' | string;
}

export interface UniformExecutionByLabel {
  year: number;
  month: number;
  executedBefore: number;
  executedAfter: number;
}

export interface UniformBlocker {
  code: string;
  message?: string | null;
}

/** Respuesta de `GET /period-config/preview?day=`: solo lectura, no escribe nada. */
export interface UniformPreviewDto {
  accountId: number;
  currentDay: number | null;
  uniform: boolean;
  targetDay: number;
  alreadyApplied: boolean;
  budgetChanges: UniformBudgetWindowChange[];
  impactMoves: UniformImpactMove[];
  normalizedImpacts: number;
  budgetsToCreate: string[];
  executionByLabel: UniformExecutionByLabel[];
  explicitIncomeAssignments: number;
  cycleOccurrencesToRegenerate: number;
  staleBudgetAlertsToRemove: number;
  blockers: UniformBlocker[];
  previewHash: string;
  /** CICLOS-01 R1: false mientras la aplicación del ciclo uniforme esté deshabilitada por configuración del backend. */
  applyEnabled?: boolean;
}

/** Selección de período de la interfaz. year/month pueden ser null cuando el selector es opcional. */
export interface PeriodSelection {
  periodType: PeriodType;
  year: number | null;
  month: number | null;
  cycleStartDay: number;
}

export interface PeriodsListParams {
  count?: number;
  periodType?: PeriodType;
  cycleStartDay?: number;
  endYear?: number;
  endMonth?: number;
}

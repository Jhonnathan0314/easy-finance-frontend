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

export interface PutPeriodConfigRequest {
  cycleStartDay: number;
  effectiveYear: number;
  effectiveMonth: number;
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

export type BudgetAdaptationAction = 'REPLACE_EMPTY' | 'REVIEW_WITH_PLAN' | 'TRANSITION_SHORT_MANUAL';

export interface BudgetAdaptationProposalItem {
  budgetId?: number | null;
  year: number;
  month: number;
  currentStart?: string | null;
  currentEnd?: string | null;
  proposedStart?: string | null;
  proposedEnd?: string | null;
  hasExecution: boolean;
  hasManualSubBudgets: boolean;
  plannedTotal?: number | null;
  suggestedAction?: BudgetAdaptationAction | string | null;
  conflicts: string[];
}

export interface BudgetAdaptationProposalParams {
  cycleStartDay: number;
  effectiveYear: number;
  effectiveMonth: number;
}

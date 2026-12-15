import { CurrencyCode } from './common.models';
import { IncomeStatus } from './enums';
import { PeriodType } from './period.models';

/** CICLOS-01 F1: base del filtro de período (ASSIGNED por defecto; RECEIVED = solo por fecha de recepción). */
export type IncomePeriodBasis = 'ASSIGNED' | 'RECEIVED';

export type FinancialPeriodMode = 'AUTO' | 'EXPLICIT';

/** AUTO limpia la asignación; EXPLICIT exige year (2000–2100) y month (1–12) = etiqueta (mes de cierre). */
export interface FinancialPeriodInput {
  mode: FinancialPeriodMode;
  year?: number;
  month?: number;
}

export interface IncomeFinancialPeriod {
  year: number;
  month: number;
  source: FinancialPeriodMode;
  windowStart: string;
  windowEnd: string;
}

export interface IncomeSuggestedPeriod {
  year: number;
  month: number;
}

export interface AssignIncomePeriodRequest {
  financialPeriod: FinancialPeriodInput;
}

export interface BulkAssignIncomePeriodRequest {
  incomeIds: number[];
  financialPeriod: FinancialPeriodInput;
}

export interface BulkAssignIncomePeriodResult {
  updated: number;
  totalAmount: number;
  byPeriod: Array<{ year: number; month: number; count: number; totalAmount: number }>;
}

export interface IncomeListFilters {
  /** Por defecto ASSIGNED; solo se envía con año+mes. */
  basis?: IncomePeriodBasis | null;
  year?: number | null;
  month?: number | null;
  /** EF-07: opcionales; sin ellos el backend usa mes calendario. */
  periodType?: PeriodType | null;
  cycleStartDay?: number | null;
  from?: string | null;
  to?: string | null;
  search?: string | null;
  categoryIds?: number[] | null;
  participantId?: number | null;
  status?: IncomeStatus | null;
  page?: number | null;
  size?: number | null;
  sort?: string | null;
}

export interface CreateIncomeRequest {
  categoryId: number;
  description: string;
  amount: number;
  incomeDate: string;
  participantId?: number | null;
  /** EF-08: cuenta financiera destino (opcional; solo líquidas activas, fecha posterior a su apertura). */
  financialAccountId?: number | null;
  /** Ausente = automático. */
  financialPeriod?: FinancialPeriodInput;
}

export interface UpdateIncomeRequest {
  categoryId: number;
  description: string;
  amount: number;
  incomeDate: string;
  participantId?: number | null;
  financialAccountId?: number | null;
  /** Ausente = sin cambios; `{mode:'AUTO'}` limpia la asignación. */
  financialPeriod?: FinancialPeriodInput;
}

export interface DuplicateIncomeRequest {
  incomeDate: string;
  amount?: number | null;
  description?: string | null;
}

export interface IncomeResponse {
  id: number;
  accountId: number;
  categoryId: number;
  participantId: number;
  description: string;
  amount: number;
  currency: CurrencyCode;
  incomeDate: string;
  status: IncomeStatus;
  createdAt: string;
  updatedAt: string;
  /** EF-08: cuenta financiera destino; null/ausente si no se asignó. */
  financialAccountId?: number | null;
  /** CICLOS-01 F1: fecha efectiva de recepción (= incomeDate). */
  receivedDate?: string;
  /** Período efectivo y su ventana según la configuración vigente. */
  financialPeriod?: IncomeFinancialPeriod | null;
  /** Período automático para la fecha de recepción. */
  suggestedPeriod?: IncomeSuggestedPeriod | null;
}

export type IncomeResponseDto = IncomeResponse;

import { CurrencyCode } from './common.models';
import { IncomeStatus } from './enums';
import { PeriodType } from './period.models';

export interface IncomeListFilters {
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
}

export interface UpdateIncomeRequest {
  categoryId: number;
  description: string;
  amount: number;
  incomeDate: string;
  participantId?: number | null;
  financialAccountId?: number | null;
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
}

export type IncomeResponseDto = IncomeResponse;

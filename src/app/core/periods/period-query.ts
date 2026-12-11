import { PeriodType } from '../../shared/models';

/** Parámetros opcionales de período para analíticas, ingresos y exportaciones (Anexo A.3). */
export interface PeriodQuery {
  periodType?: PeriodType | null;
  cycleStartDay?: number | null;
}

/**
 * Convierte a parámetros HTTP. En calendario (valor por defecto del backend) no se envía nada, de modo que
 * las peticiones son idénticas a las anteriores a EF-07; `cycleStartDay` solo acompaña al modo retrospectivo.
 */
export function periodQueryParams(query: PeriodQuery | null | undefined): Record<string, string | number | undefined> {
  if (!query?.periodType || query.periodType === 'CALENDAR_MONTH') {
    return {};
  }

  return {
    periodType: query.periodType,
    cycleStartDay: query.periodType === 'RETROSPECTIVE_CYCLE' ? (query.cycleStartDay ?? undefined) : undefined
  };
}

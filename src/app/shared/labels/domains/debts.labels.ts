/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */
import { CapitalCashNoneReason } from '../../models';

export const CASH_NONE_REASON_LABELS: Readonly<Record<CapitalCashNoneReason, string>> = {
  ALREADY_RECORDED_ELSEWHERE: 'Ya lo registré en otro lugar (como ingreso)',
  NON_CASH: 'No hubo dinero (sin movimiento de caja)',
  HISTORICAL_PRE_REGISTRATION: 'Histórico anterior al registro en Easy Finance'
};


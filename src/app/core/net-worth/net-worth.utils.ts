import { copText } from '../liquidity/liquidity.utils';
import { NetWorthView, NetWorthWarning } from '../../shared/models';
import { formatMoney } from '../../shared/format/format';
import { warningFallback } from '../errors/error-text';
import { CHANGE_EXPLANATION_LABELS, NET_WORTH_WARNING_TEXTS } from '../../shared/labels/domains/net-worth.labels';

export { copText };

export const NET_WORTH_LABEL = 'Patrimonio total';
/** Nombre explícito de la magnitud alternativa cuando la liquidez no es calculable: nunca se presenta como «patrimonio total». */
export const EXCLUDING_LIQUIDITY_LABEL = 'Patrimonio sin liquidez';
export const EXCLUDING_LIQUIDITY_LIMITATION =
  'No se pudo calcular la liquidez (falta registrar o completar saldos de apertura en Cuentas financieras), por eso no hay patrimonio total. La cifra «Patrimonio sin liquidez» es otra magnitud: activos no financieros + por cobrar − deudas − tarjetas, sin sumar el dinero disponible. No es comparable con el patrimonio total.';
export const FUNDS_NOTE = 'Fondos reservados: ya están dentro de la liquidez; es una reserva, no dinero adicional, y no se suma de nuevo.';
export const NOT_COMPUTABLE = 'No calculable';


export function netWorthWarningText(warning: NetWorthWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return NET_WORTH_WARNING_TEXTS[code] ?? warningFallback(code, message, 'Aviso del cálculo de patrimonio.');
}

export function money(value: number | null | undefined): string {
  return value == null ? NOT_COMPUTABLE : formatMoney(value, { fractionDigits: 2 });
}

/** `true` cuando hay patrimonio total (la liquidez es calculable). */
export function hasTotal(view: Pick<NetWorthView, 'totalNetWorth'> | null | undefined): boolean {
  return view?.totalNetWorth != null;
}




export function changeExplanationLabel(item: { code: string; message?: string | null }): string {
  return CHANGE_EXPLANATION_LABELS[item.code] ?? warningFallback(item.code, item.message, 'Explicación del cambio');
}

/** Líneas con etiqueta conocida y valor presente, en el orden del diccionario (nunca «ajuste» ni líneas desconocidas sin etiqueta propia). */
export function changeLines(source: Record<string, number | undefined> | null | undefined, labels: Readonly<Record<string, string>>): Array<{ key: string; label: string; amount: number }> {
  return Object.keys(labels)
    .filter((key) => typeof source?.[key] === 'number')
    .map((key) => ({ key, label: labels[key], amount: source![key] as number }));
}

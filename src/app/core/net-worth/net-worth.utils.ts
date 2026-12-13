import { copText } from '../liquidity/liquidity.utils';
import { NetWorthView, NetWorthWarning } from '../../shared/models';

export { copText };

export const NET_WORTH_LABEL = 'Patrimonio total';
/** Nombre explícito de la magnitud alternativa cuando la liquidez no es calculable: nunca se presenta como «patrimonio total». */
export const EXCLUDING_LIQUIDITY_LABEL = 'Patrimonio sin liquidez';
export const EXCLUDING_LIQUIDITY_LIMITATION =
  'No se pudo calcular la liquidez (falta registrar o completar saldos de apertura en Liquidez), por eso no hay patrimonio total. La cifra «Patrimonio sin liquidez» es otra magnitud: activos no financieros + por cobrar − deudas − tarjetas, sin sumar el dinero disponible. No es comparable con el patrimonio total.';
export const FUNDS_NOTE = 'Fondos reservados: ya están dentro de la liquidez; es una reserva, no dinero adicional, y no se suma de nuevo.';
export const NOT_COMPUTABLE = 'No calculable';

export const NET_WORTH_WARNING_TEXTS: Readonly<Record<string, string>> = {
  LIQUIDITY_NOT_COMPUTABLE: 'La liquidez no es calculable: no hay patrimonio total, solo el patrimonio sin liquidez.',
  NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12: 'No hay activos no financieros reconocidos: registra tus activos y su valoración para incluirlos.',
  OTHER_LIABILITIES_NOT_MODELED: 'Otros pasivos (por ejemplo impuestos por pagar o garantías) no se modelan por diseño y no están en la cifra.',
  ASSETS_NOT_RECOGNIZED: 'Hay activos sin valoración: no suman al patrimonio (no se cuentan como cero).',
  ASSET_VALUATION_STALE: 'Hay activos con valoración desactualizada.',
  CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12: 'Puede haber adquisiciones de activos aún sin clasificar: se cuentan como consumo hasta que las clasifiques en Activos.'
};

export function netWorthWarningText(warning: NetWorthWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return NET_WORTH_WARNING_TEXTS[code] ?? message ?? 'Aviso del cálculo de patrimonio.';
}

export function money(value: number | null | undefined): string {
  return value == null ? NOT_COMPUTABLE : copText(value);
}

/** `true` cuando hay patrimonio total (la liquidez es calculable). */
export function hasTotal(view: Pick<NetWorthView, 'totalNetWorth'> | null | undefined): boolean {
  return view?.totalNetWorth != null;
}

export const CHANGE_FLOW_LABELS: Readonly<Record<string, string>> = {
  operatingIncome: 'Ingresos operativos',
  financialIncome: 'Ingreso financiero',
  economicConsumption: 'Consumo económico (se resta)',
  capitalizedInvestment: 'Inversión capitalizada en activos',
  nonMonetary: 'Efectos no monetarios (capital retenido)',
  disposalProceedsReceived: 'Recibido por ventas de activos'
};

export const CHANGE_VALUATION_LABELS: Readonly<Record<string, string>> = {
  recognition: 'Reconocimiento de activos (primera valoración)',
  revaluation: 'Revalorización',
  ownershipAdjustment: 'Ajuste de participación',
  disposal: 'Venta de activos (baja del valor en libros)'
};

export const CHANGE_EXPLANATION_LABELS: Readonly<Record<string, string>> = {
  UNASSIGNED_MOVEMENTS: 'Movimientos sin cuenta financiera asignada',
  MOVEMENTS_NOT_COVERED_BY_BALANCES: 'Movimientos que los saldos no cubren (sin fecha exacta o anteriores a la apertura)',
  NON_CASH_MOVEMENTS: 'Movimientos sin efecto de caja'
};

export function changeExplanationLabel(item: { code: string; message?: string | null }): string {
  return CHANGE_EXPLANATION_LABELS[item.code] ?? item.message ?? item.code;
}

/** Líneas con etiqueta conocida y valor presente, en el orden del diccionario (nunca «ajuste» ni líneas desconocidas sin etiqueta propia). */
export function changeLines(source: Record<string, number | undefined> | null | undefined, labels: Readonly<Record<string, string>>): Array<{ key: string; label: string; amount: number }> {
  return Object.keys(labels)
    .filter((key) => typeof source?.[key] === 'number')
    .map((key) => ({ key, label: labels[key], amount: source![key] as number }));
}

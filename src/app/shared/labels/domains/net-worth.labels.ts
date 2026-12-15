/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */

export const NET_WORTH_WARNING_TEXTS: Readonly<Record<string, string>> = {
  LIQUIDITY_NOT_COMPUTABLE: 'La liquidez no es calculable: no hay patrimonio total, solo el patrimonio sin liquidez.',
  NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12: 'No hay activos no financieros reconocidos: registra tus activos y su valoración para incluirlos.',
  OTHER_LIABILITIES_NOT_MODELED: 'Otros pasivos (por ejemplo impuestos por pagar o garantías) no se modelan por diseño y no están en la cifra.',
  ASSETS_NOT_RECOGNIZED: 'Hay activos sin valoración: no suman al patrimonio (no se cuentan como cero).',
  ASSET_VALUATION_STALE: 'Hay activos con valoración desactualizada.',
  CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12: 'Puede haber adquisiciones de activos aún sin clasificar: se cuentan como consumo hasta que las clasifiques en Activos.'
};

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


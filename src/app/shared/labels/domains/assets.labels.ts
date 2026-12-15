/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */
import { CapitalizationTreatment } from '../../models';

export const ASSET_KIND_LABELS: Readonly<Record<string, string>> = {
  REAL_ESTATE: 'Inmueble',
  LAND: 'Lote o terreno',
  VEHICLE: 'Vehículo',
  MOVABLE: 'Bien mueble',
  BUSINESS_INTEREST: 'Participación en un negocio',
  OTHER: 'Otro'
};

export { SCOPE_LABELS } from './common.labels';

export const ASSET_STATE_LABELS: Readonly<Record<string, string>> = { ACTIVE: 'Activo', DISPOSED: 'Vendido', ARCHIVED: 'Archivado' };

export const RECOGNITION_LABELS: Readonly<Record<string, string>> = {
  RECOGNIZED: 'Reconocido',
  NOT_RECOGNIZED: 'Sin reconocer',
  DISPOSED: 'Vendido'
};

export const RECOGNITION_HINTS: Readonly<Record<string, string>> = {
  NOT_RECOGNIZED: 'Sin reconocer: aún no tiene una valoración (o una participación vigente), por eso no suma al patrimonio. No es un valor cero.',
  DISPOSED: 'Vendido: la participación llegó a 0 % tras una venta.'
};

export const VALUATION_METHOD_LABELS: Readonly<Record<string, string>> = {
  PURCHASE_COST: 'Costo de compra',
  APPRAISAL: 'Avalúo profesional',
  COMMERCIAL_ESTIMATE: 'Estimación comercial',
  CADASTRAL: 'Avalúo catastral',
  MARKET_REFERENCE: 'Referencia de mercado',
  USER_DECLARED: 'Declarado por el usuario'
};

export const TREATMENT_LABELS: Readonly<Record<string, string>> = {
  ACQUISITION: 'Adquisición',
  IMPROVEMENT: 'Mejora',
  MAINTENANCE: 'Mantenimiento'
};

/** Definiciones en lenguaje claro de cada tratamiento. */
export const TREATMENT_DEFINITIONS: Readonly<Record<CapitalizationTreatment, string>> = {
  ACQUISITION: 'Adquisición: el gasto fue la compra del activo (por ejemplo la cuota inicial o el precio). Deja de contar como consumo y pasa a ser inversión en un activo.',
  IMPROVEMENT: 'Mejora: el gasto aumenta la vida útil o la capacidad del activo (por ejemplo una remodelación). Deja de contar como consumo y suma al costo, pero NO sube el valor comercial hasta que registres una nueva valoración.',
  MAINTENANCE: 'Mantenimiento: el gasto conserva el activo tal como está (por ejemplo una reparación o un servicio). Solo lo asocia al activo: sigue siendo consumo y no cambia el costo ni el valor.'
};

export const ORIGIN_LABELS: Readonly<Record<string, string>> = { INITIAL: 'Inicial', ADJUSTMENT: 'Ajuste', DISPOSAL: 'Venta' };

export const RECORD_STATUS_LABELS: Readonly<Record<string, string>> = { ACTIVE: 'Vigente', CANCELLED: 'Anulada', REPLACED: 'Reemplazada' };

export const ASSET_WARNING_TEXTS: Readonly<Record<string, string>> = {
  NO_VALUATION: 'El activo todavía no tiene valoración: no suma al patrimonio hasta que registres una.',
  VALUATION_STALE: 'La última valoración está desactualizada. Considera registrar una nueva.',
  INVESTMENT_NOT_YET_VALUED: 'Hay mejoras o adquisiciones posteriores a la última valoración. No suben el valor comercial hasta que registres una nueva valoración.'
};


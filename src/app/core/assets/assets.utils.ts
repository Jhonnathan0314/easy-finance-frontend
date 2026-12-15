import { IdempotencyKeyHolder, copText, isFutureDate, isValidAmount, newIdempotencyKey, todayBogota } from '../funds/funds.utils';
import { AssetKind, AssetScope, AssetView, CapitalizationTreatment, DisposalView, ValuationMethod } from '../../shared/models';
import { UNKNOWN_TEXT, formatDate, formatMoney, formatPercent } from '../../shared/format/format';
import { ASSET_KIND_LABELS, ASSET_STATE_LABELS, ASSET_WARNING_TEXTS, RECOGNITION_HINTS, RECOGNITION_LABELS, RECORD_STATUS_LABELS, SCOPE_LABELS, TREATMENT_LABELS, VALUATION_METHOD_LABELS } from '../../shared/labels/domains/assets.labels';

export { IdempotencyKeyHolder, copText, isFutureDate, isValidAmount, newIdempotencyKey, todayBogota };

export const ASSET_KINDS = Object.keys(ASSET_KIND_LABELS) as AssetKind[];
export const VALUATION_METHODS = Object.keys(VALUATION_METHOD_LABELS) as ValuationMethod[];
export const TREATMENT_OPTIONS: CapitalizationTreatment[] = ['ACQUISITION', 'IMPROVEMENT', 'MAINTENANCE'];

/** Nota §12-J: lo capitalizado después de la última valoración nunca sube el valor comercial. */
export const VALUE_NOTE =
  'El valor comercial es siempre la última valoración declarada. Las mejoras y adquisiciones registradas después NO lo suben: se muestran aparte hasta que registres una nueva valoración.';
export const COST_BLOCK_NOTE = 'Costo de adquisición, mejoras capitalizadas y costo total son informativos; no forman parte del patrimonio. El valor comercial es otra cifra.';

export function labelOf(map: Readonly<Record<string, string>>, value: string | null | undefined, fallback = UNKNOWN_TEXT): string {
  return (value && map[value]) || fallback;
}
export const kindLabel = (v: string | null | undefined) => labelOf(ASSET_KIND_LABELS, v, 'Activo');
export const scopeLabel = (v: string | null | undefined) => labelOf(SCOPE_LABELS, v);
export const stateLabel = (v: string | null | undefined) => labelOf(ASSET_STATE_LABELS, v);
export const recognitionLabel = (v: string | null | undefined) => labelOf(RECOGNITION_LABELS, v);
export const methodLabel = (v: string | null | undefined) => labelOf(VALUATION_METHOD_LABELS, v);
export const treatmentLabel = (v: string | null | undefined) => labelOf(TREATMENT_LABELS, v);
export const statusLabel = (v: string | null | undefined) => labelOf(RECORD_STATUS_LABELS, v);

export function recognitionBadgeClass(recognition: string): string {
  return recognition === 'RECOGNIZED' ? 'badge ok' : recognition === 'DISPOSED' ? 'badge muted' : 'badge warn';
}

export function money(value: number | null | undefined): string {
  return formatMoney(value, { fractionDigits: 2 });
}

/** Porcentaje con coma decimal; sin redondeo agresivo. */
export function percentText(value: number | null | undefined): string {
  return formatPercent(value);
}

/** Valor atribuible = última valoración × participación. Es el que suma al patrimonio; `null` si el activo no está reconocido. */
export function valueText(asset: Pick<AssetView, 'attributableValue' | 'recognition'>): string {
  return asset.recognition === 'RECOGNIZED' && asset.attributableValue != null ? copText(asset.attributableValue) : recognitionHint(asset.recognition);
}

export function recognitionHint(recognition: string): string {
  return RECOGNITION_HINTS[recognition] ?? 'Sin valor';
}

/** Antigüedad de la valoración (meses) con aviso de vencida; nunca inventa una fecha. */
export function ageText(commercial: { valuationDate: string; ageMonths: number | null; stale: boolean } | null | undefined): string {
  if (!commercial) {
    return 'Sin valoración';
  }
  const months = commercial.ageMonths;
  const age = months == null ? '' : months === 0 ? ' (de este mes)' : ` (hace ${months} ${months === 1 ? 'mes' : 'meses'})`;

  return `Valoración del ${formatDate(commercial.valuationDate)}${age}${commercial.stale ? ' · desactualizada' : ''}`;
}

export interface AssetActor {
  isAdmin: boolean;
  active: boolean;
  participantId: number | null;
}

/** ADMIN gestiona todos los activos; MEMBER solo los INDIVIDUAL propios; cuenta archivada: nada. */
export function canManageAsset(actor: AssetActor, asset: Pick<AssetView, 'scope' | 'ownerParticipantId'>): boolean {
  if (!actor.active) {
    return false;
  }

  return actor.isAdmin || (asset.scope === 'INDIVIDUAL' && actor.participantId != null && asset.ownerParticipantId === actor.participantId);
}

export function canCreateScope(actor: AssetActor, scope: AssetScope): boolean {
  return actor.active && (actor.isAdmin || scope === 'INDIVIDUAL');
}

/** Valor en libros de la venta = última valoración × porcentaje vendido (vista previa; el servidor congela el suyo). */
export function carryingPreview(valuationAmount: number | null | undefined, disposedPercent: number | null | undefined): number | null {
  if (valuationAmount == null || disposedPercent == null || !Number.isFinite(valuationAmount) || !Number.isFinite(disposedPercent)) {
    return null;
  }

  return Math.round(valuationAmount * disposedPercent) / 100;
}

export interface DisposalOutcome {
  kind: 'GAIN' | 'LOSS' | 'EVEN';
  /** Parte del valor en libros que se recupera (nunca mayor que lo recibido). */
  recovery: number;
  /** Ganancia (positiva) o pérdida (negativa) frente al valor en libros. */
  gainLoss: number;
}

/** recuperación de valor = min(recibido, valor en libros); ganancia/pérdida = recibido − valor en libros. */
export function disposalOutcome(proceeds: number, carrying: number): DisposalOutcome {
  const gainLoss = Math.round((proceeds - carrying) * 100) / 100;

  return { kind: gainLoss > 0 ? 'GAIN' : gainLoss < 0 ? 'LOSS' : 'EVEN', recovery: Math.min(proceeds, carrying), gainLoss };
}

export function disposalOutcomeText(d: Pick<DisposalView, 'recoveryOfValue' | 'gainLoss'>): string {
  const base = `Recuperación de valor: ${copText(d.recoveryOfValue)}`;

  return d.gainLoss > 0 ? `${base} · Ganancia: ${copText(d.gainLoss)}` : d.gainLoss < 0 ? `${base} · Pérdida: ${copText(Math.abs(d.gainLoss))}` : `${base} · Sin ganancia ni pérdida`;
}

/** Lista tolerante: el backend puede devolver un arreglo o una página `{content}`. */
export function asList<T>(value: T[] | { content?: T[] } | null | undefined): T[] {
  return Array.isArray(value) ? value : value?.content ?? [];
}


export function assetWarningText(warning: { code: string; message?: string | null }): string {
  return ASSET_WARNING_TEXTS[warning.code] ?? 'Aviso de datos del activo.';
}

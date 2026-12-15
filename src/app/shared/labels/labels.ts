import { UNKNOWN_TEXT } from '../format/format';
import { SCOPE_LABELS } from './domains/common.labels';

/**
 * Traducciones de enumeraciones por dominio. Los códigos del backend no cambian: aquí solo se decide qué se muestra.
 * Regla: una persona usuaria nunca ve un código técnico (`ON_HOLD`) ni texto en inglés. Un código sin traducción se
 * muestra como «Valor no reconocido» (y avisa en consola en desarrollo) para detectarlo, en lugar de filtrarse a pantalla.
 */
export const UNRECOGNIZED_TEXT = 'Valor no reconocido';

export type LabelMap = Readonly<Record<string, string>>;

const GOAL_STATE: LabelMap = { ACTIVE: 'Activa', PAUSED: 'Pausada', ACHIEVED: 'Cumplida', CLOSED: 'Cerrada' };
const GOAL_PRIORITY: LabelMap = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', CRITICAL: 'Crítica' };
const GOAL_ACHIEVEMENT: LabelMap = {
  FULFILLED: 'Objetivo alcanzado',
  ACHIEVED_WITHDRAWN: 'Cumplida y con el dinero retirado',
  IN_PROGRESS: 'En progreso',
  NO_TARGET: 'Sin objetivo definido',
  NOT_STARTED: 'Sin avance'
};
const GOAL_CHANGE: LabelMap = { INITIAL: 'Creación', UPDATE: 'Actualización', PAUSE: 'Pausada', RESUME: 'Reanudada', ACHIEVE: 'Marcada como cumplida', CLOSE: 'Cerrada', REOPEN: 'Reabierta', TRANSITION: 'Cambio de estado' };
const SUGGESTION_STATUS: LabelMap = { ACTIVE: 'Vigente', SUSPENDED: 'Suspendido', SUSPENDIDA: 'Suspendido', NONE: 'Sin aporte sugerido', ACHIEVED: 'Meta cumplida' };

const PROJECT_STATE: LabelMap = { PLANNED: 'Planificado', COMPLETED: 'Completado', CANCELLED: 'Cancelado', DRAFT: 'Borrador', ACTIVE: 'Activo', ON_HOLD: 'En pausa', CLOSED: 'Cerrado', ARCHIVED: 'Archivado' };
const PROJECT_ROLE: LabelMap = { TARGET: 'Activo objetivo', RELATED: 'Relacionado', IMPROVEMENT: 'Mejora' };
const PROJECT_SOURCE: LabelMap = { OWN_FUNDS: 'Recursos propios', FUND: 'Fondo', DEBT: 'Deuda' };
const PROJECT_REVISION: LabelMap = { INITIAL: 'Presupuesto inicial', ADJUSTMENT: 'Ajuste', REPLAN: 'Replanificación', UPDATE: 'Actualización' };
const PROJECT_LINE: LabelMap = { DIRECT: 'Directa', CONTINGENCY: 'Contingencia' };

const ALERT_STATE: LabelMap = { UNREAD: 'Sin leer', READ: 'Leída', SNOOZED: 'Pospuesta', DISMISSED: 'Descartada', RESOLVED: 'Resuelta' };
const ALERT_KIND: LabelMap = {
  DEBT_DUE: 'Vencimiento de deuda',
  CARD_DUE: 'Pago de tarjeta próximo',
  BUDGET_THRESHOLD: 'Presupuesto cerca del límite',
  PROJECT_THRESHOLD: 'Proyecto cerca del límite',
  FORECAST_DEFICIT: 'Déficit proyectado'
};
const ALERT_SEVERITY: LabelMap = { INFO: 'Informativa', WARNING: 'Advertencia', CRITICAL: 'Crítica' };
const ALERT_BASIS: LabelMap = { CONFIRMED: 'Confirmado', ESTIMATED: 'Estimado', UNKNOWN: UNKNOWN_TEXT };
const RECURRENCE_STATE: LabelMap = { ACTIVE: 'Activa', PAUSED: 'Pausada', CLOSED: 'Cerrada' };
const RECURRENCE_FREQUENCY: LabelMap = { WEEKLY: 'Semanal', BIWEEKLY: 'Quincenal', MONTHLY: 'Mensual', BIMONTHLY: 'Bimestral', QUARTERLY: 'Trimestral', YEARLY: 'Anual', CYCLE: 'Por ciclo financiero' };
const OCCURRENCE_STATE: LabelMap = { PLANNED: 'Programada', DUE: 'Por confirmar', PENDING: 'Pendiente', CONFIRMED: 'Confirmada', CONFIRMED_EXTERNALLY: 'Confirmada por otro medio', SKIPPED: 'Omitida', CANCELLED: 'Cancelada' };
const DIGEST_FREQUENCY: LabelMap = { NONE: 'Sin resumen', DAILY: 'Diario', WEEKLY: 'Semanal', MONTHLY: 'Mensual' };

const COMPLETENESS: LabelMap = { COMPLETE: 'Completo', PARTIAL: 'Parcial', INCOMPLETE: 'Incompleto', UNKNOWN: UNKNOWN_TEXT, NOT_COMPUTABLE: 'No calculable' };
const REPORT_SECTION: LabelMap = { ECONOMIC: 'Resultado económico', CASH: 'Caja', POSITION: 'Posición financiera', CATEGORIES: 'Categorías', DEBTS: 'Deudas', RECEIVABLES: 'Cuentas por cobrar', PROJECTS: 'Proyectos', CARDS: 'Tarjetas de crédito', BUDGETS: 'Presupuestos' };
const REPORT_SECTION_STATUS: LabelMap = { APPLIED: 'Incluida', NOT_REQUESTED: 'No aplica', NOT_APPLICABLE: 'No aplica' };
const SCOPE: LabelMap = SCOPE_LABELS;

/** Entidades y acciones de los eventos de auditoría (`ENTIDAD_ACCION`). */
const AUDIT_ENTITY: LabelMap = {
  ACCOUNT: 'Cuenta', ASSET: 'Activo', BUDGET: 'Presupuesto', CATEGORY: 'Categoría', COUNTERPARTY: 'Contraparte', DEBT: 'Deuda', EXPENSE: 'Gasto',
  FUND: 'Fondo', INCOME: 'Ingreso', PROJECT: 'Proyecto', RECEIVABLE: 'Cuenta por cobrar', RECONCILIATION: 'Conciliación', RECURRENCE: 'Recurrencia',
  STATEMENT: 'Extracto', SAVINGS_GOAL: 'Meta de ahorro', ALERTS: 'Alertas', TRANSFER: 'Transferencia', PAYMENT_METHOD: 'Medio de pago',
  FINANCIAL_ACCOUNT: 'Cuenta financiera', CARD: 'Tarjeta', MEMBER: 'Miembro', PERIOD: 'Período', VALUATION: 'Valoración', DISPOSAL: 'Venta'
};
const AUDIT_ACTION: LabelMap = {
  CREATED: 'Creación', UPDATED: 'Actualización', CANCELLED: 'Anulación', CLOSED: 'Cierre', CONFIRMED: 'Confirmación', ATTACHED: 'Vinculación',
  PAUSE: 'Pausa', PAUSED: 'Pausa', RESUME: 'Reanudación', REOPEN: 'Reapertura', ACHIEVE: 'Cumplimiento', CLOSE: 'Cierre', REFRESHED: 'Actualización',
  DELETED: 'Eliminación', ARCHIVED: 'Archivo', VOIDED: 'Anulación', REPLACED: 'Reemplazo', RECORDED: 'Registro', REGISTERED: 'Registro'
};

export const LABEL_DOMAINS = {
  goalState: GOAL_STATE,
  goalPriority: GOAL_PRIORITY,
  goalAchievement: GOAL_ACHIEVEMENT,
  goalChange: GOAL_CHANGE,
  suggestionStatus: SUGGESTION_STATUS,
  projectState: PROJECT_STATE,
  projectRole: PROJECT_ROLE,
  projectSource: PROJECT_SOURCE,
  projectRevision: PROJECT_REVISION,
  projectLine: PROJECT_LINE,
  alertState: ALERT_STATE,
  alertKind: ALERT_KIND,
  alertSeverity: ALERT_SEVERITY,
  alertBasis: ALERT_BASIS,
  recurrenceState: RECURRENCE_STATE,
  recurrenceFrequency: RECURRENCE_FREQUENCY,
  occurrenceState: OCCURRENCE_STATE,
  digestFrequency: DIGEST_FREQUENCY,
  completeness: COMPLETENESS,
  reportSection: REPORT_SECTION,
  reportSectionStatus: REPORT_SECTION_STATUS,
  scope: SCOPE
} as const satisfies Record<string, LabelMap>;

export type LabelDomain = keyof typeof LABEL_DOMAINS;

const TECHNICAL_CODE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

function reportMissing(domain: string, code: string): void {
  // `ngDevMode` es una variable global de Angular, ausente en producción.
  if (typeof ngDevMode !== 'undefined' && ngDevMode) {
    console.warn(`[labels] Sin traducción para «${code}» en el dominio «${domain}».`);
  }
}

/**
 * Traduce un código del dominio indicado. `null`/`undefined`/vacío → «Sin información».
 * Un código técnico sin traducción nunca se muestra crudo.
 */
export function labelFor(domain: LabelDomain, code: unknown): string {
  if (typeof code !== 'string' || code === '') {
    return UNKNOWN_TEXT;
  }

  const label = (LABEL_DOMAINS[domain] as LabelMap)[code];
  if (label) {
    return label;
  }

  if (TECHNICAL_CODE.test(code)) {
    reportMissing(domain, code);
    return UNRECOGNIZED_TEXT;
  }

  return code;
}

/** `EXPENSE_CREATED` → «Gasto · Creación» (sin concordancia de género). Entidades o acciones desconocidas no se muestran en inglés. */
export function auditEventLabel(eventType: string | null | undefined): string {
  if (!eventType) {
    return UNKNOWN_TEXT;
  }

  const entities = Object.keys(AUDIT_ENTITY).sort((a, b) => b.length - a.length);
  const entity = entities.find((key) => eventType === key || eventType.startsWith(`${key}_`));
  if (!entity) {
    reportMissing('auditEvent', eventType);
    return UNRECOGNIZED_TEXT;
  }

  const action = eventType.slice(entity.length + 1);
  const actionLabel = AUDIT_ACTION[action];
  if (!action) {
    return AUDIT_ENTITY[entity];
  }
  if (!actionLabel) {
    reportMissing('auditEvent', eventType);
    return `${AUDIT_ENTITY[entity]} · ${UNRECOGNIZED_TEXT}`;
  }

  return `${AUDIT_ENTITY[entity]} · ${actionLabel}`;
}

export function auditEntityLabel(aggregateType: string | null | undefined): string {
  if (!aggregateType) {
    return UNKNOWN_TEXT;
  }

  return AUDIT_ENTITY[aggregateType] ?? (reportMissing('auditEntity', aggregateType), UNRECOGNIZED_TEXT);
}

declare const ngDevMode: boolean | undefined;

import type { IconName } from '../../shared/ui/icon.component';

export interface NavigationItem {
  label: string;
  /** Segmento(s) bajo `/app/accounts/:id`; `null` apunta a la lista de cuentas. */
  segment: string | string[] | null;
  icon: IconName;
  /** Prefijos de ruta (bajo la cuenta) que pertenecen a otro ítem y no deben activar este. */
  excludeSegments?: string[][];
}

export interface NavigationGroup {
  id: string;
  label: string;
  items: NavigationItem[];
}

/**
 * Menú principal agrupado por tarea. Cada funcionalidad con pantalla propia debe tener una entrada accesible aquí
 * (o estar enlazada desde su pantalla padre: p. ej. el cierre de tarjeta desde Gastos).
 */
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    id: 'inicio',
    label: 'Inicio',
    items: [
      { label: 'Mis cuentas', segment: null, icon: 'home' },
      { label: 'Acciones rápidas', segment: 'quick-actions', icon: 'bolt' },
      { label: 'Resumen general', segment: 'dashboard', icon: 'summary' },
      { label: 'Miembros de la cuenta', segment: ['settings', 'members'], icon: 'members' }
    ]
  },
  {
    id: 'dia-a-dia',
    label: 'Día a día',
    items: [
      { label: 'Ingresos', segment: 'income', icon: 'income' },
      { label: 'Gastos', segment: 'expenses', icon: 'expense' },
      { label: 'Presupuestos', segment: 'budgets', icon: 'budget' }
    ]
  },
  {
    id: 'deudas-cobros',
    label: 'Deudas y cobros',
    items: [
      { label: 'Deudas', segment: 'debts', icon: 'debt' },
      { label: 'Cuentas por cobrar', segment: 'receivables', icon: 'receivable' },
      { label: 'Tarjetas de crédito', segment: 'cards', icon: 'card' }
    ]
  },
  {
    id: 'dinero-patrimonio',
    label: 'Dinero y patrimonio',
    items: [
      { label: 'Cuentas financieras', segment: 'liquidity', icon: 'bank' },
      { label: 'Fondos', segment: 'funds', icon: 'funds', excludeSegments: [['funds', 'goals']] },
      { label: 'Metas de ahorro', segment: ['funds', 'goals'], icon: 'goal' },
      { label: 'Activos', segment: 'assets', icon: 'assets' },
      { label: 'Patrimonio neto', segment: 'net-worth', icon: 'netWorth' },
      { label: 'Proyectos', segment: 'projects', icon: 'project' }
    ]
  },
  {
    id: 'analisis-avisos',
    label: 'Análisis y avisos',
    items: [
      { label: 'Consulta financiera', segment: 'analytics', icon: 'search' },
      { label: 'Flujos financieros', segment: 'financial-flows', icon: 'flows' },
      { label: 'Proyecciones financieras', segment: 'forecasts', icon: 'forecast' },
      { label: 'Alertas', segment: 'alerts', icon: 'bell' }
    ]
  },
  {
    id: 'datos',
    label: 'Datos y control',
    items: [
      { label: 'Catálogos', segment: 'catalogs', icon: 'tag' },
      { label: 'Importaciones', segment: 'imports', icon: 'import' },
      { label: 'Exportaciones', segment: 'exports', icon: 'export' },
      { label: 'Auditoría', segment: 'audit', icon: 'audit' }
    ]
  }
];

export function itemSegments(item: NavigationItem): string[] {
  return item.segment === null ? [] : Array.isArray(item.segment) ? item.segment : [item.segment];
}

/**
 * ¿La URL pertenece a este ítem? Compara por segmentos completos (no por prefijo de texto) y respeta las exclusiones:
 * "Fondos" no se marca dentro de `funds/goals`, que es "Metas de ahorro".
 */
export function isItemActive(item: NavigationItem, url: string): boolean {
  const path = url.split(/[?#]/)[0].split('/').filter(Boolean);
  const base = path[0] === 'app' && path[1] === 'accounts' ? path.slice(2) : null;

  if (!base) {
    return false;
  }
  if (item.segment === null) {
    return base.length === 0 || !/^\d+$/.test(base[0]);
  }
  if (base.length < 2 || !/^\d+$/.test(base[0])) {
    return false;
  }

  const rest = base.slice(1);
  const startsWith = (prefix: string[]) => prefix.every((segment, index) => rest[index] === segment);

  return startsWith(itemSegments(item)) && !(item.excludeSegments ?? []).some(startsWith);
}

export function activeGroupId(url: string): string | null {
  return NAVIGATION_GROUPS.find((group) => group.items.some((item) => isItemActive(item, url)))?.id ?? null;
}

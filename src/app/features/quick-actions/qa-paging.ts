import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

/** Tope de seguridad de páginas que cargan los selectores de Acciones rápidas (100 registros por página). */
export const QA_MAX_PAGES = 50;

export interface QaPage<T> {
  page: number;
  items: T[];
  totalPages: number;
  totalElements: number;
}

export interface QaAllPages<T> {
  items: T[];
  /** Se alcanzó el tope de páginas. */
  truncated: boolean;
  /** Elementos distintos recibidos < total declarado por el servidor (paginación solapada o datos cambiantes). */
  incomplete: boolean;
}

/** Une listas por id conservando el primer valor. */
export function mergeById<T extends { id: number }>(...lists: T[][]): T[] {
  const seen = new Map<number, T>();
  for (const list of lists) {
    for (const item of list) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }

  return Array.from(seen.values());
}

/** Carga todas las páginas (secuencialmente) de un listado paginado, hasta QA_MAX_PAGES. Deduplica por id y detecta listas incompletas. */
export function loadAllPages<T extends { id: number }>(fetchPage: (page: number) => Observable<QaPage<T>>, maxPages = QA_MAX_PAGES): Observable<QaAllPages<T>> {
  return fetchPage(0).pipe(
    expand((current) => (current.page + 1 < current.totalPages && current.page + 1 < maxPages ? fetchPage(current.page + 1) : EMPTY)),
    reduce(
      (acc, current) => ({ items: [...acc.items, ...current.items], truncated: current.totalPages > maxPages, total: current.totalElements }),
      { items: [] as T[], truncated: false, total: 0 }
    ),
    map((result) => {
      const items = mergeById(result.items);

      return { items, truncated: result.truncated, incomplete: !result.truncated && items.length < result.total };
    })
  );
}

/** Texto comparable para el buscador: minúsculas y sin tildes. */
export function searchKey(text: string | null | undefined): string {
  return (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Buscador mínimo a partir del cual se muestra el campo de búsqueda. */
export const QA_SEARCH_THRESHOLD = 8;

/** Esc dentro de un formulario oficial lo gestiona el propio formulario; el panel solo reacciona fuera de él. */
export function isInsideForm(event: Event): boolean {
  const target = event.target as HTMLElement | null;

  return !!target?.closest?.('form');
}

import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

/** Tope de seguridad de páginas que cargan los selectores de Acciones rápidas (100 registros por página). */
export const QA_MAX_PAGES = 50;

export interface QaPage<T> {
  page: number;
  items: T[];
  totalPages: number;
}

export interface QaAllPages<T> {
  items: T[];
  truncated: boolean;
}

/** Carga todas las páginas (secuencialmente) de un listado paginado, hasta QA_MAX_PAGES. */
export function loadAllPages<T>(fetchPage: (page: number) => Observable<QaPage<T>>, maxPages = QA_MAX_PAGES): Observable<QaAllPages<T>> {
  return fetchPage(0).pipe(
    expand((current) => (current.page + 1 < current.totalPages && current.page + 1 < maxPages ? fetchPage(current.page + 1) : EMPTY)),
    reduce(
      (acc, current) => ({ items: [...acc.items, ...current.items], truncated: current.totalPages > maxPages }),
      { items: [] as T[], truncated: false }
    ),
    map((result) => result)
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

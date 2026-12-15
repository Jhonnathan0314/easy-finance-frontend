import { FUNDS_STYLES } from '../funds/funds-styles';

/** Estilos de la sección Activos y Patrimonio (EF-12): reutiliza los de Fondos/Liquidez y añade lo mínimo propio. */
export const ASSETS_STYLES = `${FUNDS_STYLES}
  .figure.value { border-color: var(--color-accent); }
  .figure.cost { border-style: dashed; }
  .tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; }
  .tabs button[aria-selected='true'] { background: var(--color-accent); color: var(--color-on-accent); border-color: var(--color-accent); }
  .definitions { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.25rem; font-size: 0.85rem; color: var(--color-text-secondary); }
  .pick { display: grid; grid-template-columns: auto 1fr auto; gap: 0.5rem; align-items: center; }
`;

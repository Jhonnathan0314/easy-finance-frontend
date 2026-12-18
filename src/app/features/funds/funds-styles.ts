import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';

/** Estilos de la sección Fondos (EF-10): reutiliza los de Liquidez y añade lo mínimo propio. */
export const FUNDS_STYLES = `${LIQUIDITY_STYLES}
  .figure.reserve dd { color: var(--color-text-secondary); }
  .figure.over dd { color: var(--color-error-text); }
  .meter { height: 0.5rem; border-radius: 999px; background: var(--color-border); overflow: hidden; }
  .meter > span { display: block; height: 100%; background: var(--color-accent); }
  .figure dd.compact { font-size: 1rem; line-height: 1.3; }
  .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; border-bottom: 1px solid var(--color-border); padding-bottom: 0.5rem; }
  .tab { border: 1px solid var(--color-border-strong); border-radius: 6px; background: var(--color-bg-panel); color: var(--color-text); padding: 0.45rem 0.75rem; font: inherit; cursor: pointer; }
  .tab:disabled { opacity: 0.55; cursor: not-allowed; }
  .tab.active { border-color: var(--color-accent); background: var(--color-info-bg); color: var(--color-accent-hover); font-weight: 700; }
  .cancelled { opacity: 0.65; text-decoration: line-through; }
  ul.plain { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.2rem; }
`;

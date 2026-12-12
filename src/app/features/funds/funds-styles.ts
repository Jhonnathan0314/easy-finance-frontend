import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';

/** Estilos de la sección Fondos (EF-10): reutiliza los de Liquidez y añade lo mínimo propio. */
export const FUNDS_STYLES = `${LIQUIDITY_STYLES}
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.75rem; align-items: end; }
  .form-grid .wide { grid-column: 1 / -1; }
  .field { display: grid; gap: 0.2rem; }
  .figure.reserve dd { color: var(--color-text-secondary); }
  .figure.over dd { color: var(--color-error-text); }
  .meter { height: 0.5rem; border-radius: 999px; background: var(--color-border); overflow: hidden; }
  .meter > span { display: block; height: 100%; background: var(--color-accent); }
  .cancelled { opacity: 0.65; text-decoration: line-through; }
  ul.plain { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.2rem; }
`;

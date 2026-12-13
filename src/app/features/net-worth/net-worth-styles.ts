import { ASSETS_STYLES } from '../assets/assets-styles';

/** Estilos de Patrimonio (EF-12): reutiliza los de Activos/Fondos/Liquidez. */
export const NET_WORTH_STYLES = `${ASSETS_STYLES}
  .figure.alt { border-style: dashed; border-color: var(--color-warning-border); }
  .notes { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.2rem; }
`;

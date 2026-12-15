/** Estilos compartidos de la sección Liquidez (EF-08). Reutilizan las variables de tema existentes; no hay sistema de diseño nuevo. */
export const LIQUIDITY_STYLES = `
  :host { display: block; }
  h2 { margin: 0; font-size: 1.2rem; }
  h3 { margin: 0; font-size: 1.05rem; }
  .meta, .hint { color: var(--color-text-secondary); font-size: 0.85rem; margin: 0; }
  .notice { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
  .info { border: 1px solid var(--color-border); background: var(--color-info-bg); color: var(--color-info-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
  .error { border: 1px solid var(--color-error-border); background: var(--color-error-bg); color: var(--color-error-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
  .success { border: 1px solid var(--color-success-border); background: var(--color-success-bg); color: var(--color-success-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
  .form-error { color: var(--color-error-text); margin: 0; font-size: 0.9rem; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .stack { display: grid; gap: 0.75rem; }
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.75rem; margin: 0; }
  .figure { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
  .figure dt { color: var(--color-text-secondary); font-size: 0.85rem; }
  .figure dd { margin: 0.15rem 0 0; font-weight: 700; font-size: 1.4rem; overflow-wrap: anywhere; }
  .figure small { display: block; color: var(--color-text-secondary); font-weight: 400; font-size: 0.8rem; }
  .figure.liability { border-style: dashed; }
  .figure.net { border-color: var(--color-accent); }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--color-border); vertical-align: top; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.1rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
  .badge.muted { background: var(--color-border); color: var(--color-text-secondary); }
  .badge.warn { background: var(--color-warning-bg); color: var(--color-warning-text); border: 1px solid var(--color-warning-border); }
  .badge.ok { background: var(--color-success-bg); color: var(--color-success-text); }
  .badge.bad { background: var(--color-error-bg); color: var(--color-error-text); }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
  .neg { color: var(--color-error-text); }
  fieldset { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.6rem 0.75rem; }
  legend { font-weight: 700; padding: 0 0.3rem; }
  .segmented { display: inline-flex; gap: 0.25rem; }
  .segmented button[aria-pressed='true'] { background: var(--color-accent); color: var(--color-on-accent); border-color: var(--color-accent); }
  .pager { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  @media (max-width: 640px) { .summary { grid-template-columns: 1fr; } .figure dd { font-size: 1.2rem; } }
`;

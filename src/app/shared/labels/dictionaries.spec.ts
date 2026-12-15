import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';
import * as assets from './domains/assets.labels';
import * as cards from './domains/cards.labels';
import * as debts from './domains/debts.labels';
import * as flows from './domains/financial-flows.labels';
import * as funds from './domains/funds.labels';
import * as liquidity from './domains/liquidity.labels';
import * as netWorth from './domains/net-worth.labels';
import * as receivables from './domains/receivables.labels';

/** Revisa todos los diccionarios de texto (`*_LABELS`, `*_TEXTS`, `*_HINTS`) de `shared/labels/domains`: español con tildes, sin códigos técnicos ni inglés. */
const MODULES: Record<string, Record<string, unknown>> = { common: { COMMON_ERROR_TEXT_LABELS: COMMON_ERROR_TEXT } as Record<string, unknown>, assets, cards, debts, flows, funds, liquidity, netWorth, receivables };
const SUSPECT = /\b(Loading|Status|Preview|Cashflow|Dashboard|Total filas|Categoria|Descripcion|Configuracion|Analisis|Revision|Informacion|Gestion|Previsualizacion|credito|debito|Periodo|Numero|Maximo|Minimo|Pagina)\b/;
const TECHNICAL = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/;
const EF_TICKET = /\bEF-\d+\b/;

describe('domain label dictionaries', () => {
  for (const [moduleName, exports] of Object.entries(MODULES)) {
    for (const [name, value] of Object.entries(exports)) {
      if (!/_(LABELS|TEXTS|HINTS)$/.test(name) || typeof value !== 'object' || value === null) {
        continue;
      }

      it(`${moduleName}.${name} is clean Spanish`, () => {
        const entries: Array<[string, string]> = Array.isArray(value) ? (value as Array<[string, string]>).map(([field, text]) => [field, text]) : Object.entries(value as Record<string, string>);

        for (const [code, label] of entries) {
          expect(typeof label).withContext(`${name}.${code}`).toBe('string');
          expect(label.trim()).withContext(`${name}.${code}`).not.toBe('');
          expect(label).withContext(`${name}.${code}`).not.toMatch(SUSPECT);
          expect(label).withContext(`${name}.${code}`).not.toMatch(TECHNICAL);
          expect(label).withContext(`${name}.${code}`).not.toMatch(EF_TICKET);
        }
      });
    }
  }
});

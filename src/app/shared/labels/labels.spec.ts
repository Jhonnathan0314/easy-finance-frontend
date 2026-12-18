import { LABEL_DOMAINS, UNRECOGNIZED_TEXT, auditEntityLabel, auditEventLabel, labelFor } from './labels';
import { enumLabel } from '../ui/enum-labels';

describe('labels', () => {
  it('translates by domain and never leaks codes', () => {
    expect(labelFor('projectState', 'ON_HOLD')).toBe('En pausa');
    expect(labelFor('alertSeverity', 'CRITICAL')).toBe('Crítica');
    expect(labelFor('alertState', 'SNOOZED')).toBe('Pospuesta');
    expect(labelFor('scope', 'FAMILY')).toBe('Familiar');
  });

  it('separates missing from unrecognised values', () => {
    expect(labelFor('projectState', null)).toBe('Sin información');
    expect(labelFor('projectState', undefined)).toBe('Sin información');
    expect(labelFor('projectState', 'SOMETHING_NEW')).toBe(UNRECOGNIZED_TEXT);
    spyOn(console, 'warn');
    labelFor('projectState', 'OTHER_NEW');
    expect(console.warn).toHaveBeenCalled();
  });

  it('keeps free text untouched', () => {
    expect(labelFor('projectState', 'Texto libre')).toBe('Texto libre');
  });

  it('composes audit event names in Spanish', () => {
    expect(auditEventLabel('EXPENSE_CREATED')).toBe('Gasto · Creación');
    expect(auditEventLabel('SAVINGS_GOAL_ACHIEVE')).toBe('Meta de ahorro · Cumplimiento');
    expect(auditEventLabel('RECURRENCE_PAUSED')).toBe('Recurrencia · Pausa');
    expect(auditEventLabel('ASSET_REVALUED')).toBe('Activo · Valor no reconocido');
    expect(auditEntityLabel('SAVINGS_GOAL')).toBe('Meta de ahorro');
    expect(auditEventLabel('UNKNOWN_THING')).toBe(UNRECOGNIZED_TEXT);
  });

  it('has Spanish-only text with proper accents in every dictionary', () => {
    const suspects = /\b(Loading|Error|Status|Total filas|Categoria|Descripcion|Configuracion|Analisis|Revision|Informacion|Gestion|Previsualizacion|credito|debito)\b/i;

    for (const [domain, map] of Object.entries(LABEL_DOMAINS)) {
      for (const [code, label] of Object.entries(map)) {
        expect(label).withContext(`${domain}.${code}`).not.toMatch(suspects);
        expect(label).withContext(`${domain}.${code}`).not.toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/);
      }
    }
  });

  it('enumLabel does not expose technical codes either', () => {
    expect(enumLabel('ACTIVE')).toBe('Activo');
    expect(enumLabel('COP')).toBe('COP');
    expect(enumLabel(null)).toBe('');
  });
});

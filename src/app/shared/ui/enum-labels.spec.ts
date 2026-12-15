import { enumLabel } from './enum-labels';

describe('enumLabel', () => {
  it('translates known enum values to spanish labels', () => {
    expect(enumLabel('ACTIVE')).toBe('Activo');
    expect(enumLabel('ACCOUNT_ADMIN')).toBe('Administrador');
    expect(enumLabel('INSTALLMENT')).toBe('En cuotas');
  });

  it('never exposes unknown technical codes and keeps plain text', () => {
    expect(enumLabel('SOME_FUTURE_ENUM')).toBe('Valor no reconocido');
    expect(enumLabel('Texto libre')).toBe('Texto libre');
  });

  it('returns empty string for nullish values', () => {
    expect(enumLabel(null)).toBe('');
    expect(enumLabel(undefined)).toBe('');
  });

  it('labels the EF-04 financial states in Spanish', () => {
    expect(enumLabel('PENDING')).toBe('Pendiente');
    expect(enumLabel('PARTIALLY_PAID')).toBe('Parcialmente pagada');
    expect(enumLabel('SETTLED')).toBe('Liquidada');
    expect(enumLabel('NO_ACTIVE_OBLIGATION')).toBe('Sin obligación vigente');
    expect(enumLabel('REQUIRES_REVIEW')).toBe('Requiere revisión');
  });
});

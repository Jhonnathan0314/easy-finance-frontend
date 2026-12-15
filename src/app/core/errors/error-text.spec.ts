import { GENERIC_ERROR_TEXT, looksEnglish, serverMessageOrGeneric, warningFallback } from './error-text';

describe('error-text', () => {
  it('detects english messages and keeps spanish ones', () => {
    expect(looksEnglish('The idempotencyKey was already used')).toBeTrue();
    expect(looksEnglish('Account not found or access denied')).toBeTrue();
    expect(looksEnglish('Máximo 12 secciones.')).toBeFalse();
    expect(looksEnglish('El presupuesto no existe')).toBeFalse();
  });

  it('never shows an english server message', () => {
    expect(serverMessageOrGeneric('X', 'The fund was modified by someone else')).toBe(GENERIC_ERROR_TEXT);
    expect(serverMessageOrGeneric('X', 'Máximo 12 secciones.')).toBe('Máximo 12 secciones.');
    expect(serverMessageOrGeneric('X', null, 'Otro texto')).toBe('Otro texto');
  });

  it('keeps the code visible for untranslated warnings', () => {
    expect(warningFallback('SOME_WARNING', 'Partial coverage because of the data', 'Aviso del cálculo.')).toBe('Aviso del cálculo. (código SOME_WARNING)');
    expect(warningFallback('SOME_WARNING', 'Cobertura parcial por datos.', 'Aviso del cálculo.')).toBe('Cobertura parcial por datos.');
  });
});

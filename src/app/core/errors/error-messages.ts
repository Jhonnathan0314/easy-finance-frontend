import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE, interestOnlyMessage } from '../../features/debts/interest-only/interest-only-errors';
import { reconciliationMessage } from '../../features/debts/reconciliation/reconciliation-messages';
import { receivableMessage } from '../../features/receivables/receivable-errors';
import { RECORD_REFERENCED_BY_CARD_MESSAGE, cardMessage, isCardsPath } from '../cards/cards-errors';
import { assetMessage, assetReferenceMessage, isAssetsPath } from '../assets/assets-errors';
import { fundMessage, fundReferenceMessage, isFundsPath } from '../funds/funds-errors';
import { flowsMessage, isFlowsPath } from '../financial-flows/financial-flows.utils';
import { isLiquidityPath, liquidityMessage } from '../liquidity/liquidity-errors';
import { serverMessageOrGeneric } from './error-text';

/**
 * Traducción única de un error del backend a texto en español, por código estable y ruta del recurso.
 * Es la cadena que usa el aviso global; las pantallas que muestran su propio error pueden reutilizarla.
 * Un código desconocido nunca muestra el inglés del servidor (ver `serverMessageOrGeneric`).
 */
export function resolveErrorMessage(error: { code: string; message: string; path?: string }): string {
  return (
    (isCardsPath(error.path) ? cardMessage(error.code) : null) ??
    (isAssetsPath(error.path) ? assetMessage(error.code) : null) ??
    assetReferenceMessage(error.code) ??
    (isFundsPath(error.path) ? fundMessage(error.code) : null) ??
    fundReferenceMessage(error.code) ??
    (error.code === 'RECORD_REFERENCED_BY_CARD' ? RECORD_REFERENCED_BY_CARD_MESSAGE : null) ??
    (isFlowsPath(error.path) ? flowsMessage(error.code) : null) ??
    (isLiquidityPath(error.path) ? liquidityMessage(error.code) : null) ??
    (/\/(receivables|counterparties)(\/|\?|$)/.test(error.path ?? '') ? receivableMessage(error.code) : null) ??
    interestOnlyMessage(error.code) ??
    reconciliationMessage(error.code) ??
    (error.path?.includes('/debts') ? GENERAL_DEBT_MESSAGES[error.code] : undefined) ??
    (error.path?.includes('/debts') ? GENERIC_ERROR_MESSAGE : serverMessageOrGeneric(error.code, error.message))
  );
}

import { signal } from '@angular/core';

import {
  CounterpartyView,
  PreviewResult,
  RecMovementView,
  ReceivableView,
  ReceivablesSummary,
  TermsView
} from '../../shared/models';

export const counterparty: CounterpartyView = {
  id: 7,
  name: 'Tercero Uno',
  relationship: 'FRIEND',
  notes: 'Nota sintética',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z'
};

export const originalTerms: TermsView = {
  id: 31,
  receivableId: 5,
  versionNumber: 1,
  logicalPosition: 1,
  scope: 'ORIGINAL',
  scheduleKind: 'FIXED_INSTALLMENTS',
  agreedInstallmentCount: 12,
  installmentAmount: 450000,
  periodicity: 'MONTHLY',
  interestPolicy: 'NONE',
  statedPeriodicRate: null,
  effective: { date: null, precision: 'UNKNOWN' },
  reason: 'Pacto verbal',
  notes: null,
  status: 'ACTIVE',
  voidedAt: null,
  voidReason: null,
  replacesVersionId: null,
  createdAt: '2026-01-02T00:00:00Z'
};

export const receivable: ReceivableView = {
  id: 5,
  counterpartyId: 7,
  counterpartyName: 'Tercero Uno',
  ownerParticipantId: 2,
  name: 'Préstamo sintético',
  description: null,
  notes: null,
  state: 'ACTIVE',
  amounts: {
    reportedOriginalPrincipal: 6000000,
    openingPrincipal: 4000000,
    disbursedPrincipalRegistered: 1000000,
    recoveredPrincipalRegistered: 1250000.5,
    interestCollectedRegistered: 80000,
    outstandingPrincipal: 3749999.5,
    priorRecoveryInferred: { amount: 1000000, evidence: 'INFERRED', informational: true, label: 'Diferencia histórica inferida' }
  },
  originated: { date: '2024-03-01', precision: 'MONTH' },
  ledgerRevision: 3,
  cancelledAt: null,
  cancelReason: null,
  originalTerms,
  currentTerms: originalTerms,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
  generatedAt: '2026-01-02T00:00:00Z'
};

export const unknownDateReceivable: ReceivableView = {
  ...receivable,
  id: 6,
  name: 'Sin fecha',
  originated: { date: null, precision: 'UNKNOWN' },
  originalTerms: null,
  currentTerms: null,
  amounts: { ...receivable.amounts, recoveredPrincipalRegistered: 0, reportedOriginalPrincipal: null, priorRecoveryInferred: null }
};

export function movement(overrides: Partial<RecMovementView> = {}): RecMovementView {
  return {
    id: 11,
    receivableId: 5,
    type: 'COLLECTION',
    capitalAmount: 250000.5,
    interestAmount: 20000,
    date: { date: '2026-02-10', precision: 'EXACT' },
    cashEffect: 'CASH_INFLOW',
    cashNoneReason: null,
    paymentMethodId: 3,
    participantId: 2,
    status: 'ACTIVE',
    cancelKind: null,
    cancelledAt: null,
    cancelReason: null,
    replacesMovementId: null,
    notes: null,
    cashIncludedInGeneralCashflow: false,
    createdAt: '2026-02-10T00:00:00Z',
    cashReferenceKind: null,
    cashReferenceId: null,
    cashReferenceText: null,
    ...overrides
  };
}

export const previewResult: PreviewResult = {
  valid: true,
  resultingOutstandingPrincipal: 3500000,
  resultingState: 'ACTIVE',
  warnings: ['CHRONOLOGY_INCONCLUSIVE'],
  cashEffectNotice: 'Aviso del servidor',
  previewHash: 'hash-abc-123',
  ledgerRevision: 3,
  generatedAt: '2026-02-10T00:00:00Z'
};

export const summary: ReceivablesSummary = {
  current: {
    generatedAt: '2026-02-10T00:00:00Z',
    label: 'Saldos registrados',
    notLiquidity: true,
    totals: {
      openingPrincipal: 4000000,
      disbursedPrincipalRegistered: 1000000,
      recoveredPrincipalRegistered: 1250000.5,
      interestCollectedRegistered: 80000,
      outstandingPrincipal: 3749999.5,
      receivablesCount: { active: 2, paid: 1, cancelled: 0 }
    },
    byCounterparty: []
  },
  periodMovements: {
    from: '2026-01-01',
    to: '2026-12-10',
    includedInGeneralCashflow: false,
    confirmedTotals: { disbursementsRegistered: 0, principalRecoveredRegistered: 0, interestCollectedRegistered: 0 },
    months: [{ period: '2026-02', approximate: true, amounts: { disbursementsRegistered: 0, principalRecoveredRegistered: 250000.5, interestCollectedRegistered: 20000 }, byCashEffect: [] }],
    yearOnlyWithinRange: { movementsCount: 1, amounts: { disbursementsRegistered: 0, principalRecoveredRegistered: 0, interestCollectedRegistered: 0 } },
    partialOverlapWithRange: { movementsCount: 0, amounts: { disbursementsRegistered: 0, principalRecoveredRegistered: 0, interestCollectedRegistered: 0 } },
    undated: { movementsCount: 2, amounts: { disbursementsRegistered: 0, principalRecoveredRegistered: 0, interestCollectedRegistered: 0 } }
  }
};

export function httpError(status: number, code?: string): unknown {
  return { status, error: code ? { code, message: 'English server message' } : null };
}

export function accountStoreStub(status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE') {
  return {
    selectedAccountId: signal(1),
    selectedAccount: signal({ id: 1, name: 'Cuenta sintética', status }),
    selectedAccountArchived: signal(status === 'ARCHIVED')
  };
}

export function text(fixture: { nativeElement: unknown }): string {
  return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
}

export function setValue(root: HTMLElement, selector: string, value: string): void {
  const element = root.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector);
  expect(element).withContext(selector).toBeTruthy();
  element!.value = value;
  element!.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

export function clickButton(root: HTMLElement, selector: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  expect(element).withContext(selector).toBeTruthy();
  element!.click();
}

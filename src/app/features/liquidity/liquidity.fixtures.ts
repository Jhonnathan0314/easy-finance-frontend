import { signal } from '@angular/core';
import { of } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import {
  AccountLine,
  BalanceView,
  DataQualityView,
  FinancialAccountView,
  LiquidityView,
  ReconciliationPreviewView,
  ReconciliationView,
  TransferView
} from '../../core/liquidity/liquidity.models';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, PaymentMethodResponseDto } from '../../shared/models';

export const ADMIN_PARTICIPANT = 7;
export const MEMBER_PARTICIPANT = 9;

export function fa(partial: Partial<FinancialAccountView> & Pick<FinancialAccountView, 'id' | 'name' | 'kind'>): FinancialAccountView {
  return {
    accountId: 1,
    accountClass: partial.kind === 'CREDIT_CARD' ? 'LIABILITY' : 'LIQUID',
    ownerParticipantId: ADMIN_PARTICIPANT,
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
    ...partial
  };
}

export const bank = fa({ id: 11, name: 'Bancolombia', kind: 'BANK_ACCOUNT' });
export const cash = fa({ id: 12, name: 'Efectivo', kind: 'CASH' });
export const card = fa({ id: 13, name: 'Visa', kind: 'CREDIT_CARD' });
export const shared = fa({ id: 14, name: 'Caja hogar', kind: 'CASH', ownerParticipantId: null });
export const memberBank = fa({ id: 15, name: 'Nequi', kind: 'DIGITAL_WALLET', ownerParticipantId: MEMBER_PARTICIPANT });
export const memberCash = fa({ id: 16, name: 'Efectivo Ana', kind: 'CASH', ownerParticipantId: MEMBER_PARTICIPANT });
export const allAccounts = [bank, cash, card, shared, memberBank, memberCash];

export const members: AccountMemberResponseDto[] = [
  { participantId: ADMIN_PARTICIPANT, email: 'admin@example.com', displayName: 'Admin', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' },
  { participantId: MEMBER_PARTICIPANT, email: 'ana@example.com', displayName: 'Ana', role: 'ACCOUNT_MEMBER', status: 'ACTIVE', joinedAt: '' }
];

export const paymentMethods: PaymentMethodResponseDto[] = [
  { id: 101, accountId: 1, name: 'Débito Bancolombia', description: null, type: 'DEBIT_CARD', status: 'ACTIVE', createdAt: '', updatedAt: '' },
  { id: 102, accountId: 1, name: 'Visa crédito', description: null, type: 'CREDIT_CARD', status: 'ACTIVE', createdAt: '', updatedAt: '' }
];

export function line(partial: Partial<AccountLine> & Pick<AccountLine, 'financialAccountId' | 'name' | 'kind'>): AccountLine {
  return { ownerParticipantId: ADMIN_PARTICIPANT, status: 'OK', balanceDate: '2026-12-14', balance: 0, ...partial };
}

export const liquidityView: LiquidityView = {
  asOf: '2026-12-10',
  period: null,
  view: 'FAMILY',
  participantId: null,
  liquid: [
    line({ financialAccountId: 11, name: 'Bancolombia', kind: 'BANK_ACCOUNT', balance: 1_000_000 }),
    line({ financialAccountId: 12, name: 'Efectivo', kind: 'CASH', balance: 200_000 }),
    line({ financialAccountId: 14, name: 'Caja hogar', kind: 'CASH', ownerParticipantId: null, balance: 50_000 })
  ],
  liquidTotal: 1_250_000,
  byOwner: [{ ownerParticipantId: ADMIN_PARTICIPANT, total: 1_200_000 }],
  household: [line({ financialAccountId: 14, name: 'Caja hogar', kind: 'CASH', ownerParticipantId: null, balance: 50_000 })],
  householdTotal: 50_000,
  cardLiabilities: [line({ financialAccountId: 13, name: 'Visa', kind: 'CREDIT_CARD', balance: 300_000 })],
  liabilityTotal: 300_000,
  liquidNetPosition: 950_000,
  cardLiabilityBasis: 'ALL_CARD_CHARGES',
  unassigned: { count: 3, amount: -45_000, inflows: 0, outflows: -45_000 },
  unassignedCardCharges: { count: 0, amount: 0 },
  completeness: 'PARTIAL',
  structuralWarnings: [],
  dataWarnings: [{ code: 'UNASSIGNED_MOVEMENTS', message: 'unassigned' }],
  limitations: [{ code: 'UNASSIGNED_MOVEMENTS', message: 'unassigned', details: { count: 3, net: -45_000 } }]
};

export const balanceView: BalanceView = {
  financialAccountId: 11,
  name: 'Bancolombia',
  kind: 'BANK_ACCOUNT',
  accountClass: 'LIQUID',
  asOf: '2026-12-10',
  balanceDate: '2026-12-14',
  openingAmount: 1_000_000,
  inflows: 500_000,
  outflows: -100_000,
  transfersIn: 0,
  transfersOut: -50_000,
  charges: null,
  payments: null,
  computedBalance: 1_350_000,
  status: 'OK',
  completeness: 'COMPLETE',
  structuralWarnings: [],
  dataWarnings: [],
  unassigned: { count: 0, amount: 0 },
  limitations: [],
  loanProceeds: 2_000_000,
  moneyLent: -300_000,
  collections: 120_000
};

export const previewView: ReconciliationPreviewView = {
  financialAccountId: 11,
  asOfDate: '2026-12-10',
  declaredBalance: 1_400_000,
  computedBalance: 1_350_000,
  difference: 50_000,
  unassignedCount: 2,
  unassignedAmount: -30_000,
  differenceAfterUnassigned: 80_000,
  status: 'DIFFERENCE_OPEN',
  completeness: 'PARTIAL',
  structuralWarnings: [],
  dataWarnings: [{ code: 'UNASSIGNED_MOVEMENTS' }],
  limitations: [{ code: 'UNASSIGNED_MOVEMENTS' }],
  movementsHash: 'mh',
  planHash: 'plan-hash-1'
};

export function reconciliation(partial: Partial<ReconciliationView> = {}): ReconciliationView {
  return {
    id: 1,
    financialAccountId: 11,
    asOfDate: '2026-12-10',
    declaredBalance: 1_400_000,
    computedBalance: 1_350_000,
    difference: 50_000,
    unassignedCount: 0,
    unassignedAmount: 0,
    differenceAfterUnassigned: 50_000,
    status: 'DIFFERENCE_OPEN',
    causeCode: null,
    note: null,
    completeness: 'COMPLETE',
    structuralWarnings: [],
    dataWarnings: [],
    limitations: [],
    stale: false,
    createdAt: '',
    replayed: false,
    ...partial
  };
}

export function transfer(partial: Partial<TransferView> = {}): TransferView {
  return {
    id: 1,
    fromFinancialAccountId: 11,
    toFinancialAccountId: 12,
    amount: 100_000,
    transferDate: '2026-12-10',
    transferKind: 'ASSET_TRANSFER',
    transferSubtype: 'CASH_WITHDRAWAL',
    description: null,
    status: 'ACTIVE',
    cancelReason: null,
    createdAt: '',
    replayed: false,
    ...partial
  };
}

export const dataQualityView: DataQualityView = {
  asOf: '2026-12-10',
  cutoffDate: '2026-12-14',
  completeness: 'PARTIAL',
  structuralWarnings: [],
  limitations: [{ code: 'UNASSIGNED_MOVEMENTS' }, { code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 1, amount: 50_000_000 } }],
  unassigned: { count: 1, amount: -20_000, inflows: 0, outflows: -20_000 },
  unassignedMovements: [{ date: '2026-12-16', domain: 'LIQUIDITY', sourceType: 'EXPENSE', sourceId: 5, description: 'Mercado', signedAmount: -20_000, paymentMethodId: 101 }],
  unlinkedPaymentMethods: [{ paymentMethodId: 102, name: 'Visa crédito', type: 'CREDIT_CARD' }],
  incomesWithoutDestination: { count: 2, amount: 800_000 },
  possibleWithdrawalsRegisteredAsExpense: [{ expenseId: 9, date: '2026-12-17', amount: 100_000, description: 'Cajero', paymentMethodId: 101 }]
};

export const LIQUIDITY_API_METHODS = [
  'listFinancialAccounts', 'createFinancialAccount', 'getFinancialAccount', 'updateFinancialAccount', 'setOpeningBalance', 'getBalance', 'getMovements',
  'setPaymentMethodLink', 'getPaymentMethodLinkHistory', 'getLiquidity', 'getDataQuality', 'listTransfers', 'createTransfer', 'cancelTransfer',
  'previewReconciliation', 'createReconciliation', 'listReconciliations', 'explainReconciliation', 'cancelReconciliation'
] as const;

export function liquidityApiSpy(): jasmine.SpyObj<LiquidityApiService> {
  const spy = jasmine.createSpyObj<LiquidityApiService>('LiquidityApiService', [...LIQUIDITY_API_METHODS]);
  spy.listFinancialAccounts.and.returnValue(of(allAccounts));
  spy.listTransfers.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
  spy.getMovements.and.returnValue(of({ financialAccountId: 11, balanceDate: '2026-12-14', openingAmount: 1_000_000, content: [], page: 0, size: 50, totalElements: 0, totalPages: 0 }));
  spy.listReconciliations.and.returnValue(of([]));
  spy.getPaymentMethodLinkHistory.and.returnValue(of([]));
  return spy;
}

/** Proveedores comunes: usuario con rol ADMIN o MEMBER sobre la cuenta 1, estado ACTIVE/ARCHIVED. */
export function liquidityProviders(options: { role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER'; archived?: boolean; api?: jasmine.SpyObj<LiquidityApiService> } = {}) {
  const role = options.role ?? 'ACCOUNT_ADMIN';
  const account = {
    id: 1,
    name: 'Casa',
    description: null,
    status: options.archived ? 'ARCHIVED' : 'ACTIVE',
    currentUserRole: role,
    createdAt: '',
    updatedAt: ''
  };
  const api = options.api ?? liquidityApiSpy();

  return {
    api,
    providers: [
      { provide: LiquidityApiService, useValue: api },
      { provide: AccountStore, useValue: { selectedAccountId: signal(1), selectedAccount: signal(account), selectedAccountArchived: signal(Boolean(options.archived)), hasSelectedAccount: signal(true) } },
      { provide: AuthStore, useValue: { user: signal({ participantId: role === 'ACCOUNT_ADMIN' ? ADMIN_PARTICIPANT : MEMBER_PARTICIPANT }) } },
      { provide: AccountsApiService, useValue: { listMembers: () => of(members) } },
      {
        provide: CatalogsApiService,
        useValue: { listPaymentMethods: () => of({ content: paymentMethods, page: 0, size: 100, totalElements: paymentMethods.length, totalPages: 1 }) }
      }
    ]
  };
}

export interface SimpleCardConsumption {
  expenseId: number;
  description: string;
  amount: number;
  paymentState: 'PENDING' | 'IN_POCKET' | 'IN_BOLSILLO' | 'PAID' | string;
  installment: boolean;
  capitalPending: number;
  nextInstallment: number;
  expenseDate: string;
}

export interface SimpleCard {
  paymentMethodId: number;
  financialAccountId?: number | null;
  name: string;
  ownerParticipantId?: number | null;
  ownerName?: string | null;
  creditLimit?: number | null;
  debtTotal: number;
  reserved: number;
  pendingToReserve: number;
  nextPayment?: number | null;
  nextPaymentDate?: string | null;
  openCyclePayment?: number | null;
  nextCut?: string | null;
  paymentDate?: string | null;
  cycleStart?: string | null;
  cycleEnd?: string | null;
  cutDay?: number | null;
  paymentDay?: number | null;
  configured: boolean;
  consumptions: SimpleCardConsumption[];
}

export interface SimpleCardsOverview { asOf: string; cards: SimpleCard[]; }
export interface SimpleCardConfiguration { creditLimit: number; cutDay: number; paymentDay: number; }

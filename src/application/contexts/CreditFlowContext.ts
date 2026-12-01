import { createContext, useContext } from 'react';
import type { CreditNeed } from '../../domain/credits/creditStore';

export const CreditFlowContext = createContext<{
  showInsufficientCredits(need: CreditNeed): void;
  openCreditStore(): void;
  openCreditWallet(): void;
  purchaseRevision: number;
  /** Último saldo conhecido; null enquanto carrega. */
  balance: number | null;
  refreshBalance(): void;
} | null>(null);

export function useCreditFlow() {
  return useContext(CreditFlowContext);
}

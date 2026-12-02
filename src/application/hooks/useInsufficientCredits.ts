import { useCallback } from 'react';
import type { CreditNeed } from '../../domain/credits/creditStore';
import { OnlineApiProblem } from '../../infrastructure/api/onlineApi';
import { useCreditFlow } from '../contexts/CreditFlowContext';

export function useInsufficientCredits() {
  const flow = useCreditFlow();
  const show = flow?.showInsufficientCredits;

  const beforeAction = useCallback((need: CreditNeed): boolean => {
    if (!show || need.balance === null || need.balance >= need.cost) return false;
    show(need);
    return true;
  }, [show]);

  const afterBalanceError = useCallback(async (failure: unknown, need: CreditNeed,
    reloadBalance: () => Promise<number | null>, isCurrent: () => boolean = () => true): Promise<boolean> => {
    if (!show || !(failure instanceof OnlineApiProblem) || failure.code !== 'BALANCE') return false;
    const balance = await reloadBalance();
    if (isCurrent()) show({ ...need, balance });
    return true;
  }, [show]);

  return { beforeAction, afterBalanceError, purchaseRevision: flow?.purchaseRevision };
}

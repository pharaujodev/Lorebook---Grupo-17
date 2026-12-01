import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreditWalletApi } from '../../domain/ai/workChat';

/** Saldo de créditos para vitrines (tela inicial, loja). Falhas mantêm o último valor conhecido. */
export function useCreditBalance(api: CreditWalletApi) {
  const [balance, setBalance] = useState<number | null>(null);
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const wallet = await api.wallet();
      if (current === sequence.current) setBalance(wallet.balance);
    } catch {
      // Sem conexão: o card continua com o último saldo conhecido.
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    return () => { sequence.current++; };
  }, [refresh]);

  return { balance, refresh };
}

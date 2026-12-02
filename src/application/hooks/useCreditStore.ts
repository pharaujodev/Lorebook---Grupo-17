import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreditWallet, CreditWalletApi } from '../../domain/ai/workChat';
import type { CreditCatalog, CreditStoreApi } from '../../domain/credits/creditStore';

export function useCreditStore(api: CreditStoreApi & CreditWalletApi, open: boolean) {
  const [catalog, setCatalog] = useState<CreditCatalog | null>(null);
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setLoading(true);
    setError('');
    try {
      const [nextCatalog, nextWallet] = await Promise.all([api.catalog(request.signal), api.wallet(request.signal)]);
      if (request.signal.aborted) return;
      setCatalog(nextCatalog);
      setWallet(nextWallet);
    } catch (failure) {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível abrir a loja.');
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (open) void reload();
    return () => active.current?.abort();
  }, [open, reload]);

  return { catalog, wallet, loading, error, reload };
}

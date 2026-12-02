import { useEffect, useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import type { CreditOrder, CreditStoreApi, PurchaseInput } from '../../domain/credits/creditStore';

const POLL_DELAY_MS = 1500;
const TIMEOUT_MS = 45000;

export function useOrderStatus(api: CreditStoreApi, packageCode: string) {
  const [order, setOrder] = useState<CreditOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const input = useRef<PurchaseInput | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current?.abort(); };
  }, []);

  async function pay(simulateDecline?: boolean) {
    if (request.current) return;
    const operation = new AbortController();
    request.current = operation;
    const timeout = setTimeout(() => {
      if (!operation.signal.aborted) setError('O pedido ainda pode estar em processamento. Consulte de novo.');
      operation.abort();
    }, TIMEOUT_MS);
    const purchase = input.current ?? { orderId: randomUUID(), packageCode, simulateDecline };
    input.current = purchase;
    setLoading(true);
    setError('');
    try {
      let next = order ? await api.order(order.id, operation.signal) : await api.createOrder(purchase, operation.signal);
      while (!operation.signal.aborted) {
        setOrder(next);
        if (next.status !== 'PENDING') break;
        await delay(POLL_DELAY_MS, operation.signal);
        if (operation.signal.aborted) break;
        next = await api.order(next.id, operation.signal);
      }
    } catch (failure) {
      if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível consultar o pedido.');
    } finally {
      clearTimeout(timeout);
      if (request.current === operation) request.current = null;
      if (mounted.current) setLoading(false);
    }
  }

  function reset() {
    input.current = null;
    setOrder(null);
    setError('');
  }

  return { order, loading, error, started: input.current !== null, pay, reset };
}

function delay(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

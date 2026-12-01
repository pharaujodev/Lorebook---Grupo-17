export type CreditPackage = {
  id: string; code: string; name: string; credits: number; priceCents: number; active: boolean; featured: boolean;
};
export type CreditCatalog = { paymentMode: string; packages: CreditPackage[] };
export type CreditOrderStatus = 'PENDING' | 'PAID' | 'DECLINED' | 'EXPIRED';
export type PurchaseInput = { orderId: string; packageCode: string; simulateDecline?: boolean };
export type CreditOrder = {
  id: string; packageCode: string; packageName: string; credits: number; priceCents: number;
  status: CreditOrderStatus; paymentMethod: string; createdAt: string; paidAt: string | null;
  expiresAt: string; balance: number; payment: { method: string; qrExample: string } | null;
};

export interface CreditStoreApi {
  catalog(signal?: AbortSignal): Promise<CreditCatalog>;
  createOrder(input: PurchaseInput, signal?: AbortSignal): Promise<CreditOrder>;
  order(id: string, signal?: AbortSignal): Promise<CreditOrder>;
}
export interface CreditPackageAdminApi {
  allPackages(signal?: AbortSignal): Promise<CreditPackage[]>;
  setPackageActive(code: string, active: boolean): Promise<CreditPackage>;
}

export type CreditNeed = { action: string; cost: number; balance: number | null; origin?: 'editor' };

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCreditPrice(cents: number): string {
  return currency.format(cents / 100);
}
export function creditQuantity(quantity: number): string {
  return quantity.toLocaleString('pt-BR') + (quantity === 1 ? ' crédito' : ' créditos');
}

export function suggestedCreditPackage(packages: readonly CreditPackage[], cost: number,
  balance: number | null): CreditPackage | undefined {
  const missing = Math.max(0, cost - (balance ?? 0));
  if (missing === 0) return undefined;
  return packages.filter((pack) => pack.active && pack.credits >= missing)
    .sort((a, b) => a.credits - b.credits || a.priceCents - b.priceCents || a.code.localeCompare(b.code))[0];
}

/** Preço de um crédito no pacote, para comparar pacotes de tamanhos diferentes. */
export function pricePerCredit(pack: CreditPackage): string {
  return formatCreditPrice(Math.round(pack.priceCents / Math.max(1, pack.credits))) + ' por crédito';
}

/** Economia, em %, frente ao pacote com o crédito mais caro; 0 para o próprio pacote de referência. */
export function packageSavings(pack: CreditPackage, packages: readonly CreditPackage[]): number {
  const active = packages.filter((candidate) => candidate.active && candidate.credits > 0);
  if (active.length < 2 || pack.credits <= 0) return 0;
  const reference = Math.max(...active.map((candidate) => candidate.priceCents / candidate.credits));
  const own = pack.priceCents / pack.credits;
  return Math.max(0, Math.floor((1 - own / reference) * 100));
}

/** O que o pacote rende, nos preços atuais: 1 crédito por mensagem ou reescrita, 2 por continuação. */
export function creditUses(credits: number): string {
  const continuations = Math.floor(credits / 2);
  return `até ${credits.toLocaleString('pt-BR')} mensagens ou reescritas · ${continuations.toLocaleString('pt-BR')} continuações`;
}

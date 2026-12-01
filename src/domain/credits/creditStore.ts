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

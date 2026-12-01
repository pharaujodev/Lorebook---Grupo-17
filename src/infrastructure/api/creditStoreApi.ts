import type { CreditCatalog, CreditOrder, CreditPackage, CreditPackageAdminApi, CreditStoreApi } from '../../domain/credits/creditStore';

type OnlineRequest = <T>(path: string, method?: string, body?: object, signal?: AbortSignal) => Promise<T>;

export function createCreditStoreApi(request: OnlineRequest): CreditStoreApi & CreditPackageAdminApi {
  const orders = '/api/credits/orders';
  const packages = '/api/credits/packages';
  const adminPackages = '/api/admin/credits/packages';
  return {
    catalog: (signal) => request<CreditCatalog>(packages, 'GET', undefined, signal),
    createOrder: (input, signal) => request<CreditOrder>(orders, 'POST', input, signal),
    order: (id, signal) => request<CreditOrder>(orders + '/' + encodeURIComponent(id), 'GET', undefined, signal),
    allPackages: (signal) => request<CreditPackage[]>(adminPackages, 'GET', undefined, signal),
    setPackageActive: (code, active) => request<CreditPackage>(
      adminPackages + '/' + encodeURIComponent(code), 'PUT', { active }),
  };
}

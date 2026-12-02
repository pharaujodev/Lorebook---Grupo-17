function normalizeForSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function filterByTitle<T extends { title: string }>(items: readonly T[], search: string): readonly T[] {
  const query = normalizeForSearch(search);
  return query ? items.filter(({ title }) => normalizeForSearch(title).includes(query)) : items;
}

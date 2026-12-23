const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a value from a URL can be a Catalog identifier at all. */
export function isCatalogId(value: string): boolean {
  return UUID.test(value);
}

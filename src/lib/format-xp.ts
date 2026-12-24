const xpNumber = new Intl.NumberFormat("pt-BR");

/** "12.000" */
export function formatXp(xp: number): string {
  return xpNumber.format(xp);
}

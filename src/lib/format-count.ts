/** "1 aula", "3 aulas": a count with the singular or plural noun. */
export function formatCount(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count.toLocaleString("pt-BR")} ${count === 1 ? singular : plural}`;
}

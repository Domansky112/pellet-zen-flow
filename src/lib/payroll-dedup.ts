/**
 * Wypłaty z kalendarza pracowników tworzą wpis w Kosztach (employee_work_logs.expense_id).
 * Wynagrodzenia z kalendarza liczymy osobno, więc te powiązane wpisy pomijamy w kosztach dodatkowych.
 * Koszty wpisane ręcznie, bez powiązania z kalendarzem, nadal się liczą.
 */
export function excludePayrollLinkedExpenses<T extends { id: string }>(
  expenses: T[],
  workLogExpenseIds: Iterable<string | null | undefined>,
): T[] {
  const linked = new Set<string>();
  for (const id of workLogExpenseIds) if (id) linked.add(id);
  return expenses.filter((e) => !linked.has(e.id));
}

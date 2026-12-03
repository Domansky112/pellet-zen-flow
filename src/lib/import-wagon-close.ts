export type ImportHaulForClose = {
  stock_event_id: string | null;
  post_to_stock: boolean;
};

/** Zamknięcie wagonu uzupełnia każdy kurs bez powiązanego PZ. */
export function getImportHaulsToStockOnClose<T extends ImportHaulForClose>(hauls: T[]): T[] {
  return hauls.filter((haul) => !haul.stock_event_id);
}

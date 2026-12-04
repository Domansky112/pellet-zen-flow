import { inRange } from "./import-period-summary";

/** Okres dat dotyczy tylko zamkniętych wagonów — otwarte (nierozliczone) są zawsze widoczne. */
export function filterImportWagonsByPeriod<T extends { status: string; arrival_date?: string | null }>(
  wagons: T[], from: string, to: string,
) {
  if (!from && !to) return wagons;
  return wagons.filter((wagon) => wagon.status !== "zamkniety" || inRange(wagon.arrival_date, from, to));
}

export function getVisibleImportWagons<T extends { status: string }>(
  wagons: T[], expanded: boolean, page: number,
) {
  const openWagons = wagons.filter((wagon) => wagon.status !== "zamkniety");
  const closedWagons = wagons.filter((wagon) => wagon.status === "zamkniety");
  const pages = Math.max(1, Math.ceil(closedWagons.length / 10));
  const currentPage = Math.max(0, Math.min(page, pages - 1));
  const start = expanded ? currentPage * 10 : 0;
  const visibleClosed = expanded ? closedWagons.slice(start, start + 10) : [];
  return {
    visibleWagons: [...openWagons, ...visibleClosed],
    closedCount: closedWagons.length,
    pages,
    currentPage,
  };
}
export function getVisibleImportWagons<T extends { status: string }>(
  wagons: T[], expanded: boolean, page: number,
) {
  const openWagons = wagons.filter((wagon) => wagon.status !== "zamkniety");
  const closedWagons = wagons.filter((wagon) => wagon.status === "zamkniety");
  const pages = Math.max(1, Math.ceil(closedWagons.length / (expanded ? 10 : 3)));
  const currentPage = Math.max(0, Math.min(page, pages - 1));
  const start = expanded ? currentPage * 10 : 0;
  const visibleClosed = closedWagons.slice(start, start + (expanded ? 10 : 3));
  return {
    visibleWagons: [...openWagons, ...visibleClosed],
    closedCount: closedWagons.length,
    pages,
    currentPage,
  };
}
import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { filterImportWagonsByPeriod, getVisibleImportWagons } from "./import-wagon-list";

test("filtr okresu pokazuje tylko wagony z danego miesiąca, a otwarty z kursami wcześniej trafia do miesiąca pierwszego kursu", () => {
  const wagons = [
    { id: "open-dec", status: "otwarty", arrival_date: "2026-12-09" },
    { id: "closed-dec", status: "zamkniety", arrival_date: "2026-12-09" },
    { id: "closed-nov", status: "zamkniety", arrival_date: "2026-11-25" },
    { id: "closed-nodate", status: "zamkniety", arrival_date: null },
  ];
  deepStrictEqual(
    filterImportWagonsByPeriod(wagons, "2026-11-01", "2026-11-30").map((wagon) => wagon.id),
    ["closed-nov"],
  );
  const hauls = [{ wagon_id: "open-dec", haul_date: "2026-11-28" }];
  deepStrictEqual(
    filterImportWagonsByPeriod(wagons, "2026-11-01", "2026-11-30", hauls).map((wagon) => wagon.id),
    ["open-dec", "closed-nov"],
  );
  deepStrictEqual(filterImportWagonsByPeriod(wagons, "2026-12-01", "2026-12-31", hauls).map((w) => w.id), ["closed-dec"]);
  strictEqual(filterImportWagonsByPeriod(wagons, "", "").length, 4);
});

const closed = Array.from({ length: 12 }, (_, index) => ({ id: `closed-${index}`, status: "zamkniety" }));
const open = { id: "open", status: "otwarty" };
const wagons = [...closed, open];

test("zamknięte wagony są domyślnie ukryte, a otwarte zawsze widoczne", () => {
  const result = getVisibleImportWagons(wagons, false, 0);
  deepStrictEqual(result.visibleWagons.map((wagon) => wagon.id), ["open"]);
  strictEqual(result.closedCount, 12);
});

test("dwa zamknięte wagony pojawiają się dopiero po rozwinięciu listy", () => {
  const twoClosed = closed.slice(0, 2);
  strictEqual(getVisibleImportWagons(twoClosed, false, 0).visibleWagons.length, 0);
  deepStrictEqual(getVisibleImportWagons(twoClosed, true, 0).visibleWagons, twoClosed);
  strictEqual(getVisibleImportWagons(twoClosed, false, 0).visibleWagons.length, 0);
});

test("paginacja po 10 dotyczy tylko zamkniętych i zachowuje otwarty wagon na każdej stronie", () => {
  const first = getVisibleImportWagons(wagons, true, 0);
  const second = getVisibleImportWagons(wagons, true, 1);
  strictEqual(first.visibleWagons.length, 11);
  strictEqual(first.pages, 2);
  deepStrictEqual(second.visibleWagons.map((wagon) => wagon.id), ["open", "closed-10", "closed-11"]);
});
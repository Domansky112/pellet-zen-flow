import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { getVisibleImportWagons } from "./import-wagon-list";

const closed = Array.from({ length: 12 }, (_, index) => ({ id: `closed-${index}`, status: "zamkniety" }));
const open = { id: "open", status: "otwarty" };
const wagons = [...closed, open];

test("otwarty wagon poza trzema najnowszymi pozostaje widoczny przy zwiniętej liście", () => {
  const result = getVisibleImportWagons(wagons, false, 0);
  deepStrictEqual(result.visibleWagons.map((wagon) => wagon.id), ["open", "closed-0", "closed-1", "closed-2"]);
  strictEqual(result.closedCount, 12);
});

test("paginacja po 10 dotyczy tylko zamkniętych i zachowuje otwarty wagon na każdej stronie", () => {
  const first = getVisibleImportWagons(wagons, true, 0);
  const second = getVisibleImportWagons(wagons, true, 1);
  strictEqual(first.visibleWagons.length, 11);
  strictEqual(first.pages, 2);
  deepStrictEqual(second.visibleWagons.map((wagon) => wagon.id), ["open", "closed-10", "closed-11"]);
});
import { test } from "node:test";
import { deepStrictEqual } from "node:assert";
import { getImportHaulsToStockOnClose } from "./import-wagon-close";

test("zamknięcie przyjmuje wszystkie niezaksięgowane kursy, także bez zaznaczonego PZ", () => {
  const pending = getImportHaulsToStockOnClose([
    { id: "kurs-1", post_to_stock: false, stock_event_id: null },
    { id: "kurs-2", post_to_stock: false, stock_event_id: null },
    { id: "kurs-3", post_to_stock: true, stock_event_id: null },
  ]);

  deepStrictEqual(pending.map((haul) => haul.id), ["kurs-1", "kurs-2", "kurs-3"]);
});

test("ponowne zamknięcie pomija kursy, które mają już powiązane PZ", () => {
  const pending = getImportHaulsToStockOnClose([
    { id: "przyjęty", post_to_stock: true, stock_event_id: "pz-1" },
    { id: "brakujący", post_to_stock: false, stock_event_id: null },
  ]);

  deepStrictEqual(pending.map((haul) => haul.id), ["brakujący"]);
});

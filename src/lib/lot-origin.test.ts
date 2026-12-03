import { test } from "node:test";
import { strictEqual } from "node:assert";
import { formatLotOrigin, formatWagonDate } from "./lot-origin";

test("partia z wagonu pokazuje dostawcę, numer wagonu i datę wagonu", () => {
  strictEqual(
    formatLotOrigin({
      supplier: "Dima",
      invoice_number: null,
      wagon: { wagon_number: "29058641", arrival_date: "2026-11-25" },
    }),
    "Dima | 29058641 | 25 lis 2026",
  );
});

test("data wagonu nie przesuwa się o dzień przy parsersze daty", () => {
  strictEqual(formatWagonDate("2026-11-25"), "25 lis 2026");
  strictEqual(formatWagonDate("2026-12-03"), "3 gru 2026");
});

test("partia bez wagonu zostaje z dostawcą i fakturą", () => {
  strictEqual(
    formatLotOrigin({ supplier: "Tartak XYZ", invoice_number: "58/lem/2026", wagon: null }),
    "Tartak XYZ · 58/lem/2026",
  );
});

test("brak danych pochodzenia daje pusty tekst", () => {
  strictEqual(formatLotOrigin({ supplier: null, invoice_number: null, wagon: null }), "");
});

import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { computeImportSummary, monthRange } from "./import-period-summary";

const base = {
  suppliers: [{ id: "s", name: "Dima" }],
  payments: [{ supplier_id: "s", amount: 1000, currency: "EUR", exchange_rate: 4, tons: 10 }],
  hauls: [{ wagon_id: "w1", tons: 10, units: 9 }, { wagon_id: "w2", tons: 5, units: 5 }],
  costs: [
    { wagon_id: "w1", kind: "clo", amount: 100, currency: "EUR", exchange_rate: 4 },
    { wagon_id: "w1", kind: "obsluga", amount: 999, currency: "PLN" },
  ],
  wagons: [
    { id: "w1", supplier_id: "s", wagon_number: "1", arrival_date: "2026-11-30", status: "zamkniety" },
    { id: "w2", supplier_id: "s", wagon_number: "2", arrival_date: "2026-12-01", status: "otwarty" },
  ],
};

test("counts only wagons that arrived in the month", () => {
  const { from, to } = monthRange("2026-11");
  const s = computeImportSummary(base, from, to);
  deepStrictEqual(s.rows.map((r) => r.wagonNumber), ["1"]);
  strictEqual(s.total.tons, 10);
  strictEqual(s.total.units, 9);
});
test("VAT importowy is 8% of pellet value plus duty only", () => {
  const s = computeImportSummary(base, "2026-11-01", "2026-11-30");
  strictEqual(s.total.goodsPln, 4000);
  strictEqual(s.total.dutyPln, 400);
  strictEqual(s.total.vat, 352);
});
test("month range ends on the last day", () => {
  strictEqual(monthRange("2026-02").to, "2026-02-28");
});

import { test } from "node:test";
import { deepStrictEqual } from "node:assert";
import { excludePayrollLinkedExpenses } from "./payroll-dedup";

test("wypłata z kalendarza nie liczy się drugi raz w kosztach", () => {
  const exp = [{ id: "wyplata-kalendarz" }, { id: "reczne-wynagrodzenie" }, { id: "paliwo" }];
  deepStrictEqual(
    excludePayrollLinkedExpenses(exp, ["wyplata-kalendarz", null]).map((e) => e.id),
    ["reczne-wynagrodzenie", "paliwo"],
  );
});

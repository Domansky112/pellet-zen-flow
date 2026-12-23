import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { backorderSummary } from "./stock-backorder";

test("ujemny stan to tonaż sprzedany na poczet dostaw, pomniejszany o odebrane kursy", () => {
  deepStrictEqual(
    backorderSummary({ physical: -61.1, physicalUnits: -71, pendingTons: 44.12, pendingUnits: 43 }),
    { presoldTons: 61.1, presoldUnits: 71, pendingTons: 44.12, pendingUnits: 43, uncoveredTons: 16.98, surplusTons: 0 },
  );
});

test("odebrane kursy większe niż dług zostawiają wolny zapas", () => {
  const s = backorderSummary({ physical: -10, pendingTons: 44.12 });
  strictEqual(s.uncoveredTons, 0);
  strictEqual(s.surplusTons, 34.12);
});

test("dodatni stan nie jest sprzedażą na poczet dostaw", () => {
  const s = backorderSummary({ physical: 12.5, physicalUnits: 12, pendingTons: 20 });
  strictEqual(s.presoldTons, 0);
  strictEqual(s.presoldUnits, 0);
  strictEqual(s.uncoveredTons, 0);
  strictEqual(s.surplusTons, 0);
});

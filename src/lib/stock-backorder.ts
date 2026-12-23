/**
 * Sprzedaż „na poczet dostawy”: towar wydany, zanim został zaksięgowany w magazynie.
 * Ujemny stan fizyczny to tonaż sprzedany na poczet dostaw; odebrane, ale jeszcze
 * niezaksięgowane kursy z importu pokrywają go po zaksięgowaniu.
 */
export type BackorderInput = {
  physical: number;
  physicalUnits?: number | null;
  pendingTons?: number | null;
  pendingUnits?: number | null;
};

export type BackorderSummary = {
  /** Sprzedane na poczet dostaw (t). */
  presoldTons: number;
  presoldUnits: number;
  /** Odebrane z importu, czeka na zaksięgowanie (t). */
  pendingTons: number;
  pendingUnits: number;
  /** Ile zostanie do pokrycia po zaksięgowaniu odebranych kursów (t). */
  uncoveredTons: number;
  /** Ile zostanie wolnego zapasu po zaksięgowaniu odebranych kursów (t). */
  surplusTons: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function backorderSummary(input: BackorderInput): BackorderSummary {
  const physical = Number(input.physical) || 0;
  const physicalUnits = Number(input.physicalUnits ?? 0) || 0;
  const pendingTons = Math.max(0, Number(input.pendingTons ?? 0) || 0);
  const pendingUnits = Math.max(0, Math.round(Number(input.pendingUnits ?? 0) || 0));
  const presoldTons = round2(Math.max(0, -physical));
  const after = round2(physical + pendingTons);
  return {
    presoldTons,
    presoldUnits: Math.max(0, Math.round(-physicalUnits)),
    pendingTons: round2(pendingTons),
    pendingUnits,
    uncoveredTons: Math.max(0, round2(-after)),
    surplusTons: presoldTons > 0 ? Math.max(0, after) : 0,
  };
}

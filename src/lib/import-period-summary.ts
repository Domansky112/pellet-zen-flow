// Browser-safe: monthly import summary (pellet, cło, VAT importowy) per wagon.
export const IMPORT_VAT_RATE = 0.08;

type Row = Record<string, any>;
export type ImportSummaryRow = {
  wagonId: string; wagonNumber: string; supplier: string; date: string; closed: boolean;
  tons: number; units: number; goodsPln: number; dutyPln: number; vatBase: number; vat: number;
};
export type ImportSummary = { rows: ImportSummaryRow[]; total: Omit<ImportSummaryRow, "wagonId" | "wagonNumber" | "supplier" | "date" | "closed"> };

const r2 = (n: number) => Math.round(n * 100) / 100;
const toPln = (amount: unknown, currency: unknown, rate: unknown) =>
  Number(amount) * (currency === "PLN" ? 1 : Number(rate ?? 0));

export function inRange(date: string | null | undefined, from: string, to: string) {
  if (!date) return false;
  const d = date.slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
}

export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Miesiąc rozliczenia wagonu: data przyjazdu, a jeśli pierwszy kurs był wcześniej — data pierwszego kursu. */
export function wagonPeriodDate(wagon: Row, hauls: Row[]): string | null {
  const dates = hauls.filter((h) => h["wagon_id"] === wagon["id"] && h["haul_date"]).map((h) => String(h["haul_date"]).slice(0, 10));
  if (wagon["arrival_date"]) dates.push(String(wagon["arrival_date"]).slice(0, 10));
  return dates.length ? dates.sort()[0]! : null;
}

/** Average PLN/t from a supplier's transfers that have a PLN value (same rule as wagon cost). */
export function supplierPlnPerTon(payments: Row[], supplierId: string) {
  let amt = 0, tons = 0;
  for (const p of payments) {
    if (p["supplier_id"] !== supplierId) continue;
    const rate = p["currency"] === "PLN" ? 1 : Number(p["exchange_rate"] ?? 0);
    if (rate > 0) { amt += Number(p["amount"]) * rate; tons += Number(p["tons"]); }
  }
  return tons > 0 ? amt / tons : 0;
}

export function computeImportSummary(
  data: { wagons: Row[]; hauls: Row[]; costs: Row[]; payments: Row[]; suppliers: Row[] },
  from: string, to: string,
): ImportSummary {
  const rows: ImportSummaryRow[] = data.wagons
    .filter((w) => inRange(wagonPeriodDate(w, data.hauls), from, to))
    .sort((a, b) => String(wagonPeriodDate(a, data.hauls)).localeCompare(String(wagonPeriodDate(b, data.hauls))))
    .map((w) => {
      const hs = data.hauls.filter((h) => h["wagon_id"] === w["id"]);
      const tons = hs.reduce((a, h) => a + Number(h["tons"] ?? 0), 0);
      const units = hs.reduce((a, h) => a + Number(h["units"] ?? 0), 0);
      const goods = supplierPlnPerTon(data.payments, w["supplier_id"]) * tons;
      const duty = data.costs
        .filter((c) => c["wagon_id"] === w["id"] && c["kind"] === "clo")
        .reduce((a, c) => a + toPln(c["amount"], c["currency"], c["exchange_rate"]), 0);
      const vatBase = goods + duty;
      return {
        wagonId: w["id"], wagonNumber: w["wagon_number"] ?? "", date: wagonPeriodDate(w, data.hauls) ?? "",
        supplier: data.suppliers.find((s) => s["id"] === w["supplier_id"])?.["name"] ?? "—",
        closed: w["status"] === "zamkniety",
        tons: r2(tons), units: Math.round(units), goodsPln: r2(goods), dutyPln: r2(duty),
        vatBase: r2(vatBase), vat: r2(vatBase * IMPORT_VAT_RATE),
      };
    });
  const sum = (k: keyof ImportSummaryRow) => r2(rows.reduce((a, x) => a + Number(x[k]), 0));
  return { rows, total: { tons: sum("tons"), units: sum("units"), goodsPln: sum("goodsPln"), dutyPln: sum("dutyPln"), vatBase: sum("vatBase"), vat: sum("vat") } };
}

const plNum = (n: number) => n.toFixed(2).replace(".", ",");
export function importSummaryCsv(s: ImportSummary) {
  const head = ["Wagon", "Dostawca", "Data przyjazdu", "Status", "Tony", "Big Bagi", "Wartość pelletu zł", "Cło zł", "Podstawa VAT zł", "VAT importowy 8% zł"];
  const esc = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/;/g, ",");
  const lines = s.rows.map((r) => [esc(r.wagonNumber), esc(r.supplier), r.date, r.closed ? "zamknięty" : "otwarty", plNum(r.tons), String(r.units), plNum(r.goodsPln), plNum(r.dutyPln), plNum(r.vatBase), plNum(r.vat)].join(";"));
  const t = s.total;
  lines.push(["RAZEM", "", "", "", plNum(t.tons), String(t.units), plNum(t.goodsPln), plNum(t.dutyPln), plNum(t.vatBase), plNum(t.vat)].join(";"));
  return "\uFEFF" + [head.join(";"), ...lines].join("\r\n");
}

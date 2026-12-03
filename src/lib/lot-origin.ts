/**
 * Opis pochodzenia partii FIFO: dla przyjęć z importu pokazujemy
 * dostawcę, numer wagonu i datę kursu do Małaszewicz; dla pozostałych — dostawcę i fakturę.
 */

const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

/** "2026-11-25" → "25 lis 2026" (bez przesunięć strefy czasowej). */
export function formatWagonDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return "";
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(day.getTime())) return "";
  return `${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`;
}

export type LotOriginInput = {
  supplier?: string | null;
  invoice_number?: string | null;
  wagon?: { wagon_number?: string | null; haul_date?: string | null } | null;
};

export function formatLotOrigin(lot: LotOriginInput): string {
  const supplier = (lot.supplier ?? "").trim();
  const wagon = lot.wagon;

  if (wagon) {
    const parts = [
      supplier,
      (wagon.wagon_number ?? "").trim(),
      wagon.haul_date ? formatWagonDate(String(wagon.haul_date)) : "",
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(" | ");
  }

  return [supplier, (lot.invoice_number ?? "").trim()].filter(Boolean).join(" · ");
}

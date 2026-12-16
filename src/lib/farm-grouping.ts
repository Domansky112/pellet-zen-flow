// Grupowanie zamówień kurników w fermy: NIP, potem nazwa firmy, potem adres.
// Wspólne dla zakładki Kurniki i panelu partnera, żeby obie strony widziały te same fermy.

export type FarmLeadLike = {
  id: string;
  parent_lead_id?: string | null;
  invoice_nip?: string | null;
  invoice_company?: string | null;
  street?: string | null;
  postal_code?: string | null;
  city?: string | null;
};

export type FarmGroup<T> = { rootId: string; farmKey: string; leads: T[] };

const norm = (v: unknown) =>
  String(v ?? "").toLowerCase().replace(/[^a-z0-9ąćęłńóśźż]/g, "");

export function groupFarmLeads<T extends FarmLeadLike>(rows: T[]): FarmGroup<T>[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const rootOf = (r: T): T => {
    let cur = r;
    const seen = new Set<string>();
    while (cur.parent_lead_id && byId.has(cur.parent_lead_id) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parent_lead_id) as T;
    }
    return cur;
  };
  const keyOf = (r: T) => {
    const nip = String(r.invoice_nip ?? "").replace(/\D/g, "");
    if (nip.length >= 10) return "n:" + nip;
    if (norm(r.invoice_company)) return "c:" + norm(r.invoice_company);
    const addr = norm(r.street) + "|" + norm(r.postal_code) + "|" + norm(r.city);
    if (norm(r.street) && (norm(r.postal_code) || norm(r.city))) return "a:" + addr;
    return "r:" + r.id;
  };
  const groups = new Map<string, FarmGroup<T>>();
  for (const r of rows) {
    const root = rootOf(r);
    const farmKey = keyOf(root);
    const g = groups.get(farmKey);
    if (g) g.leads.push(r);
    else groups.set(farmKey, { rootId: root.id, farmKey, leads: [r] });
  }
  return [...groups.values()];
}

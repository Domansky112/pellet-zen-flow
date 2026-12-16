// Reguły panelu partnera afiliacyjnego (bez dostępu do bazy — łatwe do testowania).
// Partner widzi wyłącznie: zamówienia ze swoich ferm, zamówienia przypisane do niego
// oraz zamówienia, za które ma naliczoną prowizję.

import type { FarmGroup } from "./farm-grouping";

export type PortalLead = {
  id: string;
  lead_number?: string | null;
  name?: string | null;
  invoice_company?: string | null;
  city?: string | null;
  product?: string | null;
  quantity?: number | string | null;
  sold_units?: number | string | null;
  status?: string | null;
  status_key?: string | null;
  delivered_at?: string | null;
  created_at?: string | null;
  affiliate_partner_id?: string | null;
};

export type PortalTransportItem = {
  id: string;
  lead_id: string | null;
  product: string | null;
  quantity: number | string | null;
  transport_id: string;
  scheduled_date: string | null;
  transport_status: string | null;
  /** Partia zamówienia przypisana do tego kursu została już dostarczona. */
  batch_delivered?: boolean;
};

export type PartnerDelivery = {
  id: string;
  leadId: string;
  leadNumber: string | null;
  farm: string;
  city: string | null;
  date: string | null;
  product: string | null;
  tons: number;
  units: number | null;
  status: "oczekuje" | "planowana" | "potwierdzona" | "w_trasie" | "dostarczona";
  transportId: string | null;
};

export function selectPartnerLeadIds(input: {
  partnerId: string;
  farmKeys: string[];
  groups: FarmGroup<{ id: string; affiliate_partner_id?: string | null }>[];
  commissionLeadIds: (string | null | undefined)[];
}): Set<string> {
  const keys = new Set(input.farmKeys);
  const ids = new Set<string>();
  for (const g of input.groups) {
    const mine = keys.has(g.farmKey);
    for (const l of g.leads) {
      if (mine || l.affiliate_partner_id === input.partnerId) ids.add(l.id);
    }
  }
  for (const id of input.commissionLeadIds) if (id) ids.add(id);
  return ids;
}

const isCancelled = (l: PortalLead) => l.status_key === "przegrany" || l.status === "przegrany";
const isDone = (l: PortalLead) =>
  !!l.delivered_at || l.status_key === "wygrany" || (!l.status_key && l.status === "wygrany");

const TRANSPORT_STATUS: Record<string, PartnerDelivery["status"]> = {
  planowany: "planowana",
  potwierdzony: "potwierdzona",
  w_trasie: "w_trasie",
  dostarczony: "dostarczona",
};

/** Dostawy partnera: każdy kurs osobno; zamówienie bez kursu jako jedna pozycja. */
export function buildPartnerDeliveries(
  leads: PortalLead[],
  items: PortalTransportItem[],
): PartnerDelivery[] {
  const out: PartnerDelivery[] = [];
  for (const lead of leads) {
    if (isCancelled(lead)) continue;
    const farm = lead.invoice_company || lead.name || "—";
    const mine = items.filter(
      (i) => i.lead_id === lead.id && i.transport_status !== "anulowany",
    );
    const units = lead.sold_units == null ? null : Number(lead.sold_units);
    const base = {
      leadId: lead.id,
      leadNumber: lead.lead_number ?? null,
      farm,
      city: lead.city ?? null,
    };
    if (mine.length === 0) {
      out.push({
        ...base,
        id: `lead-${lead.id}`,
        date: lead.delivered_at ? lead.delivered_at.slice(0, 10) : null,
        product: lead.product ?? null,
        tons: Number(lead.quantity ?? 0),
        units: lead.product === "pellet_bigbag" ? units : null,
        status: isDone(lead) ? "dostarczona" : "oczekuje",
        transportId: null,
      });
      continue;
    }
    for (const i of mine) {
      out.push({
        ...base,
        id: i.id,
        date: i.scheduled_date,
        product: i.product ?? lead.product ?? null,
        tons: Number(i.quantity ?? 0),
        // Sztuki znamy tylko dla całego zamówienia — przy podziale na kursy ich nie zgadujemy.
        units: mine.length === 1 && i.product === "pellet_bigbag" ? units : null,
        // Zrealizowane zamówienie = wszystkie jego kursy dostarczone, nawet gdy kurs nie został odhaczony.
        status:
          isDone(lead) || i.batch_delivered
            ? "dostarczona"
            : (TRANSPORT_STATUS[i.transport_status ?? ""] ?? "planowana"),
        transportId: i.transport_id,
      });
    }
  }
  return out.sort((a, b) => (b.date ?? "9999").localeCompare(a.date ?? "9999"));
}

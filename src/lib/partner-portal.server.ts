// Panel partnera afiliacyjnego — dostęp do danych wyłącznie po stronie serwera.
// Partner nie ma bezpośredniego dostępu do tabel: każda funkcja najpierw ustala,
// którym partnerem jest zalogowany użytkownik (nigdy z parametru), a potem zwraca
// tylko wybrane pola jego własnych danych.

import { groupFarmLeads } from "./farm-grouping";
import { selectPartnerLeadIds, type PortalLead, type PortalTransportItem } from "./partner-portal";

type Ctx = { supabase: any; userId: string };

const LEAD_COLS =
  "id, lead_number, name, invoice_company, invoice_nip, street, postal_code, city, parent_lead_id, product, quantity, sold_units, status, status_key, delivered_at, created_at, affiliate_partner_id";

export async function resolvePartner(context: Ctx) {
  const { data: ok, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "partner",
  });
  if (error) throw new Error(error.message);
  if (!ok) throw new Error("Brak dostępu do panelu partnera.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as any;
  const { data: partner, error: pe } = await admin
    .from("affiliate_partners")
    .select("id, full_name, phone, email, nip, bank_account, rate_per_ton, status")
    .eq("user_id", context.userId)
    .maybeSingle();
  if (pe) throw new Error(pe.message);
  if (!partner || partner.status !== "aktywny") {
    throw new Error("Konto partnera jest nieaktywne. Skontaktuj się z opiekunem.");
  }
  return { admin, partner };
}

async function inChunks<T>(ids: string[], run: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...(await run(ids.slice(i, i + 100))));
  return out;
}

/** Zamówienia, prowizje i kursy widoczne dla danego partnera. */
export async function loadPartnerScope(admin: any, partnerId: string) {
  const [farmRes, kurnikRes, commRes, ownRes, settRes] = await Promise.all([
    admin.from("poultry_farm_settings").select("farm_key").eq("affiliate_partner_id", partnerId),
    admin.from("leads").select(LEAD_COLS).eq("is_b2b_kurnik", true).is("deleted_at", null)
      .order("created_at", { ascending: true }).limit(1000),
    admin.from("affiliate_commissions")
      .select("id, lead_id, description, amount, tons, rate_per_ton, commission_date, status, settlement_id, file_paths")
      .eq("partner_id", partnerId).order("commission_date", { ascending: false }).limit(1000),
    admin.from("leads").select(LEAD_COLS).eq("affiliate_partner_id", partnerId).is("deleted_at", null).limit(1000),
    admin.from("affiliate_settlements").select("id, total_amount, paid_at, method, notes")
      .eq("partner_id", partnerId).order("paid_at", { ascending: false }).limit(500),
  ]);
  for (const r of [farmRes, kurnikRes, commRes, ownRes, settRes]) {
    if (r.error) throw new Error(r.error.message);
  }
  const commissions = (commRes.data ?? []) as any[];
  const known = new Map<string, PortalLead>();
  for (const l of [...(kurnikRes.data ?? []), ...(ownRes.data ?? [])] as PortalLead[]) known.set(l.id, l);

  const ids = selectPartnerLeadIds({
    partnerId,
    farmKeys: ((farmRes.data ?? []) as any[]).map((f) => f.farm_key),
    groups: groupFarmLeads((kurnikRes.data ?? []) as any[]),
    commissionLeadIds: commissions.map((c) => c.lead_id),
  });
  for (const l of (ownRes.data ?? []) as PortalLead[]) ids.add(l.id);

  const missing = [...ids].filter((id) => !known.has(id));
  const extra = await inChunks<PortalLead>(missing, async (chunk) => {
    const { data, error } = await admin.from("leads").select(LEAD_COLS).in("id", chunk).is("deleted_at", null);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
  for (const l of extra) known.set(l.id, l);

  const leads = [...ids].map((id) => known.get(id)).filter((l): l is PortalLead => !!l);
  const leadIds = leads.map((l) => l.id);

  const rawItems = await inChunks<any>(leadIds, async (chunk) => {
    const { data, error } = await admin
      .from("transport_items")
      .select("id, lead_id, product, quantity, transport_id, transports(scheduled_date, status)")
      .in("lead_id", chunk);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
  const batches = await inChunks<any>(leadIds, async (chunk) => {
    const { data, error } = await admin
      .from("lead_batches")
      .select("lead_id, transport_id, status, delivered_at")
      .in("lead_id", chunk);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
  const deliveredBatch = new Set(
    batches
      .filter((b) => b.transport_id && (b.delivered_at || b.status === "dostarczona" || b.status === "dostarczony"))
      .map((b) => `${b.lead_id}:${b.transport_id}`),
  );
  const items: PortalTransportItem[] = rawItems.map((i) => ({
    id: i.id,
    lead_id: i.lead_id,
    product: i.product,
    quantity: i.quantity,
    transport_id: i.transport_id,
    scheduled_date: i.transports?.scheduled_date ?? null,
    transport_status: i.transports?.status ?? null,
    batch_delivered: deliveredBatch.has(`${i.lead_id}:${i.transport_id}`),
  }));

  return { leads, leadIds: new Set(leadIds), items, commissions, settlements: (settRes.data ?? []) as any[] };
}

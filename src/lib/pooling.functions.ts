import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getUserScope, maskContact } from "@/lib/scope";


const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";
const BASE_ADDRESS = "Witoroża, 21-570 Drelów, Polska";
const BASE_LAT = 51.9861;
const BASE_LNG = 22.9575;

// ---------- helpers ----------
function toRad(d: number) {
  return (d * Math.PI) / 180;
}
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  const b = (Math.atan2(y, x) * 180) / Math.PI;
  return (b + 360) % 360;
}

async function geocodeAddress(address: string) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  const lovableKey = process.env.LOVABLE_API_KEY;
  if (!apiKey || !lovableKey) throw new Error("Brak konfiguracji Google Maps");
  const url = `${GATEWAY_URL}/maps/api/geocode/json?address=${encodeURIComponent(address)}&region=pl`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": apiKey,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Geocoding [${res.status}]: ${body.slice(0, 200)}`);
  }
  const j = (await res.json()) as {
    status: string;
    results?: Array<{ geometry: { location: { lat: number; lng: number } } }>;
  };
  const loc = j.results?.[0]?.geometry?.location;
  if (!loc) return null;
  return { lat: loc.lat, lng: loc.lng };
}

// ---------- geocode pending leads ----------
export const geocodePendingLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: pending } = await context.supabase
      .from("leads")
      .select("id, city, postal_code")
      .eq("pooling_enabled", true)
      .is("pooling_lat", null)
      .limit(50);

    let done = 0;
    let failed = 0;
    for (const lead of pending ?? []) {
      // Try in order: full (postal+city), postal only, city only
      const attempts = [
        [lead.postal_code, lead.city, "Polska"].filter(Boolean).join(", "),
        lead.postal_code ? `${lead.postal_code}, Polska` : "",
        lead.city ? `${lead.city}, Polska` : "",
      ].filter((s) => s && s !== "Polska");

      let geo: { lat: number; lng: number } | null = null;
      for (const addr of attempts) {
        try {
          geo = await geocodeAddress(addr);
          if (geo) break;
        } catch (e) {
          console.error("[geocode] failed for lead", lead.id, e instanceof Error ? e.message : "unknown error");
        }
      }
      if (!geo) {
        failed++;
        continue;
      }
      const km = haversineKm(BASE_LAT, BASE_LNG, geo.lat, geo.lng);
      await context.supabase
        .from("leads")
        .update({
          pooling_lat: geo.lat,
          pooling_lng: geo.lng,
          pooling_km_from_base: Math.round(km),
        })
        .eq("id", lead.id);
      done++;
    }
    return { done, failed, total: pending?.length ?? 0 };
  });


// ---------- list waitlist ----------
export const listWaitlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await getUserScope(context.supabase, context.userId);
    let q = context.supabase
      .from("leads")
      .select(
        "id, name, lead_number, phone, email, city, postal_code, product, quantity, pooling_wait_until, pooling_status, pooling_lat, pooling_lng, pooling_km_from_base, priority, has_unloading_equipment, urgent_no_fuel, status, status_key, created_at, assigned_to",
      )
      .eq("pooling_enabled", true)
      .eq("pooling_status", "poczekalnia")
      .is("deleted_at", null)
      .or("status_key.is.null,status_key.not.in.(wygrany,przegrany)");
    // Handlowiec widzi tylko leady oczekujące na transport.
    if (scope.salesOnly) q = q.eq("status_key", "wspolny_transport");
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (!scope.salesOnly) return data ?? [];
    return (data ?? []).map((l: any) => maskContact(l, l.assigned_to === context.userId));

  });

// ---------- suggestions ----------
const SuggestInput = z.object({
  maxDetourKm: z.number().min(0).max(300).default(75),
  capacityTons: z.number().min(1).max(40).default(24),
  minFillTons: z.number().min(1).max(40).default(20),
  bearingBucketDeg: z.number().min(10).max(180).default(30),
});

type Lead = {
  id: string;
  name: string;
  city: string | null;
  quantity: number | null;
  pooling_lat: number | null;
  pooling_lng: number | null;
  pooling_km_from_base: number | null;
  pooling_wait_until: string | null;
};

export const findPoolSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SuggestInput.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const today = new Date().toISOString().slice(0, 10);
    const scope = await getUserScope(context.supabase, context.userId);
    let lq = context.supabase
      .from("leads")
      .select(
        "id, name, city, quantity, pooling_lat, pooling_lng, pooling_km_from_base, pooling_wait_until, status_key",
      )
      .eq("pooling_enabled", true)
      .eq("pooling_status", "poczekalnia")
      .is("deleted_at", null)
      .not("pooling_lat", "is", null)
      .not("quantity", "is", null)
      .or("status_key.is.null,status_key.not.in.(wygrany,przegrany)");
    if (scope.salesOnly) lq = lq.eq("status_key", "wspolny_transport");
    const { data: leads } = await lq.or(
      `pooling_wait_until.is.null,pooling_wait_until.gte.${today}`,
    );

    const list = (leads as Lead[] | null) ?? [];
    if (list.length === 0) return [];

    // Bucket by bearing from base
    type Buckets = Record<string, Lead[]>;
    const buckets: Buckets = {};
    for (const l of list) {
      if (l.pooling_lat == null || l.pooling_lng == null) continue;
      const b = bearingDeg(BASE_LAT, BASE_LNG, l.pooling_lat, l.pooling_lng);
      const key = String(Math.floor(b / data.bearingBucketDeg));
      (buckets[key] ??= []).push(l);
    }

    // Also merge adjacent bucket (looser grouping)
    const suggestions: Array<{
      key: string;
      route_to: string;
      total_tons: number;
      max_km: number;
      leads: Array<{
        id: string;
        name: string;
        city: string | null;
        tons: number;
        km_from_base: number;
        detour_km: number;
        lat: number;
        lng: number;
      }>;
    }> = [];

    const usedIds = new Set<string>();

    // Try each bucket + its neighbor
    const keys = Object.keys(buckets)
      .map((k) => Number(k))
      .sort((a, b) => a - b);
    for (const k of keys) {
      const candidates = [...(buckets[String(k)] ?? []), ...(buckets[String(k + 1)] ?? [])]
        .filter((l) => !usedIds.has(l.id))
        // farthest first — the farthest lead defines the trip
        .sort((a, b) => (b.pooling_km_from_base ?? 0) - (a.pooling_km_from_base ?? 0));

      if (candidates.length === 0) continue;
      const anchor = candidates[0];
      if ((anchor.pooling_km_from_base ?? 0) < 30) continue; // pomijamy bardzo bliskie (nie warto konsolidować)

      const picked: typeof candidates = [anchor];
      let sumTons = Number(anchor.quantity ?? 0);

      for (const c of candidates.slice(1)) {
        if (sumTons >= data.capacityTons) break;
        const tons = Number(c.quantity ?? 0);
        if (tons <= 0) continue;
        if (sumTons + tons > data.capacityTons + 0.01) continue;
        // detour = odległość od trasy anchor→base (uproszczenie: odległość punktu od anchor)
        const detour = haversineKm(
          anchor.pooling_lat!,
          anchor.pooling_lng!,
          c.pooling_lat!,
          c.pooling_lng!,
        );
        if (detour > data.maxDetourKm) continue;
        picked.push(c);
        sumTons += tons;
      }

      if (sumTons < data.minFillTons) continue;

      picked.forEach((p) => usedIds.add(p.id));

      const maxKm = anchor.pooling_km_from_base ?? 0;
      const total_tons = Math.round(sumTons * 100) / 100;

      const enriched = picked.map((p) => {
        const detour =
          p.id === anchor.id
            ? 0
            : haversineKm(anchor.pooling_lat!, anchor.pooling_lng!, p.pooling_lat!, p.pooling_lng!);
        return {
          id: p.id,
          name: p.name,
          city: p.city,
          tons: Number(p.quantity ?? 0),
          km_from_base: Math.round(p.pooling_km_from_base ?? 0),
          detour_km: Math.round(detour),
          lat: p.pooling_lat!,
          lng: p.pooling_lng!,
        };
      });

      suggestions.push({
        key: `bucket-${k}`,
        route_to: `${anchor.city ?? "?"} + ${picked.length - 1}`,
        total_tons,
        max_km: Math.round(maxKm),
        leads: enriched,
      });
    }

    // Cost estimate (round trip + naive detour)
    const FUEL_PRICE = 6.8;
    const CONSUMPTION = 30;
    const PER_KM = 0.4;
    const DRIVER_DAY = 350;

    return suggestions.map((s) => {
      const detourSum = s.leads.reduce((sum, l) => sum + l.detour_km, 0);
      const estKm = Math.round(s.max_km * 2 + detourSum * 2);
      const fuel = (estKm / 100) * CONSUMPTION * FUEL_PRICE;
      const km = estKm * PER_KM;
      const driver = DRIVER_DAY * (estKm > 600 ? 2 : 1);
      const total = Math.round(fuel + km + driver);
      const perTon = Math.round(total / s.total_tons);
      // podział kosztu proporcjonalnie do (tons × (km_from_base + detour_km))
      const weights = s.leads.map((l) => l.tons * (l.km_from_base + l.detour_km));
      const wSum = weights.reduce((a, b) => a + b, 0) || 1;
      const leadsWithShare = s.leads.map((l, i) => ({
        ...l,
        share_cost: Math.round((weights[i] / wSum) * total),
      }));
      return {
        ...s,
        estimated_km: estKm,
        estimated_cost: total,
        cost_per_ton: perTon,
        leads: leadsWithShare,
      };
    });
  });

// ---------- create draft pool ----------
const CreatePoolInput = z.object({
  name: z.string().min(1).max(120),
  route_to: z.string().min(1).max(200),
  capacity_tons: z.number().min(1).max(40).default(24),
  estimated_km: z.number().min(0).max(10000).optional(),
  estimated_cost: z.number().min(0).max(1000000).optional(),
  cost_per_ton: z.number().min(0).max(100000).optional(),
  notes: z.string().max(1000).optional().nullable(),
  items: z
    .array(
      z.object({
        lead_id: z.string().uuid(),
        tons: z.number().positive(),
        detour_km: z.number().min(0).optional(),
        share_cost: z.number().min(0).optional(),
        stop_order: z.number().int().optional(),
      }),
    )
    .min(1),
});

export const createPool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => CreatePoolInput.parse(d))
  .handler(async ({ data, context }) => {
    const total_tons = data.items.reduce((s, i) => s + i.tons, 0);
    const leadIds = data.items.map((i) => i.lead_id);

    // 1) Pobierz leady — potrzebujemy produktu, ilości i aktualnego statusu rezerwacji
    const { data: leadRows, error: lErr } = await context.supabase
      .from("leads")
      .select("id, name, product, quantity, reservation_status")
      .in("id", leadIds);
    if (lErr) throw new Error(lErr.message);
    const leadsMap = new Map<string, any>((leadRows ?? []).map((l) => [l.id, l]));

    for (const id of leadIds) {
      const l = leadsMap.get(id);
      if (!l) throw new Error(`Lead ${id} nie istnieje`);
      if (!l.product || !l.quantity || Number(l.quantity) <= 0) {
        throw new Error(`Lead „${l.name ?? id}" nie ma produktu / ilości — uzupełnij, zanim dodasz do wspólnego transportu`);
      }
    }

    // 2) Pre-check dostępności magazynu — sumuj tylko leady bez aktywnej rezerwacji
    const needByProduct = new Map<string, { tons: number; leads: string[] }>();
    for (const l of leadsMap.values()) {
      if (l.reservation_status === "zarezerwowany") continue; // już zarezerwowany — nie liczymy podwójnie
      const cur = needByProduct.get(l.product) ?? { tons: 0, leads: [] };
      cur.tons += Number(l.quantity);
      cur.leads.push(l.name ?? l.id);
      needByProduct.set(l.product, cur);
    }

    if (needByProduct.size > 0) {
      const products = Array.from(needByProduct.keys()) as ("pellet_paleta" | "pellet_bigbag" | "inne")[];
      const { data: bal, error: bErr } = await context.supabase
        .from("stock_balance")
        .select("product, physical, reserved, available")
        .in("product", products);
      if (bErr) throw new Error(bErr.message);
      const balMap = new Map((bal ?? []).map((b: any) => [b.product, Number(b.available ?? 0)]));

      const shortages: string[] = [];
      for (const [product, { tons, leads }] of needByProduct.entries()) {
        const avail = balMap.get(product) ?? 0;
        if (tons > avail) {
          shortages.push(
            `${product}: potrzeba ${tons.toFixed(2)} t, dostępne ${avail.toFixed(2)} t (leady: ${leads.join(", ")})`,
          );
        }
      }
      if (shortages.length > 0) {
        throw new Error(
          `Za mało wolnego towaru na magazynie — nie można utworzyć draftu:\n• ${shortages.join("\n• ")}\nZwolnij rezerwacje lub uzupełnij zasoby.`,
        );
      }
    }

    // 3) Utwórz pool
    const { data: pool, error } = await context.supabase
      .from("transport_pools")
      .insert({
        name: data.name,
        route_to: data.route_to,
        total_tons,
        capacity_tons: data.capacity_tons,
        estimated_km: data.estimated_km ?? null,
        estimated_cost: data.estimated_cost ?? null,
        cost_per_ton: data.cost_per_ton ?? null,
        notes: data.notes ?? null,
        status: "draft",
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    // 4) Item lines
    const { error: itemErr } = await context.supabase.from("transport_pool_items").insert(
      data.items.map((i, idx) => ({
        pool_id: pool.id,
        lead_id: i.lead_id,
        tons: i.tons,
        detour_km: i.detour_km ?? null,
        share_cost: i.share_cost ?? null,
        stop_order: i.stop_order ?? idx,
      })),
    );
    if (itemErr) throw new Error(itemErr.message);

    // 5) Oznacz leady jako zgrupowane
    await context.supabase
      .from("leads")
      .update({ pooling_status: "zgrupowany" })
      .in("id", leadIds);

    // 6) Auto-rezerwacja — idempotentna (RPC sam sprawdza reservation_status = 'zarezerwowany' → RETURN)
    const reservationErrors: string[] = [];
    for (const l of leadsMap.values()) {
      if (l.reservation_status === "zarezerwowany") continue; // pomiń — już zarezerwowane wcześniej
      const { error: rErr } = await context.supabase.rpc("reserve_stock_for_lead", { _lead_id: l.id });
      if (rErr) reservationErrors.push(`${l.name ?? l.id}: ${rErr.message}`);
    }
    if (reservationErrors.length > 0) {
      // Nie rollbackujemy poola — dajemy operatorowi info, co dokończyć ręcznie
      throw new Error(`Pool utworzony, ale nie udało się zarezerwować:\n• ${reservationErrors.join("\n• ")}`);
    }

    return pool;
  });

// ---------- list pools ----------
export const listPools = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("transport_pools")
      .select(
        "id, name, route_to, total_tons, capacity_tons, estimated_km, estimated_cost, cost_per_ton, status, transport_id, notes, created_at, transport_pool_items(id, tons, detour_km, share_cost, stop_order, leads(id, name, phone, city, postal_code, product, pooling_lat, pooling_lng, assigned_to, status_key))",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const scope = await getUserScope(context.supabase, context.userId);
    if (!scope.salesOnly) return data ?? [];
    // Handlowiec: widzi obecność cudzych leadów w poolu, ale bez danych kontaktowych.
    return (data ?? []).map((p: any) => ({
      ...p,
      transport_pool_items: (p.transport_pool_items ?? []).map((it: any) =>
        it.leads
          ? { ...it, leads: maskContact(it.leads, it.leads.assigned_to === context.userId) }
          : it,
      ),
    }));

  });

// ---------- cancel / delete pool ----------
// Odpina leady, usuwa pozycje pool_items, kasuje powiązany transport (jeśli był),
// wpisuje audit_log. Rezerwacje magazynowe leadów pozostają — chyba że
// `releaseReservations = true`, wtedy wywołujemy `cancel_lead` per lead.
export const cancelPool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      releaseReservations: z.boolean().optional().default(false),
      reason: z.string().max(500).optional().nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    // Role guard: tylko admin / logistyk / transport mogą usuwać wspólne transporty
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const allowed = new Set(["admin", "logistyk", "transport"]);
    const ok = (roles ?? []).some((r: any) => allowed.has(r.role));
    if (!ok) throw new Error("Brak uprawnień do usuwania wspólnych transportów");

    // Pobierz pool + items
    const { data: pool, error: poolErr } = await context.supabase
      .from("transport_pools")
      .select("id, name, route_to, status, transport_id, total_tons, capacity_tons")
      .eq("id", data.id)
      .maybeSingle();
    if (poolErr) throw new Error(poolErr.message);
    if (!pool) throw new Error("Pool nie znaleziony");

    const { data: items } = await context.supabase
      .from("transport_pool_items")
      .select("lead_id, tons")
      .eq("pool_id", data.id);
    const leadIds = (items ?? []).map((i: any) => i.lead_id).filter(Boolean);

    // Opcjonalnie: całkowicie anuluj leady (zwalnia rezerwacje magazynowe)
    if (data.releaseReservations && leadIds.length > 0) {
      for (const lid of leadIds) {
        await context.supabase.rpc("cancel_lead", {
          _lead_id: lid,
          _reason: data.reason ?? `Anulowanie wspólnego transportu: ${pool.name}`,
        });
      }
    } else if (leadIds.length > 0) {
      // Standardowo — odpięcie do puli poczekalni, rezerwacja zostaje
      await context.supabase
        .from("leads")
        .update({ pooling_status: "poczekalnia" })
        .in("id", leadIds);
    }

    // Usuń pozycje pool_items
    await context.supabase.from("transport_pool_items").delete().eq("pool_id", data.id);

    // Odepnij / usuń powiązany transport w kalendarzu
    if (pool.transport_id) {
      await context.supabase.from("transports").delete().eq("id", pool.transport_id);
    }

    // Oznacz pool jako anulowany (zachowujemy wpis dla audytu)
    const { error } = await context.supabase
      .from("transport_pools")
      .update({ status: "anulowany", transport_id: null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    // Audit log
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: "pool_cancelled",
      entity_type: "transport_pool",
      entity_id: pool.id,
      details: {
        name: pool.name,
        route_to: pool.route_to,
        status_before: pool.status,
        total_tons: pool.total_tons,
        transport_id: pool.transport_id,
        lead_ids: leadIds,
        released_reservations: !!data.releaseReservations,
        reason: data.reason ?? null,
      },
    });

    return { ok: true, released: !!data.releaseReservations, leads: leadIds.length };
  });

// ---------- get pool manifest (aggregated loading list) ----------
export const getPoolManifest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const scope = await getUserScope(context.supabase, context.userId);
    const { data: pool, error } = await context.supabase
      .from("transport_pools")
      .select(
        "id, name, route_to, total_tons, capacity_tons, estimated_km, estimated_cost, status, transport_id, notes, created_at, transport_pool_items(id, tons, share_cost, stop_order, detour_km, leads(id, name, first_name, last_name, phone, email, city, postal_code, product, quantity, notes, has_unloading_equipment, assigned_to))",
      )
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    if (!pool) throw new Error("Pool nie znaleziony");


    const rawItems = ((pool as any).transport_pool_items ?? []) as Array<{
      id: string;
      tons: number;
      share_cost: number | null;
      stop_order: number | null;
      detour_km: number | null;
      leads: {
        id: string;
        name: string;
        first_name: string | null;
        last_name: string | null;
        phone: string | null;
        email: string | null;
        city: string | null;
        postal_code: string | null;
        product: "pellet_paleta" | "pellet_bigbag" | "inne";
        quantity: number | null;
        notes: string | null;
        has_unloading_equipment: boolean | null;
      } | null;
    }>;

    const items = rawItems
      .slice()
      .sort((a, b) => (a.stop_order ?? 0) - (b.stop_order ?? 0))
      .map((i) => {
        const raw = i.leads as (typeof i.leads & { assigned_to?: string | null }) | null;
        const owned = !scope.salesOnly || raw?.assigned_to === context.userId;
        const l = raw ? (maskContact(raw as any, owned) as typeof raw) : null;
        const product = l?.product ?? "inne";
        const pieceKg = product === "pellet_paleta" ? 960 : product === "pellet_bigbag" ? 1000 : null;
        const tons = Number(i.tons);
        const pieces = pieceKg ? Math.round((tons * 1000) / pieceKg) : null;
        return {
          item_id: i.id,
          lead_id: l?.id ?? null,
          lead_name: l?.name ?? "—",
          lead_full_name:
            [l?.first_name, l?.last_name].filter(Boolean).join(" ").trim() || l?.name || "—",
          phone: l?.phone ?? null,
          email: l?.email ?? null,
          city: l?.city ?? null,
          postal_code: l?.postal_code ?? null,

          product,
          tons,
          pieces,
          piece_kg: pieceKg,
          share_cost: i.share_cost !== null ? Number(i.share_cost) : null,
          detour_km: i.detour_km,
          lead_notes: l?.notes ?? null,
          has_unloading_equipment: !!l?.has_unloading_equipment,
        };
      });

    // Agregacja per produkt
    const byProduct = new Map<
      string,
      { product: string; total_tons: number; total_pieces: number | null; piece_kg: number | null }
    >();
    for (const it of items) {
      const cur = byProduct.get(it.product) ?? {
        product: it.product,
        total_tons: 0,
        total_pieces: it.pieces === null ? null : 0,
        piece_kg: it.piece_kg,
      };
      cur.total_tons = Math.round((cur.total_tons + it.tons) * 1000) / 1000;
      if (cur.total_pieces !== null && it.pieces !== null) cur.total_pieces += it.pieces;
      else if (it.pieces === null) cur.total_pieces = null;
      byProduct.set(it.product, cur);
    }

    return {
      pool: {
        id: pool.id,
        name: pool.name,
        route_to: pool.route_to,
        status: pool.status,
        total_tons: Number(pool.total_tons),
        capacity_tons: Number(pool.capacity_tons),
        estimated_km: pool.estimated_km,
        estimated_cost: pool.estimated_cost,
        transport_id: pool.transport_id,
        notes: pool.notes,
      },
      items,
      aggregate: Array.from(byProduct.values()),
    };
  });

// ---------- confirm pool → transport ----------
const ConfirmInput = z.object({
  id: z.string().uuid(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduled_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .nullable(),
  driver: z.string().max(120).optional().nullable(),
  vehicle: z.string().max(120).optional().nullable(),
  destination_zone: z.string().max(200).optional().nullable(),
  reserve_stock: z.boolean().default(true),
});

export const confirmPool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ConfirmInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: pool, error: pErr } = await context.supabase
      .from("transport_pools")
      .select(
        "id, name, route_to, total_tons, transport_pool_items(id, tons, share_cost, stop_order, leads(id, name, city, postal_code, product, quantity))",
      )
      .eq("id", data.id)
      .single();
    if (pErr) throw new Error(pErr.message);
    if (!pool) throw new Error("Pool nie znaleziony");

    const items = ((pool as any).transport_pool_items ?? []) as Array<{
      id: string;
      tons: number;
      leads: {
        id: string;
        name: string;
        city: string | null;
        postal_code: string | null;
        product: "pellet_paleta" | "pellet_bigbag" | "inne";
      } | null;
    }>;
    if (items.length === 0) throw new Error("Pool nie ma pozycji");

    const firstCity = items[0]?.leads?.city ?? pool.route_to;
    const timeNote = data.scheduled_time ? `Załadunek ${data.scheduled_time}` : null;
    const combinedNotes = [
      `Wspólny transport (${items.length} klientów)`,
      timeNote,
    ]
      .filter(Boolean)
      .join(" · ");

    // 1. Transport
    const { data: transport, error: tErr } = await context.supabase
      .from("transports")
      .insert({
        scheduled_date: data.scheduled_date,
        city: firstCity,
        zone: data.destination_zone ?? null,
        destination_address: items
          .map((i) => `${i.leads?.city ?? ""} (${i.tons} t)`)
          .join(" · "),
        driver: data.driver ?? null,
        vehicle: data.vehicle ?? null,
        capacity_kg: Number(pool.total_tons) * 1000,
        status: "planowany",
        pool_id: pool.id,
        notes: combinedNotes,
      })
      .select()
      .single();
    if (tErr) throw new Error(tErr.message);

    // 2. transport_items — jeden per lead, produkt z leada
    const { error: iErr } = await context.supabase.from("transport_items").insert(
      items.map((i) => ({
        transport_id: transport.id,
        lead_id: i.leads?.id ?? null,
        product: i.leads?.product ?? "inne",
        quantity: Number(i.tons),
        address: [i.leads?.postal_code, i.leads?.city].filter(Boolean).join(" "),
      })),
    );
    if (iErr) throw new Error(iErr.message);

    // 3. Rezerwacja magazynu — per lead, idempotentnie (RPC pomija już zarezerwowane)
    if (data.reserve_stock) {
      const leadIdsAll = items.map((i) => i.leads?.id).filter(Boolean) as string[];
      const reservationErrors: string[] = [];
      for (const lid of leadIdsAll) {
        const { error: rpcErr } = await context.supabase.rpc("reserve_stock_for_lead", {
          _lead_id: lid,
        });
        if (rpcErr) reservationErrors.push(`${lid.slice(0, 8)}: ${rpcErr.message}`);
      }
      if (reservationErrors.length > 0) {
        throw new Error(
          `Nie udało się zarezerwować towaru dla wszystkich leadów: ${reservationErrors.join("; ")}`,
        );
      }
    }

    // 4. Update leads + pool (RPC ustawia reservation_status; tu ustawiamy pooling/wygrany)
    const leadIds = items.map((i) => i.leads?.id).filter(Boolean) as string[];
    if (leadIds.length > 0) {
      await context.supabase
        .from("leads")
        .update({ pooling_status: "wyslany", status: "wygrany" })
        .in("id", leadIds);
    }
    await context.supabase
      .from("transport_pools")
      .update({ status: "potwierdzony", transport_id: transport.id })
      .eq("id", pool.id);


    return { transport_id: transport.id };
  });

// ---------- add lead to existing draft pool ----------
const AddLeadInput = z.object({
  pool_id: z.string().uuid(),
  lead_id: z.string().uuid(),
});

export const addLeadToPool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AddLeadInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: pool, error: pErr } = await context.supabase
      .from("transport_pools")
      .select("id, status, total_tons, capacity_tons")
      .eq("id", data.pool_id)
      .single();
    if (pErr || !pool) throw new Error("Nie znaleziono transportu");
    if (pool.status !== "draft") throw new Error("Do transportu można dopisywać tylko w statusie draft");

    const { data: lead, error: lErr } = await context.supabase
      .from("leads")
      .select("id, name, quantity, reservation_status, pooling_lat, pooling_lng")
      .eq("id", data.lead_id)
      .single();
    if (lErr || !lead) throw new Error("Nie znaleziono leada");
    const tons = Number(lead.quantity ?? 0);
    if (!tons) throw new Error("Lead nie ma określonego tonażu");

    const newTotal = Number(pool.total_tons ?? 0) + tons;
    if (newTotal > Number(pool.capacity_tons ?? 24)) {
      throw new Error(`Przekroczono pojemność (${newTotal}t > ${pool.capacity_tons}t)`);
    }

    const { data: existing } = await context.supabase
      .from("transport_pool_items")
      .select("stop_order")
      .eq("pool_id", data.pool_id);
    const nextOrder = (existing ?? []).reduce((m, x: any) => Math.max(m, Number(x.stop_order ?? 0)), -1) + 1;

    const { error: iErr } = await context.supabase.from("transport_pool_items").insert({
      pool_id: data.pool_id,
      lead_id: data.lead_id,
      tons,
      stop_order: nextOrder,
    });
    if (iErr) throw new Error(iErr.message);

    await context.supabase
      .from("transport_pools")
      .update({ total_tons: newTotal })
      .eq("id", data.pool_id);

    await context.supabase
      .from("leads")
      .update({ pooling_status: "zgrupowany" })
      .eq("id", data.lead_id);

    if (lead.reservation_status !== "zarezerwowany") {
      await context.supabase.rpc("reserve_stock_for_lead", { _lead_id: data.lead_id });
    }

    return { ok: true };
  });

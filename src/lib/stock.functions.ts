import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { productEnum, txnEnum } from "@/lib/product-enum";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function canSeeStock(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase
    .from("user_roles").select("role").eq("user_id", context.userId);
  if (error) return false;
  return (data ?? []).some((r: { role: string }) => ["admin", "warehouse", "logistyk", "transport"].includes(r.role));
}

export const listStockBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await canSeeStock(context))) return [];
    const { data, error } = await context.supabase
      .from("stock_balance")
      .select("*");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Kursy z importu odebrane, ale jeszcze niezaksięgowane w magazynie (Big Bagi). */
export const getPendingImportHauls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("get_pending_import_hauls");
    if (error) throw new Error(error.message);
    const row = ((data ?? []) as any[])[0];
    return {
      tons: Number(row?.tons ?? 0),
      units: Number(row?.units ?? 0),
      hauls: Number(row?.hauls ?? 0),
    };
  });

export const listStockEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("stock_events")
      .select("id, product, txn_type, quantity, units, reference, note, lead_id, created_at, created_by, leads(name)")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listStockLots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await canSeeStock(context))) return [];
    const { data, error } = await context.supabase
      .from("stock_lots")
      .select("id, product, quantity, remaining_quantity, units, remaining_units, unit_price, vat_rate, supplier, invoice_number, note, created_at, import_wagon_id, stock_event_id")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    // Numery i daty wagonów, z których przyjęto partie (dostępne dla ról magazynowych).
    const wagonIds = Array.from(
      new Set((data ?? []).map((l: any) => l.import_wagon_id).filter(Boolean)),
    ) as string[];
    const briefs = new Map<string, { wagon_number: string; arrival_date: string }>();
    if (wagonIds.length > 0) {
      const { data: rows } = await context.supabase.rpc("get_import_wagon_briefs", { _ids: wagonIds });
      for (const row of (rows ?? []) as any[]) {
        briefs.set(row.id, { wagon_number: row.wagon_number, arrival_date: row.arrival_date });
      }
    }

    // Data kursu do Małaszewicz, z którego powstała partia.
    const eventIds = (data ?? []).filter((l: any) => l.import_wagon_id && l.stock_event_id).map((l: any) => l.stock_event_id);
    const haulDates = new Map<string, string>();
    if (eventIds.length > 0) {
      const { data: rows } = await context.supabase.rpc("get_lot_haul_dates", { _event_ids: eventIds });
      for (const row of (rows ?? []) as any[]) haulDates.set(row.stock_event_id, row.haul_date);
    }

    return (data ?? []).map((l: any) => {
      const b = l.import_wagon_id ? briefs.get(l.import_wagon_id) : undefined;
      return {
        ...l,
        wagon: b ? { wagon_number: b.wagon_number, haul_date: haulDates.get(l.stock_event_id) ?? null } : null,
      };
    });
  });


export const addStockEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      product: productEnum,
      txn_type: txnEnum,
      quantity: z.number().positive(),
      /** Liczba sztuk opakowań (np. Big Bagów) — opcjonalna, obok tonażu. */
      units: z.number().min(0).max(100000).optional().nullable(),

      reference: z.string().max(120).optional().nullable(),
      note: z.string().max(500).optional().nullable(),
      lead_id: z.string().uuid().optional().nullable(),
      // PZ — partia magazynowa (tylko dla przyjęcia)
      unit_price: z.number().min(0).max(100000).optional().nullable(),
      vat_rate: z.union([z.literal(0), z.literal(8), z.literal(23)]).optional().nullable(),
      supplier: z.string().max(200).optional().nullable(),
      invoice_number: z.string().max(120).optional().nullable(),
      // PZ — koszt paliwa dowozu na magazyn
      pickup_location_id: z.string().uuid().optional().nullable(),
      transport_km: z.number().min(0).max(10000).optional().nullable(),
      fuel_cost: z.number().min(0).max(1000000).optional().nullable(),
      /** Wagon importowy, z którego pochodzi przyjęcie. */
      import_wagon_id: z.string().uuid().optional().nullable(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error, data: row } = await context.supabase
      .from("stock_events")
      .insert({
        product: data.product,
        txn_type: data.txn_type,
        quantity: data.quantity,
        units: data.units ?? null,

        reference: data.reference ?? null,
        note: data.note ?? null,
        lead_id: data.lead_id ?? null,
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Przyjęcie → utwórz partię FIFO z ceną zakupu
    if (data.txn_type === "przyjecie") {
      // Koszt paliwa dowozu → osobny wydatek w module Płatności
      let fuelExpenseId: string | null = null;
      const fuelCost = Number(data.fuel_cost ?? 0);
      if (fuelCost > 0) {
        let locName = "";
        if (data.pickup_location_id) {
          const { data: loc } = await context.supabase
            .from("pickup_locations")
            .select("name")
            .eq("id", data.pickup_location_id)
            .maybeSingle();
          locName = (loc as any)?.name ?? "";
        }
        const { data: exp, error: ee } = await context.supabase
          .from("expenses")
          .insert({
            description: `Paliwo — dostawa na magazyn${locName ? ` z: ${locName}` : ""}${data.transport_km ? ` (${Math.round(Number(data.transport_km))} km)` : ""}`,
            amount: fuelCost,
            expense_date: new Date().toISOString().slice(0, 10),
            category: "paliwo",
            vat_rate: 23,
            notes: `Przyjęcie ${data.quantity} t (${data.product}). Koszt samego paliwa, bez kosztu kierowcy.`,
            created_by: context.userId,
          } as any)
          .select("id")
          .single();
        if (ee) throw new Error(ee.message);
        fuelExpenseId = (exp as any)?.id ?? null;
      }

      const { error: le } = await context.supabase.from("stock_lots").insert({
        product: data.product,
        quantity: data.quantity,
        remaining_quantity: data.quantity,
        units: data.units ?? null,
        remaining_units: data.units ?? null,

        unit_price: data.unit_price ?? 0,
        vat_rate: data.vat_rate ?? 8,
        supplier: data.supplier ?? null,
        invoice_number: data.invoice_number ?? null,
        note: data.note ?? null,
        stock_event_id: row.id,
        created_by: context.userId,
        pickup_location_id: data.pickup_location_id ?? null,
        transport_km: data.transport_km ?? null,
        fuel_cost: fuelCost > 0 ? fuelCost : null,
        fuel_expense_id: fuelExpenseId,
        import_wagon_id: data.import_wagon_id ?? null,
      } as any);
      if (le) throw new Error(le.message);
    }
    return row;
  });



export const reserveForLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      lead_id: z.string().uuid(),
      product: productEnum,
      quantity: z.number().positive(),
      note: z.string().max(500).optional().nullable(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // Check available (physical - reserved)
    const { data: bal } = await context.supabase
      .from("stock_balance")
      .select("physical, reserved")
      .eq("product", data.product)
      .maybeSingle();
    const physical = Number(bal?.physical ?? 0);
    const reserved = Number(bal?.reserved ?? 0);
    const available = physical - reserved;
    if (data.quantity > available) {
      throw new Error(`Za mało dostępnego stanu: ${available} < ${data.quantity}`);
    }
    const { data: row, error } = await context.supabase
      .from("stock_events")
      .insert({
        product: data.product,
        txn_type: "rezerwacja",
        quantity: data.quantity,
        lead_id: data.lead_id,
        note: data.note ?? null,
        reference: `LEAD:${data.lead_id.slice(0, 8)}`,
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    // Keep leads in sync so the CRM "Z rezerwacją" tab matches the warehouse
    const { data: lead } = await context.supabase
      .from("leads")
      .select("product, quantity")
      .eq("id", data.lead_id)
      .maybeSingle();
    await context.supabase
      .from("leads")
      .update({
        reservation_status: "zarezerwowany",
        product: lead?.product ?? data.product,
        quantity: lead?.quantity ?? data.quantity,
      })
      .eq("id", data.lead_id);
    return row;
  });

export const releaseReservation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      lead_id: z.string().uuid(),
      product: productEnum,
      quantity: z.number().positive(),
      note: z.string().max(500).optional().nullable(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("stock_events")
      .insert({
        product: data.product,
        txn_type: "zwolnienie_rez",
        quantity: data.quantity,
        lead_id: data.lead_id,
        note: data.note ?? null,
        reference: `LEAD:${data.lead_id.slice(0, 8)}`,
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    // If net reservation for this lead is now 0, mark lead as released
    const { data: evs } = await context.supabase
      .from("stock_events")
      .select("txn_type, quantity")
      .eq("lead_id", data.lead_id);
    const net = (evs ?? []).reduce((s, e) => {
      if (e.txn_type === "rezerwacja") return s + Number(e.quantity);
      if (e.txn_type === "zwolnienie_rez") return s - Number(e.quantity);
      return s;
    }, 0);
    if (net <= 0) {
      await context.supabase
        .from("leads")
        .update({ reservation_status: "zwolniony" })
        .eq("id", data.lead_id);
    }
    return row;
  });

export const listOpenLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("leads")
      .select("id, name, city, product, quantity, status, sold_units, reservation_status")
      .in("status", ["nowy", "w_kontakcie", "oferta"])
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const deleteStockEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      reason: z.string().trim().max(500).optional().or(z.literal("")),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // Role check: admin / warehouse
    const [{ data: isAdmin }, { data: isWarehouse }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "warehouse" }),
    ]);
    if (!isAdmin && !isWarehouse) {
      throw new Error("Brak uprawnień — wymagana rola admin lub magazynier.");
    }

    // Load event before delete for audit + downstream lead sync
    const { data: ev, error: le } = await context.supabase
      .from("stock_events")
      .select("id, product, txn_type, quantity, units, lead_id, reference, note, created_at")
      .eq("id", data.id)
      .single();
    if (le || !ev) throw new Error(le?.message ?? "Zdarzenie nie istnieje");

    const { error: de } = await context.supabase
      .from("stock_events")
      .delete()
      .eq("id", data.id);
    if (de) throw new Error(de.message);

    // Audit log
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: "stock_event.delete",
      entity_type: "stock_event",
      entity_id: ev.id,
      details: {
        product: ev.product,
        txn_type: ev.txn_type,
        quantity: Number(ev.quantity),
        units: ev.units != null ? Number(ev.units) : null,
        lead_id: ev.lead_id,
        reference: ev.reference,
        note: ev.note,
        original_created_at: ev.created_at,
        reason: data.reason || null,
      },
    } as any);

    // Recompute reservation_status for the linked lead
    if (ev.lead_id) {
      const { data: evs } = await context.supabase
        .from("stock_events")
        .select("txn_type, quantity")
        .eq("lead_id", ev.lead_id);
      const net = (evs ?? []).reduce((s, e: any) => {
        if (e.txn_type === "rezerwacja") return s + Number(e.quantity);
        if (e.txn_type === "zwolnienie_rez") return s - Number(e.quantity);
        return s;
      }, 0);
      const hasWydanie = (evs ?? []).some((e: any) => e.txn_type === "wydanie");
      const newStatus = hasWydanie ? "wydany" : net > 0 ? "zarezerwowany" : "zwolniony";
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await (newStatus === "wydany" && isAdmin ? supabaseAdmin : context.supabase)
        .from("leads")
        .update({ reservation_status: newStatus })
        .eq("id", ev.lead_id);
    }

    return { ok: true };
  });

// Domyślna cena zakupu podpowiadana w formularzu PZ (z Ustawień)
export const getDefaultPurchasePrice = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("system_settings")
      .select("value")
      .eq("key", "pellet_unit_cost_pln")
      .maybeSingle();
    return {
      pln_per_ton: Number((data?.value as any)?.pln_per_ton ?? 0),
      vat_rate: Number((data?.value as any)?.vat_rate ?? 8),
    };
  });

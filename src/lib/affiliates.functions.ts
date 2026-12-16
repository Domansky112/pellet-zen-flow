import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const AFFILIATE_METHODS = [
  { value: "przelew", label: "Przelew bankowy" },
  { value: "gotowka", label: "Gotówka" },
  { value: "kompensata", label: "Kompensata / rabat" },
] as const;

const Amount = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string") {
    const n = Number(v.trim().replace(/\s+/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return v;
}, z.number().nonnegative().max(10_000_000).nullable());

const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const PartnerInput = z.object({
  id: z.string().uuid().optional(),
  full_name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().max(200).nullable().optional(),
  nip: z.string().trim().max(20).nullable().optional(),
  bank_account: z.string().trim().max(64).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["aktywny", "nieaktywny"]).default("aktywny"),
  rate_per_ton: Amount.nullable().optional(),
});

const CommissionInput = z.object({
  id: z.string().uuid().optional(),
  partner_id: z.string().uuid(),
  lead_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(300),
  amount: Amount.transform((v) => (v ?? 0) as number).pipe(z.number().nonnegative()),
  tons: Amount.nullable().optional(),
  rate_per_ton: Amount.nullable().optional(),
  commission_date: DateStr,
  notes: z.string().trim().max(1000).nullable().optional(),
});

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Brak uprawnień — wymagana rola administratora.");
}

export type AffiliatePartnerRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  nip: string | null;
  bank_account: string | null;
  rate_per_ton: number | null;
  notes: string | null;
  status: string;
  user_id: string | null;
  /** E-mail, którym partner loguje się do panelu (gdy ma dostęp). */
  portal_email: string | null;
  pending_total: number;
  pending_count: number;
  paid_total: number;
};

export const listAffiliatePartners = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [{ data: partners, error }, { data: comms, error: e2 }] = await Promise.all([
      context.supabase
        .from("affiliate_partners")
        .select("id, full_name, phone, email, nip, bank_account, notes, status, rate_per_ton, user_id")
        .order("full_name", { ascending: true })
        .limit(500),
      context.supabase.from("affiliate_commissions").select("partner_id, amount, status").limit(5000),
    ]);
    if (error) throw new Error(error.message);
    if (e2) throw new Error(e2.message);

    const portalEmails = new Map<string, string>();
    const withAccess = (partners ?? []).filter((p: any) => p.user_id);
    if (withAccess.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await Promise.all(
        withAccess.map(async (p: any) => {
          const { data: u } = await supabaseAdmin.auth.admin.getUserById(p.user_id);
          if (u?.user?.email) portalEmails.set(p.id, u.user.email);
        }),
      );
    }

    const rows: AffiliatePartnerRow[] = (partners ?? []).map((p: any) => {
      const mine = (comms ?? []).filter((c: any) => c.partner_id === p.id);
      const pending = mine.filter((c: any) => c.status === "nierozliczona");
      return {
        ...p,
        portal_email: portalEmails.get(p.id) ?? null,
        pending_total: pending.reduce((s: number, c: any) => s + Number(c.amount ?? 0), 0),
        pending_count: pending.length,
        paid_total: mine
          .filter((c: any) => c.status === "wyplacona")
          .reduce((s: number, c: any) => s + Number(c.amount ?? 0), 0),
      };
    });
    return { partners: rows };
  });

export const upsertAffiliatePartner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => PartnerInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { id, ...rest } = data;
    const payload = id ? { id, ...rest } : { ...rest, created_by: context.userId };
    const { error } = await context.supabase.from("affiliate_partners").upsert(payload as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAffiliatePartner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: row } = await context.supabase
      .from("affiliate_partners")
      .select("user_id")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.supabase.from("affiliate_partners").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    // Usunięty partner nie może zachować konta do panelu.
    if ((row as any)?.user_id) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.auth.admin.deleteUser((row as any).user_id);
    }
    return { ok: true };
  });

// ─────────────────────────────────────────────────────────────
// Dostęp partnera do panelu partnera (login = e-mail, hasło nadaje administrator)
// ─────────────────────────────────────────────────────────────

export const setAffiliatePartnerAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        partner_id: z.string().uuid(),
        email: z.string().trim().toLowerCase().email().max(120),
        password: z.string().min(8).max(128).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: partner, error: pe } = await admin
      .from("affiliate_partners")
      .select("id, full_name, user_id")
      .eq("id", data.partner_id)
      .maybeSingle();
    if (pe) throw new Error(pe.message);
    if (!partner) throw new Error("Nie znaleziono partnera.");
    const friendly = (msg: string) =>
      /already|registered|exists/i.test(msg) ? "Ten adres e-mail jest już używany przez inne konto." : msg;

    if (partner.user_id) {
      const patch: Record<string, unknown> = { email: data.email, email_confirm: true };
      if (data.password) patch["password"] = data.password;
      const { error } = await supabaseAdmin.auth.admin.updateUserById(partner.user_id, patch);
      if (error) throw new Error(friendly(error.message));
    } else {
      if (!data.password) throw new Error("Podaj hasło dla nowego konta (min. 8 znaków).");
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: partner.full_name, role: "partner" },
      });
      if (error) throw new Error(friendly(error.message));
      const uid = created.user?.id;
      if (!uid) throw new Error("Nie udało się utworzyć konta.");
      // Nowe konto dostaje wyłącznie rolę partnera — żadnej roli firmowej.
      const { error: delErr } = await admin.from("user_roles").delete().eq("user_id", uid);
      const { error: insErr } = delErr
        ? { error: delErr }
        : await admin.from("user_roles").insert({ user_id: uid, role: "partner" });
      const { error: linkErr } = insErr
        ? { error: insErr }
        : await admin.from("affiliate_partners").update({ user_id: uid }).eq("id", partner.id);
      if (linkErr) {
        await supabaseAdmin.auth.admin.deleteUser(uid);
        throw new Error(linkErr.message);
      }
    }
    await admin.from("audit_log").insert({
      actor_id: context.userId,
      action: partner.user_id ? "affiliate_partner.access_updated" : "affiliate_partner.access_granted",
      entity_type: "affiliate_partner",
      entity_id: partner.id,
      details: { email: data.email, password_changed: !!data.password },
    });
    return { ok: true };
  });

export const revokeAffiliatePartnerAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ partner_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: partner } = await admin
      .from("affiliate_partners")
      .select("id, user_id")
      .eq("id", data.partner_id)
      .maybeSingle();
    if (!partner?.user_id) return { ok: true };
    const { error } = await supabaseAdmin.auth.admin.deleteUser(partner.user_id);
    if (error && !/not found/i.test(error.message)) throw new Error(error.message);
    const { error: ue } = await admin.from("affiliate_partners").update({ user_id: null }).eq("id", partner.id);
    if (ue) throw new Error(ue.message);
    await admin.from("audit_log").insert({
      actor_id: context.userId,
      action: "affiliate_partner.access_revoked",
      entity_type: "affiliate_partner",
      entity_id: partner.id,
      details: {},
    });
    return { ok: true };
  });

export const listAffiliateCommissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ partner_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const [{ data: rows, error }, { data: settlements, error: e2 }] = await Promise.all([
      context.supabase
        .from("affiliate_commissions")
        .select("id, lead_id, description, amount, tons, rate_per_ton, commission_date, status, settlement_id, notes, file_paths, leads(lead_number, name)")
        .eq("partner_id", data.partner_id)
        .order("commission_date", { ascending: false })
        .limit(1000),
      context.supabase
        .from("affiliate_settlements")
        .select("id, total_amount, paid_at, method, notes")
        .eq("partner_id", data.partner_id)
        .order("paid_at", { ascending: false })
        .limit(200),
    ]);
    if (error) throw new Error(error.message);
    if (e2) throw new Error(e2.message);
    return { commissions: rows ?? [], settlements: settlements ?? [] };
  });

export const upsertAffiliateCommission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => CommissionInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { id, ...rest } = data;
    const payload = id ? { id, ...rest } : { ...rest, created_by: context.userId };
    const { error } = await context.supabase.from("affiliate_commissions").upsert(payload as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAffiliateCommission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: row } = await context.supabase
      .from("affiliate_commissions")
      .select("status")
      .eq("id", data.id)
      .maybeSingle();
    if (row?.status === "wyplacona") throw new Error("Nie można usunąć rozliczonej pozycji.");
    const { error } = await context.supabase.from("affiliate_commissions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const settleAffiliate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        partner_id: z.string().uuid(),
        commission_ids: z.array(z.string().uuid()).nullable().optional(),
        paid_at: DateStr,
        method: z.enum(["przelew", "gotowka", "kompensata"]).default("przelew"),
        notes: z.string().trim().max(1000).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: res, error } = await context.supabase.rpc("settle_affiliate_commissions", {
      _partner_id: data.partner_id,
      _commission_ids: data.commission_ids ?? null,
      _paid_at: data.paid_at,
      _method: data.method,
      _notes: data.notes ?? null,
    } as any);
    if (error) throw new Error(error.message);
    return res as { ok: boolean; total: number; count: number };
  });

export const searchLeadsForAffiliate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ q: z.string().trim().max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const q = data.q.replace(/[^\p{L}\p{N}\s#\-]/gu, "").trim();
    if (!q) return { leads: [] };
    const { data: rows, error } = await context.supabase
      .from("leads")
      .select("id, lead_number, name, city")
      .is("deleted_at", null)
      .or(`name.ilike.%${q}%,lead_number.ilike.%${q}%`)
      .order("created_at", { ascending: false })
      .limit(15);
    if (error) throw new Error(error.message);
    return { leads: rows ?? [] };
  });

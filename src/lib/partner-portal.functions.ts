import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildPartnerDeliveries } from "@/lib/partner-portal";

/** Wszystkie dane panelu partnera — tylko jego własne, bez cen sprzedaży i danych kontaktowych klientów. */
export const getPartnerPortal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { resolvePartner, loadPartnerScope } = await import("@/lib/partner-portal.server");
    const { admin, partner } = await resolvePartner(context);
    const scope = await loadPartnerScope(admin, partner.id);
    const leadById = new Map(scope.leads.map((l) => [l.id, l]));

    const commissions = scope.commissions.map((c) => {
      const lead = c.lead_id ? leadById.get(c.lead_id) : undefined;
      return {
        id: c.id as string,
        leadId: (c.lead_id ?? null) as string | null,
        leadNumber: lead?.lead_number ?? null,
        farm: lead ? lead.invoice_company || lead.name || null : null,
        description: c.description as string,
        date: c.commission_date as string,
        tons: c.tons == null ? null : Number(c.tons),
        rate: c.rate_per_ton == null ? null : Number(c.rate_per_ton),
        amount: Number(c.amount ?? 0),
        status: c.status as string,
        settlementId: (c.settlement_id ?? null) as string | null,
        fileCount: Array.isArray(c.file_paths) ? c.file_paths.length : 0,
      };
    });

    return {
      profile: {
        full_name: partner.full_name as string,
        phone: (partner.phone ?? null) as string | null,
        email: (partner.email ?? null) as string | null,
        nip: (partner.nip ?? null) as string | null,
        bank_account: (partner.bank_account ?? null) as string | null,
        rate_per_ton: partner.rate_per_ton == null ? null : Number(partner.rate_per_ton),
      },
      commissions,
      settlements: scope.settlements.map((s) => ({
        id: s.id as string,
        total_amount: Number(s.total_amount ?? 0),
        paid_at: s.paid_at as string,
        method: s.method as string,
        notes: (s.notes ?? null) as string | null,
      })),
      deliveries: buildPartnerDeliveries(scope.leads, scope.items),
    };
  });

/** Krótko ważny link do wyciągu wagowego dołączonego do prowizji partnera. */
export const getPartnerCommissionFileUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ commissionId: z.string().uuid(), index: z.number().int().min(0).max(9) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { resolvePartner } = await import("@/lib/partner-portal.server");
    const { admin, partner } = await resolvePartner(context);
    const { data: row, error } = await admin
      .from("affiliate_commissions")
      .select("file_paths")
      .eq("id", data.commissionId)
      .eq("partner_id", partner.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const path = (row?.file_paths ?? [])[data.index] as string | undefined;
    if (!path) throw new Error("Nie znaleziono pliku.");
    const { data: signed, error: se } = await admin.storage
      .from("import-docs")
      .createSignedUrl(path, 120);
    if (se || !signed?.signedUrl) throw new Error("Nie udało się otworzyć pliku.");
    return { url: signed.signedUrl as string };
  });

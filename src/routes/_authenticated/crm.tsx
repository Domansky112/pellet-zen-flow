import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Mail, Globe, Building2, Phone, Inbox as InboxIcon, RefreshCw, PackageCheck, PackageOpen, Trash2, StickyNote, X as XIcon } from "lucide-react";
import { listLeads, listReservedLeads, listCancelledLeads, getLeadById, assignToMe, confirmWydanie, cancelLead } from "@/lib/leads.functions";
import { listLeadStatuses, setLeadStatusKey, type LeadStatus } from "@/lib/lead-statuses.functions";
import { listLeadIdsWithNotes } from "@/lib/notes.functions";
import { NewLeadDialog } from "@/components/new-lead-dialog";
import { ImportLeadsDialog } from "@/components/import-leads-dialog";
import { LeadDetailDrawer } from "@/components/lead-detail-drawer";
import { RealizedLeaveDialog } from "@/components/realized-leave-dialog";
import { CancelReasonDialog } from "@/components/cancel-reason-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { formatDistanceToNow } from "date-fns";
import { pl } from "date-fns/locale";

const leadsQuery = queryOptions({
  queryKey: ["leads"],
  queryFn: () => listLeads(),
});

const cancelledLeadsQuery = queryOptions({
  queryKey: ["leads-cancelled"],
  queryFn: () => listCancelledLeads(),
});

const statusesQuery = queryOptions({
  queryKey: ["lead-statuses"],
  queryFn: () => listLeadStatuses(),
});

const notesIndexQuery = queryOptions({
  queryKey: ["lead-notes-index"],
  queryFn: () => listLeadIdsWithNotes(),
});

const searchSchema = z.object({
  tab: z.enum(["all", "reserved", "www", "email", "b2b", "nowy", "realized", "cancelled"]).optional(),
  product: z.enum(["pellet_paleta", "pellet_bigbag", "inne"]).optional(),
  leadId: z.string().uuid().optional(),
  status_key: z.string().optional(),
  has_notes: z.enum(["yes", "no"]).optional(),
  receipt: z.enum(["yes", "no"]).optional(),
  sort: z.enum(["smart", "newest", "oldest", "recent_note", "receipt_pending"]).optional(),
  mine: z.enum(["yes"]).optional(),
});

// A lead is "closed" (realized or cancelled) when either the reservation is
// delivered ("wydany") or the status is wygrany/przegrany. Closed leads are
// excluded from the default "Wszystkie" working view.
function isClosedLead(l: { status?: string | null; status_key?: string | null; reservation_status?: string | null }) {
  const key = (l.status_key ?? l.status ?? "") as string;
  return key === "wygrany" || key === "przegrany" || l.reservation_status === "wydany";
}
function isRealizedLead(l: { status?: string | null; status_key?: string | null; reservation_status?: string | null }) {
  const key = (l.status_key ?? l.status ?? "") as string;
  return key === "wygrany" || l.reservation_status === "wydany";
}

// Flagę "Paragon wystawiony" czytamy z kolumny leads.receipt_issued.
function readReceipt(l: unknown): boolean {
  return !!(l as { receipt_issued?: boolean | null }).receipt_issued;
}

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({
    meta: [
      { title: "CRM Inbox — Słoneczny Pellet OS" },
      { name: "description", content: "Centralny inbox zgłoszeń z WWW, e-mail i B2B." },
    ],
  }),
  validateSearch: (s) => searchSchema.parse(s),
  loader: ({ context }) => context.queryClient.ensureQueryData(leadsQuery),
  component: CrmPage,
});

type Lead = Awaited<ReturnType<typeof listLeads>>[number] & { status_key?: string | null };
type ProductFilter = "all" | "pellet_paleta" | "pellet_bigbag" | "inne";

const channelIcon = { www: Globe, email: Mail, b2b: Building2, telefon: Phone, inne: InboxIcon } as const;
const channelLabel = { www: "WWW", email: "Email", b2b: "B2B", telefon: "Telefon", inne: "Inne" } as const;

function statusStyle(s?: LeadStatus): React.CSSProperties {
  if (!s) return {};
  return {
    backgroundColor: `${s.color}22`,
    color: s.color,
    borderColor: `${s.color}55`,
  };
}

function CrmPage() {
  const { data: leads } = useSuspenseQuery(leadsQuery);
  const statuses = useQuery(statusesQuery);
  const notesIndex = useQuery(notesIndexQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const [openLead, setOpenLead] = useState<Lead | null>(null);
  const tab = search.tab ?? "all";
  const productFilter: ProductFilter = search.product ?? "all";
  const sort = search.sort ?? "newest";
  const statusFilter = search.status_key ?? "all";
  const hasNotesFilter = search.has_notes ?? "any";
  const receiptFilter = search.receipt ?? "any";

  const statusMap = useMemo(() => {
    const m = new Map<string, LeadStatus>();
    for (const s of statuses.data ?? []) m.set(s.key, s);
    return m;
  }, [statuses.data]);

  const notesByLead = useMemo(() => {
    const m = new Map<string, { last_at: string; body?: string | null }>();
    for (const r of notesIndex.data ?? []) m.set(r.lead_id, { last_at: r.last_at, body: r.body });
    return m;
  }, [notesIndex.data]);

  const reserved = useQuery({
    queryKey: ["reserved-leads", productFilter],
    queryFn: () =>
      listReservedLeads({
        data: productFilter === "all" ? {} : { product: productFilter },
      }),
  });

  const cancelled = useQuery(cancelledLeadsQuery);

  // Active vs closed split for the working "Wszystkie" view.
  const activeLeads = useMemo(() => (leads as Lead[]).filter((l) => !isClosedLead(l)), [leads]);
  const realizedLeads = useMemo(() => (leads as Lead[]).filter((l) => isRealizedLead(l)), [leads]);

  const getLeadByIdFn = useServerFn(getLeadById);
  useEffect(() => {
    const wanted = search.leadId;
    if (!wanted) return;
    let cancelledEffect = false;

    const openIt = (lead: Lead) => {
      if (cancelledEffect) return;
      setOpenLead(lead);
      const nextTab = (lead as any).deleted_at
        ? "cancelled"
        : isRealizedLead(lead)
          ? "realized"
          : isClosedLead(lead)
            ? "realized"
            : "all";
      navigate({
        search: (p: Record<string, unknown>) => ({ ...p, leadId: undefined, tab: nextTab }),
        replace: true,
      });
    };

    const found =
      (leads as Lead[]).find((l) => l.id === wanted)
      ?? (reserved.data ?? []).find((l) => l.id === wanted)
      ?? (cancelled.data ?? []).find((l) => l.id === wanted);
    if (found) {
      openIt(found as Lead);
      return;
    }

    // Lead poza wczytanymi listami (starszy, zamknięty lub anulowany) — dociągnij pojedynczo.
    (async () => {
      try {
        const lead = await getLeadByIdFn({ data: { id: wanted } });
        if (lead) openIt(lead as Lead);
        else if (!cancelledEffect) {
          toast.error("Nie znaleziono leada lub brak dostępu.");
          navigate({ search: (p: Record<string, unknown>) => ({ ...p, leadId: undefined }), replace: true });
        }
      } catch (e: any) {
        if (!cancelledEffect) toast.error(e?.message ?? "Nie udało się otworzyć leada.");
      }
    })();

    return () => {
      cancelledEffect = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.leadId, leads, reserved.data, cancelled.data]);

  useEffect(() => {
    const ch = supabase
      .channel("leads-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads" },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["leads"] });
          queryClient.invalidateQueries({ queryKey: ["leads-cancelled"] });
          queryClient.invalidateQueries({ queryKey: ["reserved-leads"] });
          if (payload.eventType === "INSERT") {
            const n = (payload.new as { name?: string })?.name ?? "Nowe zgłoszenie";
            toast.success(`Nowy lead: ${n}`);
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [queryClient]);

  const setSearch = (patch: Record<string, unknown>) =>
    navigate({ search: (p: Record<string, unknown>) => ({ ...p, ...patch }) });

  const currentUser = useCurrentUser();
  const mineOnly = search.mine === "yes";

  const filtersActive =
    !!search.status_key || !!search.has_notes || !!search.receipt || (sort !== "smart") || mineOnly;

  function applyFilters(items: Lead[]): Lead[] {
    let out = items;
    if (search.status_key) {
      out = out.filter((l) => (l.status_key ?? l.status) === search.status_key);
    }
    if (search.has_notes === "yes") {
      out = out.filter((l) => notesByLead.has(l.id));
    } else if (search.has_notes === "no") {
      out = out.filter((l) => !notesByLead.has(l.id));
    }
    if (search.receipt === "yes") {
      out = out.filter((l) => !!readReceipt(l));
    } else if (search.receipt === "no") {
      out = out.filter((l) => !readReceipt(l));
    }
    if (mineOnly && currentUser?.id) {
      out = out.filter((l) => (l as Lead & { assigned_to?: string | null }).assigned_to === currentUser.id);
    }
    return sortItems(out);
  }


  function sortItems(items: Lead[]): Lead[] {
    const copy = [...items];
    // Leady zamknięte (zrealizowane/anulowane) sortują się po dacie zmiany statusu;
    // aktywne dalej po dacie utworzenia.
    const sortDate = (l: Lead) => {
      if (isClosedLead(l)) {
        const closed = l as Lead & { status_changed_at?: string | null; deleted_at?: string | null };
        const t = closed.status_changed_at ?? closed.deleted_at;
        if (t) return new Date(t).getTime();
      }
      return new Date(l.created_at).getTime();
    };
    const byCreated = (a: Lead, b: Lead) => sortDate(b) - sortDate(a);
    const lastActivity = (l: Lead) =>
      new Date(notesByLead.get(l.id)?.last_at ?? l.created_at).getTime();

    if (sort === "newest") copy.sort(byCreated);
    else if (sort === "oldest") copy.sort((a, b) => -byCreated(a, b));
    else if (sort === "recent_note") copy.sort((a, b) => lastActivity(b) - lastActivity(a));
    else if (sort === "receipt_pending")
      copy.sort((a, b) => (readReceipt(a) ? 1 : 0) - (readReceipt(b) ? 1 : 0) || byCreated(a, b));
    else {
      // smart: w_kontakcie first (by last activity), then rest by last activity/created
      copy.sort((a, b) => {
        const ak = (a.status_key ?? a.status) === "w_kontakcie" ? 1 : 0;
        const bk = (b.status_key ?? b.status) === "w_kontakcie" ? 1 : 0;
        if (ak !== bk) return bk - ak;
        return lastActivity(b) - lastActivity(a);
      });
    }
    return copy;
  }

  return (
    <>
      <PageHeader
        title="CRM Inbox — Omnichannel"
        description="Wszystkie zgłoszenia z formularza WWW, e-maila i B2B. Aktualizacja na żywo."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ["leads"] });
                queryClient.invalidateQueries({ queryKey: ["leads-cancelled"] });
                queryClient.invalidateQueries({ queryKey: ["reserved-leads"] });
                queryClient.invalidateQueries({ queryKey: ["lead-notes-index"] });
              }}
            >
              <RefreshCw className="mr-2 h-4 w-4" /> Odśwież
            </Button>
            <ImportLeadsDialog />
            <NewLeadDialog />
          </>
        }
      />
      <div className="p-6 space-y-4">
        {/* Filtry i sortowanie */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card/40 px-3 py-2">
          <span className="text-xs uppercase tracking-wide text-muted-foreground mr-1">Filtry:</span>
          <Select
            value={statusFilter}
            onValueChange={(v) => setSearch({ status_key: v === "all" ? undefined : v })}
          >
            <SelectTrigger className="h-8 w-[180px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Wszystkie statusy</SelectItem>
              {(statuses.data ?? []).filter((s) => s.is_active).map((s) => (
                <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={hasNotesFilter}
            onValueChange={(v) => setSearch({ has_notes: v === "any" ? undefined : (v as "yes" | "no") })}
          >
            <SelectTrigger className="h-8 w-[190px]">
              <SelectValue placeholder="Notatki" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Notatki: dowolnie</SelectItem>
              <SelectItem value="yes">Z notatkami / aktywnością</SelectItem>
              <SelectItem value="no">Bez notatek</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={receiptFilter}
            onValueChange={(v) => setSearch({ receipt: v === "any" ? undefined : (v as "yes" | "no") })}
          >
            <SelectTrigger className="h-8 w-[190px]">
              <SelectValue placeholder="Paragon" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Paragon: dowolnie</SelectItem>
              <SelectItem value="yes">Paragon wystawiony</SelectItem>
              <SelectItem value="no">Bez paragonu</SelectItem>
            </SelectContent>
          </Select>
          <div className="mx-2 h-6 w-px bg-border" />
          <Button
            size="sm"
            variant={mineOnly ? "default" : "outline"}
            onClick={() => setSearch({ mine: mineOnly ? undefined : "yes" })}
            disabled={!currentUser}
            title="Pokaż tylko leady przypisane do mnie"
          >
            Moje leady
          </Button>
          <div className="mx-2 h-6 w-px bg-border" />
          <span className="text-xs uppercase tracking-wide text-muted-foreground mr-1">Sortuj:</span>
          <Select
            value={sort}
            onValueChange={(v) => setSearch({ sort: v === "smart" ? undefined : (v as typeof sort) })}
          >
            <SelectTrigger className="h-8 w-[240px]">
              <SelectValue placeholder="Sortowanie" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="smart">Inteligentnie („W kontakcie" na górze)</SelectItem>
              <SelectItem value="newest">
                {tab === "realized" ? "Data realizacji: od najnowszych" : tab === "cancelled" ? "Data anulowania: od najnowszych" : "Data dodania: od najnowszych"}
              </SelectItem>
              <SelectItem value="oldest">
                {tab === "realized" ? "Data realizacji: od najstarszych" : tab === "cancelled" ? "Data anulowania: od najstarszych" : "Data dodania: od najstarszych"}
              </SelectItem>
              <SelectItem value="recent_note">Ostatnia notatka / kontakt</SelectItem>
              <SelectItem value="receipt_pending">Paragon: najpierw bez paragonu</SelectItem>
            </SelectContent>
          </Select>
          {filtersActive && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() =>
                navigate({
                  search: (p: Record<string, unknown>) => ({
                    ...p,
                    status_key: undefined,
                    has_notes: undefined,
                    receipt: undefined,
                    sort: undefined,
                    mine: undefined,
                  }),
                })
              }
            >
              <XIcon className="h-4 w-4 mr-1" /> Wyczyść filtry
            </Button>
          )}
        </div>

        <Tabs
          value={tab}
          onValueChange={(v) =>
            navigate({ search: (p: Record<string, unknown>) => ({ ...p, tab: v === "all" ? undefined : (v as typeof tab) }) })
          }
        >
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="all">
              Wszystkie <Badge variant="secondary" className="ml-2">{activeLeads.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="reserved">
              Z rezerwacją{" "}
              <Badge className="ml-2 bg-primary/15 text-primary border-primary/30" variant="outline">
                {reserved.data?.length ?? 0}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="www">WWW</TabsTrigger>
            <TabsTrigger value="email">Email</TabsTrigger>
            <TabsTrigger value="b2b">B2B</TabsTrigger>
            <TabsTrigger value="nowy">Nowe</TabsTrigger>
            <TabsTrigger value="realized">
              Zrealizowane{" "}
              <Badge variant="outline" className="ml-2 border-emerald-500/40 text-emerald-600 bg-emerald-500/10">
                {realizedLeads.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="cancelled">
              Anulowane{" "}
              <Badge variant="outline" className="ml-2 border-destructive/40 text-destructive bg-destructive/10">
                {cancelled.data?.length ?? 0}
              </Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="all" className="mt-4">
            <LeadList items={applyFilters(activeLeads)} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} />
          </TabsContent>
          <TabsContent value="reserved" className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {([
                { key: "all", label: "Wszystkie" },
                { key: "pellet_paleta", label: "Palety" },
                { key: "pellet_bigbag", label: "Big Bagi" },
                { key: "inne", label: "Inne" },
              ] as { key: ProductFilter; label: string }[]).map((f) => (
                <Button
                  key={f.key}
                  size="sm"
                  variant={productFilter === f.key ? "default" : "outline"}
                  onClick={() =>
                    navigate({
                      search: (p: Record<string, unknown>) => ({ ...p, product: f.key === "all" ? undefined : f.key }),
                    })
                  }
                >
                  {f.label}
                </Button>
              ))}
              {reserved.data && reserved.data.length > 0 && (
                <div className="ml-auto text-sm text-muted-foreground self-center">
                  Suma: <span className="font-semibold text-foreground">
                    {reserved.data.reduce((s, l) => s + Number(l.quantity ?? 0), 0).toFixed(1)} t
                  </span>{" "}
                  · {reserved.data.length} leadów
                </div>
              )}
            </div>
            <ReservedList items={reserved.data ?? []} onOpen={setOpenLead} />
          </TabsContent>
          <TabsContent value="www" className="mt-4"><LeadList items={applyFilters(activeLeads.filter((l) => l.source === "www"))} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} /></TabsContent>
          <TabsContent value="email" className="mt-4"><LeadList items={applyFilters(activeLeads.filter((l) => l.source === "email"))} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} /></TabsContent>
          <TabsContent value="b2b" className="mt-4"><LeadList items={applyFilters(activeLeads.filter((l) => l.source === "b2b"))} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} /></TabsContent>
          <TabsContent value="nowy" className="mt-4"><LeadList items={applyFilters(activeLeads.filter((l) => (l.status_key ?? l.status) === "nowy"))} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} /></TabsContent>
          <TabsContent value="realized" className="mt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>Leady zakończone sprzedażą (status <b>Wygrany</b> lub wydanie z magazynu).</span>
              <Button variant="outline" size="sm" onClick={() => exportRealizedCsv(applyFilters(realizedLeads))}>
                Eksportuj do arkusza (CSV)
              </Button>
            </div>
            <LeadList items={applyFilters(realizedLeads)} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} />
          </TabsContent>
          <TabsContent value="cancelled" className="mt-4">
            <div className="mb-3 text-sm text-muted-foreground">
              Leady anulowane — rezerwacje zostały zwolnione, dane pozostają w archiwum.
            </div>
            {cancelled.isLoading ? (
              <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
                Wczytywanie…
              </div>
            ) : (
              <LeadList items={applyFilters((cancelled.data ?? []) as Lead[])} onOpen={setOpenLead} statusMap={statusMap} statuses={statuses.data ?? []} notesByLead={notesByLead} />
            )}
          </TabsContent>
        </Tabs>
      </div>

      <LeadDetailDrawer
        lead={openLead}
        open={!!openLead}
        onOpenChange={(o) => !o && setOpenLead(null)}
        onLeadUpdated={(patch) => {
          setOpenLead((cur) => (cur && cur.id === patch.id ? ({ ...cur, ...patch } as Lead) : cur));
          queryClient.invalidateQueries({ queryKey: ["leads"] });
          queryClient.invalidateQueries({ queryKey: ["leads-cancelled"] });
          queryClient.invalidateQueries({ queryKey: ["reserved-leads"] });
        }}
      />
    </>
  );
}

function truncateNote(text: string, max = 140) {
  if (!text) return "";
  if (text.length <= max) return text;
  return text.slice(0, max).trim() + "…";
}

function LeadList({
  items,
  onOpen,
  statusMap,
  statuses,
  notesByLead,
}: {
  items: Lead[];
  onOpen: (l: Lead) => void;
  statusMap: Map<string, LeadStatus>;
  statuses: LeadStatus[];
  notesByLead: Map<string, { last_at: string; body?: string | null }>;
}) {
  const setStatusFn = useServerFn(setLeadStatusKey);
  // Popup przy opuszczaniu stanu "Zrealizowany": cofnij operacje lub duplikat
  const [realizedLeave, setRealizedLeave] = useState<{ lead: Lead; target: string; reason?: string } | null>(null);
  const [realizedLeaveBusy, setRealizedLeaveBusy] = useState(false);
  // Popup z komentarzem przy anulowaniu
  const [cancelFor, setCancelFor] = useState<Lead | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const handleCancelConfirm = async (reason: string) => {
    if (!cancelFor) return;
    const l = cancelFor;
    const cur = (l as any).status_key ?? l.status;
    if (cur === "wygrany") {
      setCancelFor(null);
      setRealizedLeave({ lead: l, target: "przegrany", reason });
      return;
    }
    setCancelBusy(true);
    try {
      await setStatusFn({ data: { id: l.id, status_key: "przegrany", reason } });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["leads-cancelled"] });
      qc.invalidateQueries({ queryKey: ["reserved-leads"] });
      qc.invalidateQueries({ queryKey: ["lead-notes"] });
      toast.success("Lead anulowany — komentarz zapisany");
      setCancelFor(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCancelBusy(false);
    }
  };

  const handleRealizedLeave = async (decision: "rollback" | "duplicate") => {
    if (!realizedLeave) return;
    setRealizedLeaveBusy(true);
    try {
      await setStatusFn({
        data: { id: realizedLeave.lead.id, status_key: realizedLeave.target, decision, reason: realizedLeave.reason },
      });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["leads-cancelled"] });
      qc.invalidateQueries({ queryKey: ["reserved-leads"] });
      qc.invalidateQueries({ queryKey: ["stock-balance"] });
      qc.invalidateQueries({ queryKey: ["stock-events"] });
      qc.invalidateQueries({ queryKey: ["payments-completed"] });
      qc.invalidateQueries({ queryKey: ["payments-upcoming"] });
      qc.invalidateQueries({ queryKey: ["payments-orphans"] });
      qc.invalidateQueries({ queryKey: ["financial-summary"] });
      qc.invalidateQueries({ queryKey: ["delivery-history"] });
      qc.invalidateQueries({ queryKey: ["delivery-history-consistency"] });
      toast.success(
        decision === "rollback"
          ? "Cofnięto operacje leada (wydanie z magazynu i rozliczenie) — status zmieniony"
          : "Utworzono duplikat (powtórne zamówienie) — status zmieniony",
      );
      setRealizedLeave(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRealizedLeaveBusy(false);
    }
  };
  const assign = useServerFn(assignToMe);
  const cancelFn = useServerFn(cancelLead);
  const qc = useQueryClient();

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        Brak zgłoszeń pasujących do filtrów.
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-3">
      {items.map((l) => {
        const Icon = channelIcon[l.source] ?? InboxIcon;
        const highPriority = l.priority >= 2;
        const currentKey = (l.status_key ?? l.status) as string;
        const currentStatus = statusMap.get(currentKey);
        const hasNotes = notesByLead.has(l.id);
        return (
          <Card
            key={l.id}
            className="hover:border-primary/40 transition-colors cursor-pointer"
            onClick={() => onOpen(l)}
          >
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${highPriority ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                    {(l as any).lead_number && (
                      <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {(l as any).lead_number}
                      </span>
                    )}
                    {(l as any).urgent_no_fuel && (
                      <Badge className="bg-destructive text-destructive-foreground animate-pulse" variant="default">
                        🚨 PILNE
                      </Badge>
                    )}
                    <span className="truncate">{l.name}</span>
                    {highPriority && (
                      <Badge className="bg-primary/15 text-primary border-primary/30" variant="outline">
                        Priorytet
                      </Badge>
                    )}
                    {(l as any).reservation_status === "zarezerwowany" && (
                      <Badge className="bg-primary/15 text-primary border-primary/30" variant="outline">
                        <PackageCheck className="h-3 w-3 mr-1" /> Rezerwacja
                      </Badge>
                    )}
                    {hasNotes && (
                      <Badge variant="outline" className="border-sky-500/40 text-sky-600 bg-sky-500/10">
                        <StickyNote className="h-3 w-3 mr-1" /> Notatki
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span>{channelLabel[l.source]}</span>
                    {l.city && <span>· {l.city}</span>}
                    {l.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {l.phone}
                      </span>
                    )}
                    <span>· {formatDistanceToNow(new Date(l.created_at), { addSuffix: true, locale: pl })}</span>
                  </CardDescription>
                </div>
              </div>

              {hasNotes && notesByLead.get(l.id)?.body && (
                <div
                  className="hidden md:flex flex-1 min-w-0 justify-end"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="max-w-sm rounded-md bg-sky-500/5 border border-sky-500/15 px-3 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-sky-600 mb-0.5">
                      <StickyNote className="h-3 w-3" /> Ostatnia notatka
                    </div>
                    <p className="text-sm text-foreground/90 line-clamp-2">
                      {truncateNote(notesByLead.get(l.id)!.body!)}
                    </p>
                  </div>
                </div>
              )}

              <div className="text-right shrink-0" onClick={(e) => e.stopPropagation()}>
                <Select
                  value={currentKey}
                  onValueChange={async (v) => {
                    // Zamykanie leada na "Zrealizowany" wymaga potwierdzenia kwoty → otwórz kartę leada
                    if (v === "wygrany" && currentKey !== "wygrany") {
                      onOpen(l);
                      toast.message("Potwierdź kwotę rozliczenia w karcie leada");
                      return;
                    }
                    // Anulowanie wymaga komentarza
                    if (v === "przegrany" && currentKey !== "przegrany") {
                      setCancelFor(l);
                      return;
                    }
                    // Opuszczenie stanu "Zrealizowany" wymaga decyzji: cofnij operacje lub duplikat
                    if (currentKey === "wygrany" && v !== "wygrany") {
                      setRealizedLeave({ lead: l, target: v });
                      return;
                    }
                    try {
                      await setStatusFn({ data: { id: l.id, status_key: v } });
                      qc.invalidateQueries({ queryKey: ["leads"] });
                      qc.invalidateQueries({ queryKey: ["leads-cancelled"] });
                      qc.invalidateQueries({ queryKey: ["reserved-leads"] });
                      toast.success(`Status: ${statusMap.get(v)?.label ?? v}`);
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  <SelectTrigger
                    className="h-8 min-w-[170px] border font-medium"
                    style={statusStyle(currentStatus)}
                  >
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.filter((s) => s.is_active || s.key === currentKey).map((s) => (
                      <SelectItem key={s.key} value={s.key}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          {s.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <ReceiptCheckbox leadId={l.id} initial={!!(l as any).receipt_issued} />
              </div>
            </CardHeader>
            <CardContent className="pt-0" onClick={(e) => e.stopPropagation()}>
              {l.notes && <p className="text-sm text-muted-foreground line-clamp-2">{l.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                {l.quantity && <span><b className="text-foreground">{l.quantity} t</b></span>}
                {l.product && <span>Produkt: <b className="text-foreground">{l.product}</b></span>}
                {l.email && <span className="text-muted-foreground">{l.email}</span>}
              </div>
              <div className="mt-4 flex gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await assign({ data: { id: l.id } });
                    qc.invalidateQueries({ queryKey: ["leads"] });
                    toast.success("Przypisano do Ciebie");
                  }}
                >
                  Przypisz do mnie
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onOpen(l)}>
                  Otwórz
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive ml-auto"
                  onClick={async () => {
                    if (!confirm(`Anulować lead "${l.name}"?${(l as any).reservation_status === "zarezerwowany" ? " Rezerwacja zostanie zwolniona." : ""}`)) return;
                    try {
                      await cancelFn({ data: { lead_id: l.id, reason: "" } });
                      qc.invalidateQueries({ queryKey: ["leads"] });
                      qc.invalidateQueries({ queryKey: ["reserved-leads"] });
                      qc.invalidateQueries({ queryKey: ["stock-balance"] });
                      qc.invalidateQueries({ queryKey: ["stock-events"] });
                      toast.success("Lead anulowany");
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Usuń
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
    <RealizedLeaveDialog
      open={!!realizedLeave}
      onOpenChange={(o) => {
        if (!o && !realizedLeaveBusy) setRealizedLeave(null);
      }}
      leadLabel={`${(realizedLeave?.lead as any)?.lead_number ? `${(realizedLeave?.lead as any).lead_number} · ` : ""}${realizedLeave?.lead.name ?? ""}`}
      quantity={realizedLeave?.lead.quantity ?? null}
      paymentAmount={(realizedLeave?.lead as any)?.payment_amount_gross ?? null}
      busy={realizedLeaveBusy}
      onDecision={handleRealizedLeave}
    />
    <CancelReasonDialog
      open={!!cancelFor}
      onOpenChange={(o) => !o && setCancelFor(null)}
      leadLabel={`${(cancelFor as any)?.lead_number ? `${(cancelFor as any).lead_number} · ` : ""}${cancelFor?.name ?? ""}`}
      busy={cancelBusy}
      onConfirm={handleCancelConfirm}
    />
    </>
  );
}

function ReservedList({ items, onOpen }: { items: Lead[]; onOpen: (l: Lead) => void }) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        Brak leadów z aktywną rezerwacją magazynu.
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {items.map((l) => (
        <Card key={l.id} className="border-primary/30 cursor-pointer hover:border-primary/60" onClick={() => onOpen(l)}>
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
            <div className="min-w-0">
              <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                <PackageCheck className="h-4 w-4 text-primary" />
                {(l as any).lead_number && (
                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{(l as any).lead_number}</span>
                )}
                {(l as any).urgent_no_fuel && (
                  <Badge className="bg-destructive text-destructive-foreground" variant="default">🚨 PILNE</Badge>
                )}
                <span className="truncate">{l.name}</span>
                <Badge className="bg-primary/15 text-primary border-primary/30" variant="outline">
                  {l.quantity} t · {l.product}
                </Badge>
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                {[l.phone, l.email, l.city].filter(Boolean).join(" · ")} ·{" "}
                {formatDistanceToNow(new Date(l.created_at), { addSuffix: true, locale: pl })}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" onClick={() => onOpen(l)}>
              <PackageOpen className="h-4 w-4 mr-2" /> Wydaj i rozlicz
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onOpen(l)}>
              Otwórz szczegóły
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function ReceiptCheckbox({ leadId, initial }: { leadId: string; initial: boolean }) {
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState(initial);
  const [saving, setSaving] = useState(false);
  useEffect(() => setChecked(initial), [initial]);
  return (
    <label className="mt-2 flex items-center justify-end gap-2 text-sm cursor-pointer select-none">
      <input
        type="checkbox"
        className="h-4 w-4 accent-primary cursor-pointer"
        checked={checked}
        disabled={saving}
        onChange={async (e) => {
          const next = e.target.checked;
          setChecked(next);
          setSaving(true);
          const { supabase } = await import("@/integrations/supabase/client");
          const { error } = await supabase.from("leads").update({ receipt_issued: next } as any).eq("id", leadId);
          setSaving(false);
          if (error) {
            setChecked(!next);
            toast.error("Nie zapisano: " + error.message);
          } else {
            // Odśwież listy, żeby filtr "Paragon" liczył się na aktualnych danych.
            queryClient.invalidateQueries({ queryKey: ["leads"] });
            queryClient.invalidateQueries({ queryKey: ["leads-cancelled"] });
            toast.success(next ? "Paragon wystawiony" : "Odznaczono paragon");
          }
        }}
      />
      Paragon wystawiony
    </label>
  );
}

function exportRealizedCsv(items: Lead[]) {
  if (!items.length) {
    toast.error("Brak leadów do eksportu");
    return;
  }
  const num = (v: unknown) => (v == null || v === "" ? "" : String(Number(v)).replace(".", ","));
  const date = (v: unknown) => (v ? String(v).slice(0, 10) : "");
  const productLabel = (p: unknown) =>
    p === "pellet_paleta" ? "Paleta" : p === "pellet_bigbag" ? "Big Bag" : p ? String(p) : "";
  const header = [
    "Nr leada", "Data realizacji", "Klient", "Firma", "NIP", "Miejscowość", "Adres",
    "Czy paleta", "Produkt", "Ilość ton", "Ilość sztuk", "Cena netto / t", "VAT towaru %",
    "Kwota brutto", "Koszt transportu brutto", "VAT transportu %", "Forma płatności", "Paragon wystawiony",
  ];
  const rows = items.map((raw) => {
    const l = raw as any;
    return [
      l.lead_number ?? "",
      date(l.delivered_at ?? l.status_changed_at ?? l.updated_at),
      l.name ?? "",
      l.invoice_company ?? "",
      l.invoice_nip ?? "",
      l.city ?? "",
      [l.street, l.postal_code].filter(Boolean).join(", "),
      l.product === "pellet_paleta" ? "TAK" : "NIE",
      productLabel(l.product),
      num(l.quantity),
      num(l.sold_units),
      num(l.price_per_ton_net),
      num(l.sales_vat_rate),
      num(l.payment_amount_gross),
      num(l.transport_cost_gross),
      num(l.transport_vat_rate),
      l.payment_method ?? "",
      l.receipt_issued ? "TAK" : "NIE",
    ];
  });
  const esc = (v: unknown) => {
    let t = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const csv = [header, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `zrealizowane_leady_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast.success(`Wyeksportowano ${items.length} leadów`);
}

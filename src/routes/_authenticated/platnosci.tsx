import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Wallet, Truck, MailIcon, MessageSquare, CheckCircle2, FileText, Plus, Trash2, Receipt, History, ExternalLink, Wrench } from "lucide-react";
import { format } from "date-fns";
import {
  listUpcomingPayments,
  listCompletedPayments,
  listDeliveredLeadsWithoutTransport,
  updateLeadPayment,
  settleTransportWithDriver,
  markPaymentReminderSent,
  listExpenses,
  addExpense,
  deleteExpense,
  getFinancialSummary,
  listPaymentAuditLog,
  getWarehouseValue,
} from "@/lib/payments.functions";
import { listFixedAssets } from "@/lib/assets.functions";

import { backfillMissingPayments } from "@/lib/leads.functions";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { SettlePaymentButton } from "@/components/settle-payment-button";
import { FinancialReportDialog } from "@/components/financial-report-dialog";
import { backfillTransportCosts } from "@/lib/transport.functions";
import { WzDownloadButton } from "@/components/wz-download-button";

export const Route = createFileRoute("/_authenticated/platnosci")({
  head: () => ({
    meta: [
      { title: "Płatności i rozliczenia — Słoneczny Pellet OS" },
      { name: "description", content: "Rozliczenia transportów, statusy płatności, koszty, bilans i dziennik operacji finansowych." },
    ],
  }),
  component: PaymentsPage,
});

// ─── Statusy płatności ────────────────────────────────────────
const PAYMENT_STATUS: Record<string, { label: string; className: string }> = {
  nieoplacone:       { label: "Nieopłacone",              className: "bg-destructive/15 text-destructive border-destructive/30" },
  czeka_przelew:     { label: "Czeka na przelew",         className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  zaliczka:          { label: "Zaliczka opłacona",        className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  oplacone_gotowka:  { label: "Opłacone — gotówka",       className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  oplacone_przelew:  { label: "Opłacone — przelew",       className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  gotowka: "Gotówka u kierowcy",
  karta_blik: "Karta / BLIK u kierowcy",
  przelew: "Przelew bankowy",
  przedplata: "Przedpłata (przelew)",
  termin_7: "Przelew — 7 dni",
  termin_14: "Przelew — 14 dni",
};

const EXPENSE_CATEGORIES = [
  { value: "paliwo", label: "Paliwo" },
  { value: "wynagrodzenia", label: "Wynagrodzenia / kierowca" },
  { value: "wynagrodzenia_robocizna", label: "Wynagrodzenia i Robocizna (pracownicy)" },
  { value: "eksploatacja", label: "Eksploatacja pojazdu" },
  { value: "biuro", label: "Biuro / administracja" },
  { value: "marketing", label: "Marketing" },
  { value: "podatki", label: "Podatki / opłaty" },
  { value: "zakup_srodka_trwalego", label: "Zakup środka trwałego (inwestycja — poza kosztami)" },
  { value: "inne", label: "Inne" },
];

function PaymentStatusBadge({ status }: { status?: string | null }) {
  const s = status && PAYMENT_STATUS[status];
  if (!s) return <Badge variant="outline" className="text-muted-foreground">— nie ustalono —</Badge>;
  return <Badge variant="outline" className={s.className}>{s.label}</Badge>;
}

function leadDisplayName(l: any) {
  return l?.invoice_company || [l?.first_name, l?.last_name].filter(Boolean).join(" ").trim() || l?.name || "—";
}

// Lead podzielony na partie (kilka transportów): kwota jest rozdzielana
// proporcjonalnie do ton w danym transporcie, żeby nie liczyć jej wielokrotnie.
function extractLeads(rows: any[]): { transport: any; leads: any[] }[] {
  // Suma ton i liczba transportów per lead — dzielimy tylko, gdy lead
  // faktycznie jedzie kilkoma transportami. Jeden transport = pełna kwota.
  const sums = new Map<string, { qty: number; count: number }>();
  for (const t of rows ?? []) {
    for (const i of t.transport_items ?? []) {
      const id = i.leads?.id ?? i.lead_id;
      if (!id) continue;
      const s = sums.get(id) ?? { qty: 0, count: 0 };
      s.qty += Number(i.quantity ?? 0);
      s.count += 1;
      sums.set(id, s);
    }
  }
  return (rows ?? []).map((t) => ({
    transport: t,
    leads: (t.transport_items ?? [])
      .filter((i: any) => i.leads)
      .map((i: any) => {
        const l = i.leads;
        const s = sums.get(l.id ?? i.lead_id);
        const total = s?.qty ?? 0;
        const part = Number(i.quantity ?? 0);
        const full = Number(l.payment_amount_gross ?? 0);
        const isPart = (s?.count ?? 0) > 1 && total > 0 && part > 0 && part < total;
        return {
          ...l,
          _part_qty: isPart ? part : null,
          _share: isPart ? Math.round((full * part) / total * 100) / 100 : full,
        };
      }),
  }));
}
const shareAmt = (l: any) => Number(l._share ?? l.payment_amount_gross ?? 0);

function LeadLink({ leadId, children }: { leadId?: string | null; children: React.ReactNode }) {
  if (!leadId) return <>{children}</>;
  return (
    <Link
      to="/crm"
      search={{ leadId } as any}
      className="inline-flex items-center gap-1 hover:text-primary underline-offset-2 hover:underline"
    >
      {children}
      <ExternalLink className="h-3 w-3 opacity-60" />
    </Link>
  );
}

// ─── Page ────────────────────────────────────────────────────
function todayIso() { return new Date().toISOString().slice(0, 10); }
function monthAgoIso() { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); }

function PaymentsPage() {
  const [from, setFrom] = useState(monthAgoIso());
  const [to, setTo] = useState(todayIso());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Płatności i rozliczenia"
        description="Bilans przychodów i kosztów, statusy płatności, gotówka u kierowcy oraz dziennik operacji."
      />

      <BalanceHeader from={from} to={to} setFrom={setFrom} setTo={setTo} />

      <Tabs defaultValue="upcoming" className="space-y-4">
        <TabsList>
          <TabsTrigger value="upcoming">Nadchodzące transporty</TabsTrigger>
          <TabsTrigger value="completed">Wykonane i rozliczenia</TabsTrigger>
          <TabsTrigger value="expenses">Koszty</TabsTrigger>
          <TabsTrigger value="audit">Dziennik operacji</TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming"><UpcomingTab from={from} to={to} /></TabsContent>
        <TabsContent value="completed"><CompletedTab from={from} to={to} /></TabsContent>
        <TabsContent value="expenses"><ExpensesTab from={from} to={to} /></TabsContent>
        <TabsContent value="audit"><AuditTab from={from} to={to} /></TabsContent>
      </Tabs>
    </div>
  );
}

// ─── Bilans (przychód − koszty) ──────────────────────────────
function fmtTonsBags(tons: number, bags: number) {
  const t = `${tons.toLocaleString("pl-PL", { maximumFractionDigits: 2 })} t`;
  if (!bags) return t;
  const m10 = bags % 10, m100 = bags % 100;
  const word = bags === 1 ? "big bag" : m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14) ? "big bagi" : "big bagów";
  return `${t} (${bags} ${word})`;
}

function BalanceHeader({ from, to, setFrom, setTo }: { from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  const qc = useQueryClient();
  const isAdmin = useIsAdmin();
  const backfillFn = useServerFn(backfillMissingPayments);
  const summaryFn = useServerFn(getFinancialSummary);
  const warehouseValueFn = useServerFn(getWarehouseValue);
  const listAssetsFn = useServerFn(listFixedAssets);
  const q = useQuery({
    queryKey: ["financial-summary", from, to],
    queryFn: () => summaryFn({ data: { from, to } }),
  });
  const s = q.data;
  const wv = useQuery({
    queryKey: ["warehouse-value"],
    queryFn: () => warehouseValueFn(),
  });
  const wh = wv.data;
  const warehouseValue = wh?.totalValue ?? 0;
  const assetsQ = useQuery({ queryKey: ["fixed-assets"], queryFn: () => listAssetsFn({ data: {} }) });

  const activeAssets = (assetsQ.data ?? []).filter((a: any) => a.status !== "wycofany");
  const assetsValue = activeAssets.reduce((s: number, a: any) => s + Number(a.purchase_value ?? 0), 0);
  const netBalance = s?.balance ?? 0;
  const totalAssets = netBalance + warehouseValue + assetsValue;


  const backfillTransportFn = useServerFn(backfillTransportCosts);
  const backfillTransportM = useMutation({
    mutationFn: async () => backfillTransportFn({ data: { limit: 40 } }),
    onSuccess: (r: any) => {
      toast.success(`Przeliczono koszty transportu: ${r.updated ?? 0} z ${r.scanned ?? 0}`);
      qc.invalidateQueries({ queryKey: ["financial-summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const backfillM = useMutation({
    mutationFn: async () => backfillFn(),
    onSuccess: (r: any) => {
      toast.success(`Zsynchronizowano płatności (uzupełniono: ${r.backfilled ?? 0})`);
      qc.invalidateQueries({ queryKey: ["financial-summary"] });
      qc.invalidateQueries({ queryKey: ["payments-orphans"] });
      qc.invalidateQueries({ queryKey: ["payments-completed"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["delivery-history"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" />Bilans finansowy</CardTitle>
            <CardDescription>Wybierz zakres dat aby przeliczyć przychody, koszty i saldo.</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Od</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Do</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
            </div>
            <div className="flex gap-1">
              <Button variant="outline" size="sm" onClick={() => { const d = new Date(); setFrom(d.toISOString().slice(0,10)); setTo(d.toISOString().slice(0,10)); }}>Dziś</Button>
              <Button variant="outline" size="sm" onClick={() => { const d = new Date(); d.setDate(d.getDate()-7); setFrom(d.toISOString().slice(0,10)); setTo(todayIso()); }}>7 dni</Button>
              <Button variant="outline" size="sm" onClick={() => { setFrom(monthAgoIso()); setTo(todayIso()); }}>30 dni</Button>
              <Button variant="outline" size="sm" onClick={() => { const d = new Date(); setFrom(`${d.getFullYear()}-01-01`); setTo(todayIso()); }}>Ten rok</Button>
            </div>
            <FinancialReportDialog defaultFrom={from} defaultTo={to} />
            {isAdmin && (
              <Button size="sm" variant="secondary" onClick={() => backfillM.mutate()} disabled={backfillM.isPending}>
                {backfillM.isPending ? "Synchronizacja…" : "Uzupełnij zaległe płatności"}
              </Button>
            )}
            {isAdmin && (
              <Button size="sm" variant="outline" onClick={() => backfillTransportM.mutate()} disabled={backfillTransportM.isPending}>
                {backfillTransportM.isPending ? "Liczę trasy…" : "Przelicz koszty transportu"}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard title="Przychód Brutto" value={fmtPLN(s?.income ?? 0)} tone="emerald" />
          <StatCard
            title="Suma VAT"
            value={fmtPLN((s as any)?.vatTotal ?? 0)}
            hint={`VAT z towaru ${fmtPLN((s as any)?.salesVat ?? 0)} + VAT z transportu ${fmtPLN((s as any)?.transportVat ?? 0)}`}
          />
          <StatCard
            title="Przychód Netto"
            value={fmtPLN((s as any)?.incomeNet ?? 0)}
            hint="Przychód brutto − suma VAT (stawki 8% / 23% wg zlecenia)"
          />
          <StatCard
            title="Suma kosztów transportu"
            value={fmtPLN((s as any)?.transportCosts ?? 0)}
            tone="amber"
            hint={`Netto ${fmtPLN((s as any)?.transportCostsNet ?? 0)} — koszt wpisany ręcznie lub z propozycji wg kodu pocztowego`}
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            title="Koszt surowca (COGS Netto)"
            value={fmtPLN((s as any)?.cogsNet ?? 0)}
            tone="amber"
            hint={`Brutto ${fmtPLN((s as any)?.cogs ?? 0)} przy VAT ${(s as any)?.cogsVatRate ?? 8}% · FIFO ${((s as any)?.cogsFifoTons ?? 0).toFixed(2)} t = ${fmtPLN((s as any)?.cogsFifo ?? 0)}${((s as any)?.cogsFallbackTons ?? 0) > 0 ? ` + szacunkowo (na poczet dostaw / bez partii) ${((s as any)?.cogsFallbackTons ?? 0).toFixed(2)} t × ${fmtPLN((s as any)?.cogsUnitCost ?? 0)}/t` : ""}`}
          />
          <StatCard
            title="Koszty afiliacji"
            value={fmtPLN((s as any)?.affiliateCosts ?? 0)}
            tone="amber"
            hint={`Prowizje naliczone w okresie (wg daty naliczenia, nie daty wypłaty) · nierozliczone ${fmtPLN((s as any)?.affiliateCostsPending ?? 0)}`}
          />
          <StatCard
            title="Koszty całkowite"
            value={fmtPLN(s?.totalCosts ?? 0)}
            tone="amber"
            hint={`COGS ${fmtPLN((s as any)?.cogs ?? 0)} + transport ${fmtPLN((s as any)?.transportCosts ?? 0)} + koszty dodatkowe ${fmtPLN((s as any)?.manualCosts ?? 0)} + afiliacje ${fmtPLN((s as any)?.affiliateCosts ?? 0)} + wynagrodzenia ${fmtPLN((s as any)?.payrollCosts ?? 0)}`}
          />
          <StatCard title="Gotówka/BLIK" value={fmtPLN(s?.cash ?? 0)} />
          <StatCard title="Oczekujące" value={fmtPLN(s?.pending ?? 0)} tone="amber" />

        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <StatCard title="Saldo" value={fmtPLN(netBalance)} tone={netBalance >= 0 ? "emerald" : "amber"} hint="Przychód brutto − koszty całkowite" />
          <StatCard
            title="Zysk Brutto w okresie"
            value={fmtPLN(s?.grossProfit ?? 0)}
            tone={(s?.grossProfit ?? 0) >= 0 ? "emerald" : "amber"}
            hint="Liczony jako: Przychód brutto − (Koszt surowca COGS + Koszt transportu + Koszty dodatkowe + Prowizje afiliacyjne + Wynagrodzenia pracowników)"
          />
          <StatCard
            title="ZYSK NETTO W OKRESIE"
            value={fmtPLN(s?.netProfit ?? 0)}
            tone={(s?.netProfit ?? 0) >= 0 ? "emerald" : "amber"}
            hint={`Liczony jako: Przychód netto − (COGS + transport + koszty dodatkowe + afiliacje + wynagrodzenia). Przychód netto ${fmtPLN((s as any)?.incomeNet ?? 0)} − COGS netto ${fmtPLN((s as any)?.cogsNet ?? 0)} − transport netto ${fmtPLN((s as any)?.transportCostsNet ?? 0)} − koszty dodatkowe netto ${fmtPLN((s as any)?.manualCostsNet ?? 0)} − afiliacje ${fmtPLN((s as any)?.affiliateCosts ?? 0)} − wynagrodzenia ${fmtPLN((s as any)?.payrollCosts ?? 0)} (wypłacone ${fmtPLN((s as any)?.payrollPaid ?? 0)}, niewypłacone ${fmtPLN((s as any)?.payrollUnpaid ?? 0)})`}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">

          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between mb-1">
              <div className="text-sm font-medium text-muted-foreground">Sprzedany tonaż (wybrany okres)</div>
              <Truck className="h-4 w-4 text-primary" />
            </div>
            <div className="text-2xl font-semibold">{(s?.tonsTotal ?? 0).toFixed(1)} t</div>
            <div className="text-xs text-muted-foreground mt-1">
              Palety: {(s?.tonsPaleta ?? 0).toFixed(1)} t · Big Bagi: {(s?.tonsBigbag ?? 0).toFixed(1)} t
              {(s?.tonsInne ?? 0) > 0 && <> · Inne: {(s?.tonsInne ?? 0).toFixed(1)} t</>}
            </div>
            <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
              <div>Śr. cena Palety: <span className="font-medium text-foreground">{fmtPLN(s?.avgPricePaleta ?? 0)}/t</span></div>
              <div>Śr. cena Big Bag: <span className="font-medium text-foreground">{fmtPLN(s?.avgPriceBigbag ?? 0)}/t</span></div>
              {(s?.tonsInne ?? 0) > 0 && (
                <div>Śr. cena Inne: <span className="font-medium text-foreground">{fmtPLN(s?.avgPriceInne ?? 0)}/t</span></div>
              )}
              <div className="opacity-70">Śr. łącznie: {fmtPLN(s?.avgPricePerTon ?? 0)}/t</div>
            </div>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between mb-1">
              <div className="text-sm font-medium text-muted-foreground">Wartość towaru w magazynie</div>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <div className="text-2xl font-semibold">{fmtPLN(warehouseValue)}</div>
            <div className="text-xs text-muted-foreground mt-1">
              Wycena FIFO: suma (pozostały tonaż partii × cena zakupu partii) · {(wh?.lotTons ?? 0).toFixed(1)} t w partiach
              {(wh?.unitCost ?? 0) === 0 && (
                <> · <Link to="/ustawienia" search={{ section: "config" } as any} className="text-primary underline">ustaw koszt jednostkowy</Link></>
              )}
            </div>
            {(wh?.backorder?.presoldTons ?? 0) > 0 && (
              <div className="text-xs mt-2 rounded-md bg-warning/15 px-2 py-1.5 text-foreground">
                Sprzedane na poczet dostaw: <b>{fmtTonsBags(wh!.backorder.presoldTons, wh!.backorder.presoldUnits)}</b> — tego
                pelletu nie ma już na magazynie, dlatego nie wchodzi do wartości.
                {wh!.backorder.pendingTons > 0 && (
                  <> Odebrane, czeka na zaksięgowanie: <b>{fmtTonsBags(wh!.backorder.pendingTons, wh!.backorder.pendingUnits)}</b>.</>
                )}
              </div>
            )}

          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between mb-1">
              <div className="text-sm font-medium text-muted-foreground">Wartość środków trwałych</div>
              <Wrench className="h-4 w-4 text-primary" />
            </div>
            <div className="text-2xl font-semibold">{fmtPLN(assetsValue)}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {activeAssets.length} poz. na stanie
              {" · "}
              <Link to="/ustawienia" search={{ section: "assets" } as any} className="text-primary underline">zarządzaj</Link>
            </div>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between mb-1">
              <div className="text-sm font-medium text-muted-foreground">Całkowity bilans majątkowy</div>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </div>
            <div className={`text-2xl font-semibold ${totalAssets >= 0 ? "text-emerald-700" : "text-amber-700"}`}>{fmtPLN(totalAssets)}</div>
            <div className="text-xs text-muted-foreground mt-1">
              Saldo ({fmtPLN(netBalance)}) + magazyn ({fmtPLN(warehouseValue)}) + środki trwałe ({fmtPLN(assetsValue)})
            </div>
          </div>

        </div>
      </CardContent>
    </Card>
  );
}


// ─── Nadchodzące ─────────────────────────────────────────────
function UpcomingTab({ from, to }: { from: string; to: string }) {
  const upcomingFn = useServerFn(listUpcomingPayments);
  const q = useQuery({ queryKey: ["payments-upcoming"], queryFn: () => upcomingFn() });

  const [sort, setSort] = useState<"date_asc" | "date_desc" | "value_desc" | "value_asc">("date_desc");
  const [search, setSearch] = useState("");
  const [payFilter, setPayFilter] = useState<"all" | "paid" | "unpaid">("all");

  const isPaid = (l: any) => l?.payment_status === "oplacone_gotowka" || l?.payment_status === "oplacone_przelew";

  const allRows = useMemo(() => extractLeads(q.data ?? []), [q.data]);

  const rows = useMemo(() => {
    let r = allRows.filter(({ transport }) => {
      const d = String(transport.scheduled_date ?? "").slice(0, 10);
      return d >= from && d <= to;
    });
    const s = search.trim().toLowerCase();
    if (s) {
      r = r.filter(({ transport, leads }) => {
        const hay = [
          transport.city, transport.destination_address, transport.driver, transport.vehicle,
          ...leads.flatMap((l: any) => [l.lead_number, l.name, l.first_name, l.last_name, l.invoice_company, l.city, l.phone]),
        ].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(s);
      });
    }
    if (payFilter !== "all") {
      r = r.filter(({ leads }) => leads.some((l: any) => (payFilter === "paid" ? isPaid(l) : !isPaid(l))));
    }
    const gross = ({ leads }: any) => leads.reduce((acc: number, l: any) => acc + shareAmt(l), 0);
    return [...r].sort((a, b) => {
      switch (sort) {
        case "date_desc": return String(b.transport.scheduled_date ?? "").localeCompare(String(a.transport.scheduled_date ?? ""));
        case "value_desc": return gross(b) - gross(a);
        case "value_asc": return gross(a) - gross(b);
        default: return String(a.transport.scheduled_date ?? "").localeCompare(String(b.transport.scheduled_date ?? ""));
      }
    });
  }, [allRows, sort, search, payFilter, from, to]);

  const totals = useMemo(() => {
    let expected = 0, cash = 0, transfer = 0;
    for (const { leads } of rows) for (const l of leads) {
      const amt = shareAmt(l);
      expected += amt;
      if (l.payment_method === "gotowka" || l.payment_method === "karta_blik") cash += amt;
      else if (l.payment_method) transfer += amt;
    }
    return { expected, cash, transfer };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard title="Spodziewane brutto" value={fmtPLN(totals.expected)} />
        <StatCard title="Do pobrania u kierowcy" value={fmtPLN(totals.cash)} tone="emerald" />
        <StatCard title="Do przelewu" value={fmtPLN(totals.transfer)} tone="amber" />
      </div>

      <Card>
        <CardContent className="p-3 flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="up-search">Szukaj (klient, miasto, kierowca, nr leada)</Label>
            <Input id="up-search" placeholder="np. Karczew, STOFARM, #1033…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="w-full sm:w-56 space-y-1">
            <Label>Sortuj</Label>
            <Select value={sort} onValueChange={(v) => setSort(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="date_asc">Data: najbliższe najpierw</SelectItem>
                <SelectItem value="date_desc">Data: najpóźniejsze najpierw</SelectItem>
                <SelectItem value="value_desc">Kwota: malejąco</SelectItem>
                <SelectItem value="value_asc">Kwota: rosnąco</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-56 space-y-1">
            <Label>Płatność</Label>
            <Select value={payFilter} onValueChange={(v) => setPayFilter(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Wszystkie</SelectItem>
                <SelectItem value="paid">Tylko opłacone</SelectItem>
                <SelectItem value="unpaid">Tylko nieopłacone</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {q.isLoading && <div className="text-sm text-muted-foreground">Ładowanie…</div>}
      {rows.length === 0 && !q.isLoading && (
        <Card><CardContent className="py-8 text-center text-muted-foreground">Brak zaplanowanych transportów.</CardContent></Card>
      )}
      <div className="space-y-3">
        {rows.map(({ transport, leads }) => (
          <TransportPaymentCard key={transport.id} transport={transport} leads={leads} mode="upcoming" />
        ))}
      </div>
    </div>
  );
}

// ─── Wykonane ────────────────────────────────────────────────
function CompletedTab({ from, to }: { from: string; to: string }) {
  const completedFn = useServerFn(listCompletedPayments);
  const orphansFn = useServerFn(listDeliveredLeadsWithoutTransport);
  const q = useQuery({ queryKey: ["payments-completed"], queryFn: () => completedFn() });
  const orphans = useQuery({ queryKey: ["payments-orphans"], queryFn: () => orphansFn() });

  const [payFilter, setPayFilter] = useState<"all" | "paid" | "unpaid">("all");
  const isPaid = (l: any) => l?.payment_status === "oplacone_gotowka" || l?.payment_status === "oplacone_przelew";
  const matchesFilter = (l: any) => payFilter === "all" || (payFilter === "paid" ? isPaid(l) : !isPaid(l));

  // odfiltruj z sierot te, które już siedzą w jakimś transporcie
  const transportLeadIds = new Set<string>(
    extractLeads(q.data ?? []).flatMap((r) => r.leads.map((l: any) => l.id)),
  );
  const inRange = (d?: string | null) => {
    if (!d) return false;
    const day = String(d).slice(0, 10);
    return day >= from && day <= to;
  };
  const rows = extractLeads(q.data ?? []).filter(({ transport, leads }) =>
    leads.some((l: any) => matchesFilter(l) && inRange(l.delivered_at ?? transport.scheduled_date)),
  );
  const standaloneLeads = (orphans.data ?? []).filter(
    (l: any) => !transportLeadIds.has(l.id) && matchesFilter(l) && inRange(l.delivered_at),
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">Pokaż:</span>
        <Select value={payFilter} onValueChange={(v) => setPayFilter(v as any)}>
          <SelectTrigger className="h-8 w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Wszystkie</SelectItem>
            <SelectItem value="paid">Tylko opłacone</SelectItem>
            <SelectItem value="unpaid">Tylko nieopłacone</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">Data dostawy: {from} → {to}</span>
      </div>
      {(q.isLoading || orphans.isLoading) && <div className="text-sm text-muted-foreground">Ładowanie…</div>}
      {rows.length === 0 && standaloneLeads.length === 0 && !q.isLoading && (
        <Card><CardContent className="py-8 text-center text-muted-foreground">Brak zrealizowanych dostaw.</CardContent></Card>
      )}
      {rows.map(({ transport, leads }) => (
        <TransportPaymentCard key={transport.id} transport={transport} leads={leads} mode="completed" />
      ))}
      {standaloneLeads.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Receipt className="h-4 w-4 text-primary" />Wydania bez transportu</CardTitle>
            <CardDescription>Leady oznaczone jako „wydane" bez powiązania z konkretnym transportem — np. odbiór własny klienta.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-2">
            {standaloneLeads.map((l: any) => <LeadPaymentRow key={l.id} lead={l} />)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── KOSZTY ──────────────────────────────────────────────────
function ExpensesTab({ from, to }: { from: string; to: string }) {
  const qc = useQueryClient();
  const listExpensesFn = useServerFn(listExpenses);
  const q = useQuery({ queryKey: ["expenses", from, to], queryFn: () => listExpensesFn({ data: { from, to } }) });

  const addFn = useServerFn(addExpense);
  const delFn = useServerFn(deleteExpense);

  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState("inne");
  const [vatRate, setVatRate] = useState("23");
  const [notes, setNotes] = useState("");
  const [assetId, setAssetId] = useState("none");

  const listAssetsFn2 = useServerFn(listFixedAssets);
  const assetsQ = useQuery({ queryKey: ["fixed-assets"], queryFn: () => listAssetsFn2({ data: {} }) });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["expenses"] });
    qc.invalidateQueries({ queryKey: ["financial-summary"] });
    qc.invalidateQueries({ queryKey: ["payment-audit"] });
    qc.invalidateQueries({ queryKey: ["fixed-assets"] });
  };

  const amountNum = Number((amount || "0").replace(",", ".")) || 0;
  const netPreview = amountNum / (1 + Number(vatRate) / 100);

  const addM = useMutation({
    mutationFn: async () => addFn({ data: { description: desc.trim(), amount: Number(amount.replace(",", ".")), expense_date: date, category, vat_rate: Number(vatRate), notes: notes || null, fixed_asset_id: assetId === "none" ? null : assetId } }),
    onSuccess: () => {
      if (date < from || date > to) toast.warning(`Koszt zapisany z datą ${date} — poza aktywnym filtrem (${from} → ${to}). Zmień zakres dat, aby go zobaczyć.`);
      else toast.success("Dodano koszt");
      setOpen(false); setDesc(""); setAmount(""); setNotes(""); setCategory("inne"); setVatRate("23"); setDate(todayIso()); setAssetId("none");
      invalidateAll();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const delM = useMutation({
    mutationFn: async (id: string) => delFn({ data: { id } }),
    onSuccess: () => { toast.success("Usunięto"); invalidateAll(); },
    onError: (e: any) => toast.error(e.message),
  });

  const summaryFn2 = useServerFn(getFinancialSummary);
  const isCapex = (e: any) => e.category === "zakup_srodka_trwalego";
  const manualTotal = (q.data ?? []).filter((e: any) => !isCapex(e)).reduce((s: number, e: any) => s + Number(e.amount ?? 0), 0);
  const capexTotal = (q.data ?? []).filter(isCapex).reduce((s: number, e: any) => s + Number(e.amount ?? 0), 0);
  const sumQ = useQuery({ queryKey: ["financial-summary", from, to], queryFn: () => summaryFn2({ data: { from, to } }) });
  const cogs = Number((sumQ.data as any)?.cogs ?? 0);
  const cogsTons = Number((sumQ.data as any)?.cogsTons ?? 0);
  const cogsUnit = Number((sumQ.data as any)?.cogsUnitCost ?? 0);
  const total = manualTotal + cogs;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><Receipt className="h-4 w-4 text-primary" />Koszty w zakresie</CardTitle>
              <CardDescription>Koszty całkowite = automatyczny koszt surowca (COGS) + koszty dodatkowe. Zakupy środków trwałych (ciężarówka, owijarka itp.) to inwestycje — nie wchodzą do kosztów ani zysku.</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Razem (koszty)</div>
                <div className="text-lg font-semibold text-amber-600 dark:text-amber-400">{fmtPLN(total)}</div>
                {capexTotal > 0 && (
                  <div className="text-[11px] text-muted-foreground mt-0.5">+ inwestycje w środki trwałe: {fmtPLN(capexTotal)} (poza kosztami)</div>
                )}
              </div>
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="h-4 w-4 mr-1" />Dodaj koszt</Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader><DialogTitle>Nowy koszt</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label>Opis *</Label>
                      <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="np. Tankowanie MAN WB123AB" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Kwota (PLN) *</Label>
                        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
                      </div>
                      <div className="space-y-1">
                        <Label>Data</Label>
                        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                      </div>
                    </div>
                    {(date < from || date > to) && (
                      <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                        Uwaga: data {date} jest poza aktywnym filtrem ({from} → {to}), więc koszt nie pojawi się na liście ani w bilansie, dopóki nie rozszerzysz zakresu dat u góry strony.
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label>Kategoria</Label>
                      <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Stawka VAT *</Label>
                      <Select value={vatRate} onValueChange={setVatRate}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="8">8% — produkty rolne / biomasa / opał</SelectItem>
                          <SelectItem value="23">23% — usługi, paliwo, części, transport</SelectItem>
                          <SelectItem value="0">zw / 0% — zwolniony, brak VAT</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Netto: <span className="font-medium text-foreground">{fmtPLN(netPreview)}</span>
                        {" "}(brutto {fmtPLN(amountNum)} ÷ {(1 + Number(vatRate) / 100).toFixed(2)})
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label>Przypisz koszt do środka trwałego</Label>
                      <Select value={assetId} onValueChange={setAssetId}>
                        <SelectTrigger><SelectValue placeholder="— brak —" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— brak —</SelectItem>
                          {(assetsQ.data ?? []).filter((a: any) => a.status !== "wycofany").map((a: any) => (
                            <SelectItem key={a.id} value={a.id}>{a.name}{a.identifier ? ` (${a.identifier})` : ""}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Notatka</Label>
                      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
                    </div>

                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>Anuluj</Button>
                    <Button onClick={() => addM.mutate()} disabled={addM.isPending || !desc.trim() || !amount.trim()}>Dodaj</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {q.isLoading && <div className="text-sm text-muted-foreground">Ładowanie…</div>}
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-medium">Koszt surowca (COGS) — FIFO</div>
              <div className="text-xs text-muted-foreground">
                {cogsTons.toFixed(2)} ton wydanych · rzeczywisty koszt zakupu z partii = {fmtPLN(cogs)}
                {cogsUnit === 0 && " — brak partii z ceną? ustaw stawkę zapasową w Ustawieniach"}
              </div>

            </div>
            <div className="text-sm font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">−{fmtPLN(cogs)}</div>
          </div>
          {(q.data ?? []).length === 0 && !q.isLoading && (
            <div className="text-sm text-muted-foreground py-6 text-center">Brak kosztów dodatkowych w wybranym zakresie.</div>
          )}
          <div className="divide-y divide-border/40">

            {(q.data ?? []).map((e: any) => {
              const cat = EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category;
              return (
                <div key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{e.description}</div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                      <span>{format(new Date(e.expense_date), "yyyy-MM-dd")}</span>
                      <span>· <Badge variant="outline" className="ml-0">{cat}</Badge></span>
                      {e.fixed_asset_id && (
                        <span>· 🔧 {(assetsQ.data ?? []).find((a: any) => a.id === e.fixed_asset_id)?.name ?? "środek trwały"}</span>
                      )}
                      <span>· VAT {Number(e.vat_rate ?? 23)}% · netto {fmtPLN(Number(e.amount ?? 0) / (1 + Number(e.vat_rate ?? 23) / 100))}</span>
                      {isCapex(e) && <span>· <Badge variant="outline" className="border-sky-500/40 text-sky-600 dark:text-sky-400">inwestycja — poza kosztami</Badge></span>}
                      {e.notes && <span className="truncate">· {e.notes}</span>}
                    </div>

                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-semibold ${isCapex(e) ? "text-sky-600 dark:text-sky-400" : "text-amber-600 dark:text-amber-400"}`}>−{fmtPLN(Number(e.amount))}</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => { if (confirm("Usunąć koszt?")) delM.mutate(e.id); }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── AUDIT LOG ───────────────────────────────────────────────
function AuditTab({ from, to }: { from: string; to: string }) {
  const auditFn = useServerFn(listPaymentAuditLog);
  const q = useQuery({ queryKey: ["payment-audit", from, to], queryFn: () => auditFn({ data: { from, to } }) });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><History className="h-4 w-4 text-primary" />Dziennik operacji finansowych</CardTitle>
        <CardDescription>Zdarzenia rozliczeń, zmian statusu i kosztów w wybranym zakresie dat.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {q.isLoading && <div className="text-sm text-muted-foreground">Ładowanie…</div>}
        {(q.data ?? []).length === 0 && !q.isLoading && (
          <div className="text-sm text-muted-foreground py-6 text-center">Brak zdarzeń.</div>
        )}
        <div className="divide-y divide-border/40">
          {(q.data ?? []).map((r: any) => {
            const details = (r.details ?? {}) as Record<string, any>;
            const amt = details.amount != null ? fmtPLN(Number(details.amount)) : null;
            const isDeletedExpense = r.action === "expense_deleted" || r.expense_deleted;
            const isRemovedPayment = r.action === "payment_removed";
            const strike = isDeletedExpense || isRemovedPayment;
            return (
              <div key={r.id} className={`py-2 text-sm ${strike ? "opacity-70" : ""}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-muted-foreground font-mono">{format(new Date(r.created_at), "yyyy-MM-dd HH:mm")}</span>
                  <ActionBadge action={r.action} />
                  {details.synthetic && (
                    <Badge variant="outline" className="bg-muted text-muted-foreground text-[10px]">auto</Badge>
                  )}
                  {r.lead && (
                    <LeadLink leadId={r.lead.id}>
                      <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted">{r.lead.lead_number ?? "—"}</span>
                      <span className="font-medium">{leadDisplayName(r.lead)}</span>
                    </LeadLink>
                  )}
                  {amt && <span className={`font-semibold ${strike ? "line-through" : ""}`}>{amt}</span>}
                  {details.method && <span className="text-xs text-muted-foreground">{PAYMENT_METHOD_LABEL[details.method] ?? details.method}</span>}
                  {details.description && <span className={`text-muted-foreground truncate ${strike ? "line-through" : ""}`}>— {details.description}</span>}
                  {details.category && <Badge variant="outline">{details.category}</Badge>}
                  {details.payment_status && <PaymentStatusBadge status={details.payment_status} />}
                  {isDeletedExpense && (
                    <Badge variant="outline" className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30">Usunięte</Badge>
                  )}
                  {isRemovedPayment && (
                    <Badge variant="outline" className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30">Wycofano</Badge>
                  )}
                </div>
                {details.reason && (
                  <div className="text-xs text-muted-foreground pl-1 pt-0.5">Powód: {details.reason}</div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function ActionBadge({ action }: { action: string }) {
  const map: Record<string, { label: string; className: string }> = {
    settlement:      { label: "Rozliczenie",        className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
    payment_update:  { label: "Edycja płatności",   className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
    payment_removed: { label: "Wycofanie płatności", className: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30" },
    expense_added:   { label: "+ Koszt",            className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
    expense_deleted: { label: "− Koszt (usunięty)", className: "bg-muted text-muted-foreground line-through" },
  };
  const s = map[action] ?? { label: action, className: "bg-muted text-muted-foreground" };
  return <Badge variant="outline" className={s.className}>{s.label}</Badge>;
}


// ─── Karta transportu z leadami ──────────────────────────────
function TransportPaymentCard({ transport, leads, mode }: { transport: any; leads: any[]; mode: "upcoming" | "completed" }) {
  const qc = useQueryClient();
  const settleFn = useServerFn(settleTransportWithDriver);

  const totals = useMemo(() => {
    let gross = 0, cash = 0, transfer = 0, pending = 0;
    for (const l of leads) {
      const amt = shareAmt(l);
      gross += amt;
      if (l.payment_status === "oplacone_gotowka") cash += amt;
      else if (l.payment_status === "oplacone_przelew") transfer += amt;
      else pending += amt;
    }
    return { gross, cash, transfer, pending };
  }, [leads]);

  const anySettled = leads.some((l) => l.driver_settled_at);
  const anyCash = leads.some((l) => l.payment_status === "oplacone_gotowka" && !l.driver_settled_at);

  const settleM = useMutation({
    mutationFn: async () => settleFn({ data: { transportId: transport.id } }),
    onSuccess: (r: any) => {
      toast.success(`Rozliczono z kierowcą (${r.settled} pozycji)`);
      qc.invalidateQueries({ queryKey: ["payments-upcoming"] });
      qc.invalidateQueries({ queryKey: ["payments-completed"] });
      qc.invalidateQueries({ queryKey: ["financial-summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });


  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="h-4 w-4 text-primary" />
              {format(new Date(transport.scheduled_date), "yyyy-MM-dd")} · {transport.city ?? "—"}
              {transport.destination_address ? <span className="text-muted-foreground text-sm font-normal">· {transport.destination_address}</span> : null}
            </CardTitle>
            <CardDescription>
              Kierowca: {transport.driver ?? "—"} · Pojazd: {transport.vehicle ?? "—"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <WzDownloadButton transportId={transport.id} />
            {mode === "completed" && anyCash && (
              <Button size="sm" onClick={() => settleM.mutate()} disabled={settleM.isPending}>
                <CheckCircle2 className="h-4 w-4 mr-1" />Rozlicz trasę z kierowcą
              </Button>
            )}
            {anySettled && <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">Rozliczono z kierowcą</Badge>}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-3 text-sm">
          <MiniStat label="Wartość brutto" value={fmtPLN(totals.gross)} />
          <MiniStat label="Gotówka/BLIK" value={fmtPLN(totals.cash)} tone="emerald" />
          <MiniStat label="Przelewy zaksięg." value={fmtPLN(totals.transfer)} tone="emerald" />
          <MiniStat label="Oczekujące" value={fmtPLN(totals.pending)} tone="amber" />
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-2">
        {leads.map((l) => <LeadPaymentRow key={l.id} lead={l} />)}
        {leads.length === 0 && <div className="text-sm text-muted-foreground">Brak leadów przypisanych do tego transportu.</div>}
      </CardContent>
    </Card>
  );
}

// ─── Wiersz leada ────────────────────────────────────────────
function LeadPaymentRow({ lead }: { lead: any }) {
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const updateFn = useServerFn(updateLeadPayment);
  const reminderFn = useServerFn(markPaymentReminderSent);

  const [status, setStatus] = useState<string>(lead.payment_status ?? "nieoplacone");
  const [invoice, setInvoice] = useState<string>(lead.invoice_number ?? "");
  const [receipt, setReceipt] = useState<string>(lead.receipt_number ?? "");
  const [amount, setAmount] = useState<string>(lead.payment_amount_gross != null ? String(lead.payment_amount_gross) : "");

  const saveM = useMutation({
    mutationFn: async () => updateFn({
      data: {
        leadId: lead.id,
        payment_status: status as any,
        invoice_number: invoice || null,
        receipt_number: receipt || null,
        payment_amount_gross: amount === "" ? null : Number(amount),
      },
    }),
    onSuccess: () => {
      toast.success("Zapisano");
      setEditOpen(false);
      qc.invalidateQueries({ queryKey: ["payments-upcoming"] });
      qc.invalidateQueries({ queryKey: ["payments-completed"] });
      qc.invalidateQueries({ queryKey: ["payments-orphans"] });
      qc.invalidateQueries({ queryKey: ["financial-summary"] });
      qc.invalidateQueries({ queryKey: ["payment-audit"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const needsReminder = ["nieoplacone", "czeka_przelew"].includes(lead.payment_status ?? "");

  const sendReminder = async (channel: "email" | "sms") => {
    const orderNo = lead.lead_number ?? `#${String(lead.id).slice(0, 8)}`;
    const amt = lead.payment_amount_gross ? ` na kwotę ${fmtPLN(lead.payment_amount_gross)}` : "";
    const body = `Dzień dobry, przypominamy o płatności za zamówienie ${orderNo}${amt}. Dane do przelewu: Słoneczny Pellet, konto: 00 0000 0000 0000 0000 0000 0000. Tytuł: ${orderNo}. Pozdrawiamy.`;
    if (channel === "email" && lead.email) {
      window.open(`mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Przypomnienie o płatności — ${orderNo}`)}&body=${encodeURIComponent(body)}`);
    } else if (channel === "sms" && lead.phone) {
      window.open(`sms:${lead.phone}?body=${encodeURIComponent(body)}`);
    } else {
      toast.error(channel === "email" ? "Brak adresu e-mail" : "Brak numeru telefonu");
      return;
    }
    try {
      await reminderFn({ data: { leadId: lead.id, channel } });
      qc.invalidateQueries({ queryKey: ["payments-upcoming"] });
      qc.invalidateQueries({ queryKey: ["payments-completed"] });
      toast.success("Oznaczono jako wysłane");
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2 border-t border-border/40 flex-wrap">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium flex items-center gap-2 flex-wrap">
          <LeadLink leadId={lead.id}>
            {lead.lead_number && <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{lead.lead_number}</span>}
            <span>{leadDisplayName(lead)}</span>
          </LeadLink>
          {lead.urgent_no_fuel && <Badge className="bg-destructive text-destructive-foreground">🚨 PILNE</Badge>}
          <span className="text-xs text-muted-foreground">
            {lead._part_qty ? `partia ${lead._part_qty} t z ${lead.quantity} t` : lead.quantity ? `${lead.quantity} t` : "—"} · {lead.city ?? "—"}
          </span>
        </div>
        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
          {lead.delivered_at && <span>Dostawa: <strong className="text-foreground">{format(new Date(lead.delivered_at), "dd.MM.yyyy")}</strong> ·</span>}
          <span>{PAYMENT_METHOD_LABEL[lead.payment_method] ?? "brak formy płatności"}</span>
          {lead.invoice_number && <span>· FV: <strong>{lead.invoice_number}</strong></span>}
          {lead.receipt_number && <span>· Paragon: <strong>{lead.receipt_number}</strong></span>}
          {lead.driver_settled_at && <span>· ✅ rozliczono z kierowcą</span>}
          {lead.payment_reminded_at && <span>· ostatnie przypomnienie: {format(new Date(lead.payment_reminded_at), "yyyy-MM-dd HH:mm")}</span>}
        </div>
      </div>
      <div className="text-right shrink-0 w-28">
        <div className="text-sm font-semibold">{fmtPLN(shareAmt(lead))}</div>
        {lead._part_qty && (
          <div className="text-[11px] text-muted-foreground">z {fmtPLN(Number(lead.payment_amount_gross ?? 0))}</div>
        )}
        <PaymentStatusBadge status={lead.payment_status} />
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {!lead.payment_amount_gross && (
          <SettlePaymentButton
            leadId={lead.id}
            leadName={leadDisplayName(lead)}
            quantity={lead.quantity ?? null}
            postalCode={lead.postal_code ?? null}
            city={lead.city ?? null}
            defaultSalesVatRate={(lead as any).sales_vat_rate ?? 8}
            defaultTransportCost={(lead as any).transport_cost_gross ?? null}
            defaultTransportVatRate={(lead as any).transport_vat_rate ?? 23}
            label="Uzupełnij płatność"
          />
        )}
        {needsReminder && (
          <>
            <Button size="sm" variant="outline" onClick={() => sendReminder("email")} title="Wyślij e-mail"><MailIcon className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" onClick={() => sendReminder("sms")} title="Wyślij SMS"><MessageSquare className="h-4 w-4" /></Button>
          </>
        )}
        <Button size="sm" onClick={() => setEditOpen(true)}>Edytuj</Button>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edycja płatności — {leadDisplayName(lead)}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Status płatności</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_STATUS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Kwota brutto (PLN)</Label>
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(",", "."))} placeholder="0.00" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Nr faktury</Label>
                <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="FV/…" />
              </div>
              <div className="space-y-1">
                <Label>Nr paragonu</Label>
                <Input value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="PAR/…" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Anuluj</Button>
            <Button onClick={() => saveM.mutate()} disabled={saveM.isPending}>Zapisz</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Helpers UI ──────────────────────────────────────────────
function StatCard({ title, value, tone, hint }: { title: string; value: string; tone?: "emerald" | "amber"; hint?: string }) {
  const cls = tone === "emerald" ? "text-emerald-600 dark:text-emerald-400"
            : tone === "amber"   ? "text-amber-600 dark:text-amber-400"
            : "text-foreground";
  return (
    <Card>
      <CardHeader className="pb-2"><CardDescription>{title}</CardDescription></CardHeader>
      <CardContent>
        <div className={`text-2xl font-semibold ${cls}`}>{value}</div>
        {hint && <div className="text-xs text-muted-foreground mt-2 leading-snug">{hint}</div>}
      </CardContent>
    </Card>
  );
}
function MiniStat({ label, value, tone }: { label: string; value: string; tone?: "emerald" | "amber" }) {
  const cls = tone === "emerald" ? "text-emerald-600 dark:text-emerald-400"
            : tone === "amber"   ? "text-amber-600 dark:text-amber-400"
            : "text-foreground";
  return (
    <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-sm font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
function fmtPLN(n: number) {
  return new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 2 }).format(Number(n || 0));
}

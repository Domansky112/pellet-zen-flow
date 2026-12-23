import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Minus, Lock, Unlock, RefreshCw, Trash2, ExternalLink } from "lucide-react";
import {
  listStockBalance,
  getPendingImportHauls,
  listStockEvents,
  addStockEvent,
  reserveForLead,
  releaseReservation,
  listOpenLeads,
  deleteStockEvent,
  listStockLots,
  getDefaultPurchasePrice,
} from "@/lib/stock.functions";
import { listPickupLocations, estimateInboundFuelCost } from "@/lib/pickup.functions";
import { formatLotOrigin } from "@/lib/lot-origin";
import { backorderSummary } from "@/lib/stock-backorder";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow, format } from "date-fns";
import { pl } from "date-fns/locale";

const balanceQuery = queryOptions({ queryKey: ["stock", "balance"], queryFn: () => listStockBalance() });
const pendingHaulsQuery = queryOptions({ queryKey: ["stock", "pending-hauls"], queryFn: () => getPendingImportHauls() });
const eventsQuery = queryOptions({ queryKey: ["stock", "events"], queryFn: () => listStockEvents() });
const openLeadsQuery = queryOptions({ queryKey: ["leads", "open"], queryFn: () => listOpenLeads() });
const lotsQuery = queryOptions({ queryKey: ["stock", "lots"], queryFn: () => listStockLots() });
const pickupsQuery = queryOptions({ queryKey: ["pickup-locations"], queryFn: () => listPickupLocations() });
const defaultPriceQuery = queryOptions({ queryKey: ["stock", "default-price"], queryFn: () => getDefaultPurchasePrice() });

export const Route = createFileRoute("/_authenticated/magazyn")({
  head: () => ({
    meta: [
      { title: "Magazyn — Słoneczny Pellet OS" },
      { name: "description", content: "Silnik magazynowy: zdarzenia → saldo, partie FIFO, rezerwacje pod lead." },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(balanceQuery),
      context.queryClient.ensureQueryData(pendingHaulsQuery),
      context.queryClient.ensureQueryData(eventsQuery),
      context.queryClient.ensureQueryData(openLeadsQuery),
      context.queryClient.ensureQueryData(lotsQuery),
      context.queryClient.ensureQueryData(defaultPriceQuery),
    ]);
  },

  component: WarehousePage,
});

type Product = "pellet_paleta" | "pellet_bigbag" | "inne";
const PRODUCTS: { key: Product; label: string; unit: string }[] = [
  { key: "pellet_paleta", label: "Palety", unit: "t" },
  { key: "pellet_bigbag", label: "Big Bagi", unit: "t" },
  { key: "inne", label: "Inne", unit: "t" },
];

const txnLabel: Record<string, string> = {
  przyjecie: "Przyjęcie",
  wydanie: "Wydanie",
  rezerwacja: "Rezerwacja",
  zwolnienie_rez: "Zwolnienie rez.",
  korekta: "Korekta",
};

/** Polska odmiana: 1 big bag, 2 big bagi, 5 big bagów. */
function bagLabel(n: number) {
  const a = Math.abs(Math.round(n));
  const m10 = a % 10;
  const m100 = a % 100;
  if (a === 1) return "big bag";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "big bagi";
  return "big bagów";
}

/** Tonaż zawsze z dwoma miejscami po przecinku, np. 40,90 t. */
function tons(n: number) {
  return (Number(n) || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function WarehousePage() {
  const qc = useQueryClient();
  const { data: balance } = useSuspenseQuery(balanceQuery);
  const { data: pendingHauls } = useSuspenseQuery(pendingHaulsQuery);
  const { data: events } = useSuspenseQuery(eventsQuery);
  const { data: openLeads } = useSuspenseQuery(openLeadsQuery);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteFn = useServerFn(deleteStockEvent);

  useEffect(() => {
    const channel = supabase
      .channel("stock-events-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "stock_events" }, () => {
        qc.invalidateQueries({ queryKey: ["stock"] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  const byProduct = useMemo(() => {
    const m = new Map<string, { physical: number; reserved: number; physicalUnits: number }>();
    for (const r of balance)
      m.set(r.product as string, {
        physical: Number(r.physical),
        reserved: Number(r.reserved),
        physicalUnits: Number((r as any).physical_units ?? 0),
      });
    return m;
  }, [balance]);

  const deleteEvent = events.find((e: any) => e.id === deleteId);
  async function confirmDelete() {
    if (!deleteId) return;
    setDeleteBusy(true);
    try {
      await deleteFn({ data: { id: deleteId, reason: deleteReason || null } });
      toast.success("Wpis usunięty — stan magazynu przeliczony");
      setDeleteId(null);
      setDeleteReason("");
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["reserved-leads"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Nie udało się usunąć wpisu");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Magazyn — silnik matematyczny"
        description="Zdarzenia trafiają do bazy, saldo (fizyczne / zarezerwowane / dostępne) liczy się samo w widoku."
        actions={
          <Button variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["stock"] })}>
            <RefreshCw className="mr-2 h-4 w-4" /> Odśwież
          </Button>
        }
      />
      <div className="p-6 space-y-6">
        <div className="space-y-6">
          {PRODUCTS.map((p) => {
            const b = byProduct.get(p.key) ?? { physical: 0, reserved: 0, physicalUnits: 0 };
            return (
              <StockPanel
                key={p.key}
                product={p}
                balance={b}
                openLeads={openLeads}
                pending={p.key === "pellet_bigbag" ? pendingHauls : null}
              />
            );
          })}
        </div>

        <LotsCard />



        <Card>
          <CardHeader>
            <CardTitle>Historia zdarzeń</CardTitle>
            <CardDescription>Ostatnie 100 operacji — na żywo (realtime). Usunięcie wpisu automatycznie cofa jego skutek na stanie magazynowym.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kiedy</TableHead>
                  <TableHead>Operacja</TableHead>
                  <TableHead>Produkt</TableHead>
                  <TableHead className="text-right">Ilość</TableHead>
                  <TableHead>Referencja / lead</TableHead>
                  <TableHead>Notatka</TableHead>
                  <TableHead className="text-right w-24">Akcje</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Brak zdarzeń — dodaj pierwsze powyżej.</TableCell></TableRow>
                )}
                {events.map((e: any) => {
                  const positive = e.txn_type === "przyjecie" || e.txn_type === "zwolnienie_rez" || (e.txn_type === "korekta" && Number(e.quantity) > 0);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="text-muted-foreground text-xs">
                        {formatDistanceToNow(new Date(e.created_at), { addSuffix: true, locale: pl })}
                      </TableCell>
                      <TableCell><Badge variant="outline">{txnLabel[e.txn_type] ?? e.txn_type}</Badge></TableCell>
                      <TableCell>{PRODUCTS.find((p) => p.key === e.product)?.label ?? e.product}</TableCell>
                      <TableCell className={`text-right font-medium ${positive ? "text-success" : "text-primary"}`}>
                        {positive ? "+" : "−"}{tons(Number(e.quantity))} t
                        {Number(e.units ?? 0) > 0 && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {Math.round(Number(e.units))} {e.product === "pellet_bigbag" ? bagLabel(Number(e.units)) : "szt."}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.lead_id ? (
                          <Link
                            to="/crm"
                            search={{ leadId: e.lead_id }}
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            title="Przejdź do leada w CRM"
                          >
                            {e.leads?.name ?? e.reference ?? "Lead"}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          e.reference ?? "—"
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">{e.note ?? ""}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          title="Usuń wpis (cofnie skutek na stanie)"
                          onClick={() => { setDeleteId(e.id); setDeleteReason(""); }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!deleteId} onOpenChange={(o) => { if (!o) { setDeleteId(null); setDeleteReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" /> Usunąć wpis magazynowy?
            </DialogTitle>
            <DialogDescription>
              {deleteEvent ? (
                <>
                  Cofniesz zdarzenie:{" "}
                  <b>{txnLabel[deleteEvent.txn_type] ?? deleteEvent.txn_type}</b>{" "}
                  · {tons(Number(deleteEvent.quantity))} t
                  {Number(deleteEvent.units ?? 0) > 0
                    ? ` (${Math.round(Number(deleteEvent.units))} ${deleteEvent.product === "pellet_bigbag" ? bagLabel(Number(deleteEvent.units)) : "szt."})`
                    : ""}{" "}
                  {PRODUCTS.find((p) => p.key === deleteEvent.product)?.label ?? deleteEvent.product}
                  {deleteEvent.leads?.name && <> (lead: {deleteEvent.leads.name})</>}.<br />
                  Stan magazynu zostanie automatycznie przeliczony, a status rezerwacji leada zaktualizowany. Operacja zapisana w logach.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="del-reason">Powód (opcjonalnie)</Label>
            <Textarea
              id="del-reason"
              rows={3}
              value={deleteReason}
              onChange={(ev) => setDeleteReason(ev.target.value)}
              placeholder="np. błędnie zaklikane wydanie, duplikat…"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setDeleteId(null); setDeleteReason(""); }}>Anuluj</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleteBusy}>
              {deleteBusy ? "Usuwam…" : "Tak, usuń wpis"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StockPanel({
  product,
  balance,
  openLeads,
  pending,
}: {
  product: { key: Product; label: string; unit: string };
  balance: { physical: number; reserved: number; physicalUnits: number };
  /** Kursy z importu odebrane, ale jeszcze niezaksięgowane (tylko Big Bagi). */
  pending: { tons: number; units: number; hauls: number } | null;
  openLeads: Array<{
    id: string;
    name: string;
    city: string | null;
    product: string | null;
    quantity: number | null;
    sold_units?: number | null;
    reservation_status?: string | null;
  }>;
}) {
  // Wydania mogą przekroczyć stan (lead zrealizowany = towar wydany),
  // ale nigdzie nie pokazujemy wartości ujemnych.
  const physical = Math.max(0, balance.physical);
  const reserved = Math.max(0, balance.reserved);
  const available = Math.max(0, physical - reserved);
  // Średni tonaż na 1 Big Bag z bieżącego stanu — tylko podpowiedź w wydaniu, nigdy sztywny kurs.
  const avgUnitsPerTon = balance.physical > 0 && balance.physicalUnits > 0 ? balance.physicalUnits / balance.physical : null;

  // Big Bagi pokazujemy też w sztukach: fizycznie z widoku salda,
  // zarezerwowane z leadów, które aktualnie trzymają rezerwację.
  const isBigBag = product.key === "pellet_bigbag";
  const physicalUnits = Math.max(0, Math.round(balance.physicalUnits));
  const reservedUnits = Math.max(
    0,
    Math.round(
      openLeads
        .filter((l) => l.reservation_status === "zarezerwowany" && (!l.product || l.product === product.key))
        .reduce((s, l) => s + (l.sold_units != null ? Number(l.sold_units) : Math.ceil(Number(l.quantity ?? 0))), 0),
    ),
  );
  const availableUnits = Math.max(0, physicalUnits - reservedUnits);
  const backorder = backorderSummary({
    physical: balance.physical,
    physicalUnits: balance.physicalUnits,
    pendingTons: pending?.tons ?? 0,
    pendingUnits: pending?.units ?? 0,
  });
  const withBags = (t: number, u: number) =>
    `${tons(t)} t${isBigBag && u > 0 ? ` (${u} ${bagLabel(u)})` : ""}`;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{product.label} — bilans</CardTitle>
          <CardDescription>Dostępny = fizyczny − zarezerwowany. Wszystko liczone z tabeli zdarzeń.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <StatRow
            label="Stan fizyczny"
            value={physical}
            total={Math.max(physical, 1)}
            tone="bg-primary"
            units={isBigBag ? physicalUnits : null}
          />
          <Link
            to="/crm"
            search={{ tab: "reserved", product: product.key }}
            className="block rounded-md -mx-2 px-2 py-1 hover:bg-muted/60 transition-colors"
            title="Zobacz zarezerwowane leady w CRM"
          >
            <StatRow
              label="Zarezerwowane →"
              value={reserved}
              total={Math.max(physical, 1)}
              tone="bg-warning"
              units={isBigBag ? reservedUnits : null}
            />
          </Link>
          <StatRow
            label="Dostępne do sprzedaży"
            value={available}
            total={Math.max(physical, 1)}
            tone="bg-success"
            units={isBigBag ? availableUnits : null}
          />
          {(backorder.presoldTons > 0 || backorder.pendingTons > 0) && (
            <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm space-y-1.5" data-testid="backorder-box">
              {backorder.presoldTons > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <span>Sprzedane na poczet dostaw</span>
                  <b>{withBags(backorder.presoldTons, backorder.presoldUnits)}</b>
                </div>
              )}
              {backorder.pendingTons > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <span>Odebrane, czeka na zaksięgowanie</span>
                  <b>{withBags(backorder.pendingTons, backorder.pendingUnits)}</b>
                </div>
              )}
              {backorder.presoldTons > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <span>{backorder.uncoveredTons > 0 ? "Po zaksięgowaniu zostanie do pokrycia" : "Po zaksięgowaniu zostanie na stanie"}</span>
                  <b>{tons(backorder.uncoveredTons > 0 ? backorder.uncoveredTons : backorder.surplusTons)} t</b>
                </div>
              )}
              {backorder.presoldTons > 0 && (
                <p className="text-xs text-muted-foreground">
                  Ten pellet został już wydany klientom. Kolejne przyjęcie najpierw pokryje te sprzedaże, a na stanie
                  zostanie tylko nadwyżka.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Nowe zdarzenie</CardTitle>
          <CardDescription>Rezerwacja spina się z leadem.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2">
          <PhysicalDialog product={product} type="przyjecie" label="Przyjęcie" icon={<Plus className="mr-2 h-4 w-4" />} suggestUnitsPerTon={avgUnitsPerTon} />
          <PhysicalDialog product={product} type="wydanie" label="Wydanie" icon={<Minus className="mr-2 h-4 w-4" />} variant="outline" suggestUnitsPerTon={avgUnitsPerTon} />
          <ReserveDialog product={product} openLeads={openLeads.filter((l) => !l.product || l.product === product.key)} available={available} />
          <ReleaseDialog product={product} openLeads={openLeads.filter((l) => !l.product || l.product === product.key)} />
        </CardContent>
      </Card>
    </div>
  );
}

function StatRow({
  label,
  value,
  total,
  tone,
  units,
}: {
  label: string;
  value: number;
  total: number;
  tone: string;
  /** Liczba Big Bagów pokazywana w nawiasie obok tonażu. */
  units?: number | null;
}) {
  const pct = Math.min(100, Math.max(0, (value / total) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-display text-lg font-semibold">
          {tons(value)} t
          {units != null && units > 0 && (
            <span className="ml-1 text-sm font-medium text-muted-foreground">
              ({units} {bagLabel(units)})
            </span>
          )}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function PhysicalDialog({
  product,
  type,
  label,
  icon,
  variant = "default",
  suggestUnitsPerTon,
}: {
  product: { key: Product; label: string };
  type: "przyjecie" | "wydanie";
  label: string;
  icon: React.ReactNode;
  variant?: "default" | "outline";
  suggestUnitsPerTon?: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [units, setUnits] = useState("");
  const [unitsTouched, setUnitsTouched] = useState(false);

  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState("");
  const [vat, setVat] = useState("8");
  const [supplier, setSupplier] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [pickupId, setPickupId] = useState("none");
  const [km, setKm] = useState("");
  const [fuelCost, setFuelCost] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const submit = useServerFn(addStockEvent);
  const estimate = useServerFn(estimateInboundFuelCost);
  const { data: defaults } = useSuspenseQuery(defaultPriceQuery);
  const { data: pickups } = useSuspenseQuery(pickupsQuery);
  const isPz = type === "przyjecie";
  const isBigBag = product.key === "pellet_bigbag";
  // Big Bagi zawsze zapisujemy w dwóch jednostkach: sztuki + tonaż (przyjęcie i wydanie).
  const showUnits = isBigBag;


  useEffect(() => {
    if (open) setUnitsTouched(false);
    if (open && isPz) {
      setPrice(defaults.pln_per_ton ? String(defaults.pln_per_ton) : "");
      setVat(String(defaults.vat_rate ?? 8));
      if (showUnits) { setUnits("22"); setQty("22"); }
    }
  }, [open, isPz, showUnits, defaults]);


  async function runEstimate(locId: string) {
    if (!locId || locId === "none") return;
    setEstimating(true);
    try {
      const r = await estimate({ data: { pickup_location_id: locId } });
      if (r.cost == null) {
        toast.error("Nie udało się wyliczyć trasy — wpisz koszt paliwa ręcznie");
      } else {
        setKm(String(r.km));
        setFuelCost(r.cost.toFixed(2));
        toast.success(`Trasa ${r.km} km (tam i z powrotem) · ON ${r.fuelPrice.toFixed(2)} zł/l`);
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Błąd wyliczenia kosztu paliwa");
    } finally { setEstimating(false); }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = Number(qty);
    if (!q || q <= 0) { toast.error("Podaj ilość > 0"); return; }
    if (showUnits && !(Number(units) > 0)) { toast.error("Podaj liczbę Big Bagów (szt.)"); return; }
    const p = Number(price);
    if (isPz && (!p || p <= 0)) { toast.error("Podaj cenę zakupu za 1 tonę"); return; }
    setBusy(true);
    try {
      await submit({
        data: {
          product: product.key,
          txn_type: type,
          quantity: q,
          units: showUnits && Number(units) > 0 ? Number(units) : null,

          reference: reference || null,
          note: note || null,
          ...(isPz
            ? {
                unit_price: p,
                vat_rate: Number(vat) as 0 | 8 | 23,
                supplier: supplier || null,
                invoice_number: invoiceNo || null,
                pickup_location_id: pickupId !== "none" ? pickupId : null,
                transport_km: km ? Number(km) : null,
                fuel_cost: fuelCost ? Number(fuelCost) : null,
              }
            : {}),
        },
      });
      toast.success(
        isPz
          ? `Przyjęto partię ${showUnits && units ? `${units} szt. · ` : ""}${tons(q)} t po ${p.toFixed(2)} zł/t (${product.label})`
          : `${label}: ${tons(q)} t${showUnits && units ? ` · ${units} szt.` : ""} (${product.label})`,
      );
      setOpen(false); setQty(""); setUnits(""); setReference(""); setNote(""); setSupplier(""); setInvoiceNo(""); setPickupId("none"); setKm(""); setFuelCost("");

      qc.invalidateQueries({ queryKey: ["stock"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Błąd — brak uprawnień?");
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} className="justify-start">{icon}{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isPz ? "Przyjęcie towaru (PZ)" : label} — {product.label}</DialogTitle>
          <DialogDescription>
            {isPz
              ? "Każde przyjęcie tworzy osobną partię magazynową (FIFO) z własną ceną zakupu."
              : "Wydanie zdejmuje towar z najstarszych partii (FIFO). Wymaga roli warehouse lub admin."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          {showUnits ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5">
                <Label>Liczba Big Bagów (szt.)</Label>
                <Input
                  type="number"
                  step="1"
                  min="0"
                  value={units}
                  autoFocus
                  onChange={(e) => {
                    const v = e.target.value;
                    setUnits(v);
                    setUnitsTouched(true);
                    const n = Number(v);
                    if (Number.isFinite(n) && n > 0) setQty(String(n));
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Tonaż łączny (t)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={qty}
                  onChange={(e) => {
                    setQty(e.target.value);
                    const n = Number(e.target.value);
                    // Wydanie: podpowiedz liczbę Big Bagów ze średniego tonażu na sztukę (edytowalne).
                    if (type === "wydanie" && !unitsTouched && n > 0) {
                      const r = suggestUnitsPerTon && suggestUnitsPerTon > 0 ? suggestUnitsPerTon : 1;
                      setUnits(String(Math.max(1, Math.round(n * r))));
                    }
                  }}
                />
              </div>
              <p className="col-span-2 text-xs text-muted-foreground">
                Tonaż podpowiada się jako 1 t na Big Bag — popraw go ręcznie wg wagi z dokumentu.
              </p>
            </div>
          ) : (
            <div className="grid gap-1.5"><Label>{isPz ? "Ilość przyjętych ton (t)" : "Ilość (t)"}</Label><Input type="number" step="0.01" min="0" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></div>
          )}

          {isPz && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                  <Label>Cena zakupu za 1 t (netto)</Label>
                  <Input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="np. 730" />
                </div>
                <div className="grid gap-1.5">
                  <Label>Stawka VAT zakupu</Label>
                  <Select value={vat} onValueChange={setVat}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="8">8%</SelectItem>
                      <SelectItem value="23">23%</SelectItem>
                      <SelectItem value="0">zw. / 0%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {Number(price) > 0 && Number(qty) > 0 && (
                <p className="text-xs text-muted-foreground">
                  Wartość partii: <b>{(Number(price) * Number(qty)).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł</b> netto ·
                  brutto {(Number(price) * Number(qty) * (1 + Number(vat) / 100)).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5"><Label>Dostawca (opcj.)</Label><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="np. Tartak XYZ" /></div>
                <div className="grid gap-1.5"><Label>Nr faktury zakupu (opcj.)</Label><Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="FV 123/2026" /></div>
              </div>

              <div className="rounded-md border p-3 space-y-3">
                <p className="text-sm font-medium">Koszt paliwa dowozu na magazyn</p>
                <div className="grid gap-1.5">
                  <Label>Skąd przyjechał towar</Label>
                  <Select value={pickupId} onValueChange={(v) => { setPickupId(v); void runEstimate(v); }}>
                    <SelectTrigger><SelectValue placeholder="Wybierz punkt odbioru…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— nie podano —</SelectItem>
                      {pickups.filter((p) => p.is_active).map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid gap-1.5"><Label>Trasa (km, tam i z powrotem)</Label><Input type="number" step="1" min="0" value={km} onChange={(e) => setKm(e.target.value)} placeholder="np. 240" /></div>
                  <div className="grid gap-1.5"><Label>Koszt paliwa (zł)</Label><Input type="number" step="0.01" min="0" value={fuelCost} onChange={(e) => setFuelCost(e.target.value)} placeholder="np. 480" /></div>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={pickupId === "none" || estimating} onClick={() => void runEstimate(pickupId)}>
                    <RefreshCw className={`mr-2 h-3.5 w-3.5 ${estimating ? "animate-spin" : ""}`} />Przelicz z trasy
                  </Button>
                  <span className="text-xs text-muted-foreground">Sam koszt paliwa — bez kosztu kierowcy. Trafia do Płatności jako wydatek.</span>
                </div>
              </div>
            </>
          )}
          <div className="grid gap-1.5"><Label>Referencja (opcj.)</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="np. WZ-123, dostawca X" /></div>
          <div className="grid gap-1.5"><Label>Notatka</Label><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} /></div>
          <DialogFooter><Button type="submit" disabled={busy}>{busy ? "Zapisuję…" : isPz ? "Zapisz przyjęcie (PZ)" : "Zapisz zdarzenie"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


function ReserveDialog({
  product, openLeads, available,
}: {
  product: { key: Product; label: string };
  openLeads: Array<{ id: string; name: string; city: string | null; quantity: number | null }>;
  available: number;
}) {
  const [open, setOpen] = useState(false);
  const [leadId, setLeadId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const submit = useServerFn(reserveForLead);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!leadId) { toast.error("Wybierz leada"); return; }
    const q = Number(qty);
    if (!q || q <= 0) { toast.error("Podaj ilość"); return; }
    setBusy(true);
    try {
      await submit({ data: { lead_id: leadId, product: product.key, quantity: q, note: note || null } });
      toast.success(`Zarezerwowano ${tons(q)} t pod leada`);
      setOpen(false); setLeadId(""); setQty(""); setNote("");
      qc.invalidateQueries({ queryKey: ["stock"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Błąd rezerwacji");
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="justify-start"><Lock className="mr-2 h-4 w-4" />Rezerwacja</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rezerwacja — {product.label}</DialogTitle>
          <DialogDescription>Dostępne do rezerwacji: <span className="font-semibold text-foreground">{tons(available)} t</span></DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid gap-1.5">
            <Label>Lead</Label>
            <Select value={leadId} onValueChange={(v) => { setLeadId(v); const l = openLeads.find((x) => x.id === v); if (l?.quantity && !qty) setQty(String(l.quantity)); }}>
              <SelectTrigger><SelectValue placeholder={openLeads.length ? "Wybierz leada…" : "Brak otwartych leadów"} /></SelectTrigger>
              <SelectContent>
                {openLeads.map((l) => (
                  <SelectItem key={l.id} value={l.id}>{l.name}{l.city ? ` · ${l.city}` : ""}{l.quantity ? ` · ${tons(Number(l.quantity))} t` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5"><Label>Ilość (t)</Label><Input type="number" step="0.01" min="0" max={available} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label>Notatka</Label><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} /></div>
          <DialogFooter><Button type="submit" disabled={busy || available <= 0}>{busy ? "Rezerwuję…" : "Zarezerwuj"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReleaseDialog({
  product, openLeads,
}: {
  product: { key: Product; label: string };
  openLeads: Array<{ id: string; name: string; city: string | null; quantity: number | null }>;
}) {
  const [open, setOpen] = useState(false);
  const [leadId, setLeadId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const submit = useServerFn(releaseReservation);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!leadId) { toast.error("Wybierz leada"); return; }
    const q = Number(qty);
    if (!q || q <= 0) { toast.error("Podaj ilość"); return; }
    setBusy(true);
    try {
      await submit({ data: { lead_id: leadId, product: product.key, quantity: q, note: note || null } });
      toast.success(`Zwolniono ${tons(q)} t z rezerwacji`);
      setOpen(false); setLeadId(""); setQty(""); setNote("");
      qc.invalidateQueries({ queryKey: ["stock"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Błąd");
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="justify-start"><Unlock className="mr-2 h-4 w-4" />Zwolnij rez.</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Zwolnij rezerwację — {product.label}</DialogTitle></DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid gap-1.5">
            <Label>Lead</Label>
            <Select value={leadId} onValueChange={setLeadId}>
              <SelectTrigger><SelectValue placeholder="Wybierz leada…" /></SelectTrigger>
              <SelectContent>
                {openLeads.map((l) => (<SelectItem key={l.id} value={l.id}>{l.name}{l.city ? ` · ${l.city}` : ""}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5"><Label>Ilość (t) do zwolnienia</Label><Input type="number" step="0.01" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label>Notatka</Label><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} /></div>
          <DialogFooter><Button type="submit" disabled={busy}>{busy ? "Zapisuję…" : "Zwolnij"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LotsCard() {
  const { data: lots } = useSuspenseQuery(lotsQuery);
  const totalValue = lots.reduce((s: number, l: any) => s + Number(l.remaining_quantity) * Number(l.unit_price), 0);
  const totalTons = lots.reduce((s: number, l: any) => s + Number(l.remaining_quantity), 0);
  const money = (n: number) => n.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historia przyjęć (partie FIFO)</CardTitle>
        <CardDescription>
          Wydania zdejmują towar z najstarszych partii. Wartość placu ={" "}
          <b className="text-foreground">{money(totalValue)}</b> ({tons(totalTons)} t na stanie w partiach).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data przyjęcia</TableHead>
              <TableHead>Produkt</TableHead>
              <TableHead className="text-right">Przyjęto</TableHead>
              <TableHead className="text-right">Pozostało</TableHead>
              <TableHead className="text-right">Cena zakupu / t</TableHead>
              <TableHead className="text-right">Wartość pozostałą</TableHead>
              <TableHead>Dostawca / faktura</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lots.length === 0 && (
              <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Brak partii — dodaj przyjęcie (PZ) powyżej.</TableCell></TableRow>
            )}
            {lots.map((l: any) => {
              const remaining = Number(l.remaining_quantity);
              const active = remaining > 0;
              return (
                <TableRow key={l.id} className={active ? "" : "opacity-60"}>
                  <TableCell className="text-xs text-muted-foreground">{format(new Date(l.created_at), "d MMM yyyy, HH:mm", { locale: pl })}</TableCell>
                  <TableCell>{PRODUCTS.find((p) => p.key === l.product)?.label ?? l.product}</TableCell>
                  <TableCell className="text-right">{tons(Number(l.quantity))} t{l.units ? <span className="block text-xs text-muted-foreground">{Number(l.units)} szt.</span> : null}</TableCell>
                  <TableCell className="text-right font-medium">{tons(remaining)} t{l.remaining_units != null ? <span className="block text-xs text-muted-foreground">{Number(l.remaining_units)} szt.</span> : null}</TableCell>

                  <TableCell className="text-right">{money(Number(l.unit_price))} <span className="text-xs text-muted-foreground">({Number(l.vat_rate)}%)</span></TableCell>
                  <TableCell className="text-right font-medium">{money(remaining * Number(l.unit_price))}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatLotOrigin(l) || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={active ? "default" : "outline"}>{active ? "Aktywna" : "Wyczerpana"}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

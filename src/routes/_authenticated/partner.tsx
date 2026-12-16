import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, FileText, Paperclip, Truck, Wallet, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPartnerPortal, getPartnerCommissionFileUrl } from "@/lib/partner-portal.functions";
import { getPartnerWzData } from "@/lib/wz.functions";
import type { PartnerDelivery } from "@/lib/partner-portal";

export const Route = createFileRoute("/_authenticated/partner")({
  head: () => ({
    meta: [
      { title: "Panel partnera — Słoneczny Pellet" },
      { name: "description", content: "Prowizje, dostawy z ferm, dokumenty i historia wypłat partnera." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PartnerPortal,
});

const zl = (n: number) =>
  new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" }).format(Number(n ?? 0));
const tons = (n: number) =>
  `${Number(n ?? 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} t`;
const dmy = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "—");
const METHODS: Record<string, string> = { przelew: "Przelew bankowy", gotowka: "Gotówka", kompensata: "Kompensata / rabat" };

function bagLabel(n: number) {
  const a = Math.abs(Math.round(n));
  if (a === 1) return "big bag";
  const d = a % 10, h = a % 100;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? "big bagi" : "big bagów";
}
const amount = (d: PartnerDelivery) =>
  d.units != null ? `${tons(d.tons)} (${Math.round(d.units)} ${bagLabel(d.units)})` : tons(d.tons);

const STATUS: Record<PartnerDelivery["status"], { label: string; variant: "default" | "secondary" | "outline" }> = {
  oczekuje: { label: "Czeka na termin", variant: "outline" },
  planowana: { label: "Zaplanowana", variant: "secondary" },
  potwierdzona: { label: "Potwierdzona", variant: "secondary" },
  w_trasie: { label: "W trasie", variant: "default" },
  dostarczona: { label: "Dostarczona", variant: "outline" },
};

function PartnerPortal() {
  const loadFn = useServerFn(getPartnerPortal);
  const fileFn = useServerFn(getPartnerCommissionFileUrl);
  const wzFn = useServerFn(getPartnerWzData);
  const { data, isLoading, error } = useQuery({ queryKey: ["partner-portal"], queryFn: () => loadFn() });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const inRange = (d?: string | null) => (!from || (d ?? "") >= from) && (!to || (d ?? "") <= to);
  const commissions = useMemo(() => (data?.commissions ?? []).filter((c) => inRange(c.date)), [data, from, to]);
  const settlements = useMemo(() => (data?.settlements ?? []).filter((s) => inRange(s.paid_at)), [data, from, to]);

  if (isLoading) return <p className="p-6 text-sm text-muted-foreground">Ładowanie…</p>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <Card>
          <CardHeader>
            <CardTitle>Panel jest niedostępny</CardTitle>
            <CardDescription>{error instanceof Error ? error.message : "Spróbuj ponownie za chwilę."}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const all = data.commissions;
  const pending = all.filter((c) => c.status === "nierozliczona").reduce((s, c) => s + c.amount, 0);
  const paid = all.filter((c) => c.status === "wyplacona").reduce((s, c) => s + c.amount, 0);
  const planned = data.deliveries.filter((d) => d.status !== "dostarczona");
  const delivered = data.deliveries.filter((d) => d.status === "dostarczona");
  const deliveredTons = delivered.reduce((s, d) => s + d.tons, 0);
  const filesByLead = new Map<string, { commissionId: string; count: number }>();
  for (const c of all) if (c.leadId && c.fileCount > 0) filesByLead.set(c.leadId, { commissionId: c.id, count: c.fileCount });

  async function openFile(commissionId: string, index: number) {
    // Karta otwierana od razu po kliknięciu — inaczej przeglądarka zablokuje ją jako wyskakujące okno.
    const tab = window.open("", "_blank");
    try {
      const { url } = await fileFn({ data: { commissionId, index } });
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : "Nie udało się otworzyć pliku.");
    }
  }

  async function downloadWz(transportId: string) {
    setBusy(transportId);
    try {
      const dto = await wzFn({ data: { transportId } });
      const { buildWzPdf, wzFileName } = await import("@/lib/wz-pdf");
      (await buildWzPdf(dto)).save(wzFileName(dto));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nie udało się pobrać WZ.");
    } finally {
      setBusy(null);
    }
  }

  async function settlementPdf(id: string) {
    const s = data!.settlements.find((x) => x.id === id);
    if (!s) return;
    const { downloadAffiliateSettlementPdf } = await import("@/lib/affiliate-pdf");
    const items = all
      .filter((c) => c.settlementId === id)
      .map((c) => ({
        commission_date: c.date,
        description: c.description,
        leads: c.leadNumber ? { lead_number: c.leadNumber, name: c.farm ?? "" } : null,
        tons: c.tons,
        rate_per_ton: c.rate,
        amount: c.amount,
      }));
    await downloadAffiliateSettlementPdf(data!.profile, s, items);
  }

  async function historyPdf() {
    const { downloadAffiliatePayoutHistoryPdf } = await import("@/lib/affiliate-pdf");
    await downloadAffiliatePayoutHistoryPdf(
      data!.profile,
      settlements.map((s) => ({ ...s, items: all.filter((c) => c.settlementId === s.id).length })),
      from,
      to,
    );
  }

  const files = (commissionId: string, count: number) => (
    <span className="inline-flex">
      {Array.from({ length: count }, (_, i) => (
        <Button
          key={i}
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          title={`Wyciąg wagowy ${i + 1}`}
          aria-label={`Wyciąg wagowy ${i + 1}`}
          onClick={() => openFile(commissionId, i)}
        >
          <Paperclip className="h-4 w-4" />
        </Button>
      ))}
    </span>
  );

  const deliveryTable = (rows: PartnerDelivery[], empty: string) =>
    rows.length === 0 ? (
      <p className="py-4 text-sm text-muted-foreground">{empty}</p>
    ) : (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Ferma</TableHead>
              <TableHead className="text-right">Ilość</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Dokumenty</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((d) => {
              const f = filesByLead.get(d.leadId);
              return (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-nowrap">{dmy(d.date)}</TableCell>
                  <TableCell>
                    <div className="font-medium">{d.farm}</div>
                    <div className="text-xs text-muted-foreground">
                      {[d.leadNumber, d.city].filter(Boolean).join(" · ")}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">{amount(d)}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS[d.status].variant}>{STATUS[d.status].label}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {d.transportId && (
                      <Button size="sm" variant="ghost" disabled={busy === d.transportId} onClick={() => downloadWz(d.transportId!)}>
                        <FileText className="mr-1 h-4 w-4" /> WZ
                      </Button>
                    )}
                    {f && files(f.commissionId, f.count)}
                    {!d.transportId && !f && <span className="text-xs text-muted-foreground">—</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );

  const rangeFilter = (
    <>
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1">
        <Label htmlFor="partner-from">Od</Label>
        <Input id="partner-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="partner-to">Do</Label>
        <Input id="partner-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
      </div>
      {(from || to) && (
        <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); }}>Wyczyść</Button>
      )}
    </div>
    </>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Dzień dobry, {data.profile.full_name}</h1>
        <p className="text-sm text-muted-foreground">Twoje prowizje, dostawy z Twoich ferm, dokumenty i wypłaty.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1"><Clock className="h-4 w-4" /> Do wypłaty</CardDescription>
            <CardTitle className="text-2xl text-primary">{zl(pending)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1"><Wallet className="h-4 w-4" /> Wypłacono łącznie</CardDescription>
            <CardTitle className="text-2xl">{zl(paid)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1"><Truck className="h-4 w-4" /> Dostarczono na fermy</CardDescription>
            <CardTitle className="text-2xl">{tons(deliveredTons)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="deliveries">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="deliveries">Dostawy</TabsTrigger>
          <TabsTrigger value="commissions">Prowizje</TabsTrigger>
          <TabsTrigger value="payouts">Wypłaty</TabsTrigger>
          <TabsTrigger value="profile">Mój profil</TabsTrigger>
        </TabsList>

        <TabsContent value="deliveries" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Planowane dostawy</CardTitle>
              <CardDescription>Zamówienia z Twoich ferm, które są w drodze lub czekają na termin.</CardDescription>
            </CardHeader>
            <CardContent>
              {deliveryTable([...planned].reverse(), "Brak zaplanowanych dostaw.")}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Wykonane dostawy</CardTitle>
              <CardDescription>Przy dostawie pobierzesz WZ i wyciągi wagowe.</CardDescription>
            </CardHeader>
            <CardContent>
              {deliveryTable(delivered, "Brak wykonanych dostaw.")}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="commissions">
          <Card>
            <CardHeader>
              <CardTitle>Prowizje</CardTitle>
              <CardDescription>Naliczone prowizje wraz ze statusem wypłaty.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rangeFilter}
              {commissions.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Brak prowizji w wybranym okresie.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Opis</TableHead>
                        <TableHead className="text-right">Tony</TableHead>
                        <TableHead className="text-right">Stawka</TableHead>
                        <TableHead className="text-right">Kwota</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Wyciągi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {commissions.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="whitespace-nowrap">{dmy(c.date)}</TableCell>
                          <TableCell>{c.farm ?? c.description}</TableCell>
                          <TableCell className="whitespace-nowrap text-right">{c.tons != null ? tons(c.tons) : "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-right">{c.rate != null ? `${zl(c.rate)}/t` : "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-right font-medium">{zl(c.amount)}</TableCell>
                          <TableCell>
                            <Badge variant={c.status === "wyplacona" ? "outline" : "secondary"}>
                              {c.status === "wyplacona" ? "Wypłacona" : "Do wypłaty"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {c.fileCount > 0 ? files(c.id, c.fileCount) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableCell colSpan={4} className="text-right font-medium">Razem</TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold">
                          {zl(commissions.reduce((s, c) => s + c.amount, 0))}
                        </TableCell>
                        <TableCell colSpan={2} />
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payouts">
          <Card>
            <CardHeader>
              <CardTitle>Historia wypłat</CardTitle>
              <CardDescription>Każda wypłata ma zestawienie transportów do pobrania.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                {rangeFilter}
                <Button variant="outline" size="sm" disabled={settlements.length === 0} onClick={historyPdf}>
                  <Download className="mr-1 h-4 w-4" /> Pobierz historię (PDF)
                </Button>
              </div>
              {settlements.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Brak wypłat w wybranym okresie.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Forma</TableHead>
                        <TableHead className="text-right">Kwota</TableHead>
                        <TableHead className="text-right">Zestawienie</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {settlements.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="whitespace-nowrap">{dmy(s.paid_at)}</TableCell>
                          <TableCell>{METHODS[s.method] ?? s.method}</TableCell>
                          <TableCell className="whitespace-nowrap text-right font-medium">{zl(s.total_amount)}</TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant="ghost" onClick={() => settlementPdf(s.id)}>
                              <Download className="mr-1 h-4 w-4" /> PDF
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Mój profil</CardTitle>
              <CardDescription>Aby zmienić dane lub hasło, skontaktuj się z opiekunem.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ["Imię i nazwisko / firma", data.profile.full_name],
                  ["Telefon", data.profile.phone],
                  ["E-mail", data.profile.email],
                  ["NIP", data.profile.nip],
                  ["Numer konta", data.profile.bank_account],
                  ["Stawka prowizji", data.profile.rate_per_ton != null ? `${zl(data.profile.rate_per_ton)} za tonę` : null],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="font-medium break-words">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

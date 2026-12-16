import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { groupFarmLeads } from "./farm-grouping";
import { buildPartnerDeliveries, selectPartnerLeadIds } from "./partner-portal";

const leads = [
  { id: "a1", invoice_nip: "532-204-37-56", affiliate_partner_id: null },
  { id: "a2", invoice_nip: "5322043756", affiliate_partner_id: null },
  { id: "b1", invoice_nip: "8251996521", affiliate_partner_id: null },
  { id: "c1", invoice_company: "Ferma Inna", affiliate_partner_id: "P1" },
  { id: "d1", invoice_company: "Ferma Obca", affiliate_partner_id: "P2" },
];

test("partner widzi tylko zamówienia swoich ferm, przypisane do niego i z jego prowizji", () => {
  const ids = selectPartnerLeadIds({
    partnerId: "P1",
    farmKeys: ["n:5322043756"],
    groups: groupFarmLeads(leads),
    commissionLeadIds: ["x9", null],
  });
  deepStrictEqual([...ids].sort(), ["a1", "a2", "c1", "x9"]);
});

test("partner bez ferm i prowizji nie widzi żadnych zamówień", () => {
  const ids = selectPartnerLeadIds({
    partnerId: "P3",
    farmKeys: [],
    groups: groupFarmLeads(leads),
    commissionLeadIds: [],
  });
  strictEqual(ids.size, 0);
});

test("dostawy pomijają anulowane zamówienia i anulowane kursy", () => {
  const rows = buildPartnerDeliveries(
    [
      { id: "l1", invoice_company: "Ferma A", product: "pellet_bigbag", quantity: 24.72, sold_units: 24, status_key: "wspolny_transport" },
      { id: "l2", name: "Anulowany", status_key: "przegrany", quantity: 5 },
      { id: "l3", name: "Bez kursu", status_key: "zarezerwowany", quantity: 10, product: "pellet_paleta" },
    ],
    [
      { id: "i1", lead_id: "l1", product: "pellet_bigbag", quantity: 24.72, transport_id: "t1", scheduled_date: "2026-12-20", transport_status: "planowany" },
      { id: "i2", lead_id: "l1", product: "pellet_bigbag", quantity: 24.72, transport_id: "t0", scheduled_date: "2026-12-10", transport_status: "anulowany" },
      { id: "i3", lead_id: "l2", product: "pellet_paleta", quantity: 5, transport_id: "t2", scheduled_date: "2026-12-11", transport_status: "planowany" },
    ],
  );
  deepStrictEqual(
    rows.map((r) => [r.id, r.status, r.tons, r.units, r.transportId]),
    [
      ["lead-l3", "oczekuje", 10, null, null],
      ["i1", "planowana", 24.72, 24, "t1"],
    ],
  );
});

test("zrealizowane zamówienie podzielone na kursy pokazuje wszystkie kursy jako dostarczone", () => {
  const rows = buildPartnerDeliveries(
    [{ id: "l1", invoice_company: "Ferma A", product: "pellet_bigbag", quantity: 48, sold_units: 48, status_key: "wygrany", delivered_at: "2026-09-23T10:00:00Z" }],
    [
      { id: "i1", lead_id: "l1", product: "pellet_bigbag", quantity: 24, transport_id: "t1", scheduled_date: "2026-09-23", transport_status: "planowany" },
      { id: "i2", lead_id: "l1", product: "pellet_bigbag", quantity: 24, transport_id: "t2", scheduled_date: "2026-09-23", transport_status: "planowany" },
    ],
  );
  deepStrictEqual(rows.map((r) => [r.status, r.units]), [["dostarczona", null], ["dostarczona", null]]);
});

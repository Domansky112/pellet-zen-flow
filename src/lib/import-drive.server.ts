import { computeImportSummary, importSummaryCsv, monthRange } from "./import-period-summary";

const GW = "https://connector-gateway.lovable.dev/google_drive";
const ROOT_NAME = "Import pellet";
const FOLDER_MIME = "application/vnd.google-apps.folder";

function headers() {
  const lov = process.env["LOVABLE_API_KEY"];
  const key = process.env["GOOGLE_DRIVE_API_KEY"];
  if (!lov || !key) throw new Error("Dysk Google nie jest połączony");
  return { Authorization: `Bearer ${lov}`, "X-Connection-Api-Key": key };
}
async function gw(path: string, init: RequestInit = {}) {
  const res = await fetch(`${GW}${path}`, { ...init, headers: { ...headers(), ...(init.headers as Record<string, string> | undefined) } });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Drive [${res.status}]: ${body}`);
    throw new Error(`Dysk Google odrzucił operację (${res.status})`);
  }
  return res.json() as Promise<any>;
}
async function findOrCreateFolder(name: string, parent?: string) {
  const q = [`name='${name.replace(/'/g, "\\'")}'`, `mimeType='${FOLDER_MIME}'`, "trashed=false", parent ? `'${parent}' in parents` : "'root' in parents"].join(" and ");
  const found = await gw(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`);
  if (found.files?.[0]?.id) return found.files[0].id as string;
  const made = await gw(`/drive/v3/files?fields=id`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}) }),
  });
  return made.id as string;
}
async function uploadMultipart(meta: Record<string, unknown>, data: Blob, mime: string, fileId?: string) {
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
  form.append("file", new Blob([await data.arrayBuffer()], { type: mime }));
  const path = fileId ? `/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id` : `/upload/drive/v3/files?uploadType=multipart&fields=id`;
  const r = await gw(path, { method: fileId ? "PATCH" : "POST", body: form });
  return r.id as string;
}
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").trim();

export async function uploadImportMonth(month: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { from, to } = monthRange(month);
  const [w, h, c, p, s, done] = await Promise.all([
    db.from("import_wagons").select("*"), db.from("import_hauls").select("*"), db.from("import_wagon_costs").select("*"),
    db.from("import_payments").select("*"), db.from("import_suppliers").select("*"), db.from("import_drive_uploads").select("source_key, drive_file_id"),
  ]);
  for (const r of [w, h, c, p, s, done]) if (r.error) throw new Error(r.error.message);
  const data = { wagons: w.data, hauls: h.data, costs: c.data, payments: p.data, suppliers: s.data };
  const summary = computeImportSummary(data, from, to);
  const wagonIds = new Set(summary.rows.map((r) => r.wagonId));
  const wagNo = (id: string) => summary.rows.find((r) => r.wagonId === id)?.wagonNumber ?? "wagon";
  const supName = (id: string) => (s.data as any[]).find((x) => x.id === id)?.name ?? "dostawca";
  const COST: Record<string, string> = { clo: "cło", obsluga: "obsługa", przeladunek: "przeładunek", inne: "inny koszt" };

  const docs: { path: string; name: string }[] = [];
  for (const x of p.data as any[]) {
    if (x.paid_at < from || x.paid_at > to) continue;
    [x.file_path, x.file_path_2].forEach((fp: string | null, i: number) => fp && docs.push({ path: fp, name: `Przelew ${x.paid_at} - ${supName(x.supplier_id)}${x.reference ? " - " + x.reference : ""} (${i + 1})` }));
  }
  for (const x of c.data as any[]) if (wagonIds.has(x.wagon_id) && x.file_path) docs.push({ path: x.file_path, name: `${wagNo(x.wagon_id)} - ${COST[x.kind] ?? x.kind} - faktura` });
  for (const x of h.data as any[]) if (wagonIds.has(x.wagon_id) && x.weight_report_path) docs.push({ path: x.weight_report_path, name: `${wagNo(x.wagon_id)} - raport wagowy ${x.haul_date ?? ""}`.trim() });

  const known = new Map((done.data as any[]).map((d) => [d.source_key, d.drive_file_id]));
  const root = await findOrCreateFolder(ROOT_NAME);
  const folderName = `${month} pellet`;
  const folder = await findOrCreateFolder(folderName, root);

  let uploaded = 0, skipped = 0;
  for (const d of docs) {
    const key = `file:${d.path}`;
    if (known.has(key)) { skipped++; continue; }
    const { data: blob, error } = await db.storage.from("import-docs").download(d.path);
    if (error || !blob) { console.error("download", d.path, error); continue; }
    const ext = d.path.includes(".") ? d.path.slice(d.path.lastIndexOf(".")) : "";
    const name = clean(d.name) + ext;
    const id = await uploadMultipart({ name, parents: [folder] }, blob, blob.type || "application/octet-stream");
    await db.from("import_drive_uploads").insert({ source_key: key, month, drive_file_id: id, file_name: name });
    uploaded++;
  }
  const sumKey = `summary:${month}`;
  const csv = new Blob([importSummaryCsv(summary)], { type: "text/csv" });
  const sumName = `Podsumowanie - ${folderName}.csv`;
  const existing = known.get(sumKey);
  let sumId: string;
  try { sumId = await uploadMultipart(existing ? { name: sumName } : { name: sumName, parents: [folder] }, csv, "text/csv", existing); }
  catch { sumId = await uploadMultipart({ name: sumName, parents: [folder] }, csv, "text/csv"); }
  await db.from("import_drive_uploads").upsert({ source_key: sumKey, month, drive_file_id: sumId, file_name: sumName, updated_at: new Date().toISOString() }, { onConflict: "source_key" });

  return { folderName, folderUrl: `https://drive.google.com/drive/folders/${folder}`, uploaded, skipped, wagons: summary.rows.length };
}

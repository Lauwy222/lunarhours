export const maxBytes = 10 * 1024 * 1024;
type Row = Record<string, unknown>;
const field = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const validId = (v: unknown): v is string =>
  typeof v === "string" && /^\d{1,32}$/.test(v);
const normalized = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
function fullName(row: Row, company: string) {
  const first = field(row.firstname),
    last = field(row.lastname);
  if (last) return [first, last].filter(Boolean).join(" ");
  const people: Row[] = Array.isArray(row.contact_people)
    ? row.contact_people
    : [];
  const matches = people.filter(
    (p) =>
      p &&
      field(p.lastname) &&
      (first
        ? normalized(field(p.firstname)) === normalized(first)
        : !company ||
          (field(row.email) &&
            normalized(field(row.email)) === normalized(field(p.email)))),
  );
  if (matches.length === 1)
    return [first || field(matches[0].firstname), field(matches[0].lastname)]
      .filter(Boolean)
      .join(" ");
  return first || company;
}
function contact(row: Row) {
  const company = field(row.company_name);
  return {
    contactId: validId(row.id) ? row.id : undefined,
    name: fullName(row, company),
    company,
    email: field(row.email),
    phone: field(row.phone),
    address: [
      field(row.address1),
      field(row.address2),
      [field(row.zipcode), field(row.city)].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join(", "),
    number: field(row.customer_id),
  };
}
export async function searchContacts(
  token: string,
  administration: string,
  query: string,
) {
  if (
    !/^\d+$/.test(administration) ||
    typeof query !== "string" ||
    query.trim().length < 2 ||
    query.length > 160
  )
    throw new Error("Input");
  const params = new URLSearchParams({
    query: query.trim(),
    per_page: "10",
    include_archived: "false",
  });
  const res = await fetch(
    "https://moneybird.com/api/v2/" +
      administration +
      "/contacts.json?" +
      params,
    {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!res.ok) throw new Error("Lookup");
  const rows: Row[] = await res.json();
  return rows
    .filter(
      (r) => String(r.administration_id) === administration && !r.archived,
    )
    .slice(0, 10)
    .map(contact);
}
function documentResource(administration: string, kind: string) {
  if (!validId(administration) || !["estimate", "invoice"].includes(kind))
    throw new Error("Input");
  return (
    "https://moneybird.com/api/v2/" +
    administration +
    "/" +
    (kind === "invoice" ? "sales_invoices" : "estimates")
  );
}
export async function listDocuments(
  token: string,
  administration: string,
  kind: string,
  contactId: string,
  page = "1",
) {
  const resource = documentResource(administration, kind);
  if (
    !validId(contactId) ||
    typeof page !== "string" ||
    !/^[1-9]\d{0,3}$/.test(page)
  )
    throw new Error("Input");
  const params = new URLSearchParams({
    filter: "contact_id:" + contactId,
    page,
    per_page: "20",
  });
  const res = await fetch(resource + ".json?" + params, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error("Lookup");
  const rows: Row[] = await res.json();
  return {
    more: rows.length === 20,
    documents: rows
      .filter(
        (row) =>
          validId(row.id) &&
          String(row.administration_id) === administration &&
          row.contact_id === contactId &&
          !row.archived_at,
      )
      .map((row) => ({
        documentId: row.id,
        number: field(row[kind + "_id"]),
        reference: field(row.reference).slice(0, 120),
        date: field(row[kind + "_date"]) || field(row.created_at).slice(0, 10),
        gross: field(row.total_price_incl_tax),
        currency: field(row.currency),
      })),
  };
}
type Selection = { contactId: string; documentId: string };
async function lookupDocument(
  token: string,
  administration: string,
  kind: string,
  number: string,
  selection?: Selection,
) {
  const base = documentResource(administration, kind) + "/";
  if (
    selection
      ? !validId(selection.contactId) || !validId(selection.documentId)
      : typeof number !== "string" || !/^[a-zA-Z0-9_-]{1,60}$/.test(number)
  )
    throw new Error("Input");
  const field = kind === "invoice" ? "invoice_id" : "estimate_id";
  const request = (path: string) =>
    fetch(base + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
    });
  const lookup = await request(
    selection
      ? selection.documentId + ".json"
      : "find_by_" + field + "/" + encodeURIComponent(number) + ".json",
  );
  if (!lookup.ok) throw new Error("Lookup");
  const record = await lookup.json();
  if (
    !/^[0-9]+$/.test(String(record.id)) ||
    (selection
      ? record.id !== selection.documentId ||
        record.contact_id !== selection.contactId ||
        record.archived_at
      : String(record[field]) !== number) ||
    String(record.administration_id) !== administration
  )
    throw new Error("Mismatch");
  return { record, base, request };
}
export async function summary(
  token: string,
  administration: string,
  kind: string,
  number: string,
  selection?: Selection,
) {
  const { record } = await lookupDocument(
    token,
    administration,
    kind,
    number,
    selection,
  );
  const amount = (value: unknown) => {
    const raw = String(value);
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) throw new Error("Amount");
    return Math.round(Number(raw) * 100);
  };
  if (record.currency !== "EUR") throw new Error("Currency");
  return {
    number: field(record[kind + "_id"]) || "Concept",
    party: contact(record.contact ?? {}).name,
    net: amount(record.total_price_excl_tax),
    gross: amount(record.total_price_incl_tax),
  };
}
export async function moneybird(
  token: string,
  administration: string,
  kind: string,
  number: string,
  selection?: Selection,
) {
  const { record, base, request } = await lookupDocument(
    token,
    administration,
    kind,
    number,
    selection,
  );
  let pdf = await request(record.id + "/download_pdf.json");
  if ([301, 302, 303, 307, 308].includes(pdf.status)) {
    const target = new URL(pdf.headers.get("location") ?? "", base);
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.port ||
      !(
        target.hostname === "moneybird.com" ||
        target.hostname.endsWith(".moneybird.com") ||
        target.hostname.endsWith(".moneybird.nl") ||
        target.hostname === "moneybirdstorage.com" ||
        target.hostname.endsWith(".amazonaws.com")
      )
    )
      throw new Error("Destination");
    // Never forward the bearer token to a signed download URL.
    pdf = await fetch(target, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  }
  if (
    !pdf.ok ||
    !pdf.body ||
    Number(pdf.headers.get("content-length")) > maxBytes
  )
    throw new Error("Download");
  const reader = pdf.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Size");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw new Error("PDF");
  return bytes;
}

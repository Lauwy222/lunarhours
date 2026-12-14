export const maxBytes = 10 * 1024 * 1024;
type Row = Record<string, unknown>;
const field = (v: unknown) => (typeof v === "string" ? v.trim() : "");
function contact(row: Row) {
  const company = field(row.company_name);
  return {
    name:
      [field(row.firstname), field(row.lastname)].filter(Boolean).join(" ") ||
      company,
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
async function lookupDocument(
  token: string,
  administration: string,
  kind: string,
  number: string,
) {
  if (
    !/^\d+$/.test(administration) ||
    !["invoice", "estimate"].includes(kind) ||
    !/^[a-zA-Z0-9_-]{1,60}$/.test(number)
  )
    throw new Error("Input");
  const resource = kind === "invoice" ? "sales_invoices" : "estimates";
  const field = kind === "invoice" ? "invoice_id" : "estimate_id";
  const base =
    "https://moneybird.com/api/v2/" + administration + "/" + resource + "/";
  const request = (path: string) =>
    fetch(base + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
    });
  const lookup = await request(
    "find_by_" + field + "/" + encodeURIComponent(number) + ".json",
  );
  if (!lookup.ok) throw new Error("Lookup");
  const record = await lookup.json();
  if (
    !/^[0-9]+$/.test(String(record.id)) ||
    String(record[field]) !== number ||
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
) {
  const { record } = await lookupDocument(token, administration, kind, number);
  const amount = (value: unknown) => {
    const raw = String(value);
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) throw new Error("Amount");
    return Math.round(Number(raw) * 100);
  };
  if (record.currency !== "EUR") throw new Error("Currency");
  return {
    number,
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
) {
  const { record, base, request } = await lookupDocument(
    token,
    administration,
    kind,
    number,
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

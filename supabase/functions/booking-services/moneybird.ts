export const maxBytes = 10 * 1024 * 1024;
export async function moneybird(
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

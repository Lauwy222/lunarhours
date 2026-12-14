import { test, expect, vi, afterEach } from "vitest";
import { message } from "../supabase/functions/booking-services/mail";
import {
  moneybird,
  searchContacts,
  summary,
} from "../supabase/functions/booking-services/moneybird";

afterEach(() => vi.unstubAllGlobals());
const sample = {
  days: 7 as const,
  email: "test@example.test",
  id: "a",
  token: "f".repeat(64),
  starts: "2027-07-14T08:30:00Z",
  title: "Hemel & lampen",
  work: "<script>test</script>",
};
test("Nederlandse week- en dagmail bevatten alleen klantinformatie en een fragmentlink", () => {
  const mail = message({
    ...sample,
    notes: "geheim",
    customer_brief: "geheim",
  } as typeof sample);
  expect(mail.subject).toContain("volgende week");
  expect(mail.text).toContain("10:30");
  expect(mail.text).toContain("/afspraak#" + sample.token);
  expect(mail.html).not.toContain("<script>");
  expect(mail.html).toContain('bgcolor="#101014"');
  expect(mail.html).toContain('bgcolor="#1b1b20"');
  expect(mail.html).toContain("LUNAR CUSTOMS");
  expect(mail.html).toContain("&lt;script&gt;");
  expect(mail.html.split("/afspraak#" + sample.token)).toHaveLength(3);
  expect(mail.html).not.toContain("ConfirmationURL");
  expect(mail.text).not.toContain("geheim");
  const next = message({ ...sample, days: 1, starts: "2027-01-14T08:30:00Z" });
  expect(next.text).toContain("09:30");
  expect(next.subject).toContain("morgen");
  expect(next.html).toContain("Hey, morgen is je afspraak!");
  expect(() =>
    message({ ...sample, email: "a@b.c,other@example.test" }),
  ).toThrow();
});
test.each(["invoice", "estimate"])(
  "Moneybird %s haalt nummer op en stuurt geen token naar de PDF-host",
  async (kind) => {
    const field = kind === "invoice" ? "invoice_id" : "estimate_id";
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          id: "555",
          administration_id: "123",
          [field]: "2026-001",
        }),
      )
      .mockResolvedValueOnce(
        Response.redirect("https://assets.moneybird.com/sample.pdf"),
      )
      .mockResolvedValueOnce(new Response("%PDF-fixture"));
    vi.stubGlobal("fetch", fetcher);
    const pdf = await moneybird("test-only", "123", kind, "2026-001");
    expect(new TextDecoder().decode(pdf)).toBe("%PDF-fixture");
    expect(fetcher.mock.calls[0][0]).toContain(
      "find_by_" + field + "/2026-001.json",
    );
    expect(fetcher.mock.calls[1][0]).toContain("/555/download_pdf.json");
    expect(fetcher.mock.calls[2][1].headers).toBeUndefined();
  },
);
test("Moneybird weigert andere administratie en onverwachte downloadhost", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ id: "555", administration_id: "456", invoice_id: "1" }),
    )
    .mockResolvedValueOnce(
      Response.json({ id: "555", administration_id: "123", invoice_id: "1" }),
    )
    .mockResolvedValueOnce(Response.redirect("https://invalid.test/a"));
  vi.stubGlobal("fetch", fetcher);
  await expect(moneybird("test-only", "123", "invoice", "1")).rejects.toThrow(
    "Mismatch",
  );
  await expect(moneybird("test-only", "123", "invoice", "1")).rejects.toThrow(
    "Destination",
  );
  expect(fetcher).toHaveBeenCalledTimes(3);
});

test("Moneybird geeft alleen de benodigde velden uit de eigen administratie", async () => {
  const api = vi.fn(async () =>
    Response.json([
      {
        administration_id: "123",
        firstname: "Test",
        lastname: "Klant",
        phone: "12345",
        company_name: "Garage",
        email: "test@example.test",
        address1: "Straat 1",
        zipcode: "1000 AA",
        city: "Plaats",
        iban: "unneeded",
      },
      { administration_id: "999", email: "other@example.test" },
      { administration_id: "123", archived: true },
    ]),
  );
  vi.stubGlobal("fetch", api);
  const data = await searchContacts("fixture", "123", "Garage & Co");
  expect(data).toEqual([
    {
      name: "Test Klant",
      company: "Garage",
      email: "test@example.test",
      phone: "12345",
      number: "",
      address: "Straat 1, 1000 AA Plaats",
    },
  ]);
});
test("Offertebedrag in centen met twee btw-bases, geen vreemde valuta", async () => {
  const doc = {
    id: "42",
    estimate_id: "10",
    administration_id: "123",
    total_price_excl_tax: "100.10",
    total_price_incl_tax: "121.12",
    contact: { company_name: "Garage" },
  };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ...doc, currency: "EUR" }))
      .mockResolvedValueOnce(Response.json({ ...doc, currency: "USD" })),
  );
  expect(await summary("fixture", "123", "estimate", "10")).toEqual({
    net: 10010,
    gross: 12112,
    party: "Garage",
    number: "10",
  });
  await expect(summary("fixture", "123", "estimate", "10")).rejects.toThrow(
    "Currency",
  );
});

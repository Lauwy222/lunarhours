import { test, expect, vi, afterEach } from "vitest";
import {
  message,
  teamMessage,
} from "../supabase/functions/booking-services/mail";
import {
  listDocuments,
  moneybird,
  searchContacts,
  summary,
} from "../supabase/functions/booking-services/moneybird";

afterEach(() => vi.unstubAllGlobals());
test("meerdaagse handmatige mail toont brengen en ophalen zonder relatieve datum",()=>{
 const m=message({...sample,days:0,ends:"2027-07-16T15:00:00Z"});
 expect(m.html).toContain("woensdag 14 juli");
 expect(m.text).toContain("vrijdag 16 juli");
 expect(m.text).toContain("17:00");
 expect(m.subject).not.toMatch(/morgen|volgende week/);
});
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
test("team mail links to the local shift without exposing notes or customer links", () => {
  const shift = {
    id: "fa9e935e-08c5-48bf-b19d-771b630950fb",
    starts: "2027-07-14T22:30:00Z",
    ends: "2027-07-15T04:30:00Z",
    title: "geheim",
  };
  const mail = teamMessage(shift, "team@example.test");
  expect(mail.text).toContain("day=2027-07-15&view=day&shift=" + shift.id);
  expect(mail.text).toContain("00:30 tot 06:30");
  expect(mail.html).toContain("Beschikbaarheid doorgeven");
  expect(mail.html).not.toContain("geheim");
  expect(mail.html).not.toContain("/afspraak#");
  expect(() => teamMessage(shift, "a@example.test,b@example.test")).toThrow();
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

test("Import vult de achternaam alleen aan vanuit één passende contactpersoon", async () => {
  const person = { firstname: "Sam", lastname: "van Dijk" };
  const row = {
    administration_id: "123",
    id: "998877665544332211",
    firstname: "Sam",
    contact_people: [person],
  };
  vi.stubGlobal("fetch", async () =>
    Response.json([
      row,
      { ...row, contact_people: [person, { ...person, lastname: "Bos" }] },
      { ...row, lastname: "Bakker" },
    ]),
  );
  const data = await searchContacts("fixture", "123", "Sam");
  expect(data.map((c) => c.name)).toEqual([
    "Sam van Dijk",
    "Sam",
    "Sam Bakker",
  ]);
  expect(data[0].contactId).toBe(row.id);
});

test.each(["invoice", "estimate"])(
  "Lijst en keuze van %s blijven bij de gekozen klant",
  async (kind) => {
    const contactId = "998877665544332211",
      documentId = "100000000000000125";
    const row = {
      administration_id: "123",
      contact_id: contactId,
      id: documentId,
      [kind + "_id"]: "2026-01",
      [kind + "_date"]: "2026-11-11",
      total_price_incl_tax: "121.00",
      total_price_excl_tax: "100.00",
      currency: "EUR",
      url: "secret",
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([
          row,
          { ...row, contact_id: "85" },
          { ...row, administration_id: "234" },
          { ...row, archived_at: "2026-12-01" },
        ]),
      )
      .mockResolvedValueOnce(Response.json(row))
      .mockResolvedValueOnce(Response.json({ ...row, contact_id: "85" }))
      .mockResolvedValueOnce(Response.json({ ...row, id: "88" }));
    vi.stubGlobal("fetch", fetcher);
    const result = await listDocuments("token", "123", kind, contactId, "2");
    const url = new URL(fetcher.mock.calls[0][0]);
    expect(url.searchParams.get("filter")).toBe("contact_id:" + contactId);
    expect(url.searchParams.get("page")).toBe("2");
    expect(result.documents).toEqual([
      {
        number: "2026-01",
        documentId,
        date: "2026-11-11",
        gross: "121.00",
        currency: "EUR",
        reference: "",
      },
    ]);
    const pick = { contactId, documentId };
    expect(await summary("token", "123", kind, "", pick)).toMatchObject({
      gross: 12100,
      net: 10000,
    });
    expect(fetcher.mock.calls[1][0]).toContain("/" + documentId + ".json");
    await expect(moneybird("token", "123", kind, "", pick)).rejects.toThrow(
      "Mismatch",
    );
    await expect(summary("token", "123", kind, "", pick)).rejects.toThrow(
      "Mismatch",
    );
    await expect(
      listDocuments("token", "123", kind, "1,other"),
    ).rejects.toThrow("Input");
    expect(fetcher).toHaveBeenCalledTimes(4);
  },
);
test("Moneybird PDF-opslag ontvangt geen token en alleen de exacte host is toegestaan", async () => {
  const get = () =>
    Response.json({ administration_id: "123", invoice_id: "1", id: "99" });
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(get())
    .mockResolvedValueOnce(
      Response.redirect("https://moneybirdstorage.com/signed"),
    )
    .mockResolvedValueOnce(new Response("%PDF-fixture"))
    .mockResolvedValueOnce(get())
    .mockResolvedValueOnce(
      Response.redirect("https://moneybirdstorage.com.example.test/signed"),
    );
  vi.stubGlobal("fetch", fetcher);
  await moneybird("test", "123", "invoice", "1");
  expect(fetcher.mock.calls[2][1].headers).toBeUndefined();
  await expect(moneybird("test", "123", "invoice", "1")).rejects.toThrow(
    "Destination",
  );
});

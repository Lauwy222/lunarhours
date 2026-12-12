import { afterEach, expect, it, vi } from "vitest";
import { lookupPlate, plateKey } from "../src/lib/vehicle";

afterEach(() => vi.unstubAllGlobals());
const lookup = () => lookupPlate(" xx-11 xX ", new AbortController().signal);
it("sends only the registration to RDW and keeps RDW codes separate from trim and build year", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      Response.json([
        {
          kenteken: "XX11XX",
          merk: "MAZDA",
          handelsbenaming: "3",
          datum_eerste_toelating: "20200229",
          eerste_kleur: "GRIJS",
          variant: "ABC",
          uitvoering: "M1",
          inrichting: "sedan",
        },
      ]),
    );
  vi.stubGlobal("fetch", fetcher);
  expect(await lookup()).toEqual({
    make: "MAZDA",
    model: "3",
    first_registration: "2020-02-29",
    color: "GRIJS",
    rdw_variant: "ABC",
    rdw_version: "M1",
    body_type: "sedan",
  });
  const [url, opts] = fetcher.mock.calls[0];
  expect(url.origin).toBe("https://opendata.rdw.nl");
  expect([...url.searchParams.keys()]).toEqual(["kenteken", "$select"]);
  expect(url.searchParams.get("kenteken")).toBe("XX11XX");
  expect(opts).toMatchObject({
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
});
it("skips malformed plates without a network request", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  expect(plateKey(" ab-01 cD ")).toBe("AB01CD");
  await expect(
    lookupPlate("A?1234", new AbortController().signal),
  ).rejects.toThrow("kenteken");
  expect(fetcher).not.toHaveBeenCalled();
});
it("handles an unknown or mismatched plate, missing values and RDW outages", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json([{ kenteken: "OTHER1" }]))
      .mockResolvedValueOnce(
        Response.json([
          {
            kenteken: "XX11XX",
            eerste_kleur: "N.V.T.",
            datum_eerste_toelating: 20230229,
          },
        ]),
      )
      .mockResolvedValueOnce(new Response("", { status: 429 })),
  );
  await expect(lookup()).rejects.toThrow("Geen voertuig");
  await expect(lookup()).rejects.toThrow("Geen voertuig");
  expect(await lookup()).toMatchObject({
    color: "",
    first_registration: "",
    rdw_version: "",
  });
  await expect(lookup()).rejects.toThrow("handmatig");
});

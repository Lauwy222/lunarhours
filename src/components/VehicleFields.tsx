import { useEffect, useRef, useState } from "react";
import type { Vehicle } from "../data/workshop";
import { lookupPlate, plateKey, roofs, vehicleOptions } from "../lib/vehicle";
import { Notice } from "./ui";

type Details = Awaited<ReturnType<typeof lookupPlate>>;
export function VehicleFields({
  record,
  loading,
  setLoading,
}: {
  record?: Vehicle;
  loading: boolean;
  setLoading: (next: boolean) => void;
}) {
  const [plate, setPlate] = useState(record?.plate ?? "");
  const [details, setDetails] = useState<Details>({
    make: record?.make ?? "",
    model: record?.model ?? "",
    color: record?.color ?? "",
    first_registration: record?.first_registration ?? "",
    body_type: record?.body_type ?? "",
    rdw_variant: record?.rdw_variant ?? "",
    rdw_version: record?.rdw_version ?? "",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  const imported = useRef<Partial<Details>>({});
  useEffect(() => () => request.current?.abort(), []);
  function changePlate(next: string) {
    if (plateKey(plate) !== plateKey(next)) {
      request.current?.abort();
      setLoading(false);
      setError("");
      setMessage("");
      const clean = { ...details };
      for (const key of Object.keys(imported.current) as (keyof Details)[]) {
        if (clean[key] === imported.current[key]) clean[key] = "";
      }
      imported.current = {};
      setDetails(clean);
    }
    setPlate(next.toUpperCase());
  }
  async function lookup() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort();
        setError(
          "RDW reageert niet. Probeer het opnieuw of vul de auto handmatig in.",
        );
      }
    }, 12000);
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await lookupPlate(plate, controller.signal);
      if (controller.signal.aborted) return;
      const keys = (Object.keys(result) as (keyof Details)[]).filter(
        (key) => result[key],
      );
      if (!keys.length)
        throw new Error(
          "RDW heeft geen bruikbare gegevens. Vul de auto handmatig in.",
        );
      const conflicts = keys.some(
        (key) => details[key] && details[key] !== result[key],
      );
      const overwrite =
        conflicts &&
        window.confirm(
          "Enkele velden wijken af. Wil je deze vervangen door de RDW-gegevens? Kies Annuleren om alleen lege velden aan te vullen.",
        );
      const next = { ...details };
      for (const key of keys) {
        if (!details[key] || (overwrite && details[key] !== result[key])) {
          next[key] = result[key];
          imported.current[key] = result[key];
        }
      }
      setDetails(next);
      setMessage(
        "RDW-gegevens opgehaald. Controleer de auto en vul de uitvoering en opties aan.",
      );
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) setLoading(false);
    }
  }
  const field = (
    key: keyof Details,
    label: string,
    maxLength: number,
    required = false,
  ) => (
    <label>
      {label}
      <input
        name={key}
        value={details[key]}
        maxLength={maxLength}
        required={required}
        type={key === "first_registration" ? "date" : "text"}
        onChange={(e) => setDetails({ ...details, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <div className="rdw-search">
        <label>
          Kenteken
          <input
            name="plate"
            value={plate}
            autoComplete="off"
            maxLength={24}
            placeholder="XX-123-X"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!loading) void lookup();
              }
            }}
            onChange={(e) => changePlate(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!plate.trim() || loading}
          onClick={lookup}
        >
          {loading ? "Ophalen…" : "RDW ophalen"}
        </button>
      </div>
      <p className="fine">
        Alleen het kenteken gaat naar RDW. Je kunt de auto ook handmatig
        invullen.
      </p>
      <Notice error>{error}</Notice>
      <Notice>{message}</Notice>
      <fieldset disabled={loading}>
        <div className="crm-fields">
          {field("make", "Merk", 60, true)}
          {field("model", "Model", 80, true)}
          <label>
            Uitvoering
            <input
              name="variant"
              maxLength={120}
              placeholder="Bijv. GT-Line of M Sport"
              defaultValue={record?.variant}
            />
          </label>
          {field("body_type", "Carrosserie", 80)}
          {field("first_registration", "Eerste toelating", 10)}
          <label>
            Bouwjaar
            <input
              type="number"
              name="year"
              min={1885}
              max={2100}
              defaultValue={record?.year ?? ""}
            />
          </label>
          {field("color", "Exterieurkleur", 60)}
          <label>
            Interieurkleur
            <input
              name="interior_color"
              maxLength={80}
              defaultValue={record?.interior_color}
              placeholder="Bijv. zwart met cognac"
            />
          </label>
          <label className="wide">
            Type dak
            <select name="roof" defaultValue={record?.roof ?? ""}>
              {Object.entries(roofs).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="vehicle-options">
          <legend>Extra opties</legend>
          {Object.entries(vehicleOptions).map(([id, label]) => (
            <label key={id}>
              <input
                type="checkbox"
                name="vehicle_options"
                value={id}
                defaultChecked={record?.vehicle_options?.includes(
                  id as keyof typeof vehicleOptions,
                )}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <details
          className="vehicle-codes"
          open={!!(message && (details.rdw_variant || details.rdw_version))}
        >
          <summary>RDW-codes en chassisnummer</summary>
          <div className="crm-fields">
            {field("rdw_variant", "RDW-variant", 120)}
            {field("rdw_version", "RDW-uitvoeringscode", 120)}
            <label className="wide">
              Chassisnummer (VIN) · alleen beheerders
              <input name="vin" maxLength={32} defaultValue={record?.vin} />
            </label>
          </div>
        </details>
        <label>
          Bijzonderheden auto · zichtbaar voor genodigden
          <textarea
            name="vehicle_notes"
            rows={2}
            maxLength={2000}
            defaultValue={record?.notes}
          />
        </label>
      </fieldset>
    </>
  );
}

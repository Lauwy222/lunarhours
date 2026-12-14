import { useState } from "react";
import type { Shift } from "../lib/agenda";
import { carName, customers, matches } from "../data/workshop";
import { CustomerEditor } from "./CustomerEditor";
import { Notice, useLoad } from "./ui";

export function CustomerPicker({
  forOrder,
  shift,
  initialCustomer,
  initialVehicle,
}: {
  forOrder?: boolean;
  shift?: Shift;
  initialCustomer?: string | null;
  initialVehicle?: string | null;
}) {
  const { data, loading, error, reload } = useLoad(customers, []);
  const legacy = shift?.customer && !shift.customer_id ? shift.customer : "";
  const [id, setId] = useState(shift?.customer_id ?? initialCustomer ?? "");
  const [vid, setVid] = useState(shift?.vehicle_id ?? initialVehicle ?? "");
  const [editor, setEditor] = useState<"customer" | "vehicle" | null>(null);
  const [search, setSearch] = useState("");
  const selected = data?.find((c) => c.id === id && !c.archived);
  const vehicles = selected?.vehicles.filter((v) => !v.archived) ?? [];
  const chosenVehicle = vid || (vehicles.length === 1 ? vehicles[0].id : "");
  function choose(value: string) {
    setId(value);
    setVid("");
    setSearch("");
  }
  return (
    <div className="customer-picker">
      <Notice error>{error}</Notice>
      {error && (
        <button type="button" onClick={reload}>
          Opnieuw laden
        </button>
      )}
      <div className="agenda-line">
        <strong>Klant en auto</strong>
        <button type="button" onClick={() => setEditor("customer")}>
          + Nieuwe klant
        </button>
      </div>
      {legacy && (
        <p>
          Bestaande naam · {legacy}. Kies een dossier om de afspraak te
          koppelen.
        </p>
      )}
      <label>
        Zoeken
        <input
          type="search"
          placeholder="Naam, telefoon of kenteken"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <label>
        Klant
        <select
          required={!legacy}
          name="customer_id"
          value={id}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">
            {loading
              ? "Laden…"
              : legacy
                ? "Huidige naam behouden"
                : "Kies een klant"}
          </option>
          {data
            ?.filter((c) => !c.archived && (c.id === id || matches(c, search)))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {[c.name, c.company, c.phone || c.email]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
        </select>
      </label>
      <input type="hidden" name="customer" value={selected?.name ?? legacy} />
      {selected && (
        <>
          {!forOrder && !selected.email?.trim() && (
            <Notice error>
              Vul een e-mailadres in het klantdossier in om herinneringen te
              kunnen versturen.
            </Notice>
          )}
          <div className="agenda-line">
            <span>
              {[selected.phone, selected.email].filter(Boolean).join(" · ")}
            </span>
            <button type="button" onClick={() => setEditor("vehicle")}>
              + Auto toevoegen
            </button>
          </div>
          <label>
            Auto
            <select
              name="vehicle_id"
              required
              value={chosenVehicle}
              onChange={(e) => setVid(e.target.value)}
            >
              <option value="">
                {vehicles.length ? "Kies een auto" : "Voeg een auto toe"}
              </option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {carName(v)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {!forOrder && (
        <label>
          Afspraken voor het team · niet in de klantmail
          <textarea
            name="customer_brief"
            rows={3}
            maxLength={2000}
            defaultValue={shift?.customer_brief}
            placeholder="Wensen, uitvoering, brengen en ophalen. Zichtbaar voor genodigden."
          />
        </label>
      )}
      {editor === "customer" && (
        <CustomerEditor
          kind="customer"
          initialName={legacy || search}
          close={() => setEditor(null)}
          saved={(next) => {
            choose(next);
            setEditor(null);
            reload();
          }}
        />
      )}
      {editor === "vehicle" && (
        <CustomerEditor
          kind="vehicle"
          customerId={id}
          close={() => setEditor(null)}
          saved={(next) => {
            setVid(next);
            setEditor(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

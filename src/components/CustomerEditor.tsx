import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { VehicleFields } from "./VehicleFields";
import { ContactLookup } from "./Moneybird";
import { Notice } from "./ui";
import {
  duplicateContact,
  saveRecord,
  customers,
  type Customer,
  type Vehicle,
} from "../data/workshop";

type Props = {
  close: () => void;
  saved: (id: string) => void;
  initialName?: string;
} & (
  | { kind: "customer"; record?: Customer }
  | { kind: "vehicle"; customerId: string; record?: Vehicle }
);
export function CustomerEditor(props: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const car = props.kind === "vehicle";
  const first = !car && !props.record;
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy || loading) return;
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "").trim();
    const fields = Object.fromEntries(
      ["name", "company", "phone", "email", "address", "notes"].map((key) => [
        key,
        get(key),
      ]),
    );
    const vehicle = {
      ...Object.fromEntries(
        [
          "make",
          "model",
          "plate",
          "year",
          "variant",
          "color",
          "vin",
          "roof",
          "interior_color",
          "body_type",
          "rdw_variant",
          "rdw_version",
          "first_registration",
        ].map((key) => [key, get(key)]),
      ),
      notes: get("vehicle_notes"),
      vehicle_options: form.getAll("vehicle_options").map(String),
    };
    setBusy(true);
    setError("");
    try {
      if (
        (!car && !fields.name) ||
        ((first || car) && (!get("make") || !get("model")))
      )
        throw new Error("Vul de verplichte velden in.");
      if (!car) {
        const duplicate = (await customers()).find(
          (c) => c.id !== props.record?.id && duplicateContact(c, fields),
        );
        if (
          duplicate &&
          !window.confirm(
            "Mogelijk bestaat deze klant al als " +
              duplicate.name +
              ". Toch opslaan?",
          )
        )
          return;
      }
      const id = await saveRecord(car ? "save_vehicle" : "save_customer", {
        ...(car
          ? vehicle
          : { ...fields, vehicle: first ? vehicle : undefined }),
        revision: props.record?.revision,
        customer_id: car ? props.customerId : props.record?.id,
        vehicle_id: car ? props.record?.id : undefined,
      });
      props.saved(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return createPortal(
    <dialog
      className="crm-dialog"
      aria-labelledby="record-title"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) props.close();
      }}
    >
      <form onSubmit={save}>
        <h2 id="record-title">
          {car
            ? props.record
              ? "Auto bewerken"
              : "Auto toevoegen"
            : props.record
              ? "Klant bewerken"
              : "Nieuwe klant"}
        </h2>
        <fieldset disabled={busy}>
          {!car && (
            <>
              <ContactLookup
                initial={props.record?.name ?? props.initialName}
              />
              <div className="crm-fields">
                <label>
                  Klantnaam
                  <input
                    required
                    name="name"
                    maxLength={120}
                    defaultValue={props.record?.name ?? props.initialName}
                  />
                </label>
                <label>
                  Bedrijf
                  <input
                    name="company"
                    maxLength={120}
                    defaultValue={props.record?.company}
                  />
                </label>
                <label>
                  Telefoon
                  <input
                    type="tel"
                    name="phone"
                    maxLength={40}
                    defaultValue={props.record?.phone}
                  />
                </label>
                <label>
                  E-mailadres
                  <input
                    type="email"
                    name="email"
                    maxLength={254}
                    defaultValue={props.record?.email}
                  />
                </label>
                <label className="wide">
                  Adres · alleen beheerders
                  <input
                    name="address"
                    maxLength={240}
                    defaultValue={props.record?.address}
                  />
                </label>
              </div>

              <label>
                Klantnotities · alleen beheerders
                <textarea
                  name="notes"
                  rows={2}
                  maxLength={3000}
                  defaultValue={props.record?.notes}
                />
              </label>
            </>
          )}
          {first && (
            <div className="vehicle-intro">
              <h3>Eerste auto</h3>
              <p className="fine">
                Vul minimaal merk en model in. Extra auto's voeg je toe in het
                klantdossier.
              </p>
            </div>
          )}
          {(car || first) && (
            <VehicleFields
              record={car ? props.record : undefined}
              loading={loading}
              setLoading={setLoading}
            />
          )}
          <Notice error>{error}</Notice>
          <div className="crm-actions">
            <button className="primary" disabled={loading}>
              {busy ? "Opslaan…" : first ? "Klant en auto opslaan" : "Opslaan"}
            </button>
            <button type="button" onClick={props.close}>
              Annuleren
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>,
    document.body,
  );
}

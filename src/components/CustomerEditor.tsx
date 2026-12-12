import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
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
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const fields = Object.fromEntries(
      Array.from(new FormData(e.currentTarget), ([key, value]) => [
        key,
        String(value).trim(),
      ]),
    );
    setBusy(true);
    setError("");
    try {
      if (car ? !fields.make || !fields.model : !fields.name)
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
        ...fields,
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
          {car ? (
            <div className="crm-fields">
              <label>
                Merk
                <input
                  name="make"
                  maxLength={60}
                  required
                  defaultValue={props.record?.make}
                />
              </label>
              <label>
                Model
                <input
                  name="model"
                  maxLength={80}
                  required
                  defaultValue={props.record?.model}
                />
              </label>
              <label>
                Kenteken
                <input
                  name="plate"
                  maxLength={24}
                  defaultValue={props.record?.plate}
                />
              </label>
              <label>
                Bouwjaar
                <input
                  type="number"
                  name="year"
                  min={1885}
                  max={2100}
                  defaultValue={props.record?.year ?? ""}
                />
              </label>
              <label>
                Uitvoering
                <input
                  name="variant"
                  maxLength={120}
                  defaultValue={props.record?.variant}
                />
              </label>
              <label>
                Kleur
                <input
                  name="color"
                  maxLength={60}
                  defaultValue={props.record?.color}
                />
              </label>
              <label className="wide">
                Chassisnummer (VIN) · alleen beheerders
                <input
                  name="vin"
                  maxLength={32}
                  defaultValue={props.record?.vin}
                />
              </label>
            </div>
          ) : (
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
          )}
          <label>
            {car
              ? "Bijzonderheden auto · zichtbaar voor genodigden"
              : "Klantnotities · alleen beheerders"}
            <textarea
              name="notes"
              rows={3}
              maxLength={car ? 2000 : 3000}
              defaultValue={props.record?.notes}
            />
          </label>
          <Notice error>{error}</Notice>
          <div className="crm-actions">
            <button className="primary">{busy ? "Opslaan…" : "Opslaan"}</button>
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

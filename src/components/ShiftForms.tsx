import { useState, type FormEvent } from "react";
import { Notice } from "./ui";
import { categories, type Profile, type Category } from "../data/models";
import { agendaAction } from "../data/agenda";
import { CustomerPicker } from "./CustomerPicker";
import { local, localOptions } from "../lib/time";
import {
  toUtc,
  localInput,
  slot,
  type Shift,
  type Guest,
  labels,
  span,
} from "../lib/agenda";

function TimeField({
  label,
  name,
  initial,
  shift,
}: {
  label: string;
  name: string;
  initial: string;
  shift?: Shift;
}) {
  const [value, setValue] = useState(
    initial.includes("Z") || initial.length > 16
      ? localInput(initial)
      : initial,
  );
  const [date, time] = value.split("T");
  const options = localOptions(date, time);
  const single =
    shift &&
    local(shift.starts).offset === local(shift.ends).offset &&
    localInput(shift.starts).slice(0, 10) ===
      localInput(shift.ends).slice(0, 10);
  return (
    <label>
      {label}
      <input
        type={single ? "time" : "datetime-local"}
        required
        value={single ? time : value}
        min={single ? localInput(shift.starts).slice(11) : undefined}
        max={single ? localInput(shift.ends).slice(11) : undefined}
        onChange={(e) =>
          setValue(
            single
              ? localInput(shift.starts).slice(0, 11) + e.target.value
              : e.target.value,
          )
        }
      />
      <input type="hidden" name={name} value={value} />
      {options.length > 1 && (
        <select
          key={value}
          required
          name={name + "Offset"}
          aria-label={label + " UTC-offset"}
          defaultValue={
            initial.length > 16 && localInput(initial) === value
              ? local(initial).toFormat("ZZ")
              : ""
          }
        >
          <option value="">Kies tijdzone</option>
          {options.map((o) => (
            <option key={o.offset} value={o.offset}>
              UTC{o.offset}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}
const field = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const readTime = (form: FormData, key: string) =>
  toUtc(field(form, key), field(form, key + "Offset"));
export function EditShift({
  shift,
  initialCustomer,
  initialVehicle,
  initialOrder,
  day,
  people,
  close,
  saved,
}: {
  shift?: Shift;
  initialCustomer?: string | null;
  initialVehicle?: string | null;
  initialOrder?: string | null;
  day: string;
  people: Profile[];
  close: () => void;
  saved: (date: string, id: string) => void;
}) {
  const [extra, setExtra] = useState<
    { key: string; date: string; guests: string[] }[]
  >([]);
  const child = !!shift?.visit_parent;
  const [id] = useState(() => shift?.id ?? crypto.randomUUID());
  const [guests, setGuests] = useState(
    () => shift?.guests.map((g) => g.user_id) ?? people.map((p) => p.id),
  );
  const [owner, setOwner] = useState(shift?.owner_id ?? "");
  const [category, setCategory] = useState<Category>(
    shift?.category ??
      (initialOrder && !initialCustomer ? "internal" : "customer"),
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    setError("");
    try {
      const times = shift?.customer_id
        ? { starts: shift.starts, ends: shift.ends }
        : slot(readTime(f, "starts"), readTime(f, "ends"));
      if (!guests.length) throw new Error("Nodig minimaal één teamlid uit.");
      if (
        !field(f, "title") ||
        (category === "customer" &&
          !field(f, "customer_id") &&
          !field(f, "customer"))
      )
        throw new Error("Vul de klant en werkzaamheden in.");
      if (
        shift &&
        (Date.parse(shift.starts) !== Date.parse(times.starts) ||
          Date.parse(shift.ends) !== Date.parse(times.ends)) &&
        !window.confirm(
          "De tijden veranderen. Alle genodigden moeten opnieuw reageren. Doorgaan?",
        )
      )
        return;
      let previous = local(shift?.visit_end ?? times.ends);
      const extra_days =
        category === "customer" && !child
          ? extra.map((item, i) => {
              const start = readTime(f, item.key + "start"),
                end = readTime(f, item.key + "end");
              const title = field(f, item.key + "title");
              if (!title || !item.guests.length)
                throw new Error(
                  "Vul per werkdag een taak in en kies minimaal één collega.",
                );
              if (local(start).startOf("day") <= previous.startOf("day"))
                throw new Error(
                  "Plan werkdag " +
                    ((shift?.day_count ?? 1) + i + 1) +
                    " na " +
                    previous.toFormat("dd-MM-yyyy") +
                    ".",
                );
              previous = local(end);
              return { ...slot(start, end), title, guests: item.guests };
            })
          : [];
      setBusy(true);
      await agendaAction(shift ? "edit" : "create", {
        id,
        revision: shift?.revision,
        extra_days,
        day_task: field(f, "day_task"),
        category,
        title: field(f, "title"),
        customer: field(f, "customer"),
        customer_id: field(f, "customer_id") || null,
        vehicle_id: field(f, "vehicle_id") || null,
        work_order_id: shift ? undefined : initialOrder,
        customer_brief: field(f, "customer_brief"),
        customer_work: field(f, "customer_work"),
        reminders: f.has("reminders"),
        notes: field(f, "notes"),
        location: field(f, "location"),
        guests,
        owner_id: guests.includes(owner) ? owner : null,
        ...times,
      });
      saved(local(times.starts).toISODate()!, id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel form-panel shift-editor" onSubmit={save}>
      <h2>{shift ? "Afspraak wijzigen" : "Nieuwe afspraak"}</h2>
      {!shift && !initialOrder && category !== "private" && (
        <p className="fine">
          Je maakt meteen een werkorder aan. Genodigden krijgen toegang tot deze
          werkorder en de bijbehorende foto's.
        </p>
      )}
      {(initialOrder || shift?.work_order_id) && (
        <p className="fine">
          Gekoppeld aan een werkorder. Houd de categorie, klant en auto gelijk.
          Genodigden krijgen toegang tot de werkorder en de bijbehorende foto's.
        </p>
      )}
      <fieldset disabled={busy}>
        <div className="form-row">
          <label>
            Categorie
            <select
              disabled={!!shift?.customer_id}
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
            >
              {Object.entries(categories).map(([v, s]) => (
                <option key={v} value={v}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
        {child ? (
          <>
            <input
              type="hidden"
              name="customer_id"
              value={shift?.customer_id ?? ""}
            />
            <input
              type="hidden"
              name="vehicle_id"
              value={shift?.vehicle_id ?? ""}
            />
            <p>
              {shift?.customer} · {shift?.vehicle}
            </p>
          </>
        ) : (
          category === "customer" && (
            <CustomerPicker
              shift={shift}
              initialCustomer={initialCustomer}
              initialVehicle={initialVehicle}
            />
          )
        )}
        <label>
          {child
            ? "Taak voor het team"
            : category === "customer"
              ? "Werkzaamheden · zichtbaar voor de klant"
              : "Werkzaamheden"}
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={shift?.title}
            placeholder="Bijv. Golf 8 · sterrenhemel monteren"
          />
        </label>
        {category === "customer" && !child && (
          <>
            <label>
              Toelichting voor de klant
              <textarea
                name="customer_work"
                defaultValue={shift?.customer_work}
                rows={3}
                maxLength={1600}
                placeholder="Bijv. 660 sterren, 12 vallende sterren en een zwarte hemel"
              />
            </label>
            <label className="opcheck">
              <input
                name="reminders"
                type="checkbox"
                defaultChecked={shift?.reminders ?? true}
              />
              Klant 7 dagen en 1 dag vooraf om 10.00 uur mailen
            </label>
            <small>
              De klant ontvangt de werkzaamheden en de toelichting hierboven.
              Wijzigingen komen als verzoek binnen in de agenda.
            </small>
          </>
        )}
        {shift?.customer_id ? (
          <p className="crm-note">
            Datum en tijd staan vast ·{" "}
            {local(shift.starts).toFormat("dd-MM-yyyy HH:mm")} –{" "}
            {local(shift.ends).toFormat("dd-MM-yyyy HH:mm")}
          </p>
        ) : (
          <div className="form-row">
            <TimeField
              label="Begin"
              name="starts"
              initial={shift?.starts ?? day + "T09:00"}
            />
            <TimeField
              label="Einde"
              name="ends"
              initial={shift?.ends ?? day + "T17:00"}
            />
          </div>
        )}
        {category === "customer" && !child && (
          <label>
            Taak voor het team op dag 1
            <input
              name="day_task"
              maxLength={120}
              defaultValue={shift?.day_task}
              placeholder="Bijv. interieur demonteren"
            />
          </label>
        )}
        <label>
          Locatie
          <input
            name="location"
            maxLength={160}
            defaultValue={shift?.location ?? "Werkplaats"}
          />
        </label>
        <label>
          Toelichting voor het team
          <textarea
            name="notes"
            maxLength={2000}
            defaultValue={shift?.notes}
            rows={2}
          />
        </label>
        <p className="muted">
          Na het opslaan kun je bij de afspraak materialen reserveren en
          verbruik boeken.
        </p>
        <div className="agenda-line">
          <strong>
            {extra.length ? "Team voor dag 1" : "Team uitnodigen"}
          </strong>
          <button
            type="button"
            className="text-button"
            onClick={() =>
              setGuests(
                guests.length === people.length ? [] : people.map((p) => p.id),
              )
            }
          >
            {guests.length === people.length
              ? "Selectie wissen"
              : "Iedereen kiezen"}
          </button>
        </div>
        <div className="shift-people">
          {people.map((p) => (
            <label className="check" key={p.id}>
              <input
                type="checkbox"
                checked={guests.includes(p.id)}
                onChange={(e) =>
                  setGuests(
                    e.target.checked
                      ? [...guests, p.id]
                      : guests.filter((g) => g !== p.id),
                  )
                }
              />
              {p.display_name}
            </label>
          ))}
        </div>
        <label>
          Verantwoordelijke
          <select
            value={guests.includes(owner) ? owner : ""}
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">Nog niet toegewezen</option>
            {people
              .filter((p) => guests.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
          </select>
        </label>
        {category === "customer" && !child && (
          <section className="day-plan">
            <h3>Meerdere werkdagen</h3>
            <small>
              Elke werkdag krijgt een eigen team en aanmeldingen. De klant ziet
              één afspraak van brengen op de eerste dag tot ophalen op de
              laatste dag. Dagtaken blijven intern.
            </small>
            {(shift?.day_count ?? 1) > 1 && (
              <p>
                Al ingepland tot{" "}
                {local(shift!.visit_end!).toFormat("dd-MM-yyyy HH:mm")}. Open
                een bestaande dag in de agenda om het team of de taak te
                wijzigen.
              </p>
            )}
            {extra.map((item, i) => (
              <div className="day-block" key={item.key}>
                <div className="agenda-line">
                  <strong>Werkdag {(shift?.day_count ?? 1) + i + 1}</strong>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setExtra(extra.filter((x) => x.key !== item.key))
                    }
                  >
                    Dag verwijderen
                  </button>
                </div>
                <label>
                  Taak voor het team
                  <input
                    name={item.key + "title"}
                    maxLength={120}
                    required
                    placeholder={
                      i === 0
                        ? "Bijv. sterren plaatsen"
                        : "Bijv. installatie en oplevering"
                    }
                  />
                </label>
                <div className="form-row">
                  <TimeField
                    name={item.key + "start"}
                    initial={item.date + "T09:00"}
                    label="Begin werkdag"
                  />
                  <TimeField
                    name={item.key + "end"}
                    initial={item.date + "T17:00"}
                    label="Einde werkdag"
                  />
                </div>
                <div className="shift-people">
                  {people.map((p) => (
                    <label key={p.id} className="check">
                      <input
                        type="checkbox"
                        checked={item.guests.includes(p.id)}
                        onChange={(ev) =>
                          setExtra(
                            extra.map((x) =>
                              x !== item
                                ? x
                                : {
                                    ...x,
                                    guests: ev.target.checked
                                      ? [...x.guests, p.id]
                                      : x.guests.filter((g) => g !== p.id),
                                  },
                            ),
                          )
                        }
                      />
                      {p.display_name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={(ev) => {
                const last = extra.at(-1);
                const date =
                  String(
                    new FormData(ev.currentTarget.form!).get(
                      last ? last.key + "end" : "ends",
                    ) ?? "",
                  ).slice(0, 10) ||
                  local(shift?.visit_end ?? shift?.ends ?? day).toISODate()!;
                setExtra([
                  ...extra,
                  {
                    key: crypto.randomUUID(),
                    date: local(date).plus({ days: 1 }).toISODate() ?? day,
                    guests: [...guests],
                  },
                ]);
              }}
            >
              + Werkdag toevoegen
            </button>
          </section>
        )}
        <Notice error>{error}</Notice>
        <div className="shift-buttons">
          <button className="primary">
            {busy
              ? "Opslaan…"
              : shift
                ? "Wijzigingen opslaan"
                : "Afspraak inplannen"}
          </button>
          <button type="button" onClick={close}>
            Annuleren
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function Respond({
  shift,
  guest,
  saved,
}: {
  shift: Shift;
  guest: Guest;
  saved: () => void;
}) {
  const [status, setStatus] = useState(
    guest.status === "pending" ? "yes" : guest.status,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    try {
      const times =
        status === "no"
          ? null
          : slot(readTime(f, "from"), readTime(f, "to"), shift);
      setBusy(true);
      setError("");
      await agendaAction("respond", {
        id: shift.id,
        revision: shift.revision,
        status,
        available_from: times?.starts ?? null,
        available_to: times?.ends ?? null,
      });
      saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="shift-response">
      <fieldset disabled={busy}>
        <legend>Mijn beschikbaarheid</legend>
        <div className="shift-buttons">
          {(["yes", "maybe", "no"] as const).map((s) => (
            <button
              type="button"
              key={s}
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
            >
              {labels[s]}
            </button>
          ))}
        </div>
        {status !== "no" && (
          <>
            <div className="form-row">
              <TimeField
                label="Van"
                name="from"
                initial={guest.available_from ?? shift.starts}
                shift={shift}
              />
              <TimeField
                label="Tot"
                name="to"
                initial={guest.available_to ?? shift.ends}
                shift={shift}
              />
            </div>
            <p className="muted">
              Kun je een deel van de shift? Kies je eigen tijden binnen{" "}
              {span(shift.starts, shift.ends)}.
            </p>
          </>
        )}
        <Notice error>{error}</Notice>
        <button className="primary">
          {busy
            ? "Opslaan…"
            : status === "no"
              ? "Afmelden"
              : status === "maybe"
                ? "Misschien doorgeven"
                : guest.status === "yes"
                  ? "Tijden opslaan"
                  : "Aanmelden voor shift"}
        </button>
      </fieldset>
    </form>
  );
}

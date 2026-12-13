import { useState, type FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { orders, closed, type OrderRow } from "../data/orders";
import { DateTime } from "luxon";
import { useAuth } from "../auth/AuthProvider";
import {
  categories,
  friendlyError,
  supabase,
  type Entry,
  type Profile,
} from "../data/client";
import { profiles } from "../data/queries";
import { Loading, Notice, PageTitle, useLoad } from "../components/ui";
import {
  duration,
  local,
  localOptions,
  minutes,
  resolveEntry,
  today,
  ZONE,
} from "../lib/time";

export function EntryEditor() {
  const { id } = useParams(),
    { profile } = useAuth();
  const state = useLoad(async () => {
    const people = profile!.role === "admin" ? await profiles() : [profile!];
    const jobs = await orders().catch(() => null);
    if (!id) return { entry: null, people, jobs };
    const { data, error } = await supabase
      .from("time_entries")
      .select("*")
      .eq("id", id)
      .single();
    if (error) throw error;
    return { entry: data, people, jobs };
  }, [id, profile!.id, profile!.role]);
  return (
    <>
      <PageTitle
        title={id ? "Werkmoment wijzigen" : "Werkmoment toevoegen"}
        description="Leg vast wanneer je werkte en wat je hebt gedaan."
      />
      <Notice error>{state.error}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <EntryForm
            key={id ?? "new"}
            entry={state.data.entry}
            people={state.data.people}
            jobs={state.data.jobs}
          />
        )
      )}
    </>
  );
}
function EntryForm({
  entry,
  people,
  jobs,
}: {
  entry: Entry | null;
  people: Profile[];
  jobs: OrderRow[] | null;
}) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preset = !entry
    ? jobs?.find((j) => j.id === params.get("order") && !closed(j.status))
    : null;
  const [orderId, setOrderId] = useState(
    entry?.work_order_id ?? preset?.id ?? "",
  );
  const [user, setUser] = useState(entry?.user_id ?? profile!.id);
  const [date, setDate] = useState(
    entry ? local(entry.started_at).toISODate()! : today(),
  );
  const [start, setStart] = useState(
      entry ? local(entry.started_at).toFormat("HH:mm") : "",
    ),
    [end, setEnd] = useState(
      entry ? local(entry.ended_at).toFormat("HH:mm") : "",
    );
  const [midnight, setMidnight] = useState(
    Boolean(
      entry &&
      local(entry.started_at).toISODate() !== local(entry.ended_at).toISODate(),
    ),
  );
  const [startOffset, setStartOffset] = useState(
      entry ? local(entry.started_at).toFormat("ZZ") : "",
    ),
    [endOffset, setEndOffset] = useState(
      entry ? local(entry.ended_at).toFormat("ZZ") : "",
    );
  const [category, setCategory] = useState(
      entry?.category ??
        (preset ? (preset.customer_id ? "customer" : "internal") : ""),
    ),
    [reference, setReference] = useState(
      entry?.customer_reference ?? (preset?.customer_id ? preset.number : ""),
    ),
    [description, setDescription] = useState(
      entry?.description ?? preset?.title ?? "",
    ),
    [notes, setNotes] = useState(entry?.notes ?? "");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const startOptions = localOptions(date, start),
    endOptions = midnight ? [] : localOptions(date, end);
  let preview = "Kies een begin- en eindtijd";
  try {
    const times = resolveEntry(
      date,
      start,
      end,
      midnight,
      startOffset || undefined,
      endOffset || undefined,
    );
    preview = duration(minutes(times.started_at, times.ended_at));
  } catch (e) {
    if (start && (end || midnight)) preview = (e as Error).message;
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    let times;
    try {
      times = resolveEntry(
        date,
        start,
        end,
        midnight,
        startOffset || undefined,
        endOffset || undefined,
      );
      if (!description.trim() || !category)
        throw new Error("Vul de werkzaamheden in en kies een categorie.");
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setBusy(true);
    const fields = {
      ...times,
      work_order_id: orderId || null,
      description: description.trim(),
      notes: notes.trim() || null,
      category,
      customer_reference:
        category === "customer" ? reference.trim() || null : null,
    };
    const result = entry
      ? await supabase
          .from("time_entries")
          .update(fields)
          .eq("id", entry.id)
          .select("id")
          .single()
      : await supabase
          .from("time_entries")
          .insert({ ...fields, user_id: user })
          .select("id")
          .single();
    if (result.error) {
      setError(friendlyError(result.error));
      setBusy(false);
    } else
      navigate(
        orderId
          ? "/orders/" + orderId
          : profile!.id === user
            ? "/"
            : "/admin/entries",
      );
  }
  async function remove() {
    if (
      !entry ||
      !window.confirm(
        "Dit werkmoment verwijderen? Het blijft zichtbaar in de wijzigingshistorie.",
      )
    )
      return;
    setBusy(true);
    setError("");
    const { error } = await supabase
      .from("time_entries")
      .delete()
      .eq("id", entry.id)
      .select("id")
      .single();
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
    } else navigate(user === profile!.id ? "/" : "/admin/entries");
  }
  return (
    <div className="editor-layout">
      <form className="panel form-panel" onSubmit={save}>
        <h2>De registratie</h2>
        {profile!.role === "admin" && (
          <label>
            Teamlid
            <select
              value={user}
              disabled={Boolean(entry)}
              onChange={(e) => setUser(e.target.value)}
            >
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                  {!p.is_active ? " (inactief)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Datum
          <input
            type="date"
            required
            max={today()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setStartOffset("");
              setEndOffset("");
            }}
          />
        </label>
        <div className="form-row">
          <label>
            Begintijd
            <input
              type="time"
              step="60"
              required
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setStartOffset("");
              }}
            />
          </label>
          <label>
            Eindtijd
            <input
              type="time"
              step="60"
              required={!midnight}
              disabled={midnight}
              value={midnight ? "00:00" : end}
              onChange={(e) => {
                setEnd(e.target.value);
                setEndOffset("");
              }}
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={midnight}
            onChange={(e) => setMidnight(e.target.checked)}
          />{" "}
          Eindigt om 24:00 (volgende dag 00:00)
        </label>
        {midnight && (
          <p className="fine">
            Einddatum:{" "}
            {DateTime.fromISO(date, { zone: ZONE })
              .plus({ days: 1 })
              .toFormat("dd-MM-yyyy")}{" "}
            · telt mee bij de gekozen werkdag.
          </p>
        )}
        {startOptions.length > 1 && (
          <label>
            Begintijd komt twee keer voor
            <select
              required
              value={startOffset}
              onChange={(e) => setStartOffset(e.target.value)}
            >
              <option value="">Kies UTC-offset</option>
              {startOptions.map((o) => (
                <option key={o.iso} value={o.offset}>
                  UTC{o.offset}
                </option>
              ))}
            </select>
          </label>
        )}
        {endOptions.length > 1 && (
          <label>
            Eindtijd komt twee keer voor
            <select
              required
              value={endOffset}
              onChange={(e) => setEndOffset(e.target.value)}
            >
              <option value="">Kies UTC-offset</option>
              {endOptions.map((o) => (
                <option key={o.iso} value={o.offset}>
                  UTC{o.offset}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Werkcategorie
          <select
            required
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setOrderId("");
              if (e.target.value !== "customer") setReference("");
            }}
          >
            <option value="">Kies bewust een categorie</option>
            {Object.entries(categories).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {!jobs && (
          <Notice error>
            Werkorders konden niet worden geladen. Vernieuw om een koppeling te
            kiezen.
          </Notice>
        )}
        {category && category !== "private" && jobs && (
          <label>
            Werkorder
            <select
              value={orderId}
              onChange={(e) => {
                const job = jobs.find((j) => j.id === e.target.value);
                if (
                  category === "customer" &&
                  (!reference ||
                    jobs.some(
                      (j) => j.id === orderId && j.number === reference,
                    ))
                )
                  setReference(job?.number ?? "");
                if (job && !description) setDescription(job.title);
                setOrderId(e.target.value);
              }}
            >
              <option value="">Zonder werkorder</option>
              {orderId && !jobs.some((j) => j.id === orderId) && (
                <option value={orderId}>Eerder gekoppelde werkorder</option>
              )}
              {jobs
                .filter(
                  (j) =>
                    (!closed(j.status) || j.id === entry?.work_order_id) &&
                    Boolean(j.customer_id) === (category === "customer"),
                )
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.number} · {j.title} {j.car}
                  </option>
                ))}
            </select>
          </label>
        )}
        {category === "customer" && (
          <label>
            Klantreferentie <span className="optional">optioneel</span>
            <input
              maxLength={120}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Bijvoorbeeld een ordernummer"
            />
          </label>
        )}
        <label>
          Werkzaamheden
          <textarea
            required
            maxLength={500}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Wat heb je gedaan?"
          />
          <small>{description.length}/500</small>
        </label>
        <label>
          Opmerkingen <span className="optional">optioneel</span>
          <textarea
            maxLength={1000}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <Notice error>{error}</Notice>
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            {busy ? "Bezig…" : "Werkmoment opslaan"}
          </button>
          <Link className="button" to="/">
            Annuleren
          </Link>
          {entry && (
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={remove}
            >
              Verwijderen
            </button>
          )}
        </div>
      </form>
      <aside className="help-card">
        <p className="eyebrow">BEREKENDE DUUR</p>
        <h2>{preview}</h2>
        <hr />
        <h3>Een helder werkmoment</h3>
        <p>
          Registreer pauzes en verschillende werkcategorieën als losse
          tijdblokken.
        </p>
        <p>
          Werk over middernacht? Splits het op in twee registraties. Het eerste
          blok mag eindigen om 24:00.
        </p>
        <p className="fine">
          Alle tijden zijn in Europe/Amsterdam. De duur volgt de werkelijk
          verstreken tijd.
        </p>
      </aside>
    </div>
  );
}

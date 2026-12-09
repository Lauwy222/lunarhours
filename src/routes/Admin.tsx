import { useState, type FormEvent } from "react";
import { allPages, supabase } from "../data/client";
import { profiles } from "../data/queries";
import {
  Empty,
  Loading,
  MonthPicker,
  Notice,
  PageTitle,
  useLoad,
} from "../components/ui";
import { currentMonth, local, monthBounds } from "../lib/time";

type AccountResponse = {
  message: string;
  accounts?: { id: string; email: string }[];
};
async function accountsAction(
  body: Record<string, string>,
): Promise<AccountResponse> {
  const { data, error } = await supabase.functions.invoke<AccountResponse>(
    "manage-users",
    { body },
  );
  if (error || !data)
    throw new Error(
      "Accountactie niet bevestigd. Controleer het overzicht voordat je opnieuw probeert. Controleer bij uitnodigen ook de e-mailconfiguratie.",
    );
  return data;
}
export function Users() {
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [feedback, setFeedback] = useState("");
  const state = useLoad(async () => {
    const [people, result] = await Promise.all([
      profiles(),
      accountsAction({ action: "list" }),
    ]);
    return { people, accounts: result.accounts ?? [] };
  }, []);
  async function invite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const result = await accountsAction({
        action: "invite",
        name: name.trim(),
        email: email.trim(),
      });
      setFeedback(result.message);
      setName("");
      setEmail("");
      state.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function change(id: string, active: boolean) {
    if (
      !window.confirm(
        active
          ? "Dit teamlid deactiveren? Bestaande uren blijven behouden."
          : "Dit teamlid heractiveren en opnieuw toegang geven?",
      )
    )
      return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const result = await accountsAction({
        action: active ? "deactivate" : "reactivate",
        user_id: id,
      });
      setFeedback(result.message);
      state.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Het team"
        description="Nodig teamleden uit en beheer hun toegang. Historische uren blijven behouden."
      />
      <Notice>{feedback}</Notice>
      <Notice error>{error || state.error}</Notice>
      <form className="panel form-panel" onSubmit={invite}>
        <h2>Teamlid uitnodigen</h2>
        <div className="form-row">
          <label>
            Naam
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            E-mailadres
            <input
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        </div>
        <button className="primary" disabled={busy}>
          {busy ? "Bezig…" : "Uitnodiging versturen"}
        </button>
        <p className="fine">
          Nieuwe accounts krijgen altijd de rol teamlid. Administratorrollen
          worden uitsluitend door de projectbeheerder ingesteld.
        </p>
      </form>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <section className="panel">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Naam</th>
                    <th>E-mailadres</th>
                    <th>Rol</th>
                    <th>Status</th>
                    <th>Toegang</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.people.map((p) => (
                    <tr key={p.id}>
                      <td>{p.display_name}</td>
                      <td>
                        {state.data!.accounts.find((a) => a.id === p.id)
                          ?.email ?? "—"}
                      </td>
                      <td>
                        {p.role === "admin" ? "Administrator" : "Teamlid"}
                      </td>
                      <td>
                        <span className="tag">
                          {p.is_active ? "Actief" : "Inactief"}
                        </span>
                      </td>
                      <td>
                        {p.role === "member" ? (
                          <button
                            disabled={busy}
                            onClick={() => change(p.id, p.is_active)}
                          >
                            {p.is_active ? "Deactiveren" : "Heractiveren"}
                          </button>
                        ) : (
                          "Beheerd via Supabase"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      )}
    </>
  );
}
export function Audit() {
  const [month, setMonth] = useState(currentMonth);
  const state = useLoad(async () => {
    const { start, end } = monthBounds(month);
    const [entries, weights, people] = await Promise.all([
      allPages((from, to) =>
        supabase
          .from("time_entry_audit")
          .select("*")
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      allPages((from, to) =>
        supabase
          .from("monthly_weights_audit")
          .select("*")
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      profiles(),
    ]);
    return {
      rows: [
        ...entries.map((e) => ({
          ...e,
          object: "Werkmoment",
          reference: e.entry_id,
        })),
        ...weights.map((w) => ({
          ...w,
          object: "Maandafspraak",
          reference: w.month,
        })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      people,
    };
  }, [month]);
  return (
    <>
      <PageTitle
        title="Wijzigingshistorie"
        description="Wie veranderde wat? Een onveranderbaar logboek van uren en maandafspraken."
      />
      <div className="section-bar">
        <h2>Moment van wijziging</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      <Notice error>{state.error}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <section className="panel">
            {!state.data.rows.length ? (
              <Empty>Geen wijzigingen in deze maand.</Empty>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Moment</th>
                      <th>Uitvoerder</th>
                      <th>Onderdeel</th>
                      <th>Actie</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {local(r.created_at).toFormat("dd-MM-yyyy HH:mm")}
                        </td>
                        <td>
                          {state.data!.people.find((p) => p.id === r.actor_id)
                            ?.display_name ?? r.actor_id}
                        </td>
                        <td>
                          {r.object}
                          <small>{r.reference}</small>
                        </td>
                        <td>
                          {{
                            insert: "Toegevoegd",
                            update: "Gewijzigd",
                            delete: "Verwijderd",
                          }[r.action] ?? r.action}
                        </td>
                        <td>
                          <details>
                            <summary>Voor / na</summary>
                            <h4>Voor</h4>
                            <pre>{JSON.stringify(r.old_data, null, 2)}</pre>
                            <h4>Na</h4>
                            <pre>{JSON.stringify(r.new_data, null, 2)}</pre>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )
      )}
    </>
  );
}

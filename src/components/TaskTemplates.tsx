import { useState } from "react";
import {
  assigned,
  saveOrder,
  taskTemplates,
  type Task,
  type TaskTemplate,
} from "../data/orders";
import { Notice, useLoad } from "./ui";

type Person = { id: string; display_name: string; is_active: boolean };

export function AssignPeople({
  people,
  task,
}: {
  people: Person[];
  task?: Task;
}) {
  const ids = assigned(task);
  return (
    <fieldset className="task-people">
      <legend>Toewijzen aan</legend>
      <div>
        {people
          .filter((p) => p.is_active || ids.includes(p.id))
          .map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                name="assignee"
                value={p.id}
                defaultChecked={ids.includes(p.id) && p.is_active}
                disabled={!p.is_active}
              />
              {p.display_name}
              {!p.is_active && " (inactief)"}
            </label>
          ))}
      </div>
      <small>
        Zonder selectie kan het hele werkorderteam deze taak afvinken.
      </small>
    </fieldset>
  );
}

export function TaskTemplates({
  tasks,
  people,
  busy,
  apply,
}: {
  tasks: Task[];
  people: Person[];
  busy: boolean;
  apply: (steps: string[], assignees: string[]) => void;
}) {
  const library = useLoad(taskTemplates, []);
  const [selected, setSelected] = useState<TaskTemplate>();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const steps = body
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const valid =
    steps.length > 0 &&
    steps.length <= 100 &&
    steps.every((x) => x.length <= 200);
  const count = tasks.length + steps.length;
  function choose(template?: TaskTemplate, copy = false) {
    setSelected(template);
    setName(template?.name ?? "");
    setBody(
      (template?.steps ?? (copy ? tasks.map((t) => t.label) : [])).join("\n"),
    );
    setError("");
    setNotice("");
  }
  async function persist(action: "new" | "update" | "delete") {
    if (saving || busy) return;
    if (
      action === "delete" &&
      !window.confirm(
        "Dit sjabloon verwijderen? Bestaande werkorders blijven gelijk.",
      )
    )
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = { name: name.trim(), steps };
      const id = await saveOrder(
        action === "delete" ? "delete_template" : "save_template",
        action === "new"
          ? data
          : { ...data, id: selected!.id, revision: selected!.revision },
      );
      if (action === "delete") choose();
      else
        choose({
          ...data,
          id,
          revision: action === "new" ? 1 : selected!.revision + 1,
        });
      setNotice(
        action === "delete"
          ? "Sjabloon verwijderd."
          : "Sjabloon opgeslagen. Je kunt de stappen nu toevoegen.",
      );
      library.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="job-templates">
      <summary>Taaksjablonen</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || busy || saving || count > 100) return;
          if (
            steps.some((s) =>
              tasks.some((t) => t.label.toLowerCase() === s.toLowerCase()),
            ) &&
            !window.confirm(
              "Een of meer stappen staan al op de werkorder. Toch alle stappen toevoegen?",
            )
          )
            return;
          apply(
            steps,
            new FormData(e.currentTarget).getAll("assignee").map(String),
          );
        }}
      >
        <label>
          Sjabloon
          <select
            value={selected?.id ?? ""}
            disabled={saving || library.loading}
            onChange={(e) =>
              choose(library.data?.find((t) => t.id === e.target.value))
            }
          >
            <option value="">Nieuw sjabloon</option>
            {Array.isArray(library.data) &&
              library.data.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
        {tasks.length > 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => choose(undefined, true)}
          >
            Huidige checklist overnemen
          </button>
        )}
        <label>
          Naam van het sjabloon
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="Bijv. Sterrenhemel"
            disabled={saving}
          />
        </label>
        <label>
          Stappen · één taak per regel
          <textarea
            rows={Math.min(11, Math.max(4, steps.length + 1))}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              "Interieur demonteren\nFibers plaatsen\nInterieur terugplaatsen"
            }
            disabled={saving}
          />
        </label>
        <small>
          Een sjabloon bewaart alleen de taaknamen. Laat klantgegevens weg.
          Bestaande werkorders blijven gelijk.
        </small>
        <div className="crm-actions">
          <button
            type="button"
            disabled={saving || busy || !name.trim() || !valid}
            onClick={() => void persist("new")}
          >
            {selected ? "Als nieuw opslaan" : "Sjabloon opslaan"}
          </button>
          {selected && (
            <>
              <button
                type="button"
                disabled={saving || busy || !name.trim() || !valid}
                onClick={() => void persist("update")}
              >
                Sjabloon bijwerken
              </button>
              <button
                type="button"
                className="danger"
                disabled={saving || busy}
                onClick={() => void persist("delete")}
              >
                Verwijderen
              </button>
            </>
          )}
        </div>
        <Notice error>
          {error ||
            library.error ||
            (steps.length > 0 && !valid
              ? "Gebruik maximaal 100 stappen van elk maximaal 200 tekens."
              : "")}
        </Notice>
        <Notice>{notice}</Notice>
        <AssignPeople people={people} key={selected?.id ?? "new"} />
        <small>
          De gekozen collega’s krijgen toegang tot deze werkorder en de foto’s.
          Je kunt de verdeling per taak aanpassen.
        </small>
        {count > 100 && (
          <Notice error>
            Er passen nog {100 - tasks.length} taken op deze werkorder.
          </Notice>
        )}
        <button
          className="primary"
          disabled={!valid || saving || busy || count > 100}
        >
          {steps.length === 1 ? "1 taak" : steps.length + " taken"} toevoegen
          aan werkorder
        </button>
      </form>
    </details>
  );
}

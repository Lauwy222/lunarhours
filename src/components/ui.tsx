import {
  useEffect,
  useState,
  type DependencyList,
  type ReactNode,
} from "react";
import { DateTime } from "luxon";
import { friendlyError } from "../data/client";
import { ZONE } from "../lib/time";

export function useLoad<T>(loader: () => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  useEffect(() => {
    if (!error) return;
    const retry = () => setVersion((v) => v + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [error]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
    loader()
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active) setError(friendlyError(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // Callers supply every changing loader input in deps.
  }, [...deps, version]);
  return { data, error, loading, reload: () => setVersion((v) => v + 1) };
}
export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  if (error && typeof children === "string" && children)
    return <DismissibleError key={children} message={children} />;
  return children ? (
    <div
      className={`notice ${error ? "error" : ""}`}
      role={error ? "alert" : "status"}
    >
      {children}
    </div>
  ) : null;
}
function DismissibleError({ message }: { message: string }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <div className="notice error" role="alert">
      {message}
      <button
        className="text-button notice-close"
        type="button"
        onClick={() => setClosed(true)}
      >
        Sluiten
      </button>
    </div>
  );
}
export function Loading() {
  return (
    <div className="empty" role="status">
      Gegevens laden…
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-mark">—</span>
      {children}
    </div>
  );
}
export function PageTitle({
  eyebrow = "LUNAR CUSTOMS",
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      <div className="title-actions">{children}</div>
    </header>
  );
}
export function MonthPicker({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const shift = (delta: number) =>
    onChange(
      DateTime.fromISO(`${month}-01`, { zone: ZONE })
        .plus({ months: delta })
        .toFormat("yyyy-MM"),
    );
  return (
    <div className="month-picker">
      <button
        className="icon-button"
        aria-label="Vorige maand"
        onClick={() => shift(-1)}
      >
        ‹
      </button>
      <input
        aria-label="Maand"
        type="month"
        value={month}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
      />
      <button
        className="icon-button"
        aria-label="Volgende maand"
        onClick={() => shift(1)}
      >
        ›
      </button>
    </div>
  );
}
export function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

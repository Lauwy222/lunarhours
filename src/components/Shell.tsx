import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Loading, Notice } from "./ui";
import { Avatar } from "./Avatar";
import { AgendaLink } from "./AgendaLink";

export function Guard({ admin = false }: { admin?: boolean }) {
  const { session, profile, aal, loading, failed, recovery, refresh, logout } =
    useAuth();
  const [error, setError] = useState("");
  const location = useLocation();
  const query =
    location.pathname === "/agenda" &&
    new URLSearchParams(location.search).has("shift")
      ? location.search
      : location.pathname === "/updates" ? "?destination=updates"
      : location.pathname === "/connect" ? "?connect="+encodeURIComponent(location.search) : "";
  if (loading) return <Loading />;
  if (!session) return <Navigate to={"/login" + query} replace />;
  if (recovery) return <Navigate to="/reset-password" replace />;
  if (failed || !profile || !profile.is_active)
    return (
      <div className="auth-card">
        <h1>{failed ? "Verbinding onderbroken" : "Geen toegang"}</h1>
        <p>
          {failed
            ? "Je accountgegevens konden niet worden geladen."
            : "Je account is nog niet geactiveerd of is gedeactiveerd. Neem contact op met de beheerder."}
        </p>
        <Notice error>{error}</Notice>
        <button onClick={() => void refresh()}>Opnieuw controleren</button>
        <button
          className="text-button"
          onClick={() =>
            void logout().catch(() =>
              setError("Uitloggen mislukt. Probeer opnieuw."),
            )
          }
        >
          Uitloggen
        </button>
      </div>
    );
  if (profile.role === "admin" && aal !== "aal2")
    return <Navigate to={"/mfa" + query} replace />;
  if (admin && profile.role !== "admin") return <Navigate to="/" replace />;
  return <Outlet key={`${profile.id}-${profile.role}`} />;
}
export function Shell() {
  const { profile, logout } = useAuth();
  const [error, setError] = useState("");
  const admin = profile?.role === "admin";
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/">
          LUNAR<span>HRS</span>
          <i>●</i>
        </Link>
        <div className="workspace-label">
          LUNAR CUSTOMS <span>TEAMPORTAAL</span>
        </div>
        <nav aria-label="Hoofdnavigatie">
          <p className="nav-label">MIJN WERK</p>
          <NavLink end to="/">
            ◷ <span>Mijn uren</span>
          </NavLink>
          <NavLink to="/entries/new">
            ＋ <span>Uren toevoegen</span>
          </NavLink>
          <AgendaLink />
          <NavLink to="/tasks">
            ✓ <span>Taken</span>
          </NavLink>
          <NavLink to="/orders">
            ▤ <span>Werkorders</span>
          </NavLink>
          <NavLink to="/stock">
            ▤ <span>Garagevoorraad</span>
          </NavLink>
          <NavLink to="/updates">
            ✦ <span>Updates</span>
          </NavLink>
          {admin && (
            <>
              <p className="nav-label">BEHEER</p>
              <NavLink to="/customers">
                ◎ <span>Klanten</span>
              </NavLink>
              <NavLink end to="/admin">
                ◉ <span>Teamoverzicht</span>
              </NavLink>
              <NavLink to="/admin/entries">
                ≡ <span>Alle uren</span>
              </NavLink>
              <NavLink to="/admin/weights">
                ％ <span>Verdeling</span>
              </NavLink>
              <NavLink to="/admin/finance">
                € <span>Financiën</span>
              </NavLink>
              <NavLink to="/admin/purchasing">
                ↗ <span>Inkoop</span>
              </NavLink>
              <NavLink to="/admin/stock">
                ▦ <span>Voorraadbeheer</span>
              </NavLink>
              <NavLink to="/admin/users">
                ♙ <span>Gebruikers</span>
              </NavLink>
              <NavLink to="/admin/audit">
                ↺ <span>Historie</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <NavLink
            to="/profile"
            className="profile-link"
            aria-label={`Profiel van ${profile?.display_name} openen`}
            title="Mijn profiel"
          >
            <Avatar
              name={profile?.display_name ?? ""}
              path={profile?.avatar_path ?? null}
            />
            <div>
              <strong>{profile?.display_name}</strong>
              <small>{admin ? "Administrator" : "Teamlid"}</small>
            </div>
          </NavLink>
          <button
            title="Uitloggen"
            aria-label="Uitloggen"
            onClick={() =>
              void logout().catch(() =>
                setError("Uitloggen is niet gelukt. Probeer het opnieuw."),
              )
            }
          >
            ↗
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="topline">
          <span>INTERNE WERKPLAATS</span>
          <span className="status-dot">Lunar Customs</span>
        </div>
        <Notice error>{error}</Notice>
        <Outlet />
        <footer>
          LUNARHRS <span>Gemaakt voor het werk achter de schermen.</span>
        </footer>
      </main>
    </div>
  );
}

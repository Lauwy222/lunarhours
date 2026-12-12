import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { agendaAction } from "../data/agenda";

export function AgendaLink() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let version = 0;
    function refresh() {
      if (document.hidden) return;
      const request = ++version;
      void agendaAction("unread")
        .then((n) => {
          if (request === version && typeof n === "number") setCount(n);
        })
        .catch(() => {});
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("agenda-update", refresh);
    return () => {
      version++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("agenda-update", refresh);
    };
  }, []);
  return (
    <NavLink to="/agenda">
      ▣ <span>Agenda</span>
      {count > 0 && (
        <b className="agenda-count" aria-label={count + " ongelezen meldingen"}>
          {count}
        </b>
      )}
    </NavLink>
  );
}

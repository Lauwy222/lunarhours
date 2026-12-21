import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { Callback, Login, Mfa, ResetPassword } from "./auth/pages";
import { Invitation } from "./auth/Invitation";
import { Guard, Shell } from "./components/Shell";
import { configured } from "./data/client";
import { Loading } from "./components/ui";
import "./styles.css";
import "./workshop.css";
import "./operations.css";
const Finance = lazy(() => import("./routes/Finance"));
const Purchasing = lazy(() => import("./routes/Purchasing"));
const Tasks = lazy(() => import("./routes/Tasks"));
const Updates = lazy(() => import("./routes/Updates"));
const Connect = lazy(() => import("./routes/Connect"));
const CustomerChange = lazy(() => import("./routes/CustomerChange"));

const Hours = lazy(() =>
  import("./routes/Hours").then((m) => ({ default: m.Hours })),
);
const Agenda = lazy(() =>
  import("./routes/Agenda").then((m) => ({ default: m.Agenda })),
);
const Orders = lazy(() =>
  import("./routes/Orders").then((m) => ({ default: m.Orders })),
);
const Customers = lazy(() =>
  import("./routes/Customers").then((m) => ({ default: m.Customers })),
);
const Team = lazy(() =>
  import("./routes/Hours").then((m) => ({ default: m.Team })),
);
const EntryEditor = lazy(() =>
  import("./routes/EntryEditor").then((m) => ({ default: m.EntryEditor })),
);
const Weights = lazy(() =>
  import("./routes/Weights").then((m) => ({ default: m.Weights })),
);
const Stock = lazy(() =>
  import("./routes/Stock").then((m) => ({ default: m.Stock })),
);
const ProfilePage = lazy(() =>
  import("./routes/Profile").then((m) => ({ default: m.ProfilePage })),
);
const Audit = lazy(() =>
  import("./routes/Admin").then((m) => ({ default: m.Audit })),
);
const Users = lazy(() =>
  import("./routes/Admin").then((m) => ({ default: m.Users })),
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {!configured ? (
      <div className="auth-card">
        <h1>LUNARHRS wordt ingesteld</h1>
        <p>
          De verbinding met het teamportaal is nog niet geconfigureerd. Neem
          contact op met de beheerder.
        </p>
      </div>
    ) : (
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/afspraak" element={<CustomerChange />} />
              <Route path="/login" element={<Login />} />
              <Route path="/auth/callback" element={<Callback />} />
              <Route path="/uitnodiging" element={<Invitation />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/mfa" element={<Mfa />} />
              <Route element={<Guard />}>
                <Route element={<Shell />}>
                  <Route index element={<Hours />} />
                  <Route path="/agenda" element={<Agenda />} />
                  <Route path="/orders" element={<Orders />} />
                  <Route path="/tasks" element={<Tasks />} />
                  <Route path="/updates" element={<Updates />} />
                  <Route path="/connect" element={<Connect />} />
                  <Route path="/orders/:id" element={<Orders />} />
                  <Route path="/customers/:id" element={<Customers />} />
                  <Route path="/entries/new" element={<EntryEditor />} />
                  <Route path="/entries/:id/edit" element={<EntryEditor />} />
                  <Route path="/stock" element={<Stock />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route element={<Guard admin />}>
                    <Route path="/customers" element={<Customers />} />
                    <Route path="/admin" element={<Team />} />
                    <Route path="/admin/entries" element={<Hours all />} />
                    <Route path="/admin/weights" element={<Weights />} />
                    <Route path="/admin/stock" element={<Stock admin />} />
                    <Route path="/admin/finance" element={<Finance />} />
                    <Route path="/admin/purchasing" element={<Purchasing />} />
                    <Route path="/admin/users" element={<Users />} />
                    <Route path="/admin/audit" element={<Audit />} />
                  </Route>
                </Route>
              </Route>
              <Route
                path="*"
                element={
                  <div className="auth-card">
                    <h1>Pagina niet gevonden</h1>
                    <Link to="/">Naar Mijn uren</Link>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    )}
  </React.StrictMode>,
);

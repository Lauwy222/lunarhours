import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { Callback, Login, Mfa, ResetPassword } from './auth/pages';
import { Guard, Shell } from './components/Shell';
import { configured } from './data/client';
import { Hours, Team } from './routes/Hours';
import { EntryEditor } from './routes/EntryEditor';
import { Weights } from './routes/Weights';
import { Stock } from './routes/Stock';
import { Audit, Users } from './routes/Admin';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode>{!configured ? <div className="auth-card"><h1>LUNARHRS wordt ingesteld</h1><p>De verbinding met het teamportaal is nog niet geconfigureerd. Neem contact op met de beheerder.</p></div> : <BrowserRouter><AuthProvider><Routes><Route path="/login" element={<Login />} /><Route path="/auth/callback" element={<Callback />} /><Route path="/reset-password" element={<ResetPassword />} /><Route path="/mfa" element={<Mfa />} /><Route element={<Guard />}><Route element={<Shell />}><Route index element={<Hours />} /><Route path="/entries/new" element={<EntryEditor />} /><Route path="/entries/:id/edit" element={<EntryEditor />} /><Route path="/stock" element={<Stock />} /><Route element={<Guard admin />}><Route path="/admin" element={<Team />} /><Route path="/admin/entries" element={<Hours all />} /><Route path="/admin/weights" element={<Weights />} /><Route path="/admin/stock" element={<Stock admin />} /><Route path="/admin/users" element={<Users />} /><Route path="/admin/audit" element={<Audit />} /></Route></Route></Route><Route path="*" element={<div className="auth-card"><h1>Pagina niet gevonden</h1><Link to="/">Naar Mijn uren</Link></div>} /></Routes></AuthProvider></BrowserRouter>}</React.StrictMode>);

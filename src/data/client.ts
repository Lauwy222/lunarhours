import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url?.startsWith('https://') && key?.startsWith('sb_publishable_'));
export const supabase = createClient<Database>(url || 'https://unconfigured.supabase.co', key || 'unconfigured', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Entry = Database['public']['Tables']['time_entries']['Row'];
export type Weights = Database['public']['Tables']['monthly_weights']['Row'];
export type Product = Database['public']['Tables']['stock_products']['Row'];
export type Movement = Database['public']['Tables']['stock_movements']['Row'];
export type Category = 'customer' | 'internal' | 'private';
export const categories: Record<Category, string> = { customer: 'Klantwerk', internal: 'Intern bedrijfswerk', private: 'Privéwerk' };

export function friendlyError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (e?.code === '23P01') return 'Dit werkmoment overlapt een bestaande registratie.';
  if (e?.message?.includes('insufficient_stock')) return 'Er is onvoldoende voorraad voor deze mutatie.';
  if (e?.message?.includes('unit_locked')) return 'De eenheid kan na de eerste mutatie niet meer worden gewijzigd.';
  if (e?.code === '23505') return 'Deze naam of dit verzoek bestaat al. Controleer het overzicht.';
  if (e?.code === '42501') return 'Geen toegang. Controleer je account en eventuele tweestapsverificatie.';
  if (e?.code === '23514') return 'Controleer je invoer: datum, tijd, categorie en aantallen moeten geldig zijn.';
  return 'Dit is niet gelukt. Controleer je verbinding en probeer het opnieuw. Je invoer blijft staan.';
}

/** Range all pages with stable ordering; never silently truncate at the API limit. */
export async function allPages<T>(fetch: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const result: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await fetch(from, from + 499);
    if (error) throw error;
    result.push(...(data ?? []));
    if (!data || data.length < 500) return result;
  }
}

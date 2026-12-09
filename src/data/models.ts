import type { Database } from "./database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Entry = Database["public"]["Tables"]["time_entries"]["Row"];
export type Weights = Database["public"]["Tables"]["monthly_weights"]["Row"];
export type Product = Database["public"]["Tables"]["stock_products"]["Row"];
export type Movement = Database["public"]["Tables"]["stock_movements"]["Row"];
export type Category = "customer" | "internal" | "private";
export const categories: Record<Category, string> = {
  customer: "Klantwerk",
  internal: "Intern bedrijfswerk",
  private: "Privéwerk",
};

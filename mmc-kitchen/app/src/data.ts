import raw from "../../data/build/app-data.json";

export type Nut = {
  energy_kj: number | null; protein_g: number | null; fat_g: number | null; sat_fat_g: number | null;
  carbs_g: number | null; sugars_g: number | null; fibre_g: number | null; sodium_mg: number | null;
};
export type Line = [string, number];
export type Step = { t: string; eq: string; min: number; p: boolean };
export type Swap = { from: string | null; to: string[]; g: number | null; rule: string; claim: string | null };
export type Product = {
  sku: string; name: string; family: string; category: string; main: boolean; serving_g: number;
  mmc: { price: number; serves: number; price_serve: number; label: Nut; url: string; checked: string; bulk: boolean; ingredients_text: string };
  clone: { ing: Line[]; nut: Nut; pass: boolean; scale: number; checks: Record<string, [number, number, number, boolean]> };
  smart: { ing: Line[]; nut: Nut; swaps: Swap[]; targets: Record<string, number>; notes: string[]; how: string[] };
  override: unknown;
  equipment: string[]; prep_min: number; cook_min: number; fridge_days: number; freezer_months: number; freeze_note: string;
  method: Step[];
};
export type Ingredient = { name: string; aisle: string; state: string; yield: number | null; yield_source: string; afcd: string; match: string };
export type Claim = { text: string; tier: "A" | "B" | "C"; source: string; url?: string };
export type Offer = { id: string; label: string; pct: number | null; applies: string; min_order: number | null; status: string; checked: string; source_url: string; note: string; default_on: boolean };
export type AppData = {
  meta: { built: string; mmc_checked: string; afcd: string; footer: string; prices: string;
          excluded: { supplements: string[]; diets: string[]; reason: string };
          targets: { protein_day_g: number; meals_week: number; weight_kg: number } };
  claims: Record<string, Claim>;
  offers: Offer[];
  bundles: { sku: string; name: string; price: number; items: [string, number][] }[];
  ingredients: Record<string, Ingredient>;
  products: Product[];
};

export const DATA = raw as unknown as AppData;
export const BY_SKU: Record<string, Product> = Object.fromEntries(DATA.products.map((p) => [p.sku, p]));
export const ING = DATA.ingredients;

export type Version = "smart" | "clone";
export const lines = (p: Product, v: Version): Line[] => (v === "smart" ? p.smart.ing : p.clone.ing);
export const nut = (p: Product, v: Version): Nut => (v === "smart" ? p.smart.nut : p.clone.nut);

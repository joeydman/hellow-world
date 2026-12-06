/**
 * Online food lookups. Only called when you scan a barcode or tap "Search online".
 * Open Food Facts: open database, barcode lookup, needs an honest User-Agent (https://openfoodfacts.github.io/openfoodfacts-server/api/).
 * USDA FoodData Central: US foods, free key (https://fdc.nal.usda.gov/api-guide).
 * Results are saved to your foods so the same product works offline next time.
 */
import type { CustomFood, Serving } from "./db";
import { energyFromMacros, fromRecord, type Vec } from "./nutrients";

export const UA = "JosephsFitnessPal/0.5 (personal, non-commercial)";

type Http = (url: string, headers?: Record<string, string>) => Promise<{ status: number; data: unknown }>;

/** Native HTTP on Android (no CORS limits, can set User-Agent); fetch elsewhere. */
export async function http(url: string, headers: Record<string, string> = {}): Promise<{ status: number; data: unknown }> {
  if (typeof __ANDROID__ !== "undefined" && __ANDROID__) {
    const { CapacitorHttp } = await import("@capacitor/core");
    const r = await CapacitorHttp.get({ url, headers: { "User-Agent": UA, ...headers }, connectTimeout: 10000, readTimeout: 15000 });
    return { status: r.status, data: typeof r.data === "string" ? safeJson(r.data) : r.data };
  }
  const r = await fetch(url, { headers });
  return { status: r.status, data: await r.json().catch(() => null) };
}
const safeJson = (s: string) => { try { return JSON.parse(s); } catch { return s; } };

const num = (x: unknown): number | null => {
  const n = typeof x === "string" ? parseFloat(x) : typeof x === "number" ? x : NaN;
  return Number.isFinite(n) ? n : null;
};

// ---------- Open Food Facts ----------
type OffProduct = { product_name?: string; product_name_en?: string; brands?: string; serving_size?: string; serving_quantity?: number | string;
  nutriments?: Record<string, number | string>; code?: string; quantity?: string };

export function offToFood(code: string, p: OffProduct, today: string): CustomFood | null {
  const n = p.nutriments || {};
  const g = (k: string) => num(n[`${k}_100g`]);
  let kj = g("energy-kj") ?? (g("energy-kcal") != null ? (g("energy-kcal") as number) * 4.184 : g("energy"));
  const prot = g("proteins"), fat = g("fat"), carb = g("carbohydrates");
  if (kj == null && prot != null && fat != null && carb != null) kj = energyFromMacros(prot, fat, carb, g("fiber") ?? 0);
  if (kj == null && prot == null) return null;
  const toMg = (x: number | null) => (x == null ? null : x * 1000);
  const per100: Vec = fromRecord({
    kj, p: prot, f: fat, sf: g("saturated-fat"), mf: g("monounsaturated-fat"), pf: g("polyunsaturated-fat"), tf: g("trans-fat"),
    chol: toMg(g("cholesterol")), c: carb, s: g("sugars"), as: g("added-sugars"), fb: g("fiber"), na: toMg(g("sodium")),
    k: toMg(g("potassium")), ca: toMg(g("calcium")), fe: toMg(g("iron")), alc: g("alcohol"), caf: toMg(g("caffeine")), o3: null,
  });
  const servings: Serving[] = [];
  const sq = num(p.serving_quantity);
  if (sq && sq > 0) servings.push([`1 serve (${p.serving_size || `${sq} g`})`, sq]);
  const pq = p.quantity ? num(p.quantity.replace(/[^\d.]/g, "")) : null;
  if (pq && /\b(g|ml)\b/i.test(p.quantity || "") && pq !== sq) servings.push([`1 pack (${p.quantity})`, pq]);
  return {
    id: `off:${code}`, name: (p.product_name_en || p.product_name || "Unnamed product").trim(), brand: p.brands?.split(",")[0]?.trim(),
    barcode: code, per100, servings, src: "off", ref: code, checked: today, basis: "database",
    url: `https://world.openfoodfacts.org/product/${code}`,
  };
}

export async function lookupBarcode(code: string, today: string, get: Http = http): Promise<{ food: CustomFood | null; error?: string }> {
  if (!/^\d{6,14}$/.test(code)) return { food: null, error: "That does not look like a product barcode." };
  try {
    const fields = "product_name,product_name_en,brands,serving_size,serving_quantity,nutriments,quantity,code";
    const r = await get(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`);
    const d = r.data as { status?: number; product?: OffProduct } | null;
    if (r.status === 404 || !d || d.status === 0 || !d.product) return { food: null, error: "Not in Open Food Facts yet. Enter it from the label and it will be saved for next time." };
    if (r.status >= 400) return { food: null, error: `Open Food Facts returned an error (${r.status}).` };
    const f = offToFood(code, d.product, today);
    return f ? { food: f } : { food: null, error: "Found the product but it has no nutrition panel online. Enter it from the label." };
  } catch {
    return { food: null, error: "No connection. Enter it from the label, or try again later." };
  }
}

export async function searchOff(q: string, today: string, get: Http = http): Promise<CustomFood[]> {
  const fields = "product_name,product_name_en,brands,serving_size,serving_quantity,nutriments,quantity,code";
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=20&tagtype_0=countries&tag_contains_0=contains&tag_0=australia&fields=${fields}`;
  const r = await get(url);
  const d = r.data as { products?: OffProduct[] } | null;
  return (d?.products || []).map((p) => (p.code ? offToFood(p.code, p, today) : null)).filter((x): x is CustomFood => !!x);
}

// ---------- USDA FoodData Central ----------
const FDC: Record<string, [string, number]> = { // nutrient number -> key, multiplier to app unit
  "208": ["kcal", 1], "268": ["kj", 1], "203": ["p", 1], "204": ["f", 1], "606": ["sf", 1], "645": ["mf", 1], "646": ["pf", 1],
  "605": ["tf", 1], "601": ["chol", 1], "205": ["c", 1], "269": ["s", 1], "539": ["as", 1], "291": ["fb", 1], "307": ["na", 1],
  "306": ["k", 1], "301": ["ca", 1], "303": ["fe", 1], "221": ["alc", 1], "262": ["caf", 1],
};
type FdcFood = { fdcId: number; description: string; brandOwner?: string; brandName?: string; gtinUpc?: string; dataType?: string;
  servingSize?: number; servingSizeUnit?: string; householdServingFullText?: string;
  foodNutrients?: { nutrientNumber?: string; value?: number; nutrient?: { number?: string }; amount?: number }[] };

export function fdcToFood(f: FdcFood, today: string): CustomFood | null {
  const r: Record<string, number | null> = {};
  for (const n of f.foodNutrients || []) {
    const no = n.nutrientNumber || n.nutrient?.number;
    const v = n.value ?? n.amount;
    if (!no || v == null || !FDC[no]) continue;
    r[FDC[no][0]] = v * FDC[no][1];
  }
  if (r.kj == null && r.kcal != null) r.kj = r.kcal * 4.184;
  if (r.kj == null && r.p == null) return null;
  // Branded foods report per 100 g already; survey and legacy foods are per 100 g too.
  const per100 = fromRecord(r);
  const servings: Serving[] = f.servingSize && /^(g|ml|grm|mlt)$/i.test(f.servingSizeUnit || "") ? [[`1 serve (${f.householdServingFullText || `${f.servingSize} ${f.servingSizeUnit}`})`, f.servingSize]] : [];
  return { id: `usda:${f.fdcId}`, name: f.description, brand: f.brandName || f.brandOwner, barcode: f.gtinUpc, per100, servings,
    src: "usda", ref: String(f.fdcId), checked: today, basis: "database", url: `https://fdc.nal.usda.gov/food-details/${f.fdcId}/nutrients` };
}

export async function searchUsda(q: string, key: string, today: string, get: Http = http): Promise<CustomFood[]> {
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key || "DEMO_KEY")}&query=${encodeURIComponent(q)}&pageSize=20&dataType=Foundation,SR%20Legacy,Branded,Survey%20(FNDDS)`;
  const r = await get(url);
  const d = r.data as { foods?: FdcFood[] } | null;
  return (d?.foods || []).map((f) => fdcToFood(f, today)).filter((x): x is CustomFood => !!x);
}

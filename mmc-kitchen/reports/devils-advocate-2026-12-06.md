# Devil's advocate review: Joseph's Fitness Pal 0.5.0 (6 Dec 2026)

Written from Joseph's side: a phone app I install over the old one, use every day instead of MyFitnessPal, and trust with my LDL and liver plan. Each finding has what was done about it.

## 1. Will I lose anything when I install it?

| Risk | Finding | Action | Confidence |
|---|---|---|---|
| Update wipes data | Same app id (app.mmckitchen) and same signing key, versionCode 3 over 2, so Android treats it as an update | Kept. Name changes only on screen | GREEN |
| Phone lost or app removed | Diary lives only on the phone. No cloud copy | Backup reminder banner (default every 14 days) and a backup date record. Still manual | YELLOW |
| Years of MyFitnessPal history stuck in MyFitnessPal | No way to bring it across before | New import for the MyFitnessPal export CSVs (food by meal, weight, exercise). Past days with 3 or more meals and 1,200 kcal count as complete, so the burn estimate learns from history on day one | GREEN (needs a real export file to confirm headers) |

## 2. Does it feel like MyFitnessPal?

| Gap | Action |
|---|---|
| Green, light, six tabs | Dark navy and blue theme, five tabs (Dashboard, Diary, blue add button, Plan, More) |
| Dashboard was one long page | Swipeable Calories, Macros and Heart healthy cards with page dots, ring with Base goal, Food and Exercise |
| Diary lacked the formula and meal goals | Goal - Food + Exercise = Remaining bar, "450 of 573" per meal, macro split per meal, ADD FOOD in blue capitals, Nutrition and Notes pills, Complete diary button |
| More was a plain list | Profile header with streak and trend weight change, icon list ordered like MyFitnessPal |
| Logo and wordmark | Not copied. New "J" icon, navy splash and widgets |

## 3. Is the advice right?

| Item | Finding | Action | Confidence |
|---|---|---|---|
| Liver claim | Cited a 2017 review | Now the 2024 EASL-EASD-EASO MASLD guideline. No % weight-loss figure shown until checked against the full text | GREEN / YELLOW |
| LDL targets | 2025 ESC/EAS update keeps 2019 goals and warns off unproven supplements | Heart healthy preset unchanged; supplement warning added to the LDL guide | GREEN |
| Food levers for LDL | Soy, psyllium and plant sterols were missing | Claims added with sources; sterols framed as food, tell the GP | GREEN |
| Protein per meal | Old advice to split evenly | Trommelen 2023 added: daily total matters most | GREEN |
| Dietary guidelines | NHMRC review not finished (now 2027) | Stay on 2013 targets, recheck 2027 | GREEN |
| Banned items | Red yeast rice, berberine, niacin, keto | Still enforced in recipe code and tests | GREEN |

## 4. Are the recipes cookable?

Fixed across all 117, with tests so they stay fixed: whey (never chicken) for sweet items, protein top-ups survive rounding, shakes made up to the full 375 g with water, onion and garlic softened first, gravy and cornflour sauces heated, cream added after pressure cooking, mince never "sliced", steak dishes use rump, no 0 g lines, baked weight explained. Calibration still matches 91 of 117 labels (unchanged); 81 of those now keep label-stated percentages within 15%.

## 5. What could still go wrong

| Risk | Why it matters | Owner and next step |
|---|---|---|
| Garmin Personal API key not yet tested with a live account | Steps, burn and sleep tiles stay empty | Joseph: enter the key in More, Apps and devices, tap Sync, report any error text |
| Australian barcode coverage in Open Food Facts is patchy | Some scans will miss | Use Create food from the label; it is saved for next time |
| Watch calories are not added back by default | Different from MyFitnessPal, may look like a low goal | Explained in Learn; partial credit available in Goals |
| Reminder timing on some Android builds | Battery savers can delay alarms | Joseph: set reminders, check they arrive for 3 days |
| No Health Connect | Other apps cannot read your weights | Later, if Garmin sync proves unreliable |

## Recommendation

Install 0.5.0 over the current app, then do the MyFitnessPal export and import on day one. It gives the burn estimate weeks of real data immediately and is the quickest way to judge whether the numbers make sense.

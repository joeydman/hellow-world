import { render } from "preact";
import "./styles.css";
import { Home } from "./views/Home";
import { Plan } from "./views/Plan";
import { Shop } from "./views/Shop";
import { Prep } from "./views/Prep";
import { Menu } from "./views/Menu";
import { More } from "./views/More";
import { Today } from "./views/Today";
import { Diary } from "./views/Diary";
import { AddFood } from "./views/AddFood";
import { Progress } from "./views/Progress";
import { Goals } from "./views/Goals";
import { Discover } from "./views/Discover";
import { GpFooter, Icon, route, Sheet, sheet } from "./ui";
import { copyMeal, dayList, editDay, loadAll, ready } from "./track/db";
import { addDays, streak } from "./track/engine";
import { buzz } from "./track/native";
import { say } from "./track/model";
import { weighIn } from "./views/Today";
import { defaultMeal, today } from "./track/model";
import { Toast } from "./track/widgets";
import { initNative } from "./track/boot";

const KITCHEN = ["kitchen", "plan", "shop", "prep", "menu"];
const TABS: [string, string, keyof typeof Icon][] = [
  ["today", "Dashboard", "today"], ["diary", "Diary", "diary"], ["add", "Add", "plus"],
  ["kitchen", "Plan", "plan"], ["more", "More", "more"],
];
const TITLES: Record<string, string> = {
  today: "Today", diary: "Diary", add: "Add food", progress: "Progress", kitchen: "Plan", plan: "Meal planner", shop: "Shopping list",
  prep: "Prep day", menu: "Menu", more: "More", goals: "Goals", discover: "Discover",
};
const VIEWS: Record<string, () => preact.JSX.Element | null> = {
  today: Today, diary: Diary, add: AddFood, progress: Progress, goals: Goals, discover: Discover,
  kitchen: Home, home: Home, plan: Plan, shop: Shop, prep: Prep, menu: Menu, more: More,
};

function KitchenNav({ tab }: { tab: string }) {
  const items: [string, string][] = [["kitchen", "This week"], ["plan", "Meal planner"], ["shop", "Groceries"], ["prep", "Prep day"], ["menu", "Recipes"]];
  return <div class="subnav">{items.map(([k, l]) => <a key={k} class="chip" href={`#/${k}`} aria-pressed={tab === k} style="display:inline-flex;align-items:center;text-decoration:none;color:inherit">{l}</a>)}</div>;
}

function quickMenu() {
  const date = today.value;
  const m = defaultMeal();
  const close = () => { sheet.value = null; };
  const Q = () => (
    <div class="qgrid">
      <a href={`#/add/${date}/${m}`} onClick={close}><span>{Icon.search}</span>Log food</a>
      <a href={`#/add/${date}/${m}/scan`} onClick={close}><span>{Icon.barcode}</span>Barcode scan</a>
      <a href={`#/add/${date}/${m}/quick`} onClick={close}><span>{Icon.bolt}</span>Quick add</a>
      <button onClick={() => { close(); weighIn(date); }}><span>{Icon.scale}</span>Weight</button>
      <a href={`#/diary/${date}`} onClick={() => { close(); setTimeout(() => document.getElementById("exercise")?.scrollIntoView({ behavior: "smooth" }), 300); }}><span>{Icon.run}</span>Exercise</a>
      <button onClick={() => { editDay(date, (d) => { d.water = (d.water || 0) + 250; }); buzz(); say("250 mL water added"); close(); }}><span>{Icon.drop}</span>Water</button>
    </div>
  );
  buzz();
  sheet.value = { title: "Add", body: <Q /> };
}

function diaryMenu(date: string) {
  const close = () => { sheet.value = null; };
  sheet.value = { title: "Diary", body: (
    <div class="stack">
      <button class="btn" onClick={() => { const n = copyMeal(addDays(date, -1), null, date); close(); say(n ? `Copied ${n} items from yesterday` : "Yesterday is empty"); }}>Copy all of yesterday</button>
      <a class="btn" href={`#/diary/${date}/nutrition`} onClick={close}>Nutrition</a>
      <a class="btn" href="#/more/appearance" onClick={close}>Edit meal goals</a>
      <a class="btn" href="#/more/mfp" onClick={close}>Import from MyFitnessPal</a>
    </div>) };
}

function HeaderActions({ tab }: { tab: string }) {
  if (tab !== "today" && tab !== "diary") return null;
  const st = streak(dayList.value, today.value);
  const date = route.value[1] || today.value;
  return (
    <div class="hacts">
      <a class="streak" href="#/progress/habits" aria-label={`${st} day logging streak`}><span>{Icon.flame}</span>{st}</a>
      {tab === "today" && <a class="hic" href="#/more/reminders" aria-label="Reminders">{Icon.bellf}</a>}
      {tab === "diary" && <a class="hic" href={`#/diary/${date}/nutrition`} aria-label="Nutrition">{Icon.pie}</a>}
      {tab === "diary" && <button class="hic" onClick={() => diaryMenu(date)} aria-label="Diary menu">{Icon.more}</button>}
    </div>
  );
}

function App() {
  const tab = route.value[0] || "today";
  const View = VIEWS[tab] || Today;
  const group = KITCHEN.includes(tab) || tab === "home" ? "kitchen" : ["goals", "discover", "progress"].includes(tab) ? "more" : tab;
  const needsData = !["kitchen", "home", "plan", "shop", "prep", "menu"].includes(tab);
  return (
    <>
      <div class="app">
        <header class="top"><h1>{TITLES[tab] || "Joseph's Fitness Pal"}</h1><HeaderActions tab={tab} /></header>
        {(KITCHEN.includes(tab) || tab === "home") && <KitchenNav tab={tab === "home" ? "kitchen" : tab} />}
        <main>{needsData && !ready.value ? <p class="muted">Loading...</p> : <View />}</main>
        <GpFooter />
      </div>
      <nav class="tabs" aria-label="Main">
        {TABS.map(([k, l, ic]) => k === "add"
          ? <button key={k} class="fab" onClick={quickMenu} aria-label="Add"><span class="plus">{Icon[ic]}</span></button>
          : <a key={k} href={`#/${k}`} aria-current={group === k ? "page" : undefined}>{Icon[ic]}<span>{l}</span></a>)}
      </nav>
      <Sheet />
      <Toast />
    </>
  );
}

void loadAll().then(initNative);
render(<App />, document.getElementById("app")!);

if (__PWA__ && "serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

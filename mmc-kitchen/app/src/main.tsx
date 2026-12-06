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
import { GpFooter, Icon, route, Sheet } from "./ui";
import { loadAll, ready } from "./track/db";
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

function App() {
  const tab = route.value[0] || "today";
  const View = VIEWS[tab] || Today;
  const group = KITCHEN.includes(tab) || tab === "home" ? "kitchen" : ["goals", "discover", "progress"].includes(tab) ? "more" : tab;
  const needsData = !["kitchen", "home", "plan", "shop", "prep", "menu"].includes(tab);
  return (
    <>
      <div class="app">
        <header class="top"><h1>{TITLES[tab] || "Joseph's Fitness Pal"}</h1></header>
        {(KITCHEN.includes(tab) || tab === "home") && <KitchenNav tab={tab === "home" ? "kitchen" : tab} />}
        <main>{needsData && !ready.value ? <p class="muted">Loading...</p> : <View />}</main>
        <GpFooter />
      </div>
      <nav class="tabs" aria-label="Main">
        {TABS.map(([k, l, ic]) => k === "add"
          ? <a key={k} class="fab" href={`#/add/${today.value}/${defaultMeal()}`} aria-label="Add food"><span class="plus">{Icon[ic]}</span></a>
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

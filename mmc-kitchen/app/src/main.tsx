import { render } from "preact";
import "./styles.css";
import { Home } from "./views/Home";
import { Plan } from "./views/Plan";
import { Shop } from "./views/Shop";
import { Prep } from "./views/Prep";
import { Menu } from "./views/Menu";
import { More } from "./views/More";
import { GpFooter, Icon, route, Sheet } from "./ui";

declare const __PWA__: boolean;

const TABS: [string, string, keyof typeof Icon][] = [
  ["home", "Home", "home"], ["plan", "Plan", "plan"], ["shop", "Shop", "shop"],
  ["prep", "Prep", "prep"], ["menu", "Menu", "menu"], ["more", "More", "more"],
];
const TITLES: Record<string, string> = { home: "MMC Kitchen", plan: "Weekly plan", shop: "Shopping list", prep: "Prep day", menu: "Menu", more: "More" };

function App() {
  const tab = route.value[0] || "home";
  const View = { home: Home, plan: Plan, shop: Shop, prep: Prep, menu: Menu, more: More }[tab] || Home;
  return (
    <>
      <div class="app">
        <header class="top"><h1>{TITLES[tab] || "MMC Kitchen"}</h1></header>
        <main><View /></main>
        <GpFooter />
      </div>
      <nav class="tabs" aria-label="Main">
        {TABS.map(([k, l, ic]) => (
          <a key={k} href={`#/${k}`} aria-current={tab === k ? "page" : undefined}>{Icon[ic]}<span>{l}</span></a>
        ))}
      </nav>
      <Sheet />
    </>
  );
}

render(<App />, document.getElementById("app")!);

if (__PWA__ && "serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

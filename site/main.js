const root = document.documentElement;
const $$ = (sel) => [...document.querySelectorAll(sel)];
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

// Theme and language: saved choice first, then the visitor's system settings.
const frames = $$("iframe[data-example]");
const frameSrc = (f) =>
  `examples/${f.dataset.example}-${root.dataset.lang}-${root.dataset.theme}.html`;
const reloadFrames = () =>
  frames.filter((f) => f.getAttribute("src")).forEach((f) => f.setAttribute("src", frameSrc(f)));

function setTheme(theme) {
  root.dataset.theme = theme;
  store.set("trazo-theme", theme);
  $$(".thm button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.th === theme));
  reloadFrames();
}

function setLang(lang) {
  root.dataset.lang = lang;
  root.lang = lang;
  store.set("trazo-lang", lang);
  $$(".lang button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.l === lang));
  $$(`[data-al-${lang}]`).forEach((e) =>
    e.setAttribute("aria-label", e.getAttribute(`data-al-${lang}`)),
  );
  document.title = `trazo | ${lang === "es" ? "Español" : "English"}`;
  reloadFrames();
}

$$(".thm button").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.th)));
$$(".lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.l)));

// Narrow screens fold the nav, language and theme controls behind one button.
const header = document.querySelector(".top");
const menu = header.querySelector(".menu");
const setMenu = (open) => {
  header.toggleAttribute("data-open", open);
  menu.setAttribute("aria-expanded", open);
};
menu.addEventListener("click", () => setMenu(!header.hasAttribute("data-open")));
$$(".nav-links a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
header.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && header.hasAttribute("data-open")) {
    setMenu(false);
    menu.focus();
  }
});

// Example tabs: each panel holds a real trazo render, loaded when first shown.
const tabs = $$("[role=tab]");
function pickTab(i) {
  tabs.forEach((t, j) => {
    const on = i === j;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  });
  const f = frames[i];
  if (!f.getAttribute("src")) f.setAttribute("src", frameSrc(f));
  tabs[i].focus();
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => pickTab(i));
  t.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    pickTab((i + step + tabs.length) % tabs.length);
  });
});

// Diagram types: one question selects one preview.
const questions = $$(".q");
questions.forEach((q) =>
  q.addEventListener("click", () =>
    questions.forEach((x) => {
      x.setAttribute("aria-pressed", x === q);
      document.getElementById(`pv${x.dataset.i}`).hidden = x !== q;
    }),
  ),
);

// Agent picker rewrites the skill command.
const agents = document.getElementById("agents");
agents.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  agents.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  document.getElementById("skillcmd").textContent = `trazo skill install --agent ${b.dataset.a}`;
});

$$("[data-copy]").forEach((b) =>
  b.addEventListener("click", async () => {
    const text = document.getElementById(b.dataset.copy).textContent.replace(/\s+/g, " ").trim();
    const label = b.innerHTML;
    const es = root.dataset.lang === "es";
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = es ? "Copiado" : "Copied";
    } catch {
      b.textContent = es ? "Selecciona y copia" : "Select & copy";
    }
    setTimeout(() => (b.innerHTML = label), 1600);
  }),
);

const dark = matchMedia("(prefers-color-scheme: dark)").matches;
setTheme(store.get("trazo-theme") ?? (dark ? "dark" : "light"));
const param = new URLSearchParams(location.search).get("lang");
const browserLang = navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
// ?lang=es|en wins over the saved choice so shared links open in the right language.
setLang(["en", "es"].includes(param) ? param : (store.get("trazo-lang") ?? browserLang));
// Theme and language are settled, so the first iframe loads the right render once.
frames[0].setAttribute("src", frameSrc(frames[0]));

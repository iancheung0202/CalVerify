import { useSyncExternalStore } from "react";

export const ACTIONS = {
  nextEntry: "Next entry",
  prevEntry: "Previous entry",
  prevUnverified: "Previous unverified entry",
  nextUnverified: "Next unverified entry",
  openModal: "Open verify dialog",
  editNotes: "Edit notes",
  toggleAutoAdvance: "Toggle auto advance",
  toggleTheme: "Switch theme",
  showHelp: "Show keyboard shortcuts",
} as const;
export type Action = keyof typeof ACTIONS;

export const DEFAULT_KEYS: Record<Action, string> = {
  nextEntry: "ArrowDown",
  prevEntry: "ArrowUp",
  prevUnverified: "ArrowLeft",
  nextUnverified: "ArrowRight",
  openModal: "v",
  editNotes: "n",
  toggleAutoAdvance: "a",
  toggleTheme: "m",
  showHelp: "/",
};

export type Theme = "system" | "light" | "dark";
type Prefs = { keys: Record<Action, string>; autoAdvance: boolean; theme: Theme };

function read(): Prefs {
  let keys = { ...DEFAULT_KEYS };
  let theme: Theme = "system";
  let autoAdvance = true;
  try {
    const saved = localStorage.getItem("sathergate_keybinds");
    if (saved) keys = { ...keys, ...JSON.parse(saved) };
    const t = localStorage.getItem("sathergate_theme");
    if (t === "light" || t === "dark") theme = t;
    autoAdvance = localStorage.getItem("sathergate_auto_advance") !== "false";
  } catch {}
  return { keys, autoAdvance, theme };
}

let prefs = read();
const listeners = new Set<() => void>();
const dark = matchMedia("(prefers-color-scheme: dark)");

function paint() {
  const isDark = prefs.theme === "dark" || (prefs.theme === "system" && dark.matches);
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
}
dark.addEventListener("change", paint);

function update(next: Partial<Prefs>) {
  prefs = { ...prefs, ...next };
  try {
    localStorage.setItem("sathergate_keybinds", JSON.stringify(prefs.keys));
    localStorage.setItem("sathergate_auto_advance", String(prefs.autoAdvance));
    if (prefs.theme === "system") localStorage.removeItem("sathergate_theme");
    else localStorage.setItem("sathergate_theme", prefs.theme);
  } catch {}
  paint();
  listeners.forEach((fn) => fn());
}

export const setKey = (action: Action, key: string) => update({ keys: { ...prefs.keys, [action]: key } });
export const resetKeys = () => update({ keys: { ...DEFAULT_KEYS } });
export const setAutoAdvance = (on: boolean) => update({ autoAdvance: on });
export const setTheme = (theme: Theme) => update({ theme });
export const getPrefs = () => prefs;

export function usePrefs() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => prefs,
  );
}

export function keyLabel(key: string) {
  const names: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Escape: "Esc", " ": "Space" };
  return names[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

export function actionFor(key: string): Action | null {
  const pressed = key === "?" ? "/" : key;
  for (const action of Object.keys(prefs.keys) as Action[]) {
    if (prefs.keys[action].toLowerCase() === pressed.toLowerCase()) return action;
  }
  return null;
}

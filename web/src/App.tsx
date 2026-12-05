import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, LogOut, Menu, Moon, Settings as SettingsIcon, ShieldCheck, Sun, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, setUnauthorizedHandler, type Brand } from "./api";
import { useBrand, usePageTitle } from "./brand";
import { Databases, DatabasesHead } from "./Databases";
import { People, PeopleHead } from "./People";
import { setTheme, usePrefs } from "./prefs";
import { Settings } from "./Settings";
import { Button, cx, Sheet, Spinner, Tip } from "./ui";
import { Verify, VerifyHead } from "./Verify";

const TABS = [
  { path: "/", label: "Verify", icon: ShieldCheck },
  { path: "/people", label: "People", icon: Users },
  { path: "/databases", label: "Databases", icon: Database },
  { path: "/settings", label: "Settings", icon: SettingsIcon },
] as const;
type Path = (typeof TABS)[number]["path"];

function usePath(): [Path, (p: Path) => void] {
  const read = () => (TABS.find((t) => t.path === location.pathname)?.path ?? "/") as Path;
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onPop = () => setPath(read());
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  return [
    path,
    (p) => {
      history.pushState(null, "", p);
      setPath(p);
    },
  ];
}

export function App() {
  const client = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const brand = useBrand();
  const prefs = usePrefs();
  const [notice, setNotice] = useState("");
  const [path, go] = usePath();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const page = TABS.find((t) => t.path === path)!;
  usePageTitle(me.data ? page.label : "Log in", brand);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setNotice("Session expired. Log in again.");
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== "brand" && q.queryKey[0] !== "config" });
      client.setQueryData(["me"], null);
    });
  }, [client]);

  const showShortcuts = useCallback(() => go("/settings"), []);

  if (me.isLoading) return <Spinner label="Loading" />;
  if (!me.data)
    return <Login brand={brand} clientId={config.data?.google_client_id} notice={notice} onLogin={(email) => client.setQueryData(["me"], { email })} />;

  const logout = async () => {
    await api.logout().catch(() => {});
    setNotice("");
    setLeaving(false);
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== "brand" && q.queryKey[0] !== "config" });
    client.setQueryData(["me"], null);
  };
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  void prefs.theme;

  return (
    <div className="app">
      <aside className={cx("side", open && "open")}>
        <div className="side-top">
          <button type="button" className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Menu size={20} />
          </button>
          <BrandRow brand={brand} />
          <span className="cur">{page.label}</span>
        </div>
        <div className="side-menu">
          <nav className="side-nav" aria-label="Pages">
            <div className="tabs">
              <div className="tabs-title">Pages</div>
              {TABS.map((t) => (
                <button
                  key={t.path}
                  type="button"
                  className="tab"
                  aria-current={path === t.path ? "page" : undefined}
                  onClick={() => {
                    go(t.path);
                    setOpen(false);
                    setAdding(false);
                  }}
                >
                  <t.icon size={18} /> {t.label}
                </button>
              ))}
            </div>
          </nav>
          <div className="side-foot">
            <div className="who" title={me.data.email}>
              <span className="avatar" aria-hidden>
                {me.data.email[0]}
              </span>
              <span className="who-text">
                <b>Staff</b>
                <small>{me.data.email}</small>
              </span>
            </div>
            <div className="side-tools">
              <Tip label={dark ? "Switch to light mode" : "Switch to dark mode"}>
                <Button aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} icon={dark ? <Sun size={16} /> : <Moon size={16} />} onPress={() => setTheme(dark ? "light" : "dark")} />
              </Tip>
              <Button aria-label="Log out" icon={<LogOut size={16} />} onPress={() => setLeaving(true)}>
                <span className="btn-text">Log out</span>
              </Button>
            </div>
          </div>
        </div>
      </aside>

      <header className="page-head">
        <h1>{page.label}</h1>
        {path === "/" && <VerifyHead sheetUrl={config.data?.sheet_url ?? null} />}
        {path === "/people" && <PeopleHead onAdd={() => setAdding(true)} />}
        {path === "/databases" && <DatabasesHead onAdd={() => setAdding(true)} />}
      </header>
      <main className="page">
        {path === "/" && <Verify onShowShortcuts={showShortcuts} />}
        {path === "/people" && <People me={me.data.email} adding={adding} onDone={() => setAdding(false)} />}
        {path === "/databases" && <Databases adding={adding} onDone={() => setAdding(false)} />}
        {path === "/settings" && <Settings />}
      </main>

      <Sheet title="Log out?" open={leaving} onClose={() => setLeaving(false)}>
        <p className="muted">You will need to sign in with Google again to come back.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onPress={() => setLeaving(false)}>Cancel</Button>
          <Button variant="primary" onPress={logout}>
            Log out
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function BrandRow({ brand }: { brand: Brand }) {
  const [broken, setBroken] = useState("");
  return (
    <div className="brand-row">
      {brand.icon && broken !== brand.icon ? <img src={brand.icon} alt="" referrerPolicy="no-referrer" onError={() => setBroken(brand.icon)} /> : <span className="brand-dot" aria-hidden />}
      <b>{brand.name}</b>
    </div>
  );
}

type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; use_fedcm_for_prompt: boolean; use_fedcm_for_button: boolean }) => void;
  renderButton: (el: HTMLElement, o: { theme: string; size: string; width: number }) => void;
  prompt: () => void;
};
const google = () => (window as unknown as { google?: { accounts?: { id: GoogleId } } }).google?.accounts?.id;

function Login({ brand, clientId, notice, onLogin }: { brand: Brand; clientId?: string; notice: string; onLogin: (email: string) => void }) {
  const prefs = usePrefs();
  const slot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(notice);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let stop = false;
    const start = () => {
      const id = google();
      if (stop) return;
      if (!id) return void setTimeout(start, 100);
      id.initialize({
        client_id: clientId,
        use_fedcm_for_prompt: true,
        use_fedcm_for_button: true,
        callback: async (r) => {
          try {
            onLogin((await api.login(r.credential)).email);
          } catch (err) {
            setError((err as Error).message);
          }
        },
      });
      setReady(true);
      try {
        id.prompt();
      } catch {}
    };
    start();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  useEffect(() => {
    if (!ready || !slot.current) return;
    slot.current.innerHTML = "";
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    google()?.renderButton(slot.current, { theme: dark ? "filled_black" : "outline", size: "large", width: 300 });
  }, [ready, prefs.theme]);

  return (
    <div className="grid h-full place-items-center p-4">
      <div className="sect w-full max-w-sm justify-items-center text-center">
        <BrandRow brand={brand} />
        <p className="muted">Verification dashboard for the UC Berkeley Discord server. Access is limited to authorized staff.</p>
        <div ref={slot} className="flex min-h-11 justify-center" />
        {error && <p className="rounded-md bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
      </div>
    </div>
  );
}

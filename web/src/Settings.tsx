import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type ClassRole, type DiscordRole } from "./api";
import { useBrand } from "./brand";
import { ACTIONS, keyLabel, resetKeys, setAutoAdvance, setKey, setTheme, usePrefs, type Action, type Theme } from "./prefs";
import { Button, cx, inputClass, useToast } from "./ui";

export function Settings() {
  const brand = useBrand();
  const roles = useQuery({ queryKey: ["class-roles"], queryFn: api.classRoles });
  return (
    <div className="panel">
      <h2 className="group-title">Personal, saved on this device only</h2>
      <Appearance />
      <Shortcuts />
      <h2 className="group-title">Site-wide, for all staff</h2>
      <NameAndLogo key={brand.name ? "loaded" : "loading"} />
      {roles.data && <ClassRoles saved={roles.data.roles} discord={roles.data.discord_roles} />}
    </div>
  );
}

function Appearance() {
  const prefs = usePrefs();
  return (
    <section className="sect">
      <h2>Preferences</h2>
      <div className="flex items-center justify-between gap-3">
        <span>Theme</span>
        <div role="radiogroup" aria-label="Theme" className="seg">
          {(["system", "light", "dark"] as Theme[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={prefs.theme === t} onClick={() => setTheme(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-3">
        After marking an entry, go to the next unverified one
        <input type="checkbox" checked={prefs.autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} className="size-5 shrink-0 accent-(--accent)" />
      </label>
    </section>
  );
}

function Shortcuts() {
  const prefs = usePrefs();
  const toast = useToast();
  const [listening, setListening] = useState<Action | null>(null);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key !== "Escape") setKey(listening, e.key);
      setListening(null);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [listening]);

  return (
    <section className="sect">
      <h2>Keyboard shortcuts</h2>
      <p className="muted">They work on the Verify page. Press a key on the right to change it.</p>
      <ul className="-my-1">
        {(Object.keys(ACTIONS) as Action[]).map((a) => (
          <li key={a} className="flex min-h-11 items-center justify-between gap-3 border-b border-line-soft last:border-0">
            <span>{ACTIONS[a]}</span>
            <button
              type="button"
              aria-label={`Change the key for ${ACTIONS[a]}`}
              onClick={() => setListening(a)}
              className={cx(
                "h-8 min-w-12 rounded-md border px-3 font-mono text-[13px] font-semibold",
                listening === a ? "border-accent text-accent" : "border-line bg-sunken hover:border-muted",
              )}
            >
              {listening === a ? "Press a key" : keyLabel(prefs.keys[a])}
            </button>
          </li>
        ))}
      </ul>
      <div>
        <Button
          onPress={() => {
            resetKeys();
            toast("Shortcuts reset", "ok");
          }}
        >
          Reset shortcuts
        </Button>
      </div>
    </section>
  );
}

function NameAndLogo() {
  const live = useBrand();
  const client = useQueryClient();
  const [name, setName] = useState(live.name);
  const [icon, setIcon] = useState(live.icon);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const dirty = name.trim() !== live.name || icon.trim() !== live.icon;

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      client.setQueryData(["brand"], await api.setBrand({ name: name.trim(), icon: icon.trim() }));
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="sect">
      <h2>Name and logo</h2>
      <p className="muted">Shown on the login page, the sidebar and the browser tab.</p>
      <label className="grid gap-1.5 font-medium">
        Name
        <input value={name} maxLength={40} onChange={(e) => (setName(e.target.value), setSaved(false))} className={inputClass} />
      </label>
      <label className="grid gap-1.5 font-medium">
        Logo link
        <span className="flex items-center gap-3">
          <input value={icon} maxLength={500} inputMode="url" onChange={(e) => (setIcon(e.target.value), setSaved(false))} className={inputClass} />
          {live.icon && <img src={live.icon} alt="Current logo" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-md border border-line object-cover" />}
        </span>
        <small className="muted font-normal">An https link to an image. Leave empty for no logo.</small>
      </label>
      {error && <p className="rounded-md bg-bad/10 px-3 py-2 text-bad">{error}</p>}
      <div className="flex items-center gap-3">
        <Button variant="primary" icon={<Check size={16} />} busy={saving} isDisabled={!dirty || !name.trim()} onPress={save}>
          Save
        </Button>
        {saved && !dirty && <span className="muted">Saved.</span>}
      </div>
    </section>
  );
}

function ClassRoles({ saved, discord }: { saved: ClassRole[]; discord: DiscordRole[] }) {
  const client = useQueryClient();
  const [rows, setRows] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(rows) !== JSON.stringify(saved);
  const edit = (i: number, change: Partial<ClassRole>) => (setRows(rows.map((r, j) => (j === i ? { ...r, ...change } : r))), setDone(false));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await api.setClassRoles(rows.map((r) => ({ name: r.name.trim(), role_id: r.role_id })));
      setRows(res.roles);
      client.setQueryData(["class-roles"], { roles: res.roles, discord_roles: discord });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="sect">
      <h2>Class roles</h2>
      <p className="muted">The roles staff can give a student, in the order they are offered. Each one gives the Discord role chosen beside it.</p>
      {discord.length === 0 && <p className="rounded-md bg-warn/10 px-3 py-2 text-warn">The bot is not connected, so Discord roles cannot be listed right now.</p>}
      <ul className="grid gap-2">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-2 gap-y-1">
            <input aria-label="Name" value={r.name} maxLength={60} onChange={(e) => edit(i, { name: e.target.value })} className={inputClass} />
            <select aria-label={`Discord role for ${r.name}`} value={r.role_id} onChange={(e) => edit(i, { role_id: e.target.value })} className={inputClass}>
              <option value="">Role with the same name</option>
              {r.role_id && !discord.some((d) => d.id === r.role_id) && <option value={r.role_id}>Role {r.role_id}</option>}
              {discord.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <Button variant="quiet" aria-label={`Remove ${r.name}`} isDisabled={rows.length === 1} icon={<Trash2 size={16} />} onPress={() => (setRows(rows.filter((_, j) => j !== i)), setDone(false))} />
            {discord.length > 0 && !r.role_id && r.name.trim() && !discord.some((d) => d.name === r.name.trim()) && (
              <p className="col-span-3 text-[13px] text-warn">No Discord role is named {r.name.trim()}. Choose one, or this role cannot be given.</p>
            )}
          </li>
        ))}
      </ul>
      <div>
        <Button icon={<Plus size={16} />} onPress={() => (setRows([...rows, { name: "", role_id: "" }]), setDone(false))}>
          Add class role
        </Button>
      </div>
      {error && <p className="rounded-md bg-bad/10 px-3 py-2 text-bad">{error}</p>}
      <div className="flex items-center gap-3">
        <Button variant="primary" icon={<Check size={16} />} busy={saving} isDisabled={!dirty || rows.some((r) => !r.name.trim())} onPress={save}>
          Save
        </Button>
        {done && !dirty && <span className="muted">Saved.</span>}
      </div>
    </section>
  );
}

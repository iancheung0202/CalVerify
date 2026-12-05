import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ExternalLink, FastForward, Pencil, Search, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, type Entry, type Profile, type SearchResult } from "./api";
import { actionFor, getPrefs, setAutoAdvance, setTheme, usePrefs } from "./prefs";
import { Button, Card, cx, Highlight, inputClass, Sheet, Spinner, Tip, useToast } from "./ui";

const GREEN = "#d9ead3";
const YELLOW = "#fff2cc";
const RED = "#f4cccc";

function status(color: string | null) {
  const c = color?.toLowerCase();
  if (c === GREEN) return { label: "Verified", tone: "text-ok bg-ok/12" };
  if (c === YELLOW) return { label: "Not found", tone: "text-warn bg-warn/12" };
  if (c === RED) return { label: "Banned", tone: "text-bad bg-bad/12" };
  if (c) return { label: "Marked in sheet", tone: "text-muted bg-sunken" };
  return { label: "Unverified", tone: "text-muted bg-sunken" };
}

const FIELDS = ["name", "email", "student_id", "discord_username", "graduating_class", "notes"] as const;

function guessRole(graduatingClass: string, roles: string[]) {
  const text = graduatingClass.toLowerCase();
  const year = text.match(/\b(20\d{2})\b/)?.[1];
  if (!year) return "";
  const role = text.includes("transfer") ? `Transfer Class of ${year}` : `Class of ${year}`;
  return roles.includes(role) ? role : "";
}

export function VerifyHead({ sheetUrl }: { sheetUrl: string | null }) {
  const { data: entries } = useQuery({ queryKey: ["entries"], queryFn: async () => (await api.entries()).entries });
  const count = (color: string | null) => entries?.filter((e) => (e.background_color?.toLowerCase() ?? null) === color).length ?? 0;
  return (
    <>
      {entries && (
        <ul className="stats" aria-label="Summary">
          <li><b>{count(null)}</b> unverified</li>
          <li><b>{count(GREEN)}</b> verified</li>
          <li><b>{count(YELLOW)}</b> not found</li>
          <li><b>{count(RED)}</b> banned</li>
        </ul>
      )}
      {sheetUrl && (
        <div className="page-acts">
          <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium hover:bg-sunken">
            Open sheet <ExternalLink size={15} />
          </a>
        </div>
      )}
    </>
  );
}

export function Verify({ onShowShortcuts }: { onShowShortcuts: () => void }) {
  const toast = useToast();
  const prefs = usePrefs();
  const client = useQueryClient();
  const { data: entries = [], isLoading } = useQuery({ queryKey: ["entries"], queryFn: async () => (await api.entries()).entries });

  const [idx, setIdx] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [filter, setFilter] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dialog, showDialog] = useState<"verify" | "notes" | "username" | null>(null);
  // Read by the shortcut handler, which can fire before React has painted a dialog closing.
  const dialogOpen = useRef(false);
  const setDialog = (d: typeof dialog) => {
    dialogOpen.current = d !== null;
    showDialog(d);
  };

  const matches = useMemo(() => {
    const q = filter.toLowerCase();
    return q ? entries.filter((e) => FIELDS.some((f) => e[f]?.toLowerCase().includes(q))) : [];
  }, [entries, filter]);
  const searching = matches.length > 0;
  const entry: Entry | undefined = entries[Math.min(idx, entries.length - 1)];

  const patch = useCallback(
    (row: number, change: Partial<Entry>) =>
      client.setQueryData<Entry[]>(["entries"], (list) => list?.map((e) => (e.row_index === row ? { ...e, ...change } : e))),
    [client],
  );

  const goMatch = (i: number) => {
    setMatchIdx(i);
    setIdx(entries.findIndex((e) => e.row_index === matches[i].row_index));
  };
  const step = (delta: number) => {
    if (searching) {
      const next = matchIdx + delta;
      if (next >= 0 && next < matches.length) goMatch(next);
    } else setIdx((i) => Math.max(0, Math.min(entries.length - 1, i + delta)));
  };
  // Next or previous entry with no colour, wrapping around once.
  const jump = (delta: number, quiet = false) => {
    const list = searching ? matches : entries;
    const from = searching ? matchIdx : idx;
    for (let n = 1; n < list.length; n++) {
      const i = (from + delta * n + list.length * n) % list.length;
      if (!list[i].background_color) return searching ? goMatch(i) : setIdx(i);
    }
    if (!quiet) toast("No more unverified entries");
  };
  const advance = () => getPrefs().autoAdvance && jump(1);

  const applyFilter = (e: FormEvent) => {
    e.preventDefault();
    const q = filterText.trim();
    const found = q ? entries.filter((x) => FIELDS.some((f) => x[f]?.toLowerCase().includes(q.toLowerCase()))) : [];
    if (q && found.length === 0) {
      setFilter("");
      toast("No matching submissions found");
      return;
    }
    setFilter(q);
    setMatchIdx(0);
    if (found.length) setIdx(entries.findIndex((x) => x.row_index === found[0].row_index));
  };
  const clearFilter = () => {
    setFilterText("");
    setFilter("");
  };

  const mark = async (row: number, color: string, discordId?: string) => {
    setBusy(true);
    try {
      await api.setColor(row, color, discordId);
      patch(row, { background_color: color, ...(discordId ? { discord_user_id: discordId } : {}) });
      return true;
    } catch (err) {
      toast((err as Error).message, "bad");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const markAndAdvance = async (color: string, label: string) => {
    if (entry && (await mark(entry.row_index, color))) {
      toast(`Marked ${label}`, "ok");
      advance();
    }
  };
  const openVerify = () => {
    if (!entry) return;
    if (!entry.discord_username) toast("This entry has no Discord username", "bad");
    else setDialog("verify");
  };

  // Database search, tied to the entry on screen.
  const [dbText, setDbText] = useState("");
  const [db, setDb] = useState<{ loading: boolean; data: SearchResult | null; error: string }>({ loading: false, data: null, error: "" });
  const seq = useRef(0);
  const runSearch = useCallback(async (q: string, fallback?: string) => {
    const mine = ++seq.current;
    setDbText(q);
    setDb({ loading: true, data: null, error: "" });
    try {
      const data = await api.search(q);
      if (mine !== seq.current) return;
      if (Object.keys(data.results).length === 0 && fallback) return runSearch(fallback);
      setDb({ loading: false, data, error: "" });
    } catch {
      if (mine === seq.current) setDb({ loading: false, data: null, error: "Search failed. Try again." });
    }
  }, []);
  const row = entry?.row_index;
  useEffect(() => {
    const e = entries.find((x) => x.row_index === row);
    if (e?.email) runSearch(e.email, e.student_id || undefined);
    // Only when the entry on screen changes, not when its fields are edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, runSearch]);

  const keys = useRef({ step, jump, openVerify, setDialog });
  keys.current = { step, jump, openVerify, setDialog };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (dialogOpen.current) return;
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const action = actionFor(e.key);
      if (!action) return;
      e.preventDefault();
      const k = keys.current;
      if (action === "nextEntry") k.step(1);
      else if (action === "prevEntry") k.step(-1);
      else if (action === "nextUnverified") k.jump(1);
      else if (action === "prevUnverified") k.jump(-1, true);
      else if (action === "openModal") k.openVerify();
      else if (action === "editNotes") k.setDialog("notes");
      else if (action === "toggleAutoAdvance") {
        const on = !getPrefs().autoAdvance;
        setAutoAdvance(on);
        toast(on ? "Auto advance on" : "Auto advance off");
      } else if (action === "toggleTheme") {
        const next = ({ system: "light", light: "dark", dark: "system" } as const)[getPrefs().theme];
        setTheme(next);
        toast(`Theme ${next}`);
      } else if (action === "showHelp") onShowShortcuts();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onShowShortcuts, toast]);

  const st = status(entry?.background_color ?? null);
  const position = searching ? matchIdx : idx;
  const total = searching ? matches.length : entries.length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Card
        title="Submission"
        className="lg:sticky lg:top-5 lg:self-start"
        aside={
          entry && (
            <div className="flex items-center gap-2">
              {prefs.autoAdvance && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                  <FastForward size={12} /> Auto advance
                </span>
              )}
              <span className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", st.tone)}>{st.label}</span>
            </div>
          )
        }
      >
        <form onSubmit={applyFilter} className="flex gap-2 border-b border-line-soft p-3">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-2.5 text-muted" />
            <input aria-label="Search submissions" placeholder="Search submissions" value={filterText} onChange={(e) => setFilterText(e.target.value)} className={cx(inputClass, "pl-9")} />
          </div>
          <Button type="submit">Search</Button>
          {(filter || filterText) && <Button variant="quiet" aria-label="Clear search" icon={<X size={16} />} onPress={clearFilter} />}
        </form>

        {isLoading ? (
          <Spinner label="Loading submissions" />
        ) : !entry ? (
          <p className="p-6 text-center text-sm text-muted">No submissions yet.</p>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-line-soft p-3">
              <div className="flex gap-1">
                <Tip label="Previous unverified">
                  <Button aria-label="Previous unverified" icon={<ChevronsLeft size={18} />} onPress={() => jump(-1, true)} />
                </Tip>
                <Tip label="Previous">
                  <Button aria-label="Previous" icon={<ChevronLeft size={18} />} isDisabled={position === 0} onPress={() => step(-1)} />
                </Tip>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted">
                {searching ? (
                  <span className="tabular-nums">
                    Match {matchIdx + 1} of {matches.length}
                  </span>
                ) : (
                  <>
                    <IndexInput value={idx + 1} max={entries.length} onChange={(n) => setIdx(n - 1)} />
                    <span className="whitespace-nowrap tabular-nums">of {entries.length}</span>
                  </>
                )}
              </div>
              <div className="flex gap-1">
                <Tip label="Next">
                  <Button aria-label="Next" icon={<ChevronRight size={18} />} isDisabled={position >= total - 1} onPress={() => step(1)} />
                </Tip>
                <Tip label="Next unverified">
                  <Button aria-label="Next unverified" icon={<ChevronsRight size={18} />} onPress={() => jump(1)} />
                </Tip>
              </div>
            </div>

            <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 px-4 py-3 text-sm">
              <Field label="Name" value={entry.name} q={filter} />
              <Field label="Email" value={entry.email} q={filter} action={<LookUp label="Search email in database" onPress={() => runSearch(entry.email)} />} />
              <Field
                label="Student ID"
                value={entry.student_id}
                q={filter}
                action={<LookUp label="Search student ID in database" onPress={() => runSearch(entry.student_id)} />}
              />
              <Field
                label="Discord"
                value={entry.discord_username}
                q={filter}
                action={
                  <Tip label="Edit Discord username">
                    <Button variant="quiet" aria-label="Edit Discord username" icon={<Pencil size={15} />} onPress={() => setDialog("username")} />
                  </Tip>
                }
              />
              {entry.discord_user_id && <Field label="Discord ID" value={entry.discord_user_id} q="" mono />}
              <Field label="Class" value={entry.graduating_class} q={filter} />
              {entry.notes && <Field label="Notes" value={entry.notes} q={filter} />}
            </dl>

            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 border-t border-line-soft p-3">
              <Button variant="primary" className="px-2" icon={<Check size={16} className="max-sm:hidden" />} isDisabled={busy} onPress={openVerify}>
                Verify
              </Button>
              <Button className="whitespace-nowrap px-2 sm:px-2.5" isDisabled={busy} onPress={() => markAndAdvance(YELLOW, "not found")}>
                Not found
              </Button>
              <Button variant="danger" className="whitespace-nowrap px-2 sm:px-2.5" isDisabled={busy} onPress={() => markAndAdvance(RED, "banned")}>
                Banned
              </Button>
              <Button className="whitespace-nowrap px-2 sm:px-2.5" isDisabled={busy} onPress={() => setDialog("notes")}>
                Notes
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card title="Student database">
        <form
          className="flex gap-2 border-b border-line-soft p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (dbText.trim()) runSearch(dbText.trim());
          }}
        >
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-2.5 text-muted" />
            <input aria-label="Search student records" placeholder="Search student records" value={dbText} onChange={(e) => setDbText(e.target.value)} className={cx(inputClass, "pl-9")} autoComplete="off" />
          </div>
          <Button type="submit">Search</Button>
          {dbText && (
            <Button
              variant="quiet"
              aria-label="Clear"
              icon={<X size={16} />}
              onPress={() => {
                seq.current++;
                setDbText("");
                setDb({ loading: false, data: null, error: "" });
              }}
            />
          )}
        </form>
        <div className="min-h-40 p-3">
          {db.loading ? <Spinner label="Searching" /> : db.error ? <p className="p-6 text-center text-sm text-bad">{db.error}</p> : db.data && <Results data={db.data} />}
        </div>
      </Card>

      {entry && dialog === "verify" && (
        <VerifyDialog
          entry={entry}
          onClose={() => setDialog(null)}
          onUsername={(name) => patch(entry.row_index, { discord_username: name })}
          onVerified={async (discordId, role) => {
            setDialog(null);
            if (await mark(entry.row_index, GREEN, discordId)) {
              toast(role ? `Verified as ${role}` : "Verified without a role", "ok");
              advance();
            }
          }}
        />
      )}
      {entry && dialog === "notes" && (
        <TextDialog
          title="Notes"
          initial={entry.notes}
          multiline
          onClose={() => setDialog(null)}
          onSave={async (text) => {
            await api.setNotes(entry.row_index, text);
            patch(entry.row_index, { notes: text });
            toast("Notes saved", "ok");
          }}
        />
      )}
      {entry && dialog === "username" && (
        <TextDialog
          title="Discord username"
          initial={entry.discord_username}
          onClose={() => setDialog(null)}
          onSave={async (text) => {
            await api.setUsername(entry.row_index, text.trim());
            patch(entry.row_index, { discord_username: text.trim() });
            toast("Discord username saved", "ok");
          }}
        />
      )}
    </div>
  );
}

function IndexInput({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = parseInt(text, 10);
    if (n >= 1 && n <= max) onChange(n);
    else setText(String(value));
  };
  return (
    <input
      aria-label="Entry number"
      inputMode="numeric"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-8 w-14 rounded-md border border-line bg-surface px-2 text-center text-sm tabular-nums text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
    />
  );
}

function LookUp({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tip label={label}>
      <Button variant="quiet" aria-label={label} icon={<Search size={15} />} onPress={onPress} />
    </Tip>
  );
}

function Field({ label, value, q, action, mono }: { label: string; value: string; q: string; action?: ReactNode; mono?: boolean }) {
  return (
    <>
      <dt className="py-1.5 text-muted">{label}</dt>
      <dd className={cx("min-w-0 break-words py-1.5 font-medium", mono && "font-mono text-[13px]")}>{value ? <Highlight text={value} query={q} /> : "—"}</dd>
      <div className="flex h-9 w-9 items-center">{action}</div>
    </>
  );
}

function Results({ data }: { data: SearchResult }) {
  const files = Object.entries(data.results);
  if (files.length === 0) return <p className="p-6 text-center text-sm text-muted">No results. Try a name, email or student ID.</p>;
  const total = data.total_matches ?? 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-sm text-muted">
        {total} {total === 1 ? "result" : "results"} in {data.total_database_rows.toLocaleString()} rows
      </p>
      {files.map(([name, file]) => (
        <ResultGroup key={name} name={name} file={file} query={data.query} />
      ))}
    </div>
  );
}

function ResultGroup({ name, file, query }: { name: string; file: SearchResult["results"][string]; query: string }) {
  const [open, setOpen] = useState(true);
  const cols = file.rows.length ? Object.keys(file.rows[0]) : [];
  const synced = new Date(file.last_modified_iso);
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 bg-sunken px-3 py-2 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ChevronDown size={16} className={cx("shrink-0 transition-transform", !open && "-rotate-90")} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name.replace(/\.csv$/i, "")}</span>
            <span className="block text-xs text-muted">Synced {isNaN(+synced) ? "unknown" : synced.toLocaleString()}</span>
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs font-medium tabular-nums text-muted">
          {file.match_count > file.rows.length ? `${file.rows.length} of ${file.match_count}` : file.match_count}
        </span>
      </button>
      {open && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c} className="whitespace-nowrap border-t border-line-soft px-3 py-2 font-semibold text-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {file.rows.map((r, i) => (
                <tr key={i} className="hover:bg-sunken">
                  {cols.map((c) => (
                    <td key={c} className="whitespace-nowrap border-t border-line-soft px-3 py-2">
                      {r[c] === null || r[c] === "" ? "—" : <Highlight text={String(r[c])} query={query} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {file.match_count > file.rows.length && (
            <p className="border-t border-line-soft px-3 py-2 text-xs text-muted">
              Showing the first {file.rows.length} of {file.match_count}. Refine the search to narrow it down.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function TextDialog({
  title, initial, multiline, onClose, onSave,
}: { title: string; initial: string; multiline?: boolean; onClose: () => void; onSave: (text: string) => Promise<void> }) {
  const toast = useToast();
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(text);
      onClose();
    } catch (err) {
      toast((err as Error).message, "bad");
      setSaving(false);
    }
  };
  return (
    <Sheet title={title} open onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {multiline ? (
          <textarea
            aria-label={title}
            autoFocus
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && submit(e)}
            className={cx(inputClass, "h-auto py-2")}
          />
        ) : (
          <input aria-label={title} autoFocus value={text} onChange={(e) => setText(e.target.value)} className={inputClass} autoComplete="off" />
        )}
        <div className="flex justify-end gap-2">
          <Button onPress={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={saving}>
            Save
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function VerifyDialog({
  entry, onClose, onUsername, onVerified,
}: { entry: Entry; onClose: () => void; onUsername: (name: string) => void; onVerified: (discordId: string | undefined, role: string | null) => void }) {
  const toast = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);
  const { data: roleList } = useQuery({ queryKey: ["class-roles"], queryFn: api.classRoles });
  const roles = useMemo(() => roleList?.roles.map((r) => r.name) ?? [], [roleList]);
  const [role, setRole] = useState("");
  const guessed = useRef(false);
  useEffect(() => {
    if (guessed.current || !roles.length) return;
    guessed.current = true;
    setRole((r) => r || guessRole(entry.graduating_class, roles));
  }, [roles, entry.graduating_class]);
  const [welcome, setWelcome] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10000);
    api
      .profile(entry.discord_username, ctl.signal)
      .then(async (res) => {
        if (!res.success || !res.profile) return setProblem(res.message || "Discord user not found");
        const p = res.profile;
        setProfile(p);
        if (p.existing_class_role) {
          setRole(p.existing_class_role);
          toast(`Already has ${p.existing_class_role}`);
        }
        if (p.username && p.username.toLowerCase() !== entry.discord_username.replace(/^@/, "").toLowerCase()) {
          await api.setUsername(entry.row_index, p.username).then(() => onUsername(p.username), () => {});
        }
      })
      .catch((err) => setProblem(err.name === "AbortError" ? "Timed out. The Discord bot may not be connected." : "Could not load the Discord profile."))
      .finally(() => {
        clearTimeout(timer);
        setLoading(false);
      });
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
    // The dialog is mounted once per entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async () => {
    if (!profile || !role || assigning) return;
    setAssigning(true);
    setError("");
    try {
      const res = await api.assignRole(profile.user_id, role, welcome);
      if (!res.success) throw new Error(res.message || "Failed to assign role");
      onVerified(profile.user_id, role);
    } catch (err) {
      setError((err as Error).message);
      setAssigning(false);
    }
  };

  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (e.key === "Enter" && tag !== "BUTTON" && tag !== "SELECT") confirmRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const active = profile && ([["Desktop", profile.desktop_status], ["Mobile", profile.mobile_status], ["Web", profile.web_status]] as const)
    .filter(([, s]) => s && s !== "offline").map(([n, s]) => `${n} ${s}`).join(", ");

  return (
    <Sheet title="Verify student" open onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex min-h-56 flex-col items-center justify-center rounded-lg bg-sunken p-4 text-center">
          {loading ? (
            <Spinner label="Loading Discord profile" />
          ) : profile ? (
            <>
              <div className="relative size-24">
                <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="size-24 rounded-full object-cover" />
                {profile.avatar_decoration && <img src={profile.avatar_decoration} alt="" referrerPolicy="no-referrer" className="absolute -inset-2 size-28 max-w-none" />}
                <span
                  title={profile.raw_status}
                  className={cx(
                    "absolute bottom-1 right-1 size-5 rounded-full border-4 border-sunken",
                    profile.raw_status === "online" ? "bg-ok" : profile.raw_status === "idle" ? "bg-warn" : profile.raw_status === "dnd" ? "bg-bad" : "bg-muted",
                  )}
                />
              </div>
              <p className="mt-3 text-base font-semibold">{profile.display_name || profile.username}</p>
              <p className="text-sm text-muted">@{profile.username}</p>
              <dl className="mt-3 grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-left text-xs">
                {profile.created_at && <><dt className="text-muted">Account created</dt><dd>{new Date(profile.created_at).toLocaleDateString()}</dd></>}
                {profile.joined_at && <><dt className="text-muted">Joined server</dt><dd>{new Date(profile.joined_at).toLocaleDateString()}</dd></>}
                {active && <><dt className="text-muted">Active</dt><dd>{active}</dd></>}
              </dl>
              <div className="mt-3 flex flex-wrap justify-center gap-1">
                {(profile.roles.length ? profile.roles : ["No roles"]).map((r) => (
                  <span key={r} className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs">
                    {r}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="size-24 rounded-full border border-dashed border-line" />
              <p className="mt-3 text-sm font-semibold text-bad">Discord user not found</p>
              <p className="mt-1 text-sm text-muted">{problem}</p>
            </>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Class role
            <select value={role} onChange={(e) => setRole(e.target.value)} disabled={assigning} className={inputClass}>
              <option value="">Select a role</option>
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={welcome} onChange={(e) => setWelcome(e.target.checked)} className="size-4 accent-(--accent)" />
            Send server welcome message
          </label>
          {error && <p className="rounded-md bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
          <div className="mt-auto flex flex-col gap-2">
            <Button variant="primary" autoFocus icon={<Check size={16} />} busy={assigning} isDisabled={!profile || !role} onPress={confirm}>
              Confirm
            </Button>
            <Button isDisabled={assigning} onPress={() => onVerified(profile?.user_id, null)}>
              Verify without roles
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

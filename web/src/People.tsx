import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { Button, Card, inputClass, Sheet, Spinner, useToast } from "./ui";

const OWNER = "iancheung@berkeley.edu";

export function PeopleHead({ onAdd }: { onAdd: () => void }) {
  const { data } = useQuery({ queryKey: ["roles"], queryFn: api.roles });
  const n = data ? new Set([OWNER, ...data.emails]).size : 0;
  return (
    <>
      {data && (
        <ul className="stats" aria-label="Summary">
          <li><b>{n}</b> staff</li>
        </ul>
      )}
      <div className="page-acts">
        <Button variant="primary" icon={<Plus size={16} />} onPress={onAdd}>
          Add staff
        </Button>
      </div>
    </>
  );
}

export function People({ me, adding: open, onDone }: { me: string; adding: boolean; onDone: () => void }) {
  const toast = useToast();
  const client = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["roles"], queryFn: api.roles });
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emails = [OWNER, ...(data?.emails ?? []).filter((e) => e !== OWNER)];
  const reload = () => client.invalidateQueries({ queryKey: ["roles"] });

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    try {
      await api.addRole(email.trim());
      setEmail("");
      onDone();
      toast("Staff added", "ok");
      await reload();
    } catch (err) {
      toast((err as Error).message, "bad");
    } finally {
      setAdding(false);
    }
  };
  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeRole(removing);
      toast("Staff removed", "ok");
      setRemoving(null);
      await reload();
    } catch (err) {
      toast((err as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <Card title="Staff">
        {isLoading ? (
          <Spinner label="Loading" />
        ) : (
          <ul>
            {emails.map((e) => (
              <li key={e} className="flex min-h-12 items-center justify-between gap-3 border-b border-line-soft px-4 last:border-0">
                <span className="min-w-0 truncate text-sm">{e}</span>
                {e === OWNER ? (
                  <span className="rounded-full bg-sunken px-2.5 py-1 text-xs font-medium text-muted">Owner</span>
                ) : e === me ? (
                  <span className="rounded-full bg-sunken px-2.5 py-1 text-xs font-medium text-muted">You</span>
                ) : (
                  <Button variant="danger" className="h-8" onPress={() => setRemoving(e)}>
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Sheet title="Add staff" open={open} onClose={onDone}>
        <form onSubmit={add} className="flex flex-col gap-4">
          <p className="muted">They can log in with this Google account and do everything you can.</p>
          <label className="grid gap-1.5 font-medium">
            Google email
            <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} autoComplete="off" />
          </label>
          <div className="flex justify-end gap-2">
            <Button onPress={onDone}>Cancel</Button>
            <Button type="submit" variant="primary" busy={adding}>
              Add
            </Button>
          </div>
        </form>
      </Sheet>
      <Sheet title="Remove staff" open={!!removing} onClose={() => setRemoving(null)}>
        <p className="text-sm">{removing} loses access immediately.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onPress={() => setRemoving(null)}>Cancel</Button>
          <Button variant="danger" busy={busy} onPress={remove}>
            Remove
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

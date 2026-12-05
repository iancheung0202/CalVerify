import { Loader2, X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
  Tooltip as AriaTooltip,
  TooltipTrigger,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

type Variant = "primary" | "quiet" | "outline" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  outline: "border border-line bg-surface text-text hover:bg-sunken",
  quiet: "text-text hover:bg-sunken",
  danger: "border border-line bg-surface text-bad hover:bg-sunken",
};

export function Button({
  variant = "outline",
  busy,
  icon,
  className,
  children,
  ...props
}: Omit<AriaButtonProps, "children" | "className"> & { variant?: Variant; busy?: boolean; icon?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <AriaButton
      {...props}
      isDisabled={props.isDisabled || busy}
      className={cx(
        "inline-flex h-9 shrink-0 cursor-default items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors",
        "disabled:opacity-45",
        variants[variant],
        !children && "w-9 px-0",
        className,
      )}
    >
      {busy ? <Loader2 size={16} className="animate-[spin_0.8s_linear_infinite]" /> : icon}
      {children}
    </AriaButton>
  );
}

export function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <TooltipTrigger delay={400} closeDelay={0}>
      {children}
      <AriaTooltip offset={6} className="rounded-md bg-text px-2 py-1 text-xs text-bg shadow-pop">
        {label}
      </AriaTooltip>
    </TooltipTrigger>
  );
}

export function Sheet({
  title,
  open,
  onClose,
  wide,
  children,
}: { title: string; open: boolean; onClose: () => void; wide?: boolean; children: ReactNode }) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      isDismissable
      className="fixed inset-0 z-40 flex items-end justify-center bg-scrim p-0 animate-[fade_160ms_ease-out] sm:items-center sm:p-6"
    >
      <Modal
        className={cx(
          "max-h-[92dvh] w-full overflow-auto rounded-t-xl border border-line bg-surface shadow-pop animate-[pop_200ms_cubic-bezier(0.23,1,0.32,1)] sm:rounded-xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
      >
        <Dialog className="outline-none">
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-3">
            <Heading slot="title" className="text-base font-semibold">
              {title}
            </Heading>
            <Button variant="quiet" aria-label="Close" icon={<X size={18} />} onPress={onClose} />
          </div>
          <div className="p-5">{children}</div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function Card({ title, aside, children, className }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("flex min-h-0 flex-col rounded-xl border border-line bg-surface", className)}>
      {title && (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line-soft px-4 py-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export const inputClass =
  "h-9 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-sm text-text outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/25";

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
      <Loader2 size={18} className="animate-[spin_0.8s_linear_infinite]" />
      {label}
    </div>
  );
}

type ToastKind = "ok" | "bad" | "info";
type ToastItem = { id: number; text: string; kind: ToastKind };
const ToastContext = createContext<(text: string, kind?: ToastKind) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setItems((list) => [...list.slice(-3), { id, text, kind }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop animate-[pop_200ms_cubic-bezier(0.23,1,0.32,1)]"
          >
            <span className={cx("size-2 shrink-0 rounded-full", t.kind === "ok" ? "bg-ok" : t.kind === "bad" ? "bg-bad" : "bg-accent")} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const out: ReactNode[] = [];
  let at = 0;
  for (let i = lower.indexOf(q); i !== -1; i = lower.indexOf(q, at)) {
    out.push(text.slice(at, i), <mark key={i}>{text.slice(i, i + q.length)}</mark>);
    at = i + q.length;
  }
  out.push(text.slice(at));
  return <>{out}</>;
}

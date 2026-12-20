"use client";

import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox, Loader2, Search, X } from "lucide-react";
import { cn, initials, avatarTone } from "@/lib/utils";
import type { ClassValue } from "@/lib/clsx";

// ------------------------------------------------------------------ Button

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  loading?: boolean;
}

const buttonStyles: Record<ButtonVariant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 shadow-sm",
  secondary: "bg-ink text-cream hover:bg-brand-950",
  outline: "border border-line bg-white text-ink hover:border-brand-400 hover:text-brand-800",
  ghost: "text-ink-soft hover:bg-stone-100 hover:text-ink",
  danger: "bg-red-700 text-white hover:bg-red-800",
};

export function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" ? "px-3 py-1.5 text-[13px]" : "px-4 py-2.5 text-sm",
        buttonStyles[variant],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

// ------------------------------------------------------------------- Badge

type BadgeTone = "brand" | "amber" | "red" | "sky" | "stone" | "violet";

const badgeTones: Record<BadgeTone, string> = {
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  sky: "bg-sky-50 text-sky-800 ring-sky-200",
  stone: "bg-stone-100 text-stone-600 ring-stone-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
};

export function Badge({ tone = "stone", className, children, dot }: { tone?: BadgeTone; className?: ClassValue; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", badgeTones[tone], className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/** Domain status → presentation. Centralised so every portal agrees. */
const STATUS_MAP: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "brand" },
  "on-leave": { label: "On leave", tone: "amber" },
  inactive: { label: "Inactive", tone: "stone" },
  archived: { label: "Archived", tone: "stone" },
  upcoming: { label: "Upcoming", tone: "sky" },
  pending: { label: "Pending review", tone: "amber" },
  "pending-review": { label: "Awaiting review", tone: "amber" },
  approved: { label: "Approved", tone: "brand" },
  "revision-requested": { label: "Revision requested", tone: "amber" },
  rejected: { label: "Rejected", tone: "red" },
  completed: { label: "Completed", tone: "brand" },
  overdue: { label: "Overdue", tone: "red" },
  draft: { label: "Draft", tone: "stone" },
  submitted: { label: "Submitted", tone: "sky" },
  published: { label: "Published", tone: "brand" },
  proposal: { label: "Proposal", tone: "violet" },
  mid: { label: "In progress", tone: "sky" },
  final: { label: "Final stage", tone: "amber" },
  admin: { label: "Admin created", tone: "stone" },
  proposed: { label: "Proposed", tone: "violet" },
  pendingreview: { label: "Awaiting review", tone: "amber" },
};

export function StatusBadge({ status, className }: { status: string; className?: ClassValue }) {
  const normalized = status.trim().toLowerCase();
  const entry = STATUS_MAP[normalized] ?? STATUS_MAP[status] ?? { label: status, tone: "stone" as BadgeTone };
  return (
    <Badge tone={entry.tone} className={className} dot>
      {entry.label}
    </Badge>
  );
}

// -------------------------------------------------------------------- Card

export function Card({ className, children, hover }: { className?: ClassValue; children: ReactNode; hover?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-white shadow-card",
        hover && "transition-all duration-300 hover:-translate-y-1 hover:shadow-lift",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
      <div>
        <h3 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

// -------------------------------------------------------------------- Form

export function Field({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-ink">
        {label}
        {required ? <span className="text-xs font-normal text-red-600">required</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-ink-soft">{hint}</span> : null}
    </label>
  );
}

const inputBase =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-stone-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-stone-50";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBase, className)} {...rest} />;
}

export function Textarea({ className, rows = 4, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(inputBase, "resize-y leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputBase, "appearance-none pr-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: ClassValue }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Search…"}
        className="w-full rounded-lg border border-line bg-white py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-stone-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}

// ------------------------------------------------------------------- Modal

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-brand-950/45 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <div
        className={cn(
          "relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-panel animate-scale-in sm:rounded-2xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg p-1.5 text-ink-soft transition hover:bg-stone-100 hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="scroll-slim overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  danger,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-sm leading-relaxed text-ink-soft">{message}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// --------------------------------------------------------------- Misc UI

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-cream/60 px-6 py-12 text-center">
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-stone-100 text-stone-400">{icon ?? <Inbox className="h-5 w-5" />}</div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Avatar({ name, size = "md", className }: { name: string; size?: "xs" | "sm" | "md" | "lg"; className?: ClassValue }) {
  const sizes = { xs: "h-6 w-6 text-[10px]", sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-12 w-12 text-base" };
  return (
    <span className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold", sizes[size], avatarTone(name), className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  return (
    <span className="flex -space-x-2">
      {shown.map((name) => (
        <Avatar key={name} name={name} size="sm" className="ring-2 ring-white" />
      ))}
      {names.length > max ? (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-stone-200 text-xs font-semibold text-stone-600 ring-2 ring-white">+{names.length - max}</span>
      ) : null}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-soft">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </span>
  );
}

export function StatCard({ icon, label, value, sub, tone = "brand" }: { icon: ReactNode; label: string; value: ReactNode; sub?: string; tone?: "brand" | "amber" | "sky" | "red" | "violet" }) {
  const tones: Record<string, string> = {
    brand: "bg-brand-50 text-brand-700 ring-brand-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
    red: "bg-red-50 text-red-700 ring-red-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
  };
  return (
    <Card hover className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-ink-soft">{label}</p>
          <p className="mt-1.5 font-display text-[34px] font-semibold leading-none tracking-tight text-ink">{value}</p>
        </div>
        <span className={cn("grid h-10 w-10 place-items-center rounded-xl ring-1", tones[tone])}>{icon}</span>
      </div>
      {sub ? <p className="mt-2 text-xs leading-relaxed text-ink-soft">{sub}</p> : null}
    </Card>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: ReactNode }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-stone-100/70 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-all",
            active === tab.id ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function SortableTh({ label, active, direction, onClick, className }: { label: string; active: boolean; direction: "asc" | "desc"; onClick: () => void; className?: ClassValue }) {
  const Icon = active ? (direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <th className={cn("px-4 py-3 text-left", className)}>
      <button
        type="button"
        onClick={onClick}
        className={cn("inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] transition", active ? "text-brand-800" : "text-stone-500 hover:text-ink")}
      >
        {label}
        <Icon className="h-3.5 w-3.5" />
      </button>
    </th>
  );
}

export const thClass = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500";
export const tdClass = "px-4 py-3.5 text-sm text-ink";

export function ProgressBar({ value, className, tone = "bg-brand-600" }: { value: number; className?: ClassValue; tone?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all duration-700", tone)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

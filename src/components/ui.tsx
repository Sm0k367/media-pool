import Link from "next/link";

export function Card({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rounded-2xl border border-white/10 bg-white/[0.03] p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.02)] sm:p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  href,
  variant = "primary",
  type = "button",
  disabled,
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  variant?: "primary" | "ghost" | "danger" | "secondary";
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  const styles = {
    primary:
      "bg-gradient-to-r from-[#ffc14a] via-[#ff6b2c] to-[#e85d04] text-black hover:opacity-90",
    secondary: "bg-white/10 text-white hover:bg-white/15",
    ghost: "bg-transparent text-zinc-300 hover:bg-white/10",
    danger: "bg-transparent text-zinc-600 hover:bg-white/5 hover:text-zinc-400",
  }[variant];

  const cls = `inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 py-2.5 text-sm font-semibold transition touch-manipulation disabled:opacity-40 sm:px-4 ${styles} ${className}`;

  if (href && !disabled) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      {children}
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export function Input(
  props: React.InputHTMLAttributes<HTMLInputElement> & { className?: string },
) {
  const { className = "", ...rest } = props;
  return (
    <input
      {...rest}
      className={`w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base text-white outline-none ring-orange-500/40 placeholder:text-zinc-600 focus:ring-2 sm:text-sm ${className}`}
    />
  );
}

export function TextArea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    className?: string;
  },
) {
  const { className = "", ...rest } = props;
  return (
    <textarea
      {...rest}
      className={`w-full resize-y rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base text-white outline-none ring-orange-500/40 placeholder:text-zinc-600 focus:ring-2 sm:text-sm ${className}`}
    />
  );
}

export function Badge({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "good" | "warn" | "sample";
}) {
  const map = {
    default: "bg-white/10 text-zinc-300",
    good: "bg-emerald-500/15 text-emerald-300",
    warn: "bg-amber-500/15 text-amber-200",
    sample: "bg-fuchsia-500/15 text-fuchsia-200",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${map[tone]}`}
    >
      {children}
    </span>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">{subtitle}</p>
        )}
      </div>
      {action}
    </div>
  );
}

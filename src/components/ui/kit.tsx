import type { ReactNode } from 'react';

// Blocos visuais reaproveitados por todos os painéis e estações.

export function Card({
  title,
  hint,
  action,
  children,
  className = '',
}: {
  title?: ReactNode;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel-card rounded-xl border border-slate-700/60 bg-slate-800/70 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="font-semibold text-slate-100">{title}</h3>}
            {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}) {
  const tones = {
    default: 'text-slate-100',
    good: 'text-emerald-400',
    warn: 'text-amber-400',
    bad: 'text-rose-400',
  };
  return (
    <div className="stat-card rounded-lg border border-slate-700/50 bg-slate-900/50 p-3">
      <p className="stat-label text-slate-400">{label}</p>
      <p className={`stat-value mt-1 text-xl font-semibold tabular-nums ${tones[tone]}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export function Bar({
  label,
  value,
  max = 100,
  display,
  tone,
}: {
  label: string;
  value: number;
  max?: number;
  display?: string;
  tone?: 'blue' | 'green' | 'amber' | 'rose' | 'violet';
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const auto: 'rose' | 'amber' | 'green' = pct < 34 ? 'rose' : pct < 67 ? 'amber' : 'green';
  const colors = {
    blue: 'bg-sky-500',
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    violet: 'bg-violet-500',
  };
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-medium tabular-nums text-slate-200">{display ?? `${pct.toFixed(0)}%`}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700/70">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${colors[tone ?? auto]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function Button({
  type = 'button', className = '',
  children,
  onClick,
  disabled,
  variant = 'primary',
  title,
  size = 'md',
}: {
  children: ReactNode;
  type?: 'button'|'submit'; className?: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
  title?: string;
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary: 'bg-sky-600 hover:bg-sky-500 text-white',
    ghost: 'bg-slate-700/70 hover:bg-slate-600 text-slate-100',
    danger: 'bg-rose-700/80 hover:bg-rose-600 text-white',
    success: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  };
  const sizes = { sm: 'px-2.5 py-1 text-xs', md: 'px-3.5 py-1.5 text-sm' };
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'slate',
}: {
  children: ReactNode;
  tone?: 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet';
}) {
  const tones = {
    slate: 'bg-slate-700/70 text-slate-300',
    sky: 'bg-sky-900/70 text-sky-300',
    emerald: 'bg-emerald-900/70 text-emerald-300',
    amber: 'bg-amber-900/70 text-amber-300',
    rose: 'bg-rose-900/70 text-rose-300',
    violet: 'bg-violet-900/70 text-violet-300',
  };
  return (
    <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
  );
}

export function Row({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-700/40 py-1.5 last:border-0">
      <span className="text-sm text-slate-400">
        {label}
        {hint && <span className="ml-1 text-xs text-slate-500">({hint})</span>}
      </span>
      <span className="text-sm font-medium tabular-nums text-slate-100">{value}</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center text-sm text-slate-400">
      {children}
    </p>
  );
}

export function Locked({ reason }: { reason: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
      <span className="text-4xl">🔒</span>
      <h2 className="text-xl font-semibold text-slate-200">Ainda não disponível</h2>
      <p className="max-w-md text-sm text-slate-400">{reason}</p>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  display: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-medium tabular-nums text-slate-200">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full"
      />
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  step = 1,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs text-slate-400">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input
          type="number"
          min={min}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-sky-500"
        />
        {suffix && <span className="text-xs text-slate-400">{suffix}</span>}
      </span>
    </label>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="page-title mb-5">
      <h2 className="text-2xl font-bold text-slate-50">{title}</h2>
      <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
    </header>
  );
}

import { forwardRef, useEffect, useId, useRef } from 'react';
import Icon from '../../lib/Icon';

/**
 * Shared presentational primitives.
 *
 * These replace the repeated StyleSheet blocks that each RN screen carried:
 * the same card, header, button, empty-state and loader markup was duplicated
 * across ~20 screens. Behaviour is unchanged - only the styling is now shared.
 */

/* ------------------------------------------------------------------ */
/* Spinner / loading                                                   */
/* ------------------------------------------------------------------ */

export function Spinner({ size = 24, className = '' }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block animate-spin rounded-full border-[3px] border-current border-t-transparent ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function LoadingState({ label = 'Loading...', className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 py-16 text-accent ${className}`}
    >
      <Spinner size={32} />
      <p className="text-sm font-medium muted">{label}</p>
    </div>
  );
}

/** Skeleton block for list placeholders. */
export function Skeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-200/80 dark:bg-white/10 ${className}`}
    />
  );
}

export function CardSkeletonGrid({ count = 6 }) {
  return (
    <div className="card-grid">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card space-y-3 p-4">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon = 'file-tray-outline',
  title,
  message,
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center dark:border-white/10 ${className}`}
    >
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
        <Icon name={icon} size={28} />
      </div>

      {title ? (
        <h3 className="text-[15px] font-bold text-slate-800 dark:text-slate-100">
          {title}
        </h3>
      ) : null}

      {message ? (
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed muted">
          {message}
        </p>
      ) : null}

      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    icon,
    iconSize = 18,
    loading = false,
    disabled = false,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={`${VARIANTS[variant] || VARIANTS.primary} ${className}`}
      {...rest}
    >
      {loading ? (
        <Spinner size={16} />
      ) : icon ? (
        <Icon name={icon} size={iconSize} />
      ) : null}

      {children}
    </button>
  );
});

/** Circular icon-only button (back arrows, overflow menus, close buttons). */
export function IconButton({
  icon,
  label,
  size = 20,
  className = '',
  ...rest
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-600 transition hover:bg-slate-200/80 active:scale-95 dark:text-slate-300 dark:hover:bg-white/10 ${className}`}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  subtitle,
  onBack,
  actions,
  className = '',
}) {
  return (
    <header
      className={`mb-5 flex flex-wrap items-start justify-between gap-4 ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {onBack ? (
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={onBack}
            className="mt-0.5"
          />
        ) : null}

        <div className="min-w-0">
          <h1 className="page-title truncate">{title}</h1>

          {subtitle ? (
            <p className="mt-1 text-[13px] muted">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                         */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className = '',
}) {
  return (
    <div className={className}>
      {label ? (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}

      {children}

      {error ? (
        <p className="field-error">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12px] muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const TextInput = forwardRef(function TextInput(
  { icon, className = '', ...rest },
  ref,
) {
  if (!icon) {
    return <input ref={ref} className={`field-input ${className}`} {...rest} />;
  }

  return (
    <div className="relative">
      <Icon
        name={icon}
        size={18}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
      />
      <input
        ref={ref}
        className={`field-input pl-10 ${className}`}
        {...rest}
      />
    </div>
  );
});

export const TextArea = forwardRef(function TextArea(
  { className = '', rows = 4, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={`field-input resize-y ${className}`}
      {...rest}
    />
  );
});

/* ------------------------------------------------------------------ */
/* Switch (RN <Switch />)                                              */
/* ------------------------------------------------------------------ */

export function Switch({ value, onValueChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(value)}
      aria-label={label}
      disabled={disabled}
      onClick={() => onValueChange?.(!value)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        value ? 'bg-accent' : 'bg-slate-300 dark:bg-white/20'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          value ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented tabs (the filter pills used on most list screens)         */
/* ------------------------------------------------------------------ */

export function SegmentedTabs({ options, value, onChange, className = '' }) {
  return (
    <div
      role="tablist"
      className={`no-scrollbar flex gap-1.5 overflow-x-auto rounded-xl bg-slate-200/70 p-1 dark:bg-white/5 ${className}`}
    >
      {options.map(option => {
        const optionValue = option.value ?? option;
        const optionLabel = option.label ?? option;
        const active = optionValue === value;

        return (
          <button
            key={String(optionValue)}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(optionValue)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition ${
              active
                ? 'bg-white text-accent shadow-sm dark:bg-app-card-dark dark:text-accent-light'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {optionLabel}
            {option.count !== undefined ? (
              <span className="ml-1.5 text-[11px] opacity-70">
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Badge / chip                                                        */
/* ------------------------------------------------------------------ */

const TONES = {
  neutral: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  accent: 'bg-accent/15 text-accent-dark dark:text-accent-light',
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  danger: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  purple: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
};

export function Badge({ tone = 'neutral', icon, children, className = '' }) {
  return (
    <span className={`chip ${TONES[tone] || TONES.neutral} ${className}`}>
      {icon ? <Icon name={icon} size={12} /> : null}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

const AVATAR_COLORS = [
  'bg-sky-500',
  'bg-violet-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-indigo-500',
  'bg-teal-500',
];

export function Avatar({ name, size = 40, className = '' }) {
  const label = String(name || '?').trim();

  const initials =
    label
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase() || '?';

  let hash = 0;
  for (let index = 0; index < label.length; index += 1) {
    hash = (hash + label.charCodeAt(index)) % AVATAR_COLORS.length;
  }

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${AVATAR_COLORS[hash]} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Modal (RN <Modal />)                                                */
/* ------------------------------------------------------------------ */

export function Modal({
  visible,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}) {
  const panelRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!visible) return undefined;

    const onKey = event => {
      if (event.key === 'Escape') onClose?.();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [visible, onClose]);

  if (!visible) return null;

  const widths = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end justify-center bg-black/50 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`flex max-h-[92vh] w-full ${widths[size]} flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl animate-slide-up dark:bg-app-card-dark sm:rounded-2xl sm:animate-scale-in`}
      >
        {title ? (
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/10">
            <h2
              id={titleId}
              className="text-[16px] font-bold text-slate-900 dark:text-slate-50"
            >
              {title}
            </h2>

            <IconButton icon="close" label="Close" onClick={onClose} />
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-white/10">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Floating action button (mobile) - the RN "+" circle                 */
/* ------------------------------------------------------------------ */

export function Fab({ icon = 'add', label, onClick, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`fixed bottom-20 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-accent text-white shadow-fab transition hover:bg-accent-dark active:scale-95 md:hidden ${className}`}
    >
      <Icon name={icon} size={26} />
    </button>
  );
}

/** Inline error banner used when a fetch fails. */
export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-500/20 dark:bg-red-500/10">
      <div className="flex items-start gap-2.5">
        <Icon
          name="alert-circle"
          size={18}
          className="mt-0.5 text-danger"
        />
        <p className="text-[13px] font-medium text-red-800 dark:text-red-300">
          {message}
        </p>
      </div>

      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} icon="refresh">
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export { Icon };

/* ------------------------------------------------------------------ */
/* Task type picker                                                    */
/* ------------------------------------------------------------------ */

/**
 * The three-way radio group that heads every Add/Edit task screen in the RN
 * app. Selecting a different type navigates to the sibling screen, which is
 * exactly what the original TouchableOpacity rows did - the component only
 * reports the choice, the screen owns the navigation.
 */
const TASK_TYPES = [
  {
    value: 'time',
    title: 'Time Based',
    subtitle: 'Set precise date & time',
    icon: 'time-outline',
  },
  {
    value: 'non',
    title: 'Non-Time Based',
    subtitle: 'Full-day task with due date only',
    icon: 'calendar-outline',
  },
  {
    value: 'location',
    title: 'Location Based',
    subtitle: 'Remind me when I arrive at a place',
    icon: 'location-outline',
  },
];

export function TaskTypePicker({ value, onChange, disabled = false }) {
  return (
    <fieldset className="card p-5">
      <legend className="section-title mb-3 px-1">Task Type</legend>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {TASK_TYPES.map(type => {
          const selected = value === type.value;

          return (
            <button
              key={type.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => {
                if (!selected) onChange?.(type.value);
              }}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:opacity-60 ${
                selected
                  ? 'border-accent bg-accent/10'
                  : 'border-slate-200 hover:border-accent/60 dark:border-white/10'
              }`}
            >
              <span
                className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${
                  selected ? 'border-accent' : 'border-slate-400'
                }`}
              >
                {selected ? (
                  <span className="h-2 w-2 rounded-full bg-accent" />
                ) : null}
              </span>

              <span className="min-w-0 flex-1">
                <span
                  className={`block text-[13.5px] font-bold ${
                    selected
                      ? 'text-accent'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {type.title}
                </span>
                <span className="mt-0.5 block text-[11.5px] muted">
                  {type.subtitle}
                </span>
              </span>

              <Icon
                name={type.icon}
                size={18}
                className={selected ? 'text-accent' : 'text-slate-400'}
              />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

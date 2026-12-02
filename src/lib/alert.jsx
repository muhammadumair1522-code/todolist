import { useEffect, useState, useCallback, useRef } from 'react';

/**
 * React Native `Alert.alert()` -> accessible web modal dialog.
 *
 * Keeps the RN signature EXACTLY so every ported call site works unchanged:
 *
 *   Alert.alert('Title')
 *   Alert.alert('Title', 'Message')
 *   Alert.alert('Title', 'Message', [
 *     { text: 'Cancel', style: 'cancel' },
 *     { text: 'Delete', style: 'destructive', onPress: () => {...} },
 *   ])
 *
 * Alerts are queued (RN shows them one at a time on Android too), so the
 * "two clashing tasks" case in HomeDashboard still produces two sequential
 * dialogs rather than one overwriting the other.
 *
 * It is callable from plain modules (services, contexts, the geofence
 * watcher) because the queue lives outside React; <AlertHost /> just renders
 * whatever is at the head of the queue.
 */

let queue = [];
let notify = null;

const publish = () => {
  if (notify) notify([...queue]);
};

export const Alert = {
  alert(title, message, buttons, options) {
    queue.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: title ?? '',
      message: message ?? '',
      buttons:
        Array.isArray(buttons) && buttons.length > 0
          ? buttons
          : [{ text: 'OK' }],
      cancelable: options?.cancelable !== false,
      onDismiss: options?.onDismiss,
    });

    publish();
  },
};

const dismissHead = () => {
  queue = queue.slice(1);
  publish();
};

/* ------------------------------------------------------------------ */
/* Host component - mount once, near the router.                       */
/* ------------------------------------------------------------------ */

export function AlertHost() {
  const [items, setItems] = useState([]);
  const panelRef = useRef(null);

  useEffect(() => {
    notify = setItems;
    setItems([...queue]);

    return () => {
      notify = null;
    };
  }, []);

  const current = items[0];

  const close = useCallback(
    button => {
      const dismissed = current;
      dismissHead();

      // Fire the handler after the dialog is gone so that handlers which
      // themselves call Alert.alert() (very common in this codebase) queue
      // correctly instead of being swallowed.
      if (button?.onPress) setTimeout(() => button.onPress(), 0);
      else if (!button && dismissed?.onDismiss) setTimeout(() => dismissed.onDismiss(), 0);
    },
    [current],
  );

  // Escape to dismiss, focus trap entry, and body scroll lock.
  useEffect(() => {
    if (!current) return undefined;

    const onKey = event => {
      if (event.key === 'Escape' && current.cancelable) {
        const cancelButton = current.buttons.find(b => b.style === 'cancel');
        close(cancelButton || null);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);

    panelRef.current?.querySelector('button[data-autofocus]')?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [current, close]);

  if (!current) return null;

  const { title, message, buttons } = current;

  const destructive = buttons.some(b => b.style === 'destructive');

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget && current.cancelable) {
          const cancelButton = buttons.find(b => b.style === 'cancel');
          close(cancelButton || null);
        }
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-title"
        aria-describedby={message ? 'alert-message' : undefined}
        className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-2xl animate-slide-up dark:bg-app-card-dark sm:rounded-2xl sm:animate-scale-in"
      >
        <div className="px-6 pb-5 pt-6">
          {title ? (
            <h2
              id="alert-title"
              className={`text-[17px] font-bold leading-snug ${
                destructive
                  ? 'text-danger'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {title}
            </h2>
          ) : null}

          {message ? (
            <p
              id="alert-message"
              className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-slate-600 dark:text-slate-300"
            >
              {message}
            </p>
          ) : null}
        </div>

        <div
          className={`flex gap-2 border-t border-slate-200 p-3 dark:border-white/10 ${
            buttons.length > 2 ? 'flex-col-reverse' : 'flex-row justify-end'
          }`}
        >
          {buttons.map((button, index) => {
            const isCancel = button.style === 'cancel';
            const isDestructive = button.style === 'destructive';
            const isPrimary = !isCancel && !isDestructive;

            return (
              <button
                key={`${button.text}-${index}`}
                type="button"
                data-autofocus={index === buttons.length - 1 ? '' : undefined}
                onClick={() => close(button)}
                className={[
                  'min-w-[88px] rounded-xl px-4 py-2.5 text-[14px] font-semibold transition',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-app-card-dark',
                  isCancel &&
                    'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20',
                  isDestructive && 'bg-danger text-white hover:bg-red-600',
                  isPrimary && 'bg-accent text-white hover:bg-accent-dark',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {button.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default Alert;

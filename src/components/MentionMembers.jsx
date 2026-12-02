import Icon from '../lib/Icon';
import { Avatar, Modal, Spinner } from './ui';

/**
 * "Mention group members" picker, shared by AddTaskTimeBased and
 * AddTaskNonTimeBased.
 *
 * The RN screens each carried their own copy of this block (trigger row +
 * selected chips + bottom-sheet Modal). The markup was identical, so the web
 * port factors it into one component - the state, the toggle semantics and
 * the wording all still live in the screens, exactly as before.
 */
export default function MentionMembers({
  members,
  loading,
  selected,
  open,
  onOpenChange,
  onToggle,
  onClearAll,
  search,
  onSearchChange,
  hint,
}) {
  const isSelected = member => {
    if (!member?.userId) {
      return false;
    }

    return selected.some(
      entry => Number(entry.userId) === Number(member.userId),
    );
  };

  return (
    <section className="card p-5">
      <h3 className="mb-3 flex items-center gap-2 text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
        <Icon name="at-outline" size={18} className="text-accent" />
        Mention Group Members
      </h3>

      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className="flex w-full items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 text-left transition hover:border-accent dark:border-white/10"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold text-accent">
          {selected.length > 0 ? String(selected.length) : '@'}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-slate-800 dark:text-slate-100">
            {selected.length === 0
              ? 'No members selected'
              : selected.length === 1
                ? selected[0].displayName
                : `${selected.length} members selected`}
          </span>

          {selected.length > 0 ? (
            <span className="block text-[11.5px] muted">
              Click to change selection
            </span>
          ) : null}
        </span>

        <Icon name="chevron-down" size={18} className="text-slate-400" />
      </button>

      {selected.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {selected.map(member => (
            <span
              key={String(member.userId)}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 py-1 pl-3 pr-1.5 text-[12.5px] font-semibold text-accent"
            >
              <span className="max-w-[140px] truncate">
                {member.displayName}
              </span>

              <button
                type="button"
                onClick={() => onToggle(member)}
                aria-label={`Remove ${member.displayName}`}
                className="grid h-5 w-5 place-items-center rounded-full transition hover:bg-accent/20"
              >
                <Icon name="close-circle" size={17} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <p className="mt-3 text-[12px] leading-relaxed muted">
        {hint ||
          'You can select no member, one member, or multiple members. Selected members will receive a notification when the task is created.'}
      </p>

      {/* ---------------- Modal ---------------- */}
      <Modal
        visible={open}
        onClose={() => onOpenChange(false)}
        title="Mention Group Members"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] muted">
            Select zero, one, or multiple registered group members.
          </p>

          {selected.length > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="shrink-0 text-[12.5px] font-bold text-danger hover:underline"
            >
              Clear All
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl bg-accent/10 px-3.5 py-2.5">
          <Icon name="people-outline" size={18} className="text-accent" />
          <span className="text-[13px] font-semibold text-accent-dark dark:text-accent-light">
            {selected.length} {selected.length === 1 ? 'member' : 'members'}{' '}
            selected
          </span>
        </div>

        {onSearchChange ? (
          <div className="relative mt-3">
            <Icon
              name="search-outline"
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search || ''}
              onChange={event => onSearchChange(event.target.value)}
              placeholder="Search members..."
              aria-label="Search members"
              className="field-input py-2.5 pl-10"
            />
          </div>
        ) : null}

        {loading ? (
          <div className="flex flex-col items-center gap-2 py-10 text-accent">
            <Spinner size={22} />
            <p className="text-[13px] muted">Loading group members...</p>
          </div>
        ) : members.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <Icon name="people-outline" size={40} className="text-slate-400" />
            <p className="text-[15px] font-bold text-slate-700 dark:text-slate-200">
              No registered members
            </p>
            <p className="max-w-xs text-[13px] muted">
              There are no registered group members available to mention.
            </p>
          </div>
        ) : (
          <ul className="mt-3 max-h-[45vh] list-none space-y-1 overflow-y-auto p-0">
            {members.map((member, index) => {
              const chosen = isSelected(member);

              return (
                <li key={`${member.userId}-${index}`}>
                  <button
                    type="button"
                    onClick={() => onToggle(member)}
                    aria-pressed={chosen}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                      chosen
                        ? 'border-accent bg-accent/5'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <Avatar name={member.displayName} size={38} />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                        {member.displayName}
                      </span>
                      {member.phone ? (
                        <span className="block truncate text-[12px] muted">
                          {member.phone}
                        </span>
                      ) : null}
                    </span>

                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition ${
                        chosen
                          ? 'border-accent bg-accent text-white'
                          : 'border-slate-300 text-transparent dark:border-white/20'
                      }`}
                    >
                      <Icon name="checkmark" size={15} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-secondary flex-1 py-3 uppercase tracking-wide"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-primary flex-1 py-3 uppercase tracking-wide"
          >
            Done
          </button>
        </div>
      </Modal>
    </section>
  );
}

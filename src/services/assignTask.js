/**
 * Shared "Assign Task To" logic for every task-creation screen
 * (Time Based, Non-Time Based, Location Based).
 *
 * Request side
 *   - registered person  -> body gets  assignedTo: <userId>
 *   - not registered yet -> body gets  assignedToPhone: "03001234567"
 *
 * Response side (POST /api/Managment/task)
 *   - data.assignedTo        -> the task now belongs to that person
 *   - pendingInvite          -> the number is not registered; the task is
 *                               saved and attaches when they sign up
 *                               (includes shareText + inviteCode)
 */

/** Body fields for the create request. Empty object for "Myself". */
export const assignmentPayload = target => {
  if (target?.type === 'user' && Number(target.id) > 0) {
    return { assignedTo: Number(target.id) };
  }

  if (target?.type === 'phone' && target.phone) {
    return { assignedToPhone: target.phone };
  }

  return {};
};

export const hasAssignment = target =>
  target?.type === 'user' || target?.type === 'phone';

/** wa.me link with a prefilled message. Phone must be digits with country code. */
export const whatsappLink = (phone, text) => {
  const digits = String(phone || '').replace(/\D/g, '');

  return `https://wa.me/${digits}?text=${encodeURIComponent(text || '')}`;
};

/**
 * Turns the create response into text for the success dialog.
 * Returns { note, whatsappUrl } - note is '' when the task is for Myself.
 */
export const describeAssignment = ({ responseData, target }) => {
  if (!hasAssignment(target)) {
    return { note: '', whatsappUrl: null };
  }

  const label = target.label || 'Contact';
  const pending = responseData?.pendingInvite;

  if (pending?.shareText) {
    return {
      note:
        `\n\n${label} is not registered yet (${pending.phone}). ` +
        'The task is saved and will appear on their dashboard as soon as they register or log in with this number.' +
        `\n\nInvite code: ${pending.inviteCode}`,
      whatsappUrl: whatsappLink(pending.phone, pending.shareText),
    };
  }

  const assignedTo = Number(
    responseData?.data?.assignedTo ?? responseData?.data?.AssignedTo,
  );

  const isAssigned =
    target.type === 'user'
      ? assignedTo === Number(target.id)
      : assignedTo > 0;

  if (isAssigned) {
    return {
      note: `\n\nAssigned to ${label}. It is now on their dashboard and they have been notified.`,
      whatsappUrl: null,
    };
  }

  return {
    note: `\n\nThe task was created, but it could not be assigned to ${label}.`,
    whatsappUrl: null,
  };
};

/**
 * Buttons for the success dialog. The WhatsApp button only appears when
 * someone who is not registered yet was assigned/forwarded the task.
 */
export const assignmentButtons = ({ navigation, whatsappUrl }) => {
  const buttons = [];

  if (whatsappUrl) {
    buttons.push({
      text: 'Share on WhatsApp',
      onPress: () => {
        window.open(whatsappUrl, '_blank', 'noopener');
        navigation.goBack();
      },
    });
  }

  buttons.push({
    text: 'OK',
    onPress: () => navigation.goBack(),
  });

  return buttons;
};

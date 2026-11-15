/** How a message should look: success only for confirmed good outcomes. */
export type Tone = 'success' | 'warning' | 'error' | 'info';
export type Notice = { tone: Tone; text: string };

/** One status line with a tone; renders nothing when there is no notice. */
export function StatusMessage({
  notice,
  role = 'status',
}: {
  notice: Notice | null;
  role?: 'status' | 'alert';
}) {
  if (!notice) return null;
  return (
    <p role={role} className={`status ${notice.tone}`}>
      {notice.text}
    </p>
  );
}

/** Explains why a primary action is unavailable; renders nothing without a reason. */
export function DisabledReason({
  reason,
  id,
}: {
  reason: string | null;
  id?: string;
}) {
  return reason ? (
    <p className="disabled-reason" id={id}>
      {reason}
    </p>
  ) : null;
}

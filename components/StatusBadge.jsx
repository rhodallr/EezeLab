import { CircleDot, EyeOff, TimerOff } from 'lucide-react';

const STYLES = {
  active: { label: 'Active', className: 'bg-success/10 text-success', Icon: CircleDot },
  expired: { label: 'Expired', className: 'bg-danger/10 text-danger', Icon: TimerOff },
  hidden: { label: 'Hidden', className: 'bg-ink/[0.06] text-muted', Icon: EyeOff },
};

/**
 * @param {"active"|"expired"|"hidden"} status
 * @param {string} [detail] e.g. "Draft" / "Archived" shown after Hidden
 */
export default function StatusBadge({ status, detail }) {
  const s = STYLES[status] || STYLES.hidden;
  const { Icon } = s;
  return (
    <span className={`badge ${s.className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {s.label}
      {detail && <span className="font-medium opacity-70">· {detail}</span>}
    </span>
  );
}

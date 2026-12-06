import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";

export default function StudentLink({ id, name, rollNumber, avatarUrl, className = "", compact = false }) {
  if (!id) return <span className={className}>{name || "Student"}</span>;
  if (compact) return <Link to={`/students/${id}`} className={`rounded px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-bg-main)] ${className}`}>Profile</Link>;
  return <Link to={`/students/${id}`} className={`inline-flex min-w-0 items-center gap-2 rounded-md text-left hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${className}`}>
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--color-border)] bg-[var(--color-bg-card)] text-xs font-semibold text-[var(--color-primary)]">{avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : name?.trim()?.charAt(0)?.toUpperCase() || <UserRound className="h-4 w-4" />}</span>
    <span className="min-w-0"><span className="block truncate text-sm font-medium">{name || "Student"}</span>{rollNumber && <span className="block truncate text-xs text-[var(--color-text-muted)]">{rollNumber}</span>}</span>
  </Link>;
}

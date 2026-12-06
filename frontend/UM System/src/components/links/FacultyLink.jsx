import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";

export default function FacultyLink({ id, name, employeeId, avatarUrl, className = "" }) {
  if (!id) return <span className={className}>{name || "Faculty"}</span>;
  return <Link to={`/faculty/${id}`} className={`inline-flex min-w-0 items-center gap-2 rounded-md text-left hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${className}`}>
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--color-border)] bg-[var(--color-bg-card)] text-xs font-semibold text-[var(--color-primary)]">{avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : name?.trim()?.charAt(0)?.toUpperCase() || <UserRound className="h-4 w-4" />}</span>
    <span className="min-w-0"><span className="block truncate text-sm font-medium">{name || "Faculty"}</span>{employeeId && <span className="block truncate text-xs text-[var(--color-text-muted)]">{employeeId}</span>}</span>
  </Link>;
}

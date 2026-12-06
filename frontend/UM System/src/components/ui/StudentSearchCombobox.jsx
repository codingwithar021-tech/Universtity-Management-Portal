import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import StudentLink from "../links/StudentLink";

const normalize = (value) => String(value ?? "").toLocaleLowerCase();
const studentLabel = (student) => `${student.roll_number || "No roll number"} ${String.fromCharCode(8212)} ${student.name || "Unnamed student"} (${student.dept_code || student.dept_name || "No department"} ${String.fromCharCode(8226)} Sem ${student.semester || String.fromCharCode(8212)})`;

export default function StudentSearchCombobox({ students = [], selectedIds = [], onChange, enrolledIds = [], departmentFilter = "all", semesterFilter = "all", disabled = false }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const deferredQuery = useDeferredValue(query.trim());
  const selected = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const enrolled = useMemo(() => new Set(enrolledIds.map(String)), [enrolledIds]);
  const matches = useMemo(() => {
    const term = normalize(deferredQuery);
    return students.filter((student) => {
      const departmentMatches = departmentFilter === "all" || String(student.department_id) === String(departmentFilter);
      const semesterMatches = semesterFilter === "all" || String(student.semester) === String(semesterFilter);
      const queryMatches = !term || [student.roll_number, student.name, student.email].some((value) => normalize(value).includes(term));
      return departmentMatches && semesterMatches && queryMatches;
    });
  }, [students, deferredQuery, departmentFilter, semesterFilter]);
  const visible = matches.slice(0, 25);
  const selectedStudents = useMemo(() => {
    const byId = new Map(students.map((student) => [String(student.id), student]));
    return [...selected].map((id) => byId.get(id)).filter(Boolean);
  }, [students, selected]);

  useEffect(() => {
    const handlePointerDown = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  function toggleStudent(student) {
    const id = String(student.id);
    if (enrolled.has(id)) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange([...next]);
  }
  function selectAllFiltered() {
    const next = new Set(selected);
    matches.forEach((student) => { if (!enrolled.has(String(student.id))) next.add(String(student.id)); });
    onChange([...next]);
  }
  function removeStudent(id) { onChange(selectedIds.filter((selectedId) => String(selectedId) !== String(id))); }
  const selectableCount = matches.reduce((count, student) => count + (enrolled.has(String(student.id)) ? 0 : 1), 0);

  return <div ref={rootRef} className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-[var(--color-text-muted)]">{selected.size} selected</p>
      <button type="button" disabled={disabled || selectableCount === 0} onClick={selectAllFiltered} className="rounded-md px-2 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-bg-main)] disabled:cursor-not-allowed disabled:opacity-50">Select all filtered ({selectableCount})</button>
    </div>
    {selectedStudents.length > 0 && <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded-lg border border-[var(--color-border)] p-2">
      {selectedStudents.slice(0, 20).map((student) => <Badge key={student.id} variant="secondary" className="max-w-full gap-1 px-2 py-1"> <span className="max-w-44 truncate">{student.roll_number} {String.fromCharCode(8212)} {student.name}</span><button type="button" disabled={disabled} aria-label={`Remove ${student.name}`} onClick={() => removeStudent(student.id)} className="rounded-full hover:text-destructive disabled:opacity-50"><X className="h-3 w-3" /></button></Badge>)}
      {selectedStudents.length > 20 && <span className="self-center px-1 text-xs text-[var(--color-text-muted)]">+{selectedStudents.length - 20} more selected</span>}
      <button type="button" disabled={disabled} onClick={() => onChange([])} className="ml-auto inline-flex items-center gap-1 px-1 text-xs text-[var(--color-text-muted)] hover:text-destructive disabled:opacity-50"><X className="h-3 w-3" />Clear</button>
    </div>}
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
      <input role="combobox" aria-expanded={open} aria-controls="student-search-results" aria-autocomplete="list" aria-label="Search students by roll number, name, or email" autoComplete="off" disabled={disabled} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} placeholder="Search roll number, name, or email…" className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] pl-9 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:opacity-50" />
      {query && <button type="button" aria-label="Clear student search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-main)]"><X className="h-4 w-4" /></button>}
      {open && <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-lg">
        <div id="student-search-results" role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto p-1">
          {visible.map((student) => {
            const id = String(student.id); const isEnrolled = enrolled.has(id); const isSelected = selected.has(id);
            return <div key={id} className="flex items-center gap-1 rounded-md pr-1 hover:bg-[var(--color-bg-main)]"><button type="button" role="option" aria-selected={isSelected} disabled={disabled || isEnrolled} onClick={() => toggleStudent(student)} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-left disabled:cursor-not-allowed disabled:opacity-60 aria-selected:bg-[var(--color-bg-main)]">
              <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${isSelected ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white" : "border-[var(--color-border)] text-transparent"}`}><Check className="h-3 w-3" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm text-[var(--color-text-main)]">{studentLabel(student)}</span>{student.email && <span className="block truncate text-xs text-[var(--color-text-muted)]">{student.email}</span>}</span>
              {isEnrolled && <Badge variant="secondary" className="shrink-0">Already Enrolled</Badge>}
            </button><StudentLink id={student.id} name={student.name} compact /></div>;
          })}
          {matches.length === 0 && <p className="px-3 py-6 text-center text-sm text-[var(--color-text-muted)]">No matching students.</p>}
          {matches.length > 25 && <p className="border-t border-[var(--color-border)] px-3 py-2 text-center text-xs text-[var(--color-text-muted)]">Showing the first 25 of {matches.length.toLocaleString()} matches. Refine your search to see others.</p>}
        </div>
      </div>}
    </div>
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, IdCard, Printer, Search, ShieldCheck, ShieldOff, UserRound, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import QrCodeSvg from "../components/ui/QrCodeSvg";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import "./IdCards.css";

export default function IdCards() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const admin = user?.role === "Admin";
  const searchBoxRef = useRef(null);

  const [people, setPeople] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const requests =
      user?.role === "Student"
        ? [api.get("/students")]
        : user?.role === "Faculty"
        ? [api.get("/faculty")]
        : [api.get("/students"), api.get("/faculty")];

    Promise.allSettled(requests)
      .then((results) => {
        if (!active) return;

        let studentsList = [];
        let facultyList = [];

        if (user?.role === "Student") {
          if (results[0]?.status === "fulfilled" && Array.isArray(results[0].value.data)) {
            studentsList = results[0].value.data;
          }
        } else if (user?.role === "Faculty") {
          if (results[0]?.status === "fulfilled" && Array.isArray(results[0].value.data)) {
            facultyList = results[0].value.data;
          }
        } else {
          if (results[0]?.status === "fulfilled" && Array.isArray(results[0].value.data)) {
            studentsList = results[0].value.data;
          }
          if (results[1]?.status === "fulfilled" && Array.isArray(results[1].value.data)) {
            facultyList = results[1].value.data;
          }
        }

        const rows = [
          ...studentsList.map((x) => ({ ...x, cardRole: "Student" })),
          ...facultyList.map((x) => ({ ...x, cardRole: "Faculty" })),
        ];

        setPeople(rows);

        const queryId = searchParams.get("id");
        const queryRole = searchParams.get("role");

        if (admin) {
          if (queryId && queryRole) {
            const matchedFromUrl = rows.find(
              (x) =>
                String(x.id) === String(queryId) &&
                x.cardRole.toLowerCase() === queryRole.toLowerCase()
            );
            if (matchedFromUrl) {
              setSelected(matchedFromUrl);
              setSearch(`${matchedFromUrl.name} · ${matchedFromUrl.roll_number || matchedFromUrl.employee_id}`);
            }
          }
        } else {
          const own =
            rows.find((x) => String(x.user_id) === String(user?.id)) ||
            rows.find(
              (x) =>
                String(x.email || "").toLowerCase() ===
                String(user?.email || "").toLowerCase()
            ) ||
            rows[0] ||
            null;
          setSelected(own);
        }
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || "Could not load identity records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, user?.email, user?.role, admin, searchParams]);

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return people
      .filter((p) => {
        const code = String(p.roll_number || p.employee_id || "").toLowerCase();
        const name = String(p.name || "").toLowerCase();
        const dept = String(p.dept_code || p.dept_name || "").toLowerCase();
        const cnic = String(p.cnic || "").toLowerCase();
        return name.includes(q) || code.includes(q) || dept.includes(q) || cnic.includes(q);
      })
      .slice(0, 7);
  }, [people, search]);

  function handleSelectPerson(person) {
    setSelected(person);
    setSearch(`${person.name} · ${person.roll_number || person.employee_id}`);
    setShowSuggestions(false);
    setStatusMsg("");
    setError("");
  }

  function clearSearch() {
    setSearch("");
    setSelected(null);
    setShowSuggestions(false);
    setStatusMsg("");
  }

  async function toggleIssueCard(revoke = false) {
    if (!selected) return;
    setSaving(true);
    setError("");
    setStatusMsg("");
    try {
      const path = selected.cardRole === "Student" ? "students" : "faculty";
      const { data } = await api.put(`/${path}/${selected.id}/issue-card`, { revoke });
      const updated = { ...selected, ...data, cardRole: selected.cardRole };
      setSelected(updated);
      setPeople((rows) =>
        rows.map((x) =>
          x.cardRole === selected.cardRole && x.id === updated.id ? updated : x
        )
      );
      setStatusMsg(
        revoke
          ? `ID card revoked from ${updated.name}.`
          : `ID card issued to ${updated.name}.`
      );
    } catch (e) {
      setError(e.response?.data?.message || "Could not update card issue status.");
    } finally {
      setSaving(false);
    }
  }

  const idCode = selected?.roll_number || selected?.employee_id || "SMIU-ID";
  const qrValue = String(selected?.qr_token || idCode);
  const isIssued = Boolean(selected?.card_issued_at);
  const profileHref = selected
    ? selected.cardRole === "Student"
      ? `/students/${selected.id}`
      : `/faculty/${selected.id}`
    : "/id-cards";

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-main)]">
            University ID Card
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {admin
              ? "Search a student or faculty member to view their profile, print, or issue their ID card."
              : "Your official SMIU identity card."}
          </p>
        </div>

        {selected && (admin || isIssued) && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
              className="w-full sm:w-auto"
            >
              <Printer className="mr-2 h-4 w-4" />
              Print Card
            </Button>

            {admin && (
              <Button
                type="button"
                disabled={saving}
                variant={isIssued ? "destructive" : "default"}
                onClick={() => toggleIssueCard(isIssued)}
                className={
                  isIssued
                    ? "w-full sm:w-auto"
                    : "w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"
                }
              >
                {isIssued ? (
                  <>
                    <ShieldOff className="mr-2 h-4 w-4" />
                    {saving ? "Revoking..." : "Un-Issue"}
                  </>
                ) : (
                  <>
                    <ShieldCheck className="mr-2 h-4 w-4" />
                    {saving ? "Issuing..." : "Issue Card"}
                  </>
                )}
              </Button>
            )}
          </div>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {statusMsg && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {statusMsg}
        </p>
      )}

      {/* ADMIN CLEAN SEARCH WITH OPAQUE SUGGESTION MENU */}
      {admin && (
        <div ref={searchBoxRef} className="relative">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <Input
              value={search}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search by name, SMIU ID, or CNIC..."
              className="h-11 bg-[var(--color-bg-surface)] pl-10 pr-10"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-main)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {showSuggestions && search.trim() !== "" && (
            <div className="id-suggestions-menu">
              {suggestions.length > 0 ? (
                <ul>
                  {suggestions.map((p) => (
                    <li key={`${p.cardRole}-${p.id}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectPerson(p)}
                        className="id-suggestion-item"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {p.avatar_url ? (
                            <img
                              src={p.avatar_url}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-full border border-[var(--color-border)] object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                              <UserRound className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              {p.name}
                            </p>
                            <p className="truncate text-xs opacity-70">
                              {p.roll_number || p.employee_id} · {p.dept_code || p.dept_name || "SMIU"}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Badge variant="outline">{p.cardRole}</Badge>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              p.card_issued_at
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {p.card_issued_at ? "Issued" : "Not Issued"}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3 text-sm opacity-75">
                  No record found for "{search}".
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* CLICKABLE SELECTED USER PROFILE PREVIEW CARD (ADMIN) */}
      {admin && selected && (
        <Link
          to={profileHref}
          className="group flex flex-col justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-4 transition-all hover:border-[var(--color-primary)] hover:shadow-sm sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            {selected.avatar_url ? (
              <img
                src={selected.avatar_url}
                alt={selected.name}
                className="h-12 w-12 shrink-0 rounded-full border border-[var(--color-border)] object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-main)] text-[var(--color-primary)]">
                <UserRound className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-[var(--color-text-main)] group-hover:text-[var(--color-primary)]">
                  {selected.name}
                </h2>
                <Badge variant="outline">{selected.cardRole}</Badge>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    isIssued
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {isIssued ? "Issued" : "Not Issued"}
                </span>
              </div>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                {idCode} · {selected.dept_name || selected.dept_code || "University Department"}
                {selected.cardRole === "Student"
                  ? ` · Sem ${selected.semester || "1"} (Sec ${selected.section || "A"})`
                  : selected.designation
                  ? ` · ${selected.designation}`
                  : ""}
              </p>
              {(selected.email || selected.phone) && (
                <p className="truncate text-xs text-[var(--color-text-muted)]">
                  {[selected.email, selected.phone].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-primary)]">
            Open Full Profile
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </Link>
      )}

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="h-60 animate-pulse rounded-2xl bg-[var(--color-border)]" />
          <div className="h-60 animate-pulse rounded-2xl bg-[var(--color-border)]" />
        </div>
      ) : selected ? (
        !admin && !isIssued ? (
          <Card className="border-[var(--color-border)] shadow-none">
            <CardContent className="flex flex-col items-center justify-center space-y-2 p-8 text-center">
              <IdCard className="h-9 w-9 text-[var(--color-text-muted)]" />
              <h2 className="text-base font-semibold text-[var(--color-text-main)]">
                ID Card Not Issued Yet
              </h2>
              <p className="max-w-md text-sm text-[var(--color-text-muted)]">
                Your SMIU ID card has not been issued yet. It will appear here once approved by the administration.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div id="printable-id-area" className="id-card-pair">
            {/* CLEAN FRONT CARD */}
            <article className="smiu-id-card">
              <div className="smiu-id-header">
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-wide">
                    Sindh Madressatul Islam University
                  </p>
                  <p className="text-[11px] opacity-80">Karachi, Pakistan</p>
                </div>
                <span className="rounded-md bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                  {selected.cardRole}
                </span>
              </div>

              <div className="smiu-id-body">
                {selected.avatar_url ? (
                  <img
                    className="smiu-id-avatar"
                    src={selected.avatar_url}
                    alt={selected.name}
                  />
                ) : (
                  <div className="smiu-id-avatar flex items-center justify-center text-[var(--color-primary)]">
                    <UserRound className="h-10 w-10" />
                  </div>
                )}

                <div className="smiu-id-meta">
                  <h2 className="truncate text-lg font-bold leading-snug text-[var(--color-text-main)]">
                    {selected.name}
                  </h2>
                  <p className="font-mono text-xs font-semibold text-[var(--color-primary)]">
                    {idCode}
                  </p>
                  <p className="line-clamp-2 text-xs text-[var(--color-text-muted)]">
                    {selected.dept_name || selected.dept_code || "University Department"}
                  </p>
                  <p className="pt-1 text-xs font-medium text-[var(--color-text-main)]">
                    {selected.cardRole === "Student"
                      ? `Semester ${selected.semester || "1"} · Section ${selected.section || "A"}`
                      : selected.designation || "Faculty Member"}
                  </p>
                </div>
              </div>

              <div className="smiu-id-footer">
                <span className="text-[var(--color-text-muted)]">
                  {selected.cardRole === "Student"
                    ? `Batch ${selected.batch || "Fall-2026"}`
                    : "Academic Staff"}
                </span>
                <span className="font-medium text-[var(--color-primary)]">
                  {isIssued ? "Verified ID" : "Draft Preview"}
                </span>
              </div>
            </article>

            {/* CLEAN BACK CARD */}
            <article className="smiu-id-card">
              <div className="smiu-id-header">
                <p className="text-xs font-bold tracking-wide">
                  Identity Verification
                </p>
                <span className="text-[11px] opacity-80">SMIU Karachi</span>
              </div>

              <div className="smiu-id-back-body">
                <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      CNIC
                    </p>
                    <p className="font-medium text-[var(--color-text-main)]">
                      {selected.cnic || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Phone
                    </p>
                    <p className="font-medium text-[var(--color-text-main)]">
                      {selected.phone || "021-99217501"}
                    </p>
                  </div>
                  <p className="pt-1 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                    Property of SMIU Karachi. If found, please return to the Registrar Office.
                  </p>
                </div>

                <div className="smiu-qr-box">
                  <QrCodeSvg value={qrValue} size={116} />
                </div>
              </div>

              <div className="smiu-id-footer">
                <span className="text-[var(--color-text-muted)]">Registrar Office</span>
                <span className="font-medium text-[var(--color-text-main)]">
                  {isIssued
                    ? `Issued ${new Date(selected.card_issued_at).toLocaleDateString()}`
                    : "Not Issued"}
                </span>
              </div>
            </article>
          </div>
        )
      ) : (
        <Card className="border-[var(--color-border)] shadow-none">
          <CardContent className="flex flex-col items-center justify-center space-y-2 p-10 text-center">
            <Search className="h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="text-sm text-[var(--color-text-muted)]">
              {admin
                ? "Search by name, SMIU ID, or CNIC above to view an ID card."
                : "Your identity profile could not be loaded."}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
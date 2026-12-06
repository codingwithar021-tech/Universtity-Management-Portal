import { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, GraduationCap, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { appRoutes } from "../../routes/routesConfig";

const groups = ["Academic Structure", "People & Staff", "Academic Records", "Campus Services", "Administration"];

export default function Sidebar({ mobileOpen = false, onNavigate, onClose = () => {} }) {
  const { user } = useAuth();
  const location = useLocation();
  const [drawerRendered, setDrawerRendered] = useState(mobileOpen);
  const visibleRoutes = useMemo(() => appRoutes.filter((route) => route.roles.includes(user?.role)), [user?.role]);
  const activeGroup = groups.find((group) => visibleRoutes.some((route) => route.group === group &&
    (location.pathname === route.path || (route.path === "/departments" && location.pathname.startsWith("/departments/")))));
  const [expanded, setExpanded] = useState({});

  useEffect(() => { if (activeGroup) setExpanded((current) => ({ ...current, [activeGroup]: true })); }, [activeGroup]);
  useEffect(() => {
    if (mobileOpen) { setDrawerRendered(true); return undefined; }
    const timeout = window.setTimeout(() => setDrawerRendered(false), 300);
    return () => window.clearTimeout(timeout);
  }, [mobileOpen]);

  const mainRoute = visibleRoutes.find((route) => route.group === "main");
  const navigate = onNavigate || onClose;
  const linkClass = (active) => `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${active ? "bg-[var(--color-primary)] text-white shadow-xs" : "text-[var(--color-text-muted)] hover:bg-[var(--color-bg-main)] hover:text-[var(--color-text-main)]"}`;
  const renderLink = (route) => {
    const Icon = route.icon;
    return <NavLink key={route.path} to={route.path} onClick={navigate} className={({ isActive }) => linkClass(isActive || (route.path === "/departments" && location.pathname.startsWith("/departments/")))}>
      <Icon className="h-4 w-4 shrink-0" /><span>{route.label}</span>
    </NavLink>;
  };

  return <>
    <button type="button" aria-label="Close navigation menu" onClick={onClose} aria-hidden={!mobileOpen} tabIndex={mobileOpen ? 0 : -1} className={`fixed inset-0 z-40 bg-[var(--color-overlay)] transition-opacity duration-300 md:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} />
    <aside className={`${drawerRendered ? "flex" : "hidden"} fixed inset-y-0 left-0 z-50 h-screen w-72 shrink-0 flex-col overflow-hidden border-r border-[var(--color-border)] bg-[var(--color-bg-card)] transition-transform duration-300 ease-out md:static md:z-auto md:flex md:w-64 md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full pointer-events-none md:pointer-events-auto"}`}>
      <div className="flex h-16 items-center gap-3 border-b border-[var(--color-border)] px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)] text-white"><img src="../../../dist/assets/logo.png" alt="" /></div>
        <div className="min-w-0"><p className="truncate text-sm font-bold tracking-tight text-[var(--color-text-main)]">SMIU Portal</p><p className="truncate text-[11px] text-[var(--color-text-muted)]">UM System</p></div>
        <button type="button" aria-label="Close navigation menu" onClick={onClose} className="ml-auto rounded-md p-2 text-[var(--color-text-muted)] md:hidden"><X className="h-5 w-5" /></button>
      </div>
      <nav className="flex-1 space-y-2 overflow-y-auto p-4">
        {mainRoute && renderLink(mainRoute)}
        {groups.map((group) => {
          const links = visibleRoutes.filter((route) => route.group === group);
          if (!links.length) return null;
          const isExpanded = Boolean(expanded[group]);
          return <section key={group} className="pt-1">
            <button type="button" aria-expanded={isExpanded} onClick={() => setExpanded((current) => ({ ...current, [group]: !current[group] }))} className="flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] hover:bg-[var(--color-bg-main)]">
              <span>{group}</span><ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
            </button>
            <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
              <div className="min-h-0 overflow-hidden"><div className="space-y-1 py-1 pl-2">{links.map(renderLink)}</div></div>
            </div>
          </section>;
        })}
      </nav>
    </aside>
  </>;
}

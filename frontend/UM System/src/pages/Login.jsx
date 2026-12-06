import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LOGO_SOURCES = [
  "/assets/smiu-logo.png",
  "../dist/assets/logo.png",
  "/smiu-logo.png",
  "/logo.png",
];

const ROLE_HINTS = [
  { id: "Student", placeholder: "student@smiu.edu.pk" },
  { id: "Faculty", placeholder: "faculty@smiu.edu.pk" },
  { id: "Admin", placeholder: "admin@smiu.edu.pk" },
];

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeHint, setActiveHint] = useState(ROLE_HINTS[0]);
  const [logoIndex, setLogoIndex] = useState(0);
  const [error, setError] = useState("");

  const { login, loading } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await login(email.trim(), password);
    if (res.success) {
      navigate("/dashboard", { replace: true });
    } else {
      setError(res.message || "Invalid email or password.");
    }
  };

  const handleLogoError = () => {
    setLogoIndex((prev) => prev + 1);
  };

  return (
    <div className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-[var(--color-bg-main)] px-4">
      {/* Subtle Ambient Emerald Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-[var(--color-primary)]/10 blur-3xl"
      />

      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-sm transition-all duration-300 lg:grid-cols-12">
        {/* DESKTOP LEFT PANEL: SMIU HERITAGE & IDENTITY */}
        <aside className="relative hidden flex-col justify-between bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#0f766e] p-8 text-white lg:col-span-5 lg:flex">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-xs">
              <Building2 className="h-3.5 w-3.5" />
              <span>Est. 1885 · Karachi</span>
            </div>

            <h2 className="text-2xl font-extrabold leading-snug tracking-tight">
              Sindh Madressatul Islam University
            </h2>

            <p className="text-xs leading-relaxed text-emerald-50/85">
              Unified academic workspace for students, faculty, and university administration.
            </p>
          </div>

          <div className="space-y-2.5 border-t border-white/15 pt-5 text-xs text-emerald-50/90">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Role-isolated academic & fee records</span>
            </div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Digital CR80 ID cards & live attendance</span>
            </div>
          </div>
        </aside>

        {/* MAIN SIGN-IN FORM (MOBILE-FIRST, ZERO SCROLL) */}
        <main className="flex flex-col justify-center p-5 sm:p-8 lg:col-span-7">
          {/* Brand Header */}
          <div className="mb-5 flex flex-col items-center text-center sm:mb-6">
            <div className="mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-1.5 shadow-2xs transition-transform duration-300 hover:scale-105">
              {logoIndex < LOGO_SOURCES.length ? (
                <img
                  src={LOGO_SOURCES[logoIndex]}
                  alt="SMIU Logo"
                  onError={handleLogoError}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-xl bg-[var(--color-primary)] text-white">
                  <GraduationCap className="h-7 w-7" />
                </div>
              )}
            </div>

            <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--color-primary)]">
              SMIU · UM System
            </span>
            <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-[var(--color-text-main)] sm:text-2xl">
              Portal Sign In
            </h1>
          </div>

          {/* Interactive Role Format Selector */}
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-1">
            {ROLE_HINTS.map((item) => {
              const active = activeHint.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveHint(item)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all duration-200 ${
                    active
                      ? "bg-[var(--color-primary)] text-white shadow-2xs"
                      : "text-[var(--color-text-muted)] hover:text-[var(--color-text-main)]"
                  }`}
                >
                  {item.id}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold">
                University Email
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={activeHint.placeholder}
                  className="h-10 bg-[var(--color-bg-main)] pl-9 text-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold">
                Password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-10 bg-[var(--color-bg-main)] pl-9 pr-10 text-sm"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-main)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="group mt-1 h-10 w-full bg-[var(--color-primary)] text-sm font-semibold text-white transition-all hover:bg-[var(--color-primary-hover)]"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <span>Continue to Workspace</span>
                  <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] text-[var(--color-text-muted)]">
            Sindh Madressatul Islam University · Karachi
          </p>
        </main>
      </div>
    </div>
  );
}
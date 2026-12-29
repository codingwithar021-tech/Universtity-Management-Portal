import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Building2,
  CalendarCheck2,
  CreditCard,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// 1. Add your SMIU Logo paths here (tried in order)
const LOGO_SOURCES = [
  "/assets/smiu-logo.png",
  "/smiu-logo.png",
  "/logo.png",
];

// 2. Add your SMIU Campus / Heritage Building image paths in this array
const CAMPUS_SLIDES = [
  {
    src: "/smiu-1.webp",
    caption: "Talpur House · Historic Main Building (Est. 1885)",
  },
  {
    src: "/smiu-2.jpg",
    caption: "Sindh Madressatul Islam University · Karachi Campus",
  },
  {
    src: "/smiu-3.jpg",
    caption: "Academic Block & Heritage Courtyard",
  },
];

const ROLE_HINTS = [
  { id: "Student", placeholder: "student@smiu.edu.pk" },
  { id: "Faculty", placeholder: "faculty@smiu.edu.pk" },
  { id: "Admin", placeholder: "admin@smiu.edu.pk" },
];

const PORTAL_MODULES = [
  {
    icon: BookOpen,
    title: "Courses & Live CGPA",
    desc: "Department-scoped catalogs, prerequisites, and real-time GPA tracking.",
  },
  {
    icon: CalendarCheck2,
    title: "QR & Manual Attendance",
    desc: "Clash-free timetables with verified enrollment and instant attendance logs.",
  },
  {
    icon: CreditCard,
    title: "Digital Fee Challans",
    desc: "Semester voucher generation, status tracking, and online payment workflow.",
  },
  {
    icon: BellRing,
    title: "Scoped Auto-Notices",
    desc: "Targeted alerts for assignments, published results, schedules, and personal notices.",
  },
];

export default function Login() {
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeHint, setActiveHint] = useState(ROLE_HINTS[0]);
  const [logoIndex, setLogoIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [failedSlides, setFailedSlides] = useState({});
  const [error, setError] = useState("");

  const { user, login, loading } = useAuth();
  const navigate = useNavigate();

  // Gentle 7-second crossfade slideshow for campus background images
  useEffect(() => {
    if (CAMPUS_SLIDES.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % CAMPUS_SLIDES.length);
    }, 7000);
    return () => clearInterval(timer);
  }, []);

  // Close login modal on Escape key
  useEffect(() => {
    if (!showLogin) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowLogin(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showLogin]);

  // If user is already logged in, redirect straight to dashboard
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await login(email.trim(), password);
    if (res.success) {
      navigate("/dashboard", { replace: true });
    } else {
      setError(res.message || "Invalid university email or password.");
    }
  };

  const handleLogoError = () => {
    setLogoIndex((prev) => prev + 1);
  };

  const currentSlide = CAMPUS_SLIDES[slideIndex] || CAMPUS_SLIDES[0];

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#041f18] text-white">
      {/* Inline Keyframes for Subtle Ken Burns Zoom & Grid Drift */}
      <style>{`
        @keyframes smiuKenBurns {
          0% { transform: scale(1) translate3d(0, 0, 0); }
          50% { transform: scale(1.07) translate3d(-1%, -1%, 0); }
          100% { transform: scale(1) translate3d(0, 0, 0); }
        }
        @keyframes smiuGridFloat {
          0% { background-position: 0px 0px; }
          100% { background-position: 48px 48px; }
        }
        .smiu-ken-burns {
          animation: smiuKenBurns 22s ease-in-out infinite;
        }
        .smiu-arch-grid {
          background-image:
            linear-gradient(to right, rgba(255, 255, 255, 0.055) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255, 255, 255, 0.055) 1px, transparent 1px);
          background-size: 48px 48px;
          animation: smiuGridFloat 28s linear infinite;
        }
      `}</style>

      {/* LAYER 1: CAMPUS BACKGROUND SLIDESHOW WITH FALLBACK */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        {CAMPUS_SLIDES.map((slide, idx) => {
          const isActive = idx === slideIndex;
          const isBroken = Boolean(failedSlides[idx]);
          return (
            <div
              key={slide.src}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                isActive ? "opacity-100" : "opacity-0"
              }`}
            >
              {!isBroken && (
                <img
                  src={slide.src}
                  alt=""
                  onError={() =>
                    setFailedSlides((prev) => ({ ...prev, [idx]: true }))
                  }
                  className="smiu-ken-burns h-full w-full object-cover object-center opacity-40"
                />
              )}
            </div>
          );
        })}

        {/* LAYER 2: EDITORIAL COLOR GRADING (DEEP EMERALD + WARM SANDSTONE + VIGNETTE) */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#031b15]/92 via-[#063b2d]/84 to-[#0a2922]/94" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 20%, rgba(217, 119, 6, 0.14), transparent 45%), radial-gradient(circle at 82% 80%, rgba(16, 185, 129, 0.16), transparent 50%)",
          }}
        />

        {/* LAYER 3: SUBTLE ANIMATED ARCHITECTURAL GRID */}
        <div className="smiu-arch-grid absolute inset-0 opacity-70" />
      </div>

      {/* TOP NAVBAR WITH CORNER LOGIN BUTTON */}
      <header className="relative z-20 border-b border-white/10 bg-[#031b15]/55 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white p-1.5 shadow-sm">
              {logoIndex < LOGO_SOURCES.length ? (
                <img
                  src={LOGO_SOURCES[logoIndex]}
                  alt="SMIU Logo"
                  onError={handleLogoError}
                  className="h-full w-full object-contain"
                />
              ) : (
                <GraduationCap className="h-5 w-5 text-[#064e3b]" />
              )}
            </div>
            <div>
              <p className="text-sm font-extrabold leading-tight tracking-tight text-white">
                SMIU Portal
              </p>
              <p className="text-[11px] font-medium text-emerald-200/80">
                University Management System
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => {
              setError("");
              setShowLogin(true);
            }}
            className="group h-9 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-500 sm:h-10 sm:px-5 sm:text-sm"
          >
            <span>Login</span>
            <ArrowRight className="ml-1.5 h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Button>
        </div>
      </header>

      {/* STATIC LANDING HERO & MODULES */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-400/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-amber-200">
            <Building2 className="h-3.5 w-3.5 text-amber-300" />
            <span>ESTABLISHED 1885 · KARACHI, PAKISTAN</span>
          </div>

          <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[54px]">
            Sindh Madressatul Islam University
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-emerald-100/85 sm:text-base">
            Alma mater of Quaid-e-Azam Muhammad Ali Jinnah — a unified, role-based
            digital academic portal for Students, Faculty, and Administration.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              type="button"
              size="lg"
              onClick={() => {
                setError("");
                setShowLogin(true);
              }}
              className="group h-11 rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white shadow-md transition-all hover:bg-emerald-500"
            >
              <span>Access Dashboard</span>
              <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Button>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5 text-xs text-emerald-100/90 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{currentSlide?.caption}</span>
            </div>
          </div>

          {/* Slide Dots */}
          <div className="flex items-center gap-1.5 pt-1">
            {CAMPUS_SLIDES.map((s, idx) => (
              <button
                key={s.src}
                type="button"
                aria-label={`View campus slide ${idx + 1}`}
                onClick={() => setSlideIndex(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === slideIndex
                    ? "w-6 bg-amber-400"
                    : "w-2 bg-white/30 hover:bg-white/60"
                }`}
              />
            ))}
          </div>
        </div>

        {/* 4 CORE PORTAL MODULE CARDS */}
        <section className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PORTAL_MODULES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-black/25 p-5 backdrop-blur-md transition-all duration-200 hover:border-emerald-400/35 hover:bg-black/35"
            >
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-white">{title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-emerald-100/75">
                {desc}
              </p>
            </div>
          ))}
        </section>
      </main>

      {/* SIMPLE FOOTER */}
      <footer className="relative z-10 border-t border-white/10 bg-[#031b15]/50 py-4 text-center text-[11px] font-medium text-emerald-100/70 backdrop-blur-sm">
        © {new Date().getFullYear()} Sindh Madressatul Islam University ·
        Aiwan-e-Tijarat Road, Karachi
      </footer>

      {/* LOGIN MODAL OVERLAY (OPENS ON CORNER LOGIN BUTTON CLICK) */}
      {showLogin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to SMIU Portal"
          onClick={() => setShowLogin(false)}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative grid w-full max-w-[920px] grid-cols-1 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.97] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.75)] lg:grid-cols-12"
          >
            {/* Close Button */}
            <button
              type="button"
              aria-label="Close login modal"
              onClick={() => setShowLogin(false)}
              className="absolute right-3.5 top-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--color-text-main)]"
            >
              <X className="h-4 w-4" />
            </button>

            {/* LEFT SHOWCASE PANEL (DESKTOP) */}
            <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-b from-[#064e3b] via-[#053e30] to-[#03261d] p-8 text-white lg:col-span-5 lg:flex">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-emerald-400 to-amber-400"
              />

              <div className="relative z-10 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-200">
                  <Building2 className="h-3.5 w-3.5 text-amber-300" />
                  <span>ESTABLISHED 1885 · KARACHI</span>
                </div>

                <div className="space-y-2.5">
                  <h2 className="text-[24px] font-extrabold leading-[1.2] tracking-tight text-white">
                    Sindh Madressatul Islam University
                  </h2>
                  <p className="text-[13px] leading-relaxed text-emerald-100/80">
                    Role-isolated digital portal for students, faculty, and
                    administration.
                  </p>
                </div>
              </div>

              <div className="relative z-10 space-y-3 border-t border-white/15 pt-5 text-xs text-emerald-50/90">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>Secure role-based access & zero data leakage</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Timetables, results, assignments, digital IDs & fees</span>
                </div>
              </div>
            </aside>

            {/* RIGHT SIGN-IN FORM */}
            <div className="flex flex-col justify-center bg-[var(--color-bg-card)] px-5 py-7 sm:px-9 sm:py-9 lg:col-span-7">
              <div className="mb-6 flex flex-col items-center text-center">
                <div className="mb-3.5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white p-2 shadow-xs ring-4 ring-[var(--color-primary)]/10">
                  {logoIndex < LOGO_SOURCES.length ? (
                    <img
                      src={LOGO_SOURCES[logoIndex]}
                      alt="Sindh Madressatul Islam University Logo"
                      onError={handleLogoError}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-xl bg-[var(--color-primary)] text-white">
                      <GraduationCap className="h-8 w-8" />
                    </div>
                  )}
                </div>

                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--color-primary)]">
                  SMIU Academic Management System
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--color-text-main)]">
                  Sign in to your portal
                </h2>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
                  Select your role format below and enter your official university
                  credentials.
                </p>
              </div>

              {/* Role Format Switcher */}
              <div
                role="group"
                aria-label="Select portal role hint"
                className="mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-1"
              >
                {ROLE_HINTS.map((item) => {
                  const active = activeHint.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveHint(item)}
                      className={`h-8 rounded-lg text-xs font-semibold tracking-wide transition-all duration-200 ${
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

              {/* Credentials Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label
                    htmlFor="email"
                    className="block text-xs font-semibold tracking-wide text-[var(--color-text-main)]"
                  >
                    University Email Address
                  </Label>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--color-text-muted)]" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder={activeHint.placeholder}
                      className="h-11 rounded-xl border-[var(--color-border)] bg-[var(--color-bg-main)] pl-10 pr-3.5 text-sm text-[var(--color-text-main)] transition-colors focus-visible:bg-white"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="password"
                      className="text-xs font-semibold tracking-wide text-[var(--color-text-main)]"
                    >
                      Password
                    </Label>
                    <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                      Case-sensitive
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--color-text-muted)]" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="h-11 rounded-xl border-[var(--color-border)] bg-[var(--color-bg-main)] pl-10 pr-11 text-sm text-[var(--color-text-main)] transition-colors focus-visible:bg-white"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--color-text-main)]"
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
                  className="group mt-2 h-11 w-full rounded-xl bg-[var(--color-primary)] text-sm font-semibold tracking-wide text-white shadow-sm transition-all hover:bg-[var(--color-primary-hover)]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Verifying Credentials...
                    </>
                  ) : (
                    <>
                      <span>Sign In to Portal</span>
                      <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </>
                  )}
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
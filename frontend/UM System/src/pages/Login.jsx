import { useEffect, useState } from "react";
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
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// 1. Add your SMIU Logo paths here (tried in order)
const LOGO_SOURCES = [
  "/assets/smiu-logo.png",
  "/smiu-logo.png",
  "/logo.png",
  "../dist/assets/logo.png",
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

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeHint, setActiveHint] = useState(ROLE_HINTS[0]);
  const [logoIndex, setLogoIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [failedSlides, setFailedSlides] = useState({});
  const [error, setError] = useState("");

  const { login, loading } = useAuth();
  const navigate = useNavigate();

  // Gentle 7-second crossfade slideshow for campus background images
  useEffect(() => {
    if (CAMPUS_SLIDES.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % CAMPUS_SLIDES.length);
    }, 7000);
    return () => clearInterval(timer);
  }, []);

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
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#041f18] px-4 py-6 sm:px-6">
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
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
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

      {/* MAIN AUTHENTICATION CONTAINER */}
      <div className="relative z-10 grid w-full max-w-[960px] grid-cols-1 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.97] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.65)] backdrop-blur-md lg:grid-cols-12">
        {/* LEFT SHOWCASE PANEL (DESKTOP): SMIU HERITAGE & CAMPUS PREVIEW */}
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-b from-[#064e3b] via-[#053e30] to-[#03261d] p-8 text-white lg:col-span-5 lg:flex">
          {/* Decorative Heritage Border Accent */}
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
              <h2 className="text-[26px] font-extrabold leading-[1.2] tracking-tight text-white">
                Sindh Madressatul Islam University
              </h2>
              <p className="text-[13px] leading-relaxed text-emerald-100/80">
                Alma mater of Quaid-e-Azam Muhammad Ali Jinnah — unified digital academic
                portal for students, faculty, and administration.
              </p>
            </div>

            {/* Campus Slide Indicator & Caption */}
            <div className="rounded-xl border border-white/10 bg-black/20 p-3.5 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-200">
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  Campus Archive
                </span>
                <div className="flex items-center gap-1.5">
                  {CAMPUS_SLIDES.map((s, idx) => (
                    <button
                      key={s.src}
                      type="button"
                      aria-label={`View campus slide ${idx + 1}`}
                      onClick={() => setSlideIndex(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        idx === slideIndex
                          ? "w-5 bg-amber-400"
                          : "w-1.5 bg-white/35 hover:bg-white/60"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-xs font-medium text-white/90">
                {currentSlide?.caption}
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-3 border-t border-white/15 pt-5 text-xs text-emerald-50/90">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>Role-isolated access for Students, Faculty & Administration</span>
            </div>
            <div className="flex items-start gap-2.5">
              <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Timetables, results, assignments, digital IDs & fee portal</span>
            </div>
          </div>
        </aside>

        {/* RIGHT SIGN-IN FORM (MOBILE-FIRST, PRECISION ALIGNED) */}
        <main className="flex flex-col justify-center bg-[var(--color-bg-card)] px-5 py-7 sm:px-9 sm:py-9 lg:col-span-7">
          {/* Mobile-only Heritage Pill */}
          <div className="mb-4 flex justify-center lg:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-main)] px-3 py-1 text-[11px] font-semibold text-[var(--color-text-muted)]">
              <Building2 className="h-3 w-3 text-[var(--color-primary)]" />
              SMIU · Est. 1885 · Karachi
            </span>
          </div>

          {/* Brand Header & Optical Logo Alignment */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3.5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white p-2 shadow-xs ring-4 ring-[var(--color-primary)]/10 transition-transform duration-300 hover:scale-105">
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
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--color-text-main)] sm:text-[26px]">
              Sign in to your portal
            </h1>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)] sm:text-[13px]">
              Select your role format below and enter your official university credentials.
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

          {/* Footer */}
          <div className="mt-6 border-t border-[var(--color-border)] pt-4 text-center">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Sindh Madressatul Islam University · Aiwan-e-Tijarat Road, Karachi
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
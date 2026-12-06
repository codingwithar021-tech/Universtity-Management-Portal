import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  GraduationCap,
  LogOut,
  Menu,
  Sun,
  Moon,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import api from "../../api/axiosInstance";
import UserAvatar from "../ui/UserAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";

export default function Navbar({ onMenuClick = () => {} }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(
    () => localStorage.getItem("theme") || "light",
  );
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  console.log(user);
  
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    setAvatarUrl(user?.avatar_url || "");
    if (!user?.id) return;

    api
      .get("/auth/profile")
      .then(({ data }) => {
        const pic = data?.profile?.avatar_url || data?.avatar_url || "";
        if (pic) setAvatarUrl(pic);
      })
      .catch(() => {});
  }, [user?.id, user?.avatar_url]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="z-30 flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onMenuClick}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-main)] transition-colors duration-200 hover:bg-[var(--color-bg-main)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 md:hidden">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)] text-[var(--color-bg-card)]">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="whitespace-nowrap text-sm font-bold tracking-tight text-[var(--color-text-main)]">
            UM System
          </span>
        </div>
        <div className="hidden min-w-0 md:block">
          <h2 className="truncate text-base font-semibold text-[var(--color-text-main)]">
            Welcome back, {user?.name}
          </h2>
          <p className="text-xs text-[var(--color-text-muted)]">
            {user?.role} Workspace
          </p>
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Open user profile menu"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-[var(--color-text-main)] outline-none transition-colors duration-200 hover:bg-[var(--color-bg-main)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] data-popup-open:bg-[var(--color-bg-main)]"
        >
          <UserAvatar name={user?.name} avatarUrl={avatarUrl} size="sm" />
          <span className="hidden max-w-36 truncate text-sm font-medium md:inline">
            {user?.name}
          </span>
          <ChevronDown className="hidden h-4 w-4 text-[var(--color-text-muted)] md:block" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          className="w-72 max-w-[calc(100vw-1.5rem)]"
        >
          <DropdownMenuLabel className="flex items-center gap-3 px-3 py-2.5">
            <UserAvatar name={user?.name} avatarUrl={avatarUrl} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--color-text-main)]">
                {user?.name}
              </p>
              <p className="truncate text-xs font-normal text-[var(--color-text-muted)]">
                {user?.email}
              </p>
              <Badge variant="secondary" className="mt-1.5">
                {user?.role} account
              </Badge>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => navigate("/profile")}
            className="cursor-pointer px-3 py-2"
          >
            <UserRound className="h-4 w-4" />
            My Profile &amp; Password
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="cursor-pointer px-3 py-2"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleLogout}
            className="cursor-pointer px-3 py-2 font-semibold text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Sign Out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
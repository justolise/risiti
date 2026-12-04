import {
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  Receipt,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";

const nav = [
  { to: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/expenses", label: "Expenses", Icon: Receipt },
  { to: "/suppliers", label: "Suppliers", Icon: Users },
  { to: "/vouchers", label: "Vouchers", Icon: FileText },
  { to: "/reports", label: "Reports", Icon: BarChart3 },
  { to: "/settings", label: "Settings", Icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[var(--spacing-sidebar)_1fr]">
      <aside className="hidden border-r border-border bg-surface lg:block">
        <div className="flex h-14 items-center px-6 text-lg font-semibold text-primary">
          Risiti
        </div>
        <nav aria-label="Main" className="space-y-1 px-3 py-2">
          {nav.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-primary-soft text-primary"
                    : "text-muted hover:bg-surface-2 hover:text-text"
                }`
              }
            >
              <Icon className="size-5 shrink-0" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col pb-16 lg:pb-0">
        <header className="safe-top sticky top-0 z-10 flex min-h-14 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-md lg:px-6">
          <div className="min-w-0 truncate text-sm">
            <span className="mr-2 font-semibold text-primary lg:hidden">
              Risiti
            </span>
            <span className="text-muted">{user?.org?.name}</span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <button
              onClick={toggle}
              aria-label={
                theme === "dark"
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
              className="grid size-10 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              {theme === "dark" ? (
                <Sun className="size-5" />
              ) : (
                <Moon className="size-5" />
              )}
            </button>
            <button
              onClick={logout}
              aria-label="Log out"
              className="grid size-10 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <LogOut className="size-5" />
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="safe-bottom fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-border bg-surface/90 backdrop-blur-md lg:hidden"
      >
        {nav.slice(0, 4).map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${isActive ? "text-primary" : "text-muted"}`
            }
          >
            <Icon className="size-5" aria-hidden /> {label}
          </NavLink>
        ))}
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${isActive ? "text-primary" : "text-muted"}`
          }
        >
          <Settings className="size-5" aria-hidden /> More
        </NavLink>
      </nav>
    </div>
  );
}

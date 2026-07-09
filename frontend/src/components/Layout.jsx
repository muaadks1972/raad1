import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard, Users, BookOpen, GraduationCap, UsersRound,
  ClipboardList, FunctionSquare, FileText, FileBarChart, HardDriveDownload,
  BookOpenText, Moon, Sun, LogOut, User, FileQuestion, Sparkles,
} from "lucide-react";

const nav = [
  { to: "/", label: "لوحة التحكم", icon: LayoutDashboard, roles: ["admin", "teacher"], testid: "nav-dashboard" },
  { to: "/teachers", label: "المدرسون", icon: Users, roles: ["admin"], testid: "nav-teachers" },
  { to: "/subjects", label: "المواد", icon: BookOpen, roles: ["admin"], testid: "nav-subjects" },
  { to: "/sections", label: "الشعب", icon: UsersRound, roles: ["admin"], testid: "nav-sections" },
  { to: "/students", label: "الطلبة", icon: GraduationCap, roles: ["admin", "teacher"], testid: "nav-students" },
  { to: "/grades", label: "سجل الدرجات", icon: ClipboardList, roles: ["admin", "teacher"], testid: "nav-grades" },
  { to: "/formulas", label: "المعادلات", icon: FunctionSquare, roles: ["admin", "teacher"], testid: "nav-formulas" },
  { to: "/exam-questions", label: "أسئلة الامتحانات", icon: FileQuestion, roles: ["admin", "teacher"], testid: "nav-exam-questions" },
  { to: "/reports", label: "التقارير", icon: FileText, roles: ["admin", "teacher"], testid: "nav-reports" },
  { to: "/custom-report", label: "تقرير مخصص", icon: FileBarChart, roles: ["admin"], testid: "nav-custom-report" },
  { to: "/backup", label: "النسخ الاحتياطي", icon: HardDriveDownload, roles: ["admin"], testid: "nav-backup" },
  { to: "/guide", label: "دليل الاستخدام", icon: BookOpenText, roles: ["admin", "teacher"], testid: "nav-guide" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const items = nav.filter((n) => n.roles.includes(user?.role));

  return (
    <div className="flex min-h-screen" data-testid="app-layout">
      {/* Main content */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="h-16 border-b border-border bg-card/60 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between px-6" data-testid="app-header">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md bg-primary text-primary-foreground grid place-content-center font-display font-bold text-lg">ك</div>
            <div className="leading-tight">
              <div className="font-display font-bold text-sm sm:text-base">متوسطة كريمة أل البيت</div>
              <div className="text-[11px] text-muted-foreground">نظام تسجيل الدرجات وسجل المتابعة</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={toggle}
              data-testid="theme-toggle"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate("/profile")} data-testid="profile-button">
              <User className="h-4 w-4 me-2" />
              {user?.full_name || user?.username}
            </Button>
            <Button variant="ghost" size="sm" onClick={async () => { await logout(); navigate("/login"); }} data-testid="logout-button">
              <LogOut className="h-4 w-4 me-2" />خروج
            </Button>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          {/* Right sidebar (RTL) — placed FIRST so it renders at RTL start (right side) */}
          <aside className="w-64 border-e border-border bg-card/40 hidden lg:block shrink-0" data-testid="sidebar">
            <nav className="p-4 space-y-1 sticky top-16">
              {items.map(({ to, label, icon: Icon, testid }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  data-testid={testid}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors
                     ${isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted"}`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>

          {/* Content area */}
          <div className="flex-1 min-w-0 overflow-x-auto">
            <div className="p-6 lg:p-8">
              <Outlet />
            </div>
            <footer className="border-t border-border py-4 text-center text-xs text-muted-foreground">
              <div className="flex items-center justify-center gap-2">
                <Sparkles className="h-3 w-3" />
                <span>تطوير المهندس معاد كاظم</span>
                <span className="opacity-50">·</span>
                <span>© {new Date().getFullYear()} متوسطة كريمة أل البيت</span>
              </div>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}

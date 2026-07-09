import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard, Users, BookOpen, GraduationCap, UsersRound,
  ClipboardList, FunctionSquare, FileText, FileBarChart, HardDriveDownload,
  BookOpenText, Moon, Sun, LogOut, User, FileQuestion, ChevronLeft, GraduationCap as SchoolIcon,
} from "lucide-react";

const nav = [
  { to: "/", label: "لوحة الأداء", icon: LayoutDashboard, roles: ["admin", "teacher"], testid: "nav-dashboard" },
  { to: "/teachers", label: "المدرسون", icon: Users, roles: ["admin"], testid: "nav-teachers" },
  { to: "/subjects", label: "المواد", icon: BookOpen, roles: ["admin"], testid: "nav-subjects" },
  { to: "/sections", label: "الشعب", icon: UsersRound, roles: ["admin"], testid: "nav-sections" },
  { to: "/students", label: "الطلبة", icon: GraduationCap, roles: ["admin", "teacher"], testid: "nav-students" },
  { to: "/grades", label: "سجل درجات المادة", icon: ClipboardList, roles: ["admin", "teacher"], testid: "nav-grades" },
  { to: "/formulas", label: "معادلاتي", icon: FunctionSquare, roles: ["admin", "teacher"], testid: "nav-formulas" },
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
    <div className="flex min-h-screen bg-background" data-testid="app-layout">
      {/* Main content area (LEFT in RTL because sidebar is FIRST in flex row) */}
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="p-6 lg:p-10 flex-1">
          <Outlet />
        </div>
        <footer className="py-4 text-center text-xs text-muted-foreground">
          <span>تطوير المهندس معاد كاظم</span>
          <span className="opacity-50 mx-2">·</span>
          <span>© {new Date().getFullYear()} متوسطة كريمة أل البيت</span>
        </footer>
      </main>

      {/* Right sidebar (RTL) — placed FIRST so it renders at RTL start (right side) */}
      <aside className="w-72 shrink-0 hidden lg:flex flex-col bg-card border-s border-border sticky top-0 h-screen" data-testid="sidebar">
        {/* Brand header */}
        <div className="bg-primary text-primary-foreground p-5 flex items-center gap-3">
          <div className="h-11 w-11 rounded-md bg-primary-foreground/15 grid place-content-center backdrop-blur-sm">
            <SchoolIcon className="h-6 w-6" />
          </div>
          <div className="leading-tight flex-1">
            <div className="text-[11px] font-medium tracking-[0.15em] opacity-80 font-display">GRADE REPORT</div>
            <div className="font-display font-bold text-base">متوسطة كريمة آل البيت</div>
            <div className="text-[11px] opacity-80 mt-0.5">سجل الدرجات والمتابعة</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {items.map(({ to, label, icon: Icon, testid }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={testid}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-md px-3.5 py-2.5 text-sm font-medium transition-colors
                 ${isActive
                   ? "bg-primary text-primary-foreground shadow-sm"
                   : "text-foreground/80 hover:bg-muted hover:text-foreground"}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-start">{label}</span>
                  {isActive && <ChevronLeft className="h-4 w-4 opacity-80" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User panel */}
        <div className="border-t border-border p-4">
          <button
            onClick={() => navigate("/profile")}
            data-testid="profile-button"
            className="w-full flex items-center gap-3 rounded-md p-2 hover:bg-muted transition-colors text-start"
          >
            <div className="h-10 w-10 rounded-full bg-primary/10 text-primary grid place-content-center">
              <User className="h-5 w-5" />
            </div>
            <div className="flex-1 leading-tight">
              <div className="font-display font-semibold text-sm truncate">{user?.full_name || user?.username}</div>
              <div className="text-[11px] text-muted-foreground">{user?.role === "admin" ? "مدير النظام" : "مدرس"}</div>
            </div>
          </button>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={toggle}
              data-testid="theme-toggle"
              className="justify-center"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 me-1.5" /> : <Moon className="h-4 w-4 me-1.5" />}
              {theme === "dark" ? "فاتح" : "داكن"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => { await logout(); navigate("/login"); }}
              data-testid="logout-button"
              className="justify-center"
            >
              <LogOut className="h-4 w-4 me-1.5" />
              خروج
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar (< lg) */}
      <div className="lg:hidden fixed top-0 inset-x-0 h-14 bg-primary text-primary-foreground flex items-center justify-between px-4 z-40 border-b border-primary/50">
        <div className="flex items-center gap-2">
          <SchoolIcon className="h-5 w-5" />
          <span className="font-display font-bold">Grade Report</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={toggle} className="text-primary-foreground hover:bg-primary-foreground/10">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={async () => { await logout(); navigate("/login"); }} className="text-primary-foreground hover:bg-primary-foreground/10">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

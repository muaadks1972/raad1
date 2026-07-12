import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import BottomNav from "@/components/BottomNav";
import TopClock from "@/components/TopClock";
import { useChatNotifications } from "@/lib/chatNotifications";
import {
  LayoutDashboard, Users, BookOpen, GraduationCap, UsersRound,
  ClipboardList, FunctionSquare, FileText, FileBarChart, HardDriveDownload,
  BookOpenText, Moon, Sun, LogOut, User, FileQuestion, ChevronLeft,
  GraduationCap as SchoolIcon, Menu, Tags, Link as LinkIcon, CalendarClock,
  Cog, Archive, MessageCircle,
} from "lucide-react";

const nav = [
  { to: "/dashboard", label: "لوحة الأداء", icon: LayoutDashboard, roles: ["admin", "teacher"], testid: "nav-dashboard" },
  { to: "/teachers", label: "المدرسين", icon: Users, roles: ["admin"], testid: "nav-teachers" },
  { to: "/subjects", label: "المواد", icon: BookOpen, roles: ["admin"], testid: "nav-subjects" },
  { to: "/sections", label: "الشعب", icon: UsersRound, roles: ["admin"], testid: "nav-sections" },
  { to: "/students", label: "الطلبة", icon: GraduationCap, roles: ["admin", "teacher"], testid: "nav-students" },
  { to: "/grades", label: "سجل درجات المادة", icon: ClipboardList, roles: ["admin", "teacher"], testid: "nav-grades" },
  { to: "/quick-entry", label: "الإدخال السريع", icon: ClipboardList, roles: ["admin", "teacher"], testid: "nav-quick-entry" },
  { to: "/categories", label: "تصنيف الامتحانات", icon: Tags, roles: ["admin", "teacher"], testid: "nav-categories" },
  { to: "/formulas", label: "معادلاتي", icon: FunctionSquare, roles: ["admin", "teacher"], testid: "nav-formulas" },
  { to: "/exam-questions", label: "أسئلة الامتحانات", icon: FileQuestion, roles: ["admin", "teacher"], testid: "nav-exam-questions" },
  { to: "/lessons", label: "روابط الدروس", icon: LinkIcon, roles: ["admin", "teacher"], testid: "nav-lessons" },
  { to: "/schedule", label: "الجدول الأسبوعي", icon: CalendarClock, roles: ["admin", "teacher"], testid: "nav-schedule" },
  { to: "/reports", label: "التقارير", icon: FileText, roles: ["admin", "teacher"], testid: "nav-reports" },
  { to: "/custom-report", label: "تقرير مخصص", icon: FileBarChart, roles: ["admin"], testid: "nav-custom-report" },
  { to: "/chat", label: "المحادثات", icon: MessageCircle, roles: ["admin", "teacher"], testid: "nav-chat" },
  { to: "/backup", label: "النسخ الاحتياطي", icon: HardDriveDownload, roles: ["admin"], testid: "nav-backup" },
  { to: "/snapshots", label: "النسخ السنوية", icon: Archive, roles: ["admin"], testid: "nav-snapshots" },
  { to: "/settings", label: "إعدادات المدرسة", icon: Cog, roles: ["admin"], testid: "nav-settings" },
  { to: "/guide", label: "دليل الاستخدام", icon: BookOpenText, roles: ["admin", "teacher"], testid: "nav-guide" },
];

function SidebarContent({ items, user, theme, toggle, logout, navigate, settings, onNav }) {
  const schoolName = settings?.school_name || "متوسطة كريمة آل البيت";
  const subtitle = settings?.subtitle || "سجل الدرجات والمتابعة";
  const logo = settings?.logo_letter || "ك";
  const { unread } = useChatNotifications();
  return (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="bg-primary text-primary-foreground p-5 flex items-center gap-3">
        <div className="h-11 w-11 rounded-md bg-primary-foreground/15 grid place-content-center backdrop-blur-sm font-display font-black text-xl">
          {logo}
        </div>
        <div className="leading-tight flex-1 min-w-0">
          <div className="text-[11px] font-medium tracking-[0.15em] opacity-80 font-display">GRADE REPORT</div>
          <div className="font-display font-bold text-base truncate">{schoolName}</div>
          <div className="text-[11px] opacity-80 mt-0.5 truncate">{subtitle}</div>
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
            onClick={onNav}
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
                {to === "/chat" && unread.total > 0 && (
                  <span data-testid="sidebar-chat-badge" className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-content-center animate-pulse">
                    {unread.total > 99 ? "99+" : unread.total}
                  </span>
                )}
                {isActive && <ChevronLeft className="h-4 w-4 opacity-80" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User panel */}
      <div className="border-t border-border p-4">
        <button
          onClick={() => { navigate("/profile"); onNav && onNav(); }}
          data-testid="profile-button"
          className="w-full flex items-center gap-3 rounded-md p-2 hover:bg-muted transition-colors text-start"
        >
          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary grid place-content-center">
            <User className="h-5 w-5" />
          </div>
          <div className="flex-1 leading-tight min-w-0">
            <div className="font-display font-semibold text-sm truncate">{user?.full_name || user?.username}</div>
            <div className="text-[11px] text-muted-foreground">{user?.role === "admin" ? "مدير النظام" : "مدرس"}</div>
          </div>
        </button>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Button variant="outline" size="sm" onClick={toggle} data-testid="theme-toggle" className="justify-center">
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
        {user?.role === "admin" && (
          <Button
            variant="default"
            size="sm"
            className="w-full mt-2 justify-center"
            data-testid="sidebar-school-settings-btn"
            onClick={() => { navigate("/settings"); onNav && onNav(); }}
          >
            <Cog className="h-4 w-4 me-1.5" />
            إعدادات المدرسة
          </Button>
        )}
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = nav.filter((n) => n.roles.includes(user?.role));
  const sharedProps = { items, user, theme, toggle, logout, navigate, settings };

  return (
    <div className="flex min-h-screen bg-background" data-testid="app-layout">
      {/* SIDEBAR FIRST → renders on the RIGHT in RTL */}
      <aside className="w-72 shrink-0 hidden lg:flex flex-col bg-card border-s border-border sticky top-0 h-screen" data-testid="sidebar">
        <SidebarContent {...sharedProps} />
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Desktop top bar with live clock */}
        <div className="hidden lg:flex items-center justify-between h-11 px-6 border-b border-border bg-card/60 backdrop-blur-sm sticky top-0 z-30" data-testid="desktop-top-bar">
          <TopClock className="text-sm text-foreground" />
          <div className="text-xs text-muted-foreground">
            {settings?.school_name || "متوسطة كريمة آل البيت"}
          </div>
        </div>

        {/* Mobile top bar */}
        <header className="lg:hidden bg-primary text-primary-foreground sticky top-0 z-30">
          <div className="h-14 flex items-center justify-between px-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-primary-foreground/10" data-testid="mobile-menu-button">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="p-0 w-[300px]" data-testid="mobile-sidebar">
                <SidebarContent {...sharedProps} onNav={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <div className="flex items-center gap-2 font-display font-bold text-sm min-w-0">
              <SchoolIcon className="h-5 w-5 shrink-0" />
              <span className="truncate">{settings?.school_name || "متوسطة كريمة آل البيت"}</span>
            </div>
            <div className="flex items-center gap-1">
              {user?.role === "admin" && (
                <Button variant="ghost" size="icon" onClick={() => navigate("/settings")} className="text-primary-foreground hover:bg-primary-foreground/10" data-testid="mobile-school-settings-btn" aria-label="إعدادات المدرسة">
                  <Cog className="h-4 w-4" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={toggle} className="text-primary-foreground hover:bg-primary-foreground/10">
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div className="px-3 pb-1.5 flex items-center justify-center bg-primary/95">
            <TopClock className="text-[11px] text-primary-foreground/95" />
          </div>
        </header>

        <div className="p-4 sm:p-6 lg:p-10 flex-1 min-w-0 pb-20 lg:pb-6">
          <Outlet />
        </div>
        <footer className="py-4 text-center text-xs text-muted-foreground px-4 pb-20 lg:pb-4">
          <span>{settings?.footer_note || "تطوير المهندس معاد كاظم"}</span>
          <span className="opacity-50 mx-2">·</span>
          <span>© {new Date().getFullYear()} {settings?.school_name || "متوسطة كريمة آل البيت"}</span>
        </footer>
      </main>

      {/* Mobile bottom navigation */}
      <BottomNav moreDrawer={
        <Sheet>
          <SheetTrigger asChild>
            <button
              data-testid="bn-more-button"
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <Menu className="h-5 w-5 opacity-80" />
              <span className="leading-none">المزيد</span>
            </button>
          </SheetTrigger>
          <SheetContent side="right" className="p-0 w-[300px]" data-testid="more-sidebar">
            <SidebarContent {...sharedProps} />
          </SheetContent>
        </Sheet>
      } />
    </div>
  );
}

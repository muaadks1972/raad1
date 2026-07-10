import { NavLink } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { LayoutDashboard, ClipboardList, Zap, CalendarClock, Menu } from "lucide-react";

const primaryItems = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard, testid: "bn-dashboard" },
  { to: "/grades", label: "الدرجات", icon: ClipboardList, testid: "bn-grades" },
  { to: "/quick-entry", label: "إدخال سريع", icon: Zap, testid: "bn-quick-entry" },
  { to: "/schedule", label: "الجدول", icon: CalendarClock, testid: "bn-schedule" },
];

export default function BottomNav({ moreDrawer }) {
  const { user } = useAuth();
  if (!user || user === false) return null;

  return (
    <nav
      data-testid="bottom-nav"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card border-t border-border shadow-[0_-4px_12px_rgba(0,0,0,0.04)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5 h-14 ps-14 sm:ps-0">
        {primaryItems.map(({ to, label, icon: Icon, testid }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            data-testid={testid}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors
               ${isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`h-5 w-5 ${isActive ? "" : "opacity-80"}`} />
                <span className="leading-none">{label}</span>
              </>
            )}
          </NavLink>
        ))}
        {moreDrawer}
      </div>
    </nav>
  );
}

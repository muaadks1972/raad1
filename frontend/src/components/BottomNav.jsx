import { NavLink } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useChatNotifications } from "@/lib/chatNotifications";
import { LayoutDashboard, ClipboardList, Zap, MessageCircle } from "lucide-react";

const primaryItems = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard, testid: "bn-dashboard" },
  { to: "/grades", label: "الدرجات", icon: ClipboardList, testid: "bn-grades" },
  { to: "/quick-entry", label: "إدخال سريع", icon: Zap, testid: "bn-quick-entry" },
  { to: "/chat", label: "المحادثات", icon: MessageCircle, testid: "bn-chat", showBadge: true },
];

export default function BottomNav({ moreDrawer }) {
  const { user } = useAuth();
  const { unread } = useChatNotifications();
  if (!user || user === false) return null;

  return (
    <nav
      data-testid="bottom-nav"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card border-t border-border shadow-[0_-4px_12px_rgba(0,0,0,0.04)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5 h-14 ps-14 sm:ps-0">
        {primaryItems.map(({ to, label, icon: Icon, testid, showBadge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            data-testid={testid}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors
               ${isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"}`
            }
          >
            {({ isActive }) => (
              <>
                <div className="relative">
                  <Icon className={`h-5 w-5 ${isActive ? "" : "opacity-80"}`} />
                  {showBadge && unread.total > 0 && (
                    <span data-testid="bn-chat-badge" className="absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold grid place-content-center">
                      {unread.total > 9 ? "9+" : unread.total}
                    </span>
                  )}
                </div>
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

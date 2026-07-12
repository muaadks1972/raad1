import { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const Ctx = createContext(null);

/**
 * Global unread-messages state + browser notifications.
 * Polls /chat/unread every 15s while user is logged in.
 * Shows a browser notification when a NEW message arrives (compared to previous poll).
 */
export function ChatNotificationsProvider({ children }) {
  const { user } = useAuth();
  const [unread, setUnread] = useState({ total: 0, threads: {} });
  const [permission, setPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );
  const lastCountRef = useRef(0);
  const lastAtRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!user || user === false) return;
    try {
      const { data } = await api.get("/chat/unread");
      setUnread({ total: data.total || 0, threads: data.threads || {} });
      // Notify if unread increased since last poll
      if (data.total > lastCountRef.current && data.latest_at && data.latest_at !== lastAtRef.current) {
        showBrowserNotification(data.total);
        playSound();
      }
      lastCountRef.current = data.total;
      lastAtRef.current = data.latest_at || null;
    } catch { /* ignore */ }
  }, [user]);

  useEffect(() => {
    if (!user || user === false) return;
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [user, refresh]);

  const requestPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return "denied";
    if (Notification.permission === "default") {
      const p = await Notification.requestPermission();
      setPermission(p);
      return p;
    }
    setPermission(Notification.permission);
    return Notification.permission;
  }, []);

  return (
    <Ctx.Provider value={{ unread, refresh, permission, requestPermission }}>
      {children}
    </Ctx.Provider>
  );
}

export function useChatNotifications() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useChatNotifications must be within ChatNotificationsProvider");
  return c;
}

function showBrowserNotification(count) {
  try {
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    // Prefer SW-based notification (works even when tab is unfocused)
    if (navigator.serviceWorker?.ready) {
      navigator.serviceWorker.ready.then((reg) => {
        try {
          reg.showNotification("رسالة جديدة — سجل الدرجات", {
            body: `لديك ${count} رسالة غير مقروءة`,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag: "chat-unread",
            renotify: true,
            dir: "rtl",
            lang: "ar",
          });
        } catch { /* fallback */ }
      });
    } else {
      new Notification("رسالة جديدة — سجل الدرجات", {
        body: `لديك ${count} رسالة غير مقروءة`,
        icon: "/icon-192.png",
        tag: "chat-unread",
      });
    }
  } catch { /* ignore */ }
}

function playSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch { /* ignore */ }
}

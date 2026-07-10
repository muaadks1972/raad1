import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const SettingsCtx = createContext(null);

function hexToHSL(hex) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let hue = 0, sat = 0;
  const light = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    sat = light > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: hue = ((g - b) / d + (g < b ? 6 : 0)); break;
      case g: hue = ((b - r) / d + 2); break;
      case b: hue = ((r - g) / d + 4); break;
      default: break;
    }
    hue /= 6;
  }
  return [Math.round(hue * 360), Math.round(sat * 100), Math.round(light * 100)];
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(null);

  const applyColor = (hex) => {
    if (!hex) return;
    const [h, s, l] = hexToHSL(hex);
    const root = document.documentElement;
    root.style.setProperty("--primary", `${h} ${s}% ${l}%`);
    root.style.setProperty("--ring", `${h} ${s}% ${l}%`);
    // Dark theme: lighter version
    root.style.setProperty("--primary-dark-override", `${h} ${Math.min(s + 10, 100)}% ${Math.min(l + 15, 60)}%`);
  };

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get("/settings");
      setSettings(data);
      applyColor(data.primary_color);
      if (data.school_name) document.title = `${data.school_name} — سجل الدرجات`;
      try { localStorage.setItem("school-settings", JSON.stringify(data)); } catch { /* ignore */ }
    } catch {
      /* not logged in yet or endpoint failure — silently ignore */
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <SettingsCtx.Provider value={{ settings, refresh }}>
      {children}
    </SettingsCtx.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsCtx);
  if (!ctx) throw new Error("useSettings must be within SettingsProvider");
  return ctx;
}

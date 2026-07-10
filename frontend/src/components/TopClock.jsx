import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

/**
 * Live Arabic clock + date displayed at the top of the screen.
 * Uses locale "ar-EG" for a Hindi-Arabic digits look and Gregorian calendar.
 * Updates every second.
 */
export default function TopClock({ compact = false, className = "" }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const time = now.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: compact ? undefined : "2-digit" });
  const date = now.toLocaleDateString("ar-EG", { weekday: compact ? "short" : "long", day: "numeric", month: compact ? "short" : "long", year: "numeric" });
  return (
    <div
      data-testid="top-clock"
      className={`inline-flex items-center gap-2 tabular-nums font-mono ${className}`}
      dir="rtl"
      title={`${date} — ${time}`}
    >
      <Clock className="h-4 w-4 opacity-80 shrink-0" />
      <span data-testid="top-clock-time" className="font-semibold whitespace-nowrap">{time}</span>
      {!compact && (
        <>
          <span className="opacity-50">·</span>
          <span data-testid="top-clock-date" className="whitespace-nowrap">{date}</span>
        </>
      )}
    </div>
  );
}

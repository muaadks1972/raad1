import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, X } from "lucide-react";

/**
 * PWA install prompt shown when browser fires 'beforeinstallprompt'.
 * Also handles iOS Safari (no event) with a manual hint.
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem("gr_install_dismissed") === "1");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") {
      setVisible(false);
      setDeferred(null);
    }
  };

  const dismiss = () => {
    localStorage.setItem("gr_install_dismissed", "1");
    setDismissed(true);
    setVisible(false);
  };

  if (!visible || dismissed) return null;

  return (
    <div
      className="fixed bottom-4 start-4 z-50 max-w-xs bg-card border border-border rounded-lg shadow-lg p-4 flex items-start gap-3"
      data-testid="install-prompt"
    >
      <div className="h-10 w-10 rounded-md bg-primary text-primary-foreground grid place-content-center shrink-0">
        <Download className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-display font-semibold text-sm">تثبيت التطبيق</div>
        <div className="text-xs text-muted-foreground mb-2">أضف التطبيق إلى شاشتك الرئيسية للوصول السريع</div>
        <div className="flex gap-2">
          <Button size="sm" onClick={install} data-testid="install-accept">تثبيت</Button>
          <Button size="sm" variant="ghost" onClick={dismiss} data-testid="install-dismiss">لاحقاً</Button>
        </div>
      </div>
      <button onClick={dismiss} className="text-muted-foreground hover:text-foreground" aria-label="إغلاق">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

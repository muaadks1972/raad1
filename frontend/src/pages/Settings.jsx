import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import DbInfoCard from "@/components/DbInfoCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Save, Palette, School } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/settings";

export default function Settings() {
  const { settings, refresh } = useSettings();
  const [form, setForm] = useState({ school_name: "", subtitle: "", primary_color: "#35704E", logo_letter: "ك", footer_note: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        school_name: settings.school_name || "",
        subtitle: settings.subtitle || "",
        primary_color: settings.primary_color || "#35704E",
        logo_letter: settings.logo_letter || "ك",
        footer_note: settings.footer_note || "",
      });
    }
  }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await api.put("/settings", form);
      toast.success("تم حفظ إعدادات المدرسة");
      refresh();
    } catch (e) { toast.error(apiError(e)); }
    setSaving(false);
  };

  return (
    <div data-testid="settings-page">
      <PageHeader title="إعدادات النظام" description="تخصيص هوية المدرسة (الاسم، اللون، الشعار)" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <School className="h-5 w-5 text-primary" />
              <h2 className="font-display text-lg font-semibold">هوية المدرسة</h2>
            </div>
            <div>
              <Label>اسم المدرسة</Label>
              <Input data-testid="settings-school-name" value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} />
            </div>
            <div>
              <Label>العنوان الفرعي</Label>
              <Input data-testid="settings-subtitle" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="مثال: سجل الدرجات والمتابعة" />
            </div>
            <div>
              <Label>حرف الشعار</Label>
              <Input data-testid="settings-logo-letter" maxLength={2} value={form.logo_letter} onChange={(e) => setForm({ ...form, logo_letter: e.target.value })} />
            </div>
            <div>
              <Label>نص التذييل</Label>
              <Textarea data-testid="settings-footer-note" rows={2} value={form.footer_note} onChange={(e) => setForm({ ...form, footer_note: e.target.value })} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Palette className="h-5 w-5 text-primary" />
              <h2 className="font-display text-lg font-semibold">التصميم</h2>
            </div>
            <div>
              <Label>اللون الرئيسي</Label>
              <div className="flex gap-2 mt-1">
                <Input data-testid="settings-color-picker" type="color" value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} className="w-16 h-10 p-1" />
                <Input value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} className="font-mono flex-1" />
              </div>
            </div>
            <div>
              <Label className="mb-2 block">ألوان مقترحة</Label>
              <div className="grid grid-cols-6 gap-2">
                {["#35704E", "#0B2545", "#7C2D12", "#4C1D95", "#164E63", "#831843"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setForm({ ...form, primary_color: c })}
                    data-testid={`preset-${c}`}
                    className="h-10 rounded-md border-2 border-transparent hover:border-foreground/30 transition-colors"
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>

            {/* Preview */}
            <div className="rounded-md border border-border p-4">
              <div className="text-xs text-muted-foreground mb-2">معاينة</div>
              <div className="rounded-md p-4 text-white flex items-center gap-3" style={{ backgroundColor: form.primary_color }}>
                <div className="h-10 w-10 rounded-md bg-white/20 grid place-content-center font-display font-black text-xl">{form.logo_letter || "ك"}</div>
                <div className="leading-tight">
                  <div className="font-display font-bold">{form.school_name || "اسم المدرسة"}</div>
                  <div className="text-xs opacity-90">{form.subtitle || "العنوان الفرعي"}</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 flex justify-end">
        <Button onClick={save} disabled={saving} data-testid="settings-save-button">
          <Save className="h-4 w-4 me-2" />{saving ? "جاري الحفظ…" : "حفظ الإعدادات"}
        </Button>
      </div>

      <div className="mt-6">
        <DbInfoCard />
      </div>
    </div>
  );
}

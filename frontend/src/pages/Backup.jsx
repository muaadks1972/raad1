import { useRef, useState } from "react";
import { api, API, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Download, Upload, Database, FileArchive, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export default function Backup() {
  const fileRef = useRef(null);
  const [restoring, setRestoring] = useState(false);

  const download = async (endpoint, filename, mediaType) => {
    try {
      const res = await api.get(endpoint, { responseType: "blob" });
      const url = URL.createObjectURL(new Blob([res.data], { type: mediaType }));
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      toast.success("تم التنزيل");
    } catch (e) { toast.error(apiError(e)); }
  };

  const restore = async () => {
    const f = fileRef.current?.files?.[0];
    if (!f) return toast.error("اختر ملف النسخة الاحتياطية");
    if (!confirm("سيتم استبدال كل البيانات (باستثناء حساب المدير) — هل أنت متأكد؟")) return;
    setRestoring(true);
    const fd = new FormData();
    fd.append("file", f);
    try {
      const { data } = await api.post("/backup/restore", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`تم الاسترجاع بنجاح`);
      console.log("restored", data);
    } catch (e) { toast.error(apiError(e)); }
    setRestoring(false);
  };

  return (
    <div data-testid="backup-page">
      <PageHeader
        title="النسخ الاحتياطية والتصدير"
        description="إدارة النسخ الاحتياطية للنظام وتصدير قاعدة البيانات"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-md bg-primary/10 text-primary grid place-content-center"><Database className="h-6 w-6" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold">نسخة احتياطية كاملة</h3>
                <p className="text-sm text-muted-foreground">تحميل جميع بيانات النظام كملف JSON</p>
              </div>
            </div>
            <Button className="w-full" onClick={() => download("/backup/create", `backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json")} data-testid="backup-download-button">
              <Download className="h-4 w-4 me-2" />تحميل نسخة احتياطية
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-md bg-accent/10 text-accent grid place-content-center"><Upload className="h-6 w-6" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold">استرجاع نسخة</h3>
                <p className="text-sm text-muted-foreground">اختر ملف JSON لاستعادة بيانات النظام</p>
              </div>
            </div>
            <Input ref={fileRef} type="file" accept=".json" data-testid="backup-file-input" />
            <Button className="w-full" variant="outline" onClick={restore} disabled={restoring} data-testid="backup-restore-button">
              <Upload className="h-4 w-4 me-2" />{restoring ? "جاري الاسترجاع…" : "استرجاع"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-md bg-emerald-500/10 text-emerald-600 grid place-content-center"><Database className="h-6 w-6" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold">تصدير SQLite</h3>
                <p className="text-sm text-muted-foreground">تنزيل قاعدة البيانات بصيغة SQLite</p>
              </div>
            </div>
            <Button className="w-full" variant="outline" onClick={() => download("/export/sqlite", `grade-report.sqlite`, "application/x-sqlite3")} data-testid="export-sqlite-button">
              <Download className="h-4 w-4 me-2" />تنزيل SQLite
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-md bg-amber-500/10 text-amber-600 grid place-content-center"><FileArchive className="h-6 w-6" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold">تصدير لـ Access</h3>
                <p className="text-sm text-muted-foreground">ملف ZIP يحتوي CSV لكل جدول قابل للاستيراد في Microsoft Access</p>
              </div>
            </div>
            <Button className="w-full" variant="outline" onClick={() => download("/export/access", `grade-report-access.zip`, "application/zip")} data-testid="export-access-button">
              <Download className="h-4 w-4 me-2" />تنزيل ZIP للـ Access
            </Button>
          </CardContent>
        </Card>
      </div>

      <Alert className="mt-6" data-testid="backup-notice">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription className="text-sm">
          يُنصح بأخذ نسخة احتياطية بشكل دوري (أسبوعياً على الأقل)، خصوصاً قبل إجراء تغييرات كبيرة أو في نهاية الفصل الدراسي.
        </AlertDescription>
      </Alert>
    </div>
  );
}

import { useRef, useState } from "react";
import { api, apiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Upload } from "lucide-react";
import { toast } from "sonner";

/**
 * Reusable Excel import button.
 *  - endpoint: API path (e.g. "/import/teachers")
 *  - label:    button text
 *  - hint:     description shown in dialog
 *  - onDone:   callback after successful import
 */
export default function ImportExcelButton({ endpoint, label = "استيراد Excel", hint, onDone, testId }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);

  const submit = async () => {
    const f = ref.current?.files?.[0];
    if (!f) return toast.error("اختر ملف Excel");
    const fd = new FormData();
    fd.append("file", f);
    setLoading(true);
    try {
      const { data } = await api.post(endpoint, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`تم استيراد ${data.imported || 0} سجل${data.skipped ? ` (تم تخطي ${data.skipped})` : ""}`);
      setOpen(false);
      onDone && onDone();
    } catch (e) { toast.error(apiError(e)); }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" data-testid={testId}><Upload className="h-4 w-4 me-2" />{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {hint && <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">{hint}</p>}
          <Input ref={ref} type="file" accept=".xlsx,.xls" data-testid={`${testId}-file`} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          <Button onClick={submit} disabled={loading} data-testid={`${testId}-submit`}>{loading ? "جاري…" : "استيراد"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

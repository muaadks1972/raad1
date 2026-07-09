import { useEffect, useRef, useState } from "react";
import { api, API, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Upload, Download, Trash2, FileQuestion } from "lucide-react";
import { toast } from "sonner";

export default function ExamQuestions() {
  const [rows, setRows] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", subject_id: "" });
  const fileRef = useRef(null);

  const load = async () => {
    try {
      const [r, s] = await Promise.all([api.get("/exam-questions"), api.get("/subjects")]);
      setRows(r.data); setSubjects(s.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const upload = async () => {
    const f = fileRef.current?.files?.[0];
    if (!f) return toast.error("اختر ملفاً");
    if (!form.title || !form.subject_id) return toast.error("العنوان والمادة مطلوبان");
    const fd = new FormData();
    fd.append("file", f);
    fd.append("title", form.title);
    fd.append("subject_id", form.subject_id);
    try {
      await api.post("/exam-questions", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("تم رفع الملف");
      setOpen(false);
      setForm({ title: "", subject_id: "" });
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  const remove = async (id) => {
    if (!confirm("حذف هذا الملف؟")) return;
    try { await api.delete(`/exam-questions/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  const download = async (r) => {
    try {
      const res = await api.get(`/exam-questions/${r.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url; a.download = r.filename; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(apiError(e)); }
  };

  const subjectName = (id) => subjects.find((s) => s.id === id)?.name || "—";

  return (
    <div data-testid="exam-questions-page">
      <PageHeader
        title="أسئلة الامتحانات"
        description="حفظ ورفع أسئلة الامتحانات لكل مادة"
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="upload-question-button"><Upload className="h-4 w-4 me-2" />رفع ملف</Button>
            </DialogTrigger>
            <DialogContent data-testid="upload-question-dialog">
              <DialogHeader><DialogTitle>رفع ملف أسئلة</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>العنوان</Label><Input data-testid="question-title-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div>
                  <Label>المادة</Label>
                  <Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v })}>
                    <SelectTrigger data-testid="question-subject-select"><SelectValue placeholder="اختر المادة" /></SelectTrigger>
                    <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>الملف</Label><Input data-testid="question-file-input" ref={fileRef} type="file" /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                <Button onClick={upload} data-testid="question-upload-submit">رفع</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>العنوان</TableHead>
                <TableHead>المادة</TableHead>
                <TableHead>اسم الملف</TableHead>
                <TableHead>الحجم</TableHead>
                <TableHead>تاريخ الرفع</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8"><FileQuestion className="mx-auto h-8 w-8 mb-2 opacity-40" />لم يتم رفع أي ملفات بعد</TableCell></TableRow>}
              {rows.map((r) => (
                <TableRow key={r.id} data-testid={`question-row-${r.id}`}>
                  <TableCell className="font-medium">{r.title}</TableCell>
                  <TableCell>{subjectName(r.subject_id)}</TableCell>
                  <TableCell className="font-mono text-xs truncate max-w-xs">{r.filename}</TableCell>
                  <TableCell className="tabular-nums">{(r.size / 1024).toFixed(1)} KB</TableCell>
                  <TableCell className="tabular-nums text-xs">{r.created_at?.slice(0, 10)}</TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => download(r)} data-testid={`download-question-${r.id}`}><Download className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(r.id)} data-testid={`delete-question-${r.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

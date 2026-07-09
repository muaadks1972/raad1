import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, ExternalLink, Link as LinkIcon, Youtube } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

export default function Lessons() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: "", url: "", description: "", subject_id: "" });

  const load = async () => {
    try {
      const [l, s] = await Promise.all([api.get("/lessons"), api.get("/subjects")]);
      setRows(l.data); setSubjects(s.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm({ title: "", url: "", description: "", subject_id: "" }); setOpen(true); };
  const openEdit = (r) => { setEditing(r); setForm({ title: r.title, url: r.url, description: r.description || "", subject_id: r.subject_id || "" }); setOpen(true); };
  const save = async () => {
    if (!form.title || !form.url) return toast.error("العنوان والرابط مطلوبان");
    try {
      if (editing) await api.patch(`/lessons/${editing.id}`, form);
      else await api.post("/lessons", form);
      toast.success("تم الحفظ"); setOpen(false); load();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذا الرابط؟")) return;
    try { await api.delete(`/lessons/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  const subjectName = (id) => subjects.find((s) => s.id === id)?.name || "—";
  const isYouTube = (url) => /youtu\.?be/.test(url || "");

  return (
    <div data-testid="lessons-page">
      <PageHeader
        title="روابط الدروس التعليمية"
        description="انشر هنا روابط الدروس والفيديوهات التعليمية لطلابك"
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} data-testid="add-lesson-button"><Plus className="h-4 w-4 me-2" />رابط جديد</Button>
            </DialogTrigger>
            <DialogContent data-testid="lesson-dialog">
              <DialogHeader><DialogTitle>{editing ? "تعديل رابط" : "رابط جديد"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>العنوان</Label><Input data-testid="lesson-title-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div><Label>الرابط</Label><Input data-testid="lesson-url-input" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></div>
                <div>
                  <Label>المادة (اختياري)</Label>
                  <Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v })}>
                    <SelectTrigger data-testid="lesson-subject-select"><SelectValue placeholder="اختر مادة" /></SelectTrigger>
                    <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>الوصف</Label><Textarea data-testid="lesson-description-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                <Button onClick={save} data-testid="lesson-save-button">حفظ</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      {rows.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          <LinkIcon className="mx-auto h-10 w-10 mb-3 opacity-40" />
          لم تُضِف أي رابط دروس بعد
        </CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.map((r) => (
            <Card key={r.id} className="hover:shadow-md transition-shadow" data-testid={`lesson-card-${r.id}`}>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className={`h-10 w-10 rounded-md grid place-content-center shrink-0 ${isYouTube(r.url) ? "bg-red-100 text-red-600 dark:bg-red-950/40" : "bg-primary/10 text-primary"}`}>
                    {isYouTube(r.url) ? <Youtube className="h-5 w-5" /> : <LinkIcon className="h-5 w-5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display font-semibold truncate">{r.title}</h3>
                    {r.subject_id && <Badge variant="secondary" className="mt-1 text-xs">{subjectName(r.subject_id)}</Badge>}
                  </div>
                </div>
                {r.description && <p className="text-sm text-muted-foreground line-clamp-2">{r.description}</p>}
                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex-1">
                    <Button variant="outline" size="sm" className="w-full" data-testid={`open-lesson-${r.id}`}>
                      <ExternalLink className="h-4 w-4 me-2" />فتح
                    </Button>
                  </a>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(r)} data-testid={`edit-lesson-${r.id}`}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(r.id)} data-testid={`delete-lesson-${r.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Plus, Pencil, Trash2, Tags, Info } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

export default function GradeCategories() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [selSubject, setSelSubject] = useState("");
  const [selTeacher, setSelTeacher] = useState(user.id);
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", weight: 20, max_score: 100, order: 0 });

  const load = async () => {
    try {
      const [sub, t] = await Promise.all([
        api.get("/subjects"),
        isAdmin ? api.get("/teachers") : Promise.resolve({ data: [] }),
      ]);
      setSubjects(sub.data); setTeachers(t.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selSubject) { setRows([]); return; }
    const params = { subject_id: selSubject };
    if (isAdmin && selTeacher) params.teacher_id = selTeacher;
    api.get("/grade-categories", { params }).then((r) => setRows(r.data)).catch((e) => toast.error(apiError(e)));
  }, [selSubject, selTeacher, isAdmin]);

  const reload = () => {
    if (!selSubject) return;
    const params = { subject_id: selSubject };
    if (isAdmin && selTeacher) params.teacher_id = selTeacher;
    api.get("/grade-categories", { params }).then((r) => setRows(r.data));
  };

  const openNew = () => { setEditing(null); setForm({ name: "", weight: 20, max_score: 100, order: rows.length }); setOpen(true); };
  const openEdit = (r) => { setEditing(r); setForm({ name: r.name, weight: r.weight || 0, max_score: r.max_score || 100, order: r.order || 0 }); setOpen(true); };
  const save = async () => {
    if (!selSubject) return toast.error("اختر مادة");
    if (!form.name) return toast.error("اسم التصنيف مطلوب");
    try {
      const payload = { ...form, subject_id: selSubject, teacher_id: isAdmin ? selTeacher : user.id };
      if (editing) await api.patch(`/grade-categories/${editing.id}`, payload);
      else await api.post("/grade-categories", payload);
      toast.success("تم الحفظ"); setOpen(false); reload();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذا التصنيف؟")) return;
    try { await api.delete(`/grade-categories/${id}`); toast.success("تم الحذف"); reload(); } catch (e) { toast.error(apiError(e)); }
  };

  const totalWeight = rows.reduce((a, b) => a + (Number(b.weight) || 0), 0);

  return (
    <div data-testid="categories-page">
      <PageHeader
        title="تصنيف الامتحانات"
        description="أنشئ تصنيفات خاصة بك لكل مادة تدرّسها، ويتم حساب الدرجة النهائية تلقائياً بناءً على أوزان التصنيفات"
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} disabled={!selSubject} data-testid="add-category-button">
                <Plus className="h-4 w-4 me-2" />تصنيف جديد
              </Button>
            </DialogTrigger>
            <DialogContent data-testid="category-dialog">
              <DialogHeader><DialogTitle>{editing ? "تعديل تصنيف" : "تصنيف جديد"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>الاسم</Label><Input data-testid="category-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: امتحان قصير 1" /></div>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label>الوزن %</Label><Input data-testid="category-weight-input" type="number" value={form.weight} onChange={(e) => setForm({ ...form, weight: parseFloat(e.target.value) || 0 })} /></div>
                  <div><Label>الدرجة القصوى</Label><Input type="number" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: parseFloat(e.target.value) || 0 })} /></div>
                  <div><Label>الترتيب</Label><Input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: parseInt(e.target.value) || 0 })} /></div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                <Button onClick={save} data-testid="category-save-button">حفظ</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        {isAdmin && (
          <div>
            <Label className="text-xs mb-1 block">المدرس</Label>
            <Select value={selTeacher} onValueChange={setSelTeacher}>
              <SelectTrigger data-testid="cat-teacher-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={user.id}>—مدير النظام</SelectItem>
                {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div>
          <Label className="text-xs mb-1 block">المادة</Label>
          <Select value={selSubject} onValueChange={setSelSubject}>
            <SelectTrigger data-testid="cat-subject-select"><SelectValue placeholder="اختر مادة" /></SelectTrigger>
            <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {selSubject && (
        <Alert className={`mb-4 ${totalWeight === 100 ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30" : "border-amber-300 bg-amber-50 dark:bg-amber-950/30"}`} data-testid="weight-status">
          <Info className="h-4 w-4" />
          <AlertDescription className="text-sm">
            مجموع الأوزان: <span className="font-bold tabular-nums">{totalWeight}%</span>
            {totalWeight !== 100 && <span className="text-muted-foreground me-2">— يُفضّل أن يكون المجموع 100% لحساب دقيق</span>}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الترتيب</TableHead>
                <TableHead>التصنيف</TableHead>
                <TableHead>الوزن</TableHead>
                <TableHead>الدرجة القصوى</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8"><Tags className="mx-auto h-8 w-8 mb-2 opacity-40" />{selSubject ? "لا توجد تصنيفات بعد" : "اختر مادة"}</TableCell></TableRow>
              )}
              {rows.map((r) => (
                <TableRow key={r.id} data-testid={`category-row-${r.id}`}>
                  <TableCell className="tabular-nums">{r.order}</TableCell>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell><Badge variant="secondary" className="tabular-nums">{r.weight}%</Badge></TableCell>
                  <TableCell className="tabular-nums">{r.max_score || "—"}</TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(r)} data-testid={`edit-category-${r.id}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(r.id)} data-testid={`delete-category-${r.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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

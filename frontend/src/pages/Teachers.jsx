import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import ImportExcelButton from "@/components/ImportExcelButton";

export default function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ username: "", password: "", full_name: "", subject_ids: [] });

  const load = async () => {
    try {
      const [t, s] = await Promise.all([api.get("/teachers"), api.get("/subjects")]);
      setTeachers(t.data);
      setSubjects(s.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm({ username: "", password: "", full_name: "", subject_ids: [] });
    setOpen(true);
  };
  const openEdit = (t) => {
    setEditing(t);
    setForm({ username: t.username, password: "", full_name: t.full_name || "", subject_ids: t.subject_ids || [] });
    setOpen(true);
  };

  const save = async () => {
    try {
      if (editing) {
        const payload = { full_name: form.full_name, subject_ids: form.subject_ids };
        if (form.password) payload.password = form.password;
        await api.patch(`/teachers/${editing.id}`, payload);
        toast.success("تم تحديث المدرس");
      } else {
        if (!form.username || !form.password) return toast.error("اسم المستخدم وكلمة المرور مطلوبة");
        await api.post("/teachers", form);
        toast.success("تم إنشاء المدرس");
      }
      setOpen(false);
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  const remove = async (id) => {
    if (!confirm("حذف هذا المدرس؟")) return;
    try { await api.delete(`/teachers/${id}`); toast.success("تم الحذف"); load(); }
    catch (e) { toast.error(apiError(e)); }
  };

  const toggleSubject = (sid) => {
    setForm((f) => ({
      ...f,
      subject_ids: f.subject_ids.includes(sid) ? f.subject_ids.filter((x) => x !== sid) : [...f.subject_ids, sid],
    }));
  };

  return (
    <div data-testid="teachers-page">
      <PageHeader
        title="المدرسين"
        description="إنشاء حسابات المدرسين وربطها بالمواد التدريسية"
        action={
          <>
            <ImportExcelButton
              endpoint="/import/teachers"
              label="استيراد Excel"
              testId="import-teachers-button"
              templateUrl="/templates/teachers_template.xlsx"
              hint={`الأعمدة المتوقعة:\n- A: الاسم الكامل\n- B: اسم المستخدم\n- C: كلمة المرور\n- D: أسماء المواد مفصولة بـ |`}
              onDone={load}
            />
            <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} data-testid="add-teacher-button"><Plus className="h-4 w-4 me-2" />مدرس جديد</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg" data-testid="teacher-dialog">
              <DialogHeader>
                <DialogTitle>{editing ? "تعديل مدرس" : "مدرس جديد"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>الاسم الكامل</Label>
                    <Input data-testid="teacher-fullname-input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                  </div>
                  <div>
                    <Label>اسم المستخدم</Label>
                    <Input data-testid="teacher-username-input" value={form.username} disabled={!!editing} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                  </div>
                </div>
                <div>
                  <Label>{editing ? "كلمة المرور (اتركه فارغاً للإبقاء)" : "كلمة المرور"}</Label>
                  <Input data-testid="teacher-password-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
                <div>
                  <Label className="mb-2 block">المواد التدريسية</Label>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-auto p-3 rounded-md border border-border">
                    {subjects.length === 0 && <div className="text-sm text-muted-foreground">لا توجد مواد بعد.</div>}
                    {subjects.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 cursor-pointer" data-testid={`teacher-subject-${s.id}`}>
                        <Checkbox checked={form.subject_ids.includes(s.id)} onCheckedChange={() => toggleSubject(s.id)} />
                        <span className="text-sm">{s.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)} data-testid="teacher-cancel-button">إلغاء</Button>
                <Button onClick={save} data-testid="teacher-save-button">حفظ</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </>
        }
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الاسم</TableHead>
                <TableHead>اسم المستخدم</TableHead>
                <TableHead>المواد</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teachers.length === 0 && (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">لا يوجد مدرسون بعد</TableCell></TableRow>
              )}
              {teachers.map((t) => (
                <TableRow key={t.id} data-testid={`teacher-row-${t.id}`}>
                  <TableCell className="font-medium">{t.full_name}</TableCell>
                  <TableCell className="font-mono text-xs">{t.username}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(t.subject_ids || []).map((sid) => {
                        const s = subjects.find((x) => x.id === sid);
                        return s ? <Badge key={sid} variant="secondary">{s.name}</Badge> : null;
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(t)} data-testid={`edit-teacher-${t.id}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(t.id)} data-testid={`delete-teacher-${t.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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

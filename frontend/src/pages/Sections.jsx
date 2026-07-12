import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Pencil, Trash2, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import ImportExcelButton from "@/components/ImportExcelButton";

// This screen manages "المراحل" (stages/grades). A stage's `name` is the FULL
// merged label like "الأول متوسط - أ" (grade level + section combined).
export default function Sections() {
  const [rows, setRows] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", teacher_ids: [] });

  const load = async () => {
    try {
      const [sec, t] = await Promise.all([api.get("/sections"), api.get("/teachers")]);
      setRows(sec.data); setTeachers(t.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm({ name: "", teacher_ids: [] }); setOpen(true); };
  const openEdit = (s) => { setEditing(s); setForm({ name: displayName(s), teacher_ids: s.teacher_ids || [] }); setOpen(true); };

  const displayName = (s) => {
    if (!s) return "";
    // Backward compat: if legacy grade_level exists AND is not already in name, merge them.
    const gl = (s.grade_level || "").trim();
    const nm = (s.name || "").trim();
    if (gl && nm && !nm.includes(gl)) return `${gl} - ${nm}`;
    return nm || gl;
  };

  const save = async () => {
    if (!form.name?.trim()) return toast.error("اسم المرحلة مطلوب");
    // Store the merged label into `name`. Keep grade_level as "" for new records.
    const payload = { name: form.name.trim(), grade_level: form.name.trim(), teacher_ids: form.teacher_ids };
    try {
      if (editing) await api.patch(`/sections/${editing.id}`, payload);
      else await api.post("/sections", payload);
      toast.success("تم الحفظ"); setOpen(false); load();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذه المرحلة؟")) return;
    try { await api.delete(`/sections/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="sections-page">
      <PageHeader
        title="المراحل الدراسية"
        description="إنشاء المراحل (الصف + الشعبة في اسم واحد) وربطها بالمدرسين"
        action={
          <>
            <ImportExcelButton endpoint="/import/sections" label="استيراد Excel" testId="import-sections-button" templateUrl="/templates/sections_template.xlsx" hint="العمود A: اسم المرحلة الكامل (مثال: الأول متوسط - أ)" onDone={load} />
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={openNew} data-testid="add-section-button"><Plus className="h-4 w-4 me-2" />مرحلة جديدة</Button>
              </DialogTrigger>
              <DialogContent data-testid="section-dialog">
                <DialogHeader><DialogTitle>{editing ? "تعديل مرحلة" : "مرحلة جديدة"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>اسم المرحلة الكامل</Label>
                    <Input
                      data-testid="section-name-input"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="مثال: الأول متوسط - أ"
                    />
                    <p className="text-xs text-muted-foreground mt-1">اكتب الصف والشعبة معاً في نفس الحقل (مثلاً: <span className="font-mono">الثاني متوسط - ب</span>)</p>
                  </div>
                  <div>
                    <Label className="mb-2 block">المدرسين المرتبطون</Label>
                    <div className="grid grid-cols-2 gap-2 max-h-48 overflow-auto p-3 rounded-md border border-border">
                      {teachers.length === 0 && <div className="text-sm text-muted-foreground col-span-2">لا يوجد مدرسون بعد.</div>}
                      {teachers.map((t) => (
                        <label key={t.id} className="flex items-center gap-2 cursor-pointer" data-testid={`section-teacher-${t.id}`}>
                          <Checkbox
                            checked={form.teacher_ids.includes(t.id)}
                            onCheckedChange={() => setForm((f) => ({ ...f, teacher_ids: f.teacher_ids.includes(t.id) ? f.teacher_ids.filter((x) => x !== t.id) : [...f.teacher_ids, t.id] }))}
                          />
                          <span className="text-sm">{t.full_name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                  <Button onClick={save} data-testid="section-save-button">حفظ</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>المرحلة</TableHead>
                <TableHead>المدرسين المرتبطون</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">لا توجد مراحل</TableCell></TableRow>}
              {rows.map((s) => (
                <TableRow key={s.id} data-testid={`section-row-${s.id}`}>
                  <TableCell className="font-medium">
                    <div className="inline-flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 text-primary" />
                      {displayName(s)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(s.teacher_ids || []).map((tid) => {
                        const t = teachers.find((x) => x.id === tid);
                        return t ? <Badge key={tid} variant="secondary" className="font-normal">{t.full_name}</Badge> : null;
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(s)} data-testid={`edit-section-${s.id}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(s.id)} data-testid={`delete-section-${s.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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

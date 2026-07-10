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
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ImportExcelButton from "@/components/ImportExcelButton";

export default function Sections() {
  const [rows, setRows] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", grade_level: "", teacher_ids: [] });

  const load = async () => {
    try {
      const [sec, t] = await Promise.all([api.get("/sections"), api.get("/teachers")]);
      setRows(sec.data); setTeachers(t.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm({ name: "", grade_level: "", teacher_ids: [] }); setOpen(true); };
  const openEdit = (s) => { setEditing(s); setForm({ name: s.name, grade_level: s.grade_level || "", teacher_ids: s.teacher_ids || [] }); setOpen(true); };
  const save = async () => {
    if (!form.name) return toast.error("اسم الشعبة مطلوب");
    try {
      if (editing) await api.patch(`/sections/${editing.id}`, form);
      else await api.post("/sections", form);
      toast.success("تم الحفظ"); setOpen(false); load();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذه الشعبة؟")) return;
    try { await api.delete(`/sections/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="sections-page">
      <PageHeader
        title="الشعب الدراسية"
        description="إنشاء الشعب وربطها بالمدرسين"
        action={
          <>
            <ImportExcelButton endpoint="/import/sections" label="استيراد Excel" testId="import-sections-button" templateUrl="/templates/sections_template.xlsx" hint="الأعمدة: A=اسم الشعبة, B=المرحلة (اختياري)" onDone={load} />
            <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} data-testid="add-section-button"><Plus className="h-4 w-4 me-2" />شعبة جديدة</Button>
            </DialogTrigger>
            <DialogContent data-testid="section-dialog">
              <DialogHeader><DialogTitle>{editing ? "تعديل شعبة" : "شعبة جديدة"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>اسم الشعبة</Label><Input data-testid="section-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: الأول متوسط - أ" /></div>
                <div><Label>الصف</Label><Input data-testid="section-grade-input" value={form.grade_level} onChange={(e) => setForm({ ...form, grade_level: e.target.value })} placeholder="مثال: الأول متوسط" /></div>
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
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الشعبة</TableHead>
                <TableHead>الصف</TableHead>
                <TableHead>المدرسين</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">لا توجد شعب</TableCell></TableRow>}
              {rows.map((s) => (
                <TableRow key={s.id} data-testid={`section-row-${s.id}`}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.grade_level}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(s.teacher_ids || []).map((tid) => {
                        const t = teachers.find((x) => x.id === tid);
                        return t ? <Badge key={tid} variant="secondary">{t.full_name}</Badge> : null;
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

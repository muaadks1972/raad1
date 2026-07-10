import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ImportExcelButton from "@/components/ImportExcelButton";

const DEFAULT_THRESHOLDS = { excellent: 90, good: 75, medium: 60, weak: 50 };

export default function Subjects() {
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", max_score: 100, color_thresholds: DEFAULT_THRESHOLDS });

  const load = async () => {
    try { setRows((await api.get("/subjects")).data); }
    catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm({ name: "", max_score: 100, color_thresholds: DEFAULT_THRESHOLDS }); setOpen(true); };
  const openEdit = (s) => { setEditing(s); setForm({ name: s.name, max_score: s.max_score, color_thresholds: s.color_thresholds || DEFAULT_THRESHOLDS }); setOpen(true); };

  const save = async () => {
    if (!form.name) return toast.error("اسم المادة مطلوب");
    try {
      if (editing) await api.patch(`/subjects/${editing.id}`, form);
      else await api.post("/subjects", form);
      toast.success("تم الحفظ"); setOpen(false); load();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذه المادة؟")) return;
    try { await api.delete(`/subjects/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="subjects-page">
      <PageHeader
        title="المواد التدريسية"
        description="إدارة المواد وتحديد الدرجة القصوى وعتبات الألوان"
        action={
          <>
            <ImportExcelButton endpoint="/import/subjects" label="استيراد Excel" testId="import-subjects-button" templateUrl="/templates/subjects_template.xlsx" hint="الأعمدة: A=اسم المادة, B=الدرجة القصوى" onDone={load} />
            <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} data-testid="add-subject-button"><Plus className="h-4 w-4 me-2" />مادة جديدة</Button>
            </DialogTrigger>
            <DialogContent data-testid="subject-dialog">
              <DialogHeader><DialogTitle>{editing ? "تعديل مادة" : "مادة جديدة"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>اسم المادة</Label><Input data-testid="subject-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><Label>الدرجة القصوى</Label><Input data-testid="subject-max-input" type="number" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: parseFloat(e.target.value) || 0 })} /></div>
                <div>
                  <Label className="mb-2 block">عتبات الألوان (نسبة مئوية)</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {["excellent", "good", "medium", "weak"].map((k) => (
                      <div key={k}>
                        <div className="text-xs text-muted-foreground mb-1">{{ excellent: "ممتاز", good: "جيد", medium: "متوسط", weak: "ضعيف" }[k]}</div>
                        <Input
                          data-testid={`subject-threshold-${k}`}
                          type="number"
                          value={form.color_thresholds[k]}
                          onChange={(e) => setForm({ ...form, color_thresholds: { ...form.color_thresholds, [k]: parseFloat(e.target.value) || 0 } })}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                <Button onClick={save} data-testid="subject-save-button">حفظ</Button>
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
                <TableHead>المادة</TableHead>
                <TableHead>الدرجة القصوى</TableHead>
                <TableHead>ممتاز</TableHead>
                <TableHead>جيد</TableHead>
                <TableHead>متوسط</TableHead>
                <TableHead>ضعيف</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">لا توجد مواد</TableCell></TableRow>}
              {rows.map((s) => (
                <TableRow key={s.id} data-testid={`subject-row-${s.id}`}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="tabular-nums">{s.max_score}</TableCell>
                  <TableCell className="tabular-nums">{s.color_thresholds?.excellent}%</TableCell>
                  <TableCell className="tabular-nums">{s.color_thresholds?.good}%</TableCell>
                  <TableCell className="tabular-nums">{s.color_thresholds?.medium}%</TableCell>
                  <TableCell className="tabular-nums">{s.color_thresholds?.weak}%</TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(s)} data-testid={`edit-subject-${s.id}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(s.id)} data-testid={`delete-subject-${s.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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

import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Archive, Plus, Trash2, RotateCcw, AlertTriangle, Eye, Calendar } from "lucide-react";
import { toast } from "sonner";

export default function Snapshots() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(`دفعة ${new Date().getFullYear()}`);
  const [resetOpen, setResetOpen] = useState(false);
  const [viewing, setViewing] = useState(null);

  const load = async () => {
    try { setItems((await api.get("/snapshots")).data); }
    catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!name.trim()) return toast.error("أدخل اسم النسخة");
    try {
      await api.post("/snapshots", { name });
      toast.success("تم حفظ النسخة");
      setOpen(false);
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  const remove = async (id) => {
    if (!confirm("حذف هذه النسخة نهائياً؟")) return;
    try { await api.delete(`/snapshots/${id}`); toast.success("تم الحذف"); load(); }
    catch (e) { toast.error(apiError(e)); }
  };

  const view = async (id) => {
    try {
      const { data } = await api.get(`/snapshots/${id}`);
      setViewing(data);
    } catch (e) { toast.error(apiError(e)); }
  };

  const resetYear = async () => {
    try {
      await api.post("/snapshots/reset-year");
      toast.success("تم تصفير بيانات العام");
      setResetOpen(false);
    } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="snapshots-page">
      <PageHeader
        title="النسخ السنوية"
        description="احفظ نسخة كاملة من النظام في نهاية كل عام دراسي، ثم قم بتصفير البيانات للعام الجديد"
        action={
          <div className="flex gap-2">
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button data-testid="new-snapshot-button"><Plus className="h-4 w-4 me-2" />نسخة جديدة</Button>
              </DialogTrigger>
              <DialogContent data-testid="snapshot-dialog">
                <DialogHeader><DialogTitle>حفظ نسخة سنوية</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>اسم النسخة</Label><Input data-testid="snapshot-name-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: دفعة 2026" /></div>
                  <p className="text-xs text-muted-foreground">سيتم حفظ جميع بيانات النظام (طلبة، درجات، معادلات، مدرسون، شعب، مواد) كنسخة قابلة للاسترجاع.</p>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                  <Button onClick={create} data-testid="snapshot-save">حفظ النسخة</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button variant="destructive" onClick={() => setResetOpen(true)} data-testid="reset-year-button">
              <RotateCcw className="h-4 w-4 me-2" />تصفير للعام الجديد
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>اسم النسخة</TableHead>
                <TableHead>تاريخ الإنشاء</TableHead>
                <TableHead>الطلبة</TableHead>
                <TableHead>الدرجات</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8"><Archive className="mx-auto h-8 w-8 mb-2 opacity-40" />لا توجد نسخ محفوظة بعد</TableCell></TableRow>}
              {items.map((s) => (
                <TableRow key={s.id} data-testid={`snapshot-row-${s.id}`}>
                  <TableCell className="font-medium flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" />{s.name}</TableCell>
                  <TableCell className="tabular-nums text-xs">{s.created_at?.slice(0, 10)}</TableCell>
                  <TableCell className="tabular-nums">{s.counts?.students || 0}</TableCell>
                  <TableCell className="tabular-nums">{s.counts?.grades || 0}</TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => view(s.id)} data-testid={`view-snapshot-${s.id}`}><Eye className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(s.id)} data-testid={`delete-snapshot-${s.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Reset confirmation */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent data-testid="reset-dialog">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-5 w-5" />تصفير بيانات العام الدراسي</DialogTitle></DialogHeader>
          <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <AlertDescription className="text-sm leading-relaxed">
              سيتم حذف جميع: <b>الطلبة، الدرجات، تصنيفات الامتحانات، أسئلة الامتحانات، روابط الدروس، الجدول الأسبوعي</b>.
              <br />
              يُحتفظ بـ: <b>المدرسين، المواد، الشعب، الإعدادات</b>.
              <br /><br />
              <span className="font-bold">تأكد من حفظ نسخة سنوية قبل التصفير!</span>
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>إلغاء</Button>
            <Button variant="destructive" onClick={resetYear} data-testid="reset-confirm-button"><RotateCcw className="h-4 w-4 me-2" />تأكيد التصفير</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View snapshot data */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent data-testid="view-snapshot-dialog" className="max-w-2xl">
          <DialogHeader><DialogTitle>{viewing?.name}</DialogTitle></DialogHeader>
          {viewing && (
            <div className="space-y-2">
              <div className="text-sm text-muted-foreground">تاريخ: {viewing.created_at?.slice(0, 10)}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(viewing.counts || {}).map(([k, v]) => (
                  <div key={k} className="rounded-md border border-border p-3 text-center">
                    <div className="font-display text-xl font-bold tabular-nums">{v}</div>
                    <div className="text-xs text-muted-foreground">{
                      { users: "مدرسون", subjects: "مواد", sections: "شعب", students: "طلبة", grades: "درجات",
                        formulas: "معادلات", grade_categories: "تصنيفات", exam_questions: "أسئلة", lessons: "روابط", schedule: "حصص" }[k] || k
                    }</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

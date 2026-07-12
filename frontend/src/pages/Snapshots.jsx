import { useEffect, useState, Fragment } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Archive, Plus, Trash2, RotateCcw, AlertTriangle, Search, Calendar, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";

export default function Snapshots() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(`دفعة ${new Date().getFullYear()}`);
  const [resetOpen, setResetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(null);
  const [q, setQ] = useState("");
  const [searchResults, setSearchResults] = useState({ count: 0, results: [] });
  const [expanded, setExpanded] = useState({});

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

  const openSearch = async (snap) => {
    setSearchOpen(snap);
    setQ("");
    setSearchResults({ count: 0, results: [] });
    setExpanded({});
    try {
      const { data } = await api.get(`/snapshots/${snap.id}/search`, { params: { q: "" } });
      setSearchResults(data);
    } catch (e) { toast.error(apiError(e)); }
  };

  const doSearch = async () => {
    if (!searchOpen) return;
    try {
      const { data } = await api.get(`/snapshots/${searchOpen.id}/search`, { params: { q } });
      setSearchResults(data);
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
        description="احفظ نسخة كاملة من النظام في نهاية كل عام دراسي، ابحث داخلها، أو استعد بياناتها"
        action={
          <div className="flex gap-2 flex-wrap">
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button data-testid="new-snapshot-button"><Plus className="h-4 w-4 me-2" />نسخة جديدة</Button>
              </DialogTrigger>
              <DialogContent data-testid="snapshot-dialog">
                <DialogHeader><DialogTitle>حفظ نسخة سنوية</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>اسم النسخة</Label><Input data-testid="snapshot-name-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: دفعة 2026" /></div>
                  <p className="text-xs text-muted-foreground">سيتم حفظ جميع بيانات النظام (طلبة، درجات، معادلات، مدرسون، مراحل، مواد) كنسخة قابلة للاسترجاع والبحث.</p>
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
        <CardContent className="p-0 overflow-x-auto">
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
                  <TableCell className="font-medium"><span className="inline-flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" />{s.name}</span></TableCell>
                  <TableCell className="tabular-nums text-xs">{s.created_at?.slice(0, 10)}</TableCell>
                  <TableCell className="tabular-nums">{s.counts?.students || 0}</TableCell>
                  <TableCell className="tabular-nums">{s.counts?.grades || 0}</TableCell>
                  <TableCell className="text-left space-x-1 rtl:space-x-reverse">
                    <Button variant="outline" size="sm" onClick={() => openSearch(s)} data-testid={`search-snapshot-${s.id}`}>
                      <Search className="h-4 w-4 me-1.5" />بحث
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(s.id)} data-testid={`delete-snapshot-${s.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent data-testid="reset-dialog">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-5 w-5" />تصفير بيانات العام الدراسي</DialogTitle></DialogHeader>
          <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <AlertDescription className="text-sm leading-relaxed">
              سيتم حذف جميع: <b>الطلبة، الدرجات، تصنيفات الامتحانات، أسئلة الامتحانات، روابط الدروس، الجدول الأسبوعي</b>.
              <br />
              يُحتفظ بـ: <b>المدرسين، المواد، المراحل، الإعدادات</b>.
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

      <Dialog open={!!searchOpen} onOpenChange={(o) => !o && setSearchOpen(null)}>
        <DialogContent data-testid="snapshot-search-dialog" className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 flex-wrap">
              <Search className="h-5 w-5 text-primary" />
              البحث في نسخة: <span className="font-normal">{searchOpen?.name}</span>
              <Badge variant="secondary" className="ms-auto">{searchResults.count} طالب</Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="flex gap-2 items-center py-2">
            <Input
              data-testid="snapshot-search-input"
              placeholder="ابحث باسم الطالب أو رقمه…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSearch()}
              className="flex-1"
            />
            <Button onClick={doSearch} data-testid="snapshot-search-btn"><Search className="h-4 w-4 me-1.5" />بحث</Button>
          </div>

          <div className="flex-1 overflow-y-auto rounded-md border border-border">
            <Table>
              <TableHeader className="sticky top-0 bg-card z-10">
                <TableRow>
                  <TableHead>الطالب</TableHead>
                  <TableHead>الرقم</TableHead>
                  <TableHead>المرحلة</TableHead>
                  <TableHead>عدد الدرجات</TableHead>
                  <TableHead className="text-left">عرض</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {searchResults.results.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">لا توجد نتائج</TableCell></TableRow>
                )}
                {searchResults.results.map((r) => {
                  const isOpen = !!expanded[r.student.id];
                  return (
                    <Fragment key={r.student.id}>
                      <TableRow data-testid={`snap-student-${r.student.id}`} className="hover:bg-muted/40">
                        <TableCell className="font-medium">{r.student.full_name}</TableCell>
                        <TableCell className="tabular-nums">{r.student.student_number || "—"}</TableCell>
                        <TableCell>{r.student.section}</TableCell>
                        <TableCell className="tabular-nums">
                          <Badge variant={r.grades_count > 0 ? "secondary" : "outline"}>{r.grades_count}</Badge>
                        </TableCell>
                        <TableCell className="text-left">
                          <Button variant="ghost" size="sm" onClick={() => setExpanded((e) => ({ ...e, [r.student.id]: !isOpen }))} data-testid={`snap-expand-${r.student.id}`}>
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {isOpen && r.grades.length > 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="bg-muted/30 p-0">
                            <div className="p-3">
                              <div className="text-xs font-semibold mb-2">درجات {r.student.full_name}:</div>
                              <table className="w-full text-xs">
                                <thead className="bg-card">
                                  <tr>
                                    <th className="text-start p-2">المادة</th>
                                    <th className="text-start p-2">النوع</th>
                                    <th className="text-start p-2">التصنيف</th>
                                    <th className="text-center p-2">الدرجة</th>
                                    <th className="text-start p-2">التاريخ</th>
                                    <th className="text-start p-2">ملاحظة</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.grades.map((g) => (
                                    <tr key={g.id} className="border-t border-border">
                                      <td className="p-2 font-medium">{g.subject}</td>
                                      <td className="p-2">{g.grade_type}</td>
                                      <td className="p-2">{g.category || "—"}</td>
                                      <td className="p-2 text-center font-mono font-bold">{g.score}</td>
                                      <td className="p-2 tabular-nums">{g.exam_date}</td>
                                      <td className="p-2 text-muted-foreground">{g.note}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

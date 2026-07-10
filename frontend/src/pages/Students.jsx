import { useEffect, useState, useRef } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Upload, ArrowRightLeft } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export default function Students() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [rows, setRows] = useState([]);
  const [sections, setSections] = useState([]);
  const [selSection, setSelSection] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ full_name: "", student_number: "", section_id: "", grade_level: "" });
  const [importOpen, setImportOpen] = useState(false);
  const [importSection, setImportSection] = useState("");
  const fileRef = useRef(null);

  const GRADE_LEVELS = ["الأول متوسط", "الثاني متوسط", "الثالث متوسط"];

  const load = async () => {
    try {
      const [st, sec] = await Promise.all([
        api.get("/students", { params: selSection === "all" ? {} : { section_id: selSection } }),
        api.get("/sections"),
      ]);
      setRows(st.data); setSections(sec.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, [selSection]);

  const openNew = () => { setEditing(null); setForm({ full_name: "", student_number: "", section_id: selSection !== "all" ? selSection : (sections[0]?.id || ""), grade_level: "" }); setOpen(true); };
  const openEdit = (s) => { setEditing(s); setForm({ full_name: s.full_name, student_number: s.student_number || "", section_id: s.section_id || "", grade_level: s.grade_level || "" }); setOpen(true); };
  const save = async () => {
    if (!form.full_name) return toast.error("اسم الطالب مطلوب");
    try {
      if (editing) await api.patch(`/students/${editing.id}`, form);
      else await api.post("/students", form);
      toast.success("تم الحفظ"); setOpen(false); load();
    } catch (e) { toast.error(apiError(e)); }
  };
  const remove = async (id) => {
    if (!confirm("حذف هذا الطالب وجميع درجاته؟")) return;
    try { await api.delete(`/students/${id}`); toast.success("تم الحذف"); load(); } catch (e) { toast.error(apiError(e)); }
  };

  const moveStudent = async (student, newSectionId) => {
    try { await api.patch(`/students/${student.id}`, { section_id: newSectionId }); toast.success("تم النقل"); load(); }
    catch (e) { toast.error(apiError(e)); }
  };

  const doImport = async () => {
    const f = fileRef.current?.files?.[0];
    if (!f) return toast.error("اختر ملف Excel");
    if (!importSection) return toast.error("اختر الشعبة");
    const fd = new FormData();
    fd.append("file", f);
    fd.append("section_id", importSection);
    try {
      const { data } = await api.post("/students/import-excel", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`تم استيراد ${data.imported} طالب/طالبة`);
      setImportOpen(false);
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  const sectionName = (id) => sections.find((s) => s.id === id)?.name || "—";

  return (
    <div data-testid="students-page">
      <PageHeader
        title="الطلبة"
        description="إدارة الطلبة، نقلهم بين الشعب، واستيراد قوائم من Excel"
        action={
          <div className="flex flex-wrap gap-2">
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" data-testid="import-excel-button"><Upload className="h-4 w-4 me-2" />استيراد Excel</Button>
                </DialogTrigger>
                <DialogContent data-testid="import-dialog">
                  <DialogHeader><DialogTitle>استيراد الطلبة من Excel</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div>
                      <Label>الشعبة</Label>
                      <Select value={importSection} onValueChange={setImportSection}>
                        <SelectTrigger data-testid="import-section-select"><SelectValue placeholder="اختر الشعبة" /></SelectTrigger>
                        <SelectContent>
                          {sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>ملف Excel</Label>
                      <Input data-testid="import-file-input" ref={fileRef} type="file" accept=".xlsx,.xls" />
                      <p className="text-xs text-muted-foreground mt-1">العمود الأول: اسم الطالب. العمود الثاني (اختياري): رقم الطالب.</p>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setImportOpen(false)}>إلغاء</Button>
                    <Button onClick={doImport} data-testid="import-confirm-button">استيراد</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={openNew} data-testid="add-student-button"><Plus className="h-4 w-4 me-2" />طالب جديد</Button>
              </DialogTrigger>
              <DialogContent data-testid="student-dialog">
                <DialogHeader><DialogTitle>{editing ? "تعديل طالب" : "طالب جديد"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>الاسم</Label><Input data-testid="student-name-input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>رقم الطالب</Label><Input data-testid="student-number-input" value={form.student_number} onChange={(e) => setForm({ ...form, student_number: e.target.value })} /></div>
                    <div><Label>المرحلة</Label>
                      <Select value={form.grade_level} onValueChange={(v) => setForm({ ...form, grade_level: v })}>
                        <SelectTrigger data-testid="student-grade-level-input"><SelectValue placeholder="اختر المرحلة" /></SelectTrigger>
                        <SelectContent>
                          {GRADE_LEVELS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>الشعبة</Label>
                    <Select value={form.section_id} onValueChange={(v) => setForm({ ...form, section_id: v })}>
                      <SelectTrigger data-testid="student-section-select"><SelectValue placeholder="اختر الشعبة" /></SelectTrigger>
                      <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
                  <Button onClick={save} data-testid="student-save-button">حفظ</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      <div className="flex items-center gap-3 mb-4">
        <Label className="text-sm">تصفية بالشعبة:</Label>
        <Select value={selSection} onValueChange={setSelSection}>
          <SelectTrigger className="w-64" data-testid="filter-section-select"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">جميع الشعب</SelectItem>
            {sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="text-sm text-muted-foreground">العدد: <span className="font-bold text-foreground">{rows.length}</span></div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الاسم</TableHead>
                <TableHead>الرقم</TableHead>
                <TableHead>المرحلة</TableHead>
                <TableHead>الشعبة</TableHead>
                <TableHead className="text-left">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">لا يوجد طلبة</TableCell></TableRow>}
              {rows.map((s) => (
                <TableRow key={s.id} data-testid={`student-row-${s.id}`}>
                  <TableCell className="font-medium">{s.full_name}</TableCell>
                  <TableCell className="tabular-nums">{s.student_number || "—"}</TableCell>
                  <TableCell>{s.grade_level || "—"}</TableCell>
                  <TableCell>
                    <Select value={s.section_id || ""} onValueChange={(v) => moveStudent(s, v)}>
                      <SelectTrigger className="w-48 h-8" data-testid={`move-student-${s.id}`}><SelectValue placeholder="—">{sectionName(s.section_id)}</SelectValue></SelectTrigger>
                      <SelectContent>{sections.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-left">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(s)} data-testid={`edit-student-${s.id}`}><Pencil className="h-4 w-4" /></Button>
                    {isAdmin && <Button variant="ghost" size="icon" onClick={() => remove(s.id)} data-testid={`delete-student-${s.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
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

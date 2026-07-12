import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Plus, AlertTriangle, X, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { computeFinal, gradeColorClass } from "@/lib/formula";

const GRADE_TYPE_LABEL = { daily: "يومي", monthly: "شهري", exam: "امتحان" };

export default function Grades() {
  const { user } = useAuth();
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState([]);
  const [formulas, setFormulas] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selSection, setSelSection] = useState("");
  const [selSubject, setSelSubject] = useState("");
  const [selGradeLevel, setSelGradeLevel] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({ grade_type: "daily", score: "", exam_date: new Date().toISOString().slice(0, 10), note: "", student_id: "" });
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    try {
      const [sec, sub, f] = await Promise.all([api.get("/sections"), api.get("/subjects"), api.get("/formulas")]);
      setSections(sec.data); setSubjects(sub.data); setFormulas(f.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selSection) { setStudents([]); return; }
    api.get("/students", { params: { section_id: selSection } })
      .then((r) => setStudents(r.data))
      .catch((e) => toast.error(apiError(e)));
  }, [selSection]);

  useEffect(() => {
    if (!selSubject) { setCategories([]); return; }
    api.get("/grade-categories", { params: { subject_id: selSubject } })
      .then((r) => setCategories(r.data))
      .catch(() => setCategories([]));
  }, [selSubject]);

  useEffect(() => {
    if (!selSection || !selSubject) { setGrades([]); return; }
    const params = { section_id: selSection, subject_id: selSubject };
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    api.get("/grades", { params })
      .then((r) => setGrades(r.data))
      .catch((e) => toast.error(apiError(e)));
  }, [selSection, selSubject, dateFrom, dateTo]);

  // Distinct grade levels from sections (for the الصف filter)
  const gradeLevels = useMemo(() => {
    const set = new Set(sections.map((s) => s.grade_level).filter(Boolean));
    return Array.from(set);
  }, [sections]);

  // Reset section when grade level changes if current section doesn't belong
  useEffect(() => {
    if (!selGradeLevel) return;
    const sec = sections.find((s) => s.id === selSection);
    if (sec && sec.grade_level !== selGradeLevel) setSelSection("");
  }, [selGradeLevel, sections, selSection]);

  const visibleSections = useMemo(() => {
    if (!selGradeLevel) return sections;
    return sections.filter((s) => s.grade_level === selGradeLevel);
  }, [sections, selGradeLevel]);

  const subject = subjects.find((s) => s.id === selSubject);
  const formula = formulas.find((f) => f.subject_id === selSubject && (user.role === "admin" || f.teacher_id === user.id));
  const thresholds = formula?.thresholds || subject?.color_thresholds;
  const maxScore = formula?.max_score || subject?.max_score || 100;

  const perStudent = useMemo(() => {
    const map = {};
    students.forEach((st) => { map[st.id] = { student: st, grades: [] }; });
    grades.forEach((g) => { if (map[g.student_id]) map[g.student_id].grades.push(g); });
    return Object.values(map);
  }, [students, grades]);

  const missing = perStudent.filter((r) => r.grades.length === 0);

  const stats = useMemo(() => {
    const finals = perStudent
      .filter((r) => r.grades.length > 0)
      .map((r) => computeFinal(r.grades, formula?.formula || "(daily+monthly+exam)/3", thresholds, maxScore, categories).final);
    if (!finals.length) return { avg: 0, min: 0, max: 0 };
    return {
      avg: (finals.reduce((a, b) => a + b, 0) / finals.length).toFixed(2),
      min: Math.min(...finals),
      max: Math.max(...finals),
    };
  }, [perStudent, formula, thresholds, maxScore, categories]);

  const gradeLabel = (g) => {
    if (g.category_id) {
      const cat = categories.find((c) => c.id === g.category_id);
      if (cat) return cat.name;
    }
    const key = `${g.student_id}::${g.grade_type}`;
    const total = gradeSeqCount[key] || 1;
    if (total <= 1) return GRADE_TYPE_LABEL[g.grade_type];
    return `${GRADE_TYPE_LABEL[g.grade_type]} ${gradeSeqMap[g.id]}`;
  };

  const gradeSeqMap = useMemo(() => {
    const byGroup = {};
    grades.forEach((g) => {
      const key = `${g.student_id}::${g.grade_type}`;
      (byGroup[key] = byGroup[key] || []).push(g);
    });
    const seq = {};
    Object.values(byGroup).forEach((arr) => {
      arr.sort((a, b) => (a.exam_date + (a.created_at || "")).localeCompare(b.exam_date + (b.created_at || "")));
      arr.forEach((g, i) => { seq[g.id] = i + 1; });
    });
    return seq;
  }, [grades]);

  const gradeSeqCount = useMemo(() => {
    const c = {};
    grades.forEach((g) => {
      const key = `${g.student_id}::${g.grade_type}`;
      c[key] = (c[key] || 0) + 1;
    });
    return c;
  }, [grades]);

  const openAdd = (studentId) => {
    const defaultCat = categories[0];
    setAddForm({
      grade_type: defaultCat ? "category" : "daily",
      category_id: defaultCat?.id || "",
      score: "",
      exam_date: new Date().toISOString().slice(0, 10),
      note: "",
      student_id: studentId,
    });
    setAddOpen(true);
  };

  const submitAdd = async () => {
    if (!addForm.score) return toast.error("أدخل الدرجة");
    try {
      await api.post("/grades", {
        student_id: addForm.student_id,
        subject_id: selSubject,
        section_id: selSection,
        grade_type: addForm.grade_type,
        category_id: addForm.category_id || null,
        score: parseFloat(addForm.score),
        exam_date: addForm.exam_date,
        note: addForm.note,
      });
      toast.success("تم حفظ الدرجة");
      setAddOpen(false);
      // reload
      const params = { section_id: selSection, subject_id: selSubject };
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const r = await api.get("/grades", { params });
      setGrades(r.data);
    } catch (e) { toast.error(apiError(e)); }
  };

  const openEdit = (g) => { setEditing({ ...g }); setEditOpen(true); };
  const submitEdit = async () => {
    try {
      await api.patch(`/grades/${editing.id}`, {
        grade_type: editing.grade_type,
        score: parseFloat(editing.score),
        exam_date: editing.exam_date,
        note: editing.note,
      });
      toast.success("تم التحديث");
      setEditOpen(false);
      setGrades((gs) => gs.map((g) => (g.id === editing.id ? { ...g, ...editing, score: parseFloat(editing.score) } : g)));
    } catch (e) { toast.error(apiError(e)); }
  };
  const removeGrade = async (id) => {
    if (!confirm("حذف الدرجة؟")) return;
    try {
      await api.delete(`/grades/${id}`);
      setGrades((gs) => gs.filter((g) => g.id !== id));
      toast.success("تم الحذف");
    } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="grades-page">
      <PageHeader
        title="سجل الدرجات"
        description="اختر الشعبة والمادة لإدارة درجات الطلبة"
      />

      {/* Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
        <div>
          <Label className="text-xs mb-1 block">الصف (المرحلة)</Label>
          <Select value={selGradeLevel} onValueChange={(v) => setSelGradeLevel(v === "__all__" ? "" : v)}>
            <SelectTrigger data-testid="grades-grade-level-select"><SelectValue placeholder="الكل" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">كل الصفوف</SelectItem>
              {gradeLevels.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">الشعبة</Label>
          <Select value={selSection} onValueChange={setSelSection}>
            <SelectTrigger data-testid="grades-section-select"><SelectValue placeholder="اختر الشعبة" /></SelectTrigger>
            <SelectContent>{visibleSections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} {s.grade_level ? `— ${s.grade_level}` : ""}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">المادة</Label>
          <Select value={selSubject} onValueChange={setSelSubject}>
            <SelectTrigger data-testid="grades-subject-select"><SelectValue placeholder="اختر المادة" /></SelectTrigger>
            <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">من تاريخ</Label>
          <Input data-testid="grades-date-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">إلى تاريخ</Label>
          <div className="flex gap-2">
            <Input data-testid="grades-date-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            {(dateFrom || dateTo) && (
              <Button variant="outline" size="icon" onClick={() => { setDateFrom(""); setDateTo(""); }} data-testid="clear-date-range" className="shrink-0"><X className="h-4 w-4" /></Button>
            )}
          </div>
        </div>
      </div>

      {selSection && selSubject && (
        <Card className="mb-4 border-primary/20 bg-primary/5" data-testid="grades-context-card">
          <CardContent className="p-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-4">
              <div><span className="text-muted-foreground">الصف:</span> <span className="font-semibold">{sections.find((s) => s.id === selSection)?.grade_level || "—"}</span></div>
              <div className="opacity-30">|</div>
              <div><span className="text-muted-foreground">الشعبة:</span> <span className="font-semibold">{sections.find((s) => s.id === selSection)?.name}</span></div>
              <div className="opacity-30">|</div>
              <div><span className="text-muted-foreground">المادة:</span> <span className="font-semibold">{subjects.find((s) => s.id === selSubject)?.name}</span></div>
              <div className="opacity-30">|</div>
              <div><span className="text-muted-foreground">الدرجة القصوى:</span> <span className="font-semibold tabular-nums">{maxScore}</span></div>
            </div>
            {categories.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-primary/10">
                <span className="text-muted-foreground text-xs">تصنيفات الامتحان المُعرَّفة:</span>
                {categories.map((c) => (
                  <Badge key={c.id} variant="outline" data-testid={`category-chip-${c.id}`} className="border-primary/40 text-primary">
                    {c.name} · <span className="tabular-nums font-mono ms-1">{c.weight}%</span>
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {(dateFrom || dateTo) && (
        <Alert className="mb-4" data-testid="date-filter-banner">
          <AlertDescription className="text-sm">
            فترة زمنية مفعّلة: {dateFrom || "—"} إلى {dateTo || "—"}
          </AlertDescription>
        </Alert>
      )}

      {selSection && selSubject && missing.length > 0 && (
        <Alert className="mb-4 border-amber-300 bg-amber-50 dark:bg-amber-900/20" data-testid="grades-missing-warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="text-sm">
            هناك <b>{missing.length}</b> طالب/طالبة بدون درجات مسجلة في هذه المادة.
          </AlertDescription>
        </Alert>
      )}

      {selSection && selSubject && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
          <Card><CardContent className="p-3 sm:p-4"><div className="text-[11px] sm:text-xs text-muted-foreground">المتوسط</div><div className="font-display text-lg sm:text-2xl font-bold tabular-nums">{stats.avg}</div></CardContent></Card>
          <Card><CardContent className="p-3 sm:p-4"><div className="text-[11px] sm:text-xs text-muted-foreground">الأدنى</div><div className="font-display text-lg sm:text-2xl font-bold tabular-nums">{stats.min}</div></CardContent></Card>
          <Card><CardContent className="p-3 sm:p-4"><div className="text-[11px] sm:text-xs text-muted-foreground">الأعلى</div><div className="font-display text-lg sm:text-2xl font-bold tabular-nums">{stats.max}</div></CardContent></Card>
        </div>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead className="sticky right-0 bg-card z-10 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)] min-w-[140px]">الطالب</TableHead>
                {categories.length > 0 ? (
                  categories.map((c) => (
                    <TableHead key={c.id} className="text-center" data-testid={`col-cat-${c.id}`}>
                      <div className="text-xs leading-tight">
                        <div className="font-semibold truncate max-w-[110px] mx-auto">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground font-normal">{c.weight}%</div>
                      </div>
                    </TableHead>
                  ))
                ) : (
                  <>
                    <TableHead className="text-center">متوسط يومي</TableHead>
                    <TableHead className="text-center">متوسط شهري</TableHead>
                    <TableHead className="text-center">متوسط امتحان</TableHead>
                  </>
                )}
                <TableHead className="text-center">النهائي</TableHead>
                <TableHead className="text-center">إضافة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!selSection || !selSubject ? (
                <TableRow><TableCell colSpan={categories.length > 0 ? categories.length + 3 : 6} className="text-center text-muted-foreground py-8">اختر الشعبة والمادة للبدء</TableCell></TableRow>
              ) : perStudent.length === 0 ? (
                <TableRow><TableCell colSpan={categories.length > 0 ? categories.length + 3 : 6} className="text-center text-muted-foreground py-8">لا يوجد طلبة في الشعبة</TableCell></TableRow>
              ) : (
                perStudent.map(({ student, grades }) => {
                  const c = computeFinal(grades, formula?.formula || "(daily+monthly+exam)/3", thresholds, maxScore, categories);
                  const noGrades = grades.length === 0;
                  const catAvg = (cid) => {
                    const gs = grades.filter((g) => g.category_id === cid);
                    if (!gs.length) return null;
                    return gs.reduce((a, b) => a + b.score, 0) / gs.length;
                  };
                  return (
                    <TableRow key={student.id} data-testid={`grade-row-${student.id}`} className={noGrades ? "bg-amber-50/50 dark:bg-amber-900/10" : ""}>
                      <TableCell className="sticky right-0 bg-card font-medium shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)] min-w-[140px]">
                        <div className="flex items-center gap-2">
                          {noGrades && <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />}
                          <span className="truncate">{student.full_name}</span>
                        </div>
                      </TableCell>
                      {categories.length > 0 ? (
                        categories.map((cat) => {
                          const avg = catAvg(cat.id);
                          return (
                            <TableCell key={cat.id} className="text-center" data-testid={`cell-${student.id}-${cat.id}`}>
                              {avg === null ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                <span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(avg, thresholds, maxScore)}`}>{avg.toFixed(1)}</span>
                              )}
                            </TableCell>
                          );
                        })
                      ) : (
                        <>
                          <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(c.daily, thresholds, maxScore)}`}>{c.daily.toFixed(1)}</span></TableCell>
                          <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(c.monthly, thresholds, maxScore)}`}>{c.monthly.toFixed(1)}</span></TableCell>
                          <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(c.exam, thresholds, maxScore)}`}>{c.exam.toFixed(1)}</span></TableCell>
                        </>
                      )}
                      <TableCell className="text-center"><span className={`inline-block px-3 py-1 rounded-md font-mono font-bold ${gradeColorClass(c.final, thresholds, maxScore)}`}>{c.final.toFixed(2)}</span></TableCell>
                      <TableCell className="text-center"><Button size="sm" variant="outline" onClick={() => openAdd(student.id)} data-testid={`add-grade-${student.id}`}><Plus className="h-4 w-4" /></Button></TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selSection && selSubject && grades.length > 0 && (
        <div className="mt-8">
          <h2 className="font-display text-xl font-semibold mb-3">الدرجات المحفوظة سابقاً</h2>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الطالب</TableHead>
                    <TableHead>تصنيف الامتحان</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>الدرجة</TableHead>
                    <TableHead>التاريخ</TableHead>
                    <TableHead>ملاحظة</TableHead>
                    <TableHead className="text-left">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grades.map((g) => {
                    const st = students.find((s) => s.id === g.student_id);
                    const cat = categories.find((c) => c.id === g.category_id);
                    return (
                      <TableRow key={g.id} data-testid={`saved-grade-row-${g.id}`}>
                        <TableCell className="font-medium">{st?.full_name || "—"}</TableCell>
                        <TableCell>{cat ? <Badge className="bg-primary/10 text-primary hover:bg-primary/15 font-normal">{cat.name} · {cat.weight}%</Badge> : <span className="text-muted-foreground text-xs">—</span>}</TableCell>
                        <TableCell><Badge variant="secondary" className="font-normal">{gradeLabel(g)}</Badge></TableCell>
                        <TableCell><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(g.score, thresholds, maxScore)}`}>{g.score}</span></TableCell>
                        <TableCell className="tabular-nums">{g.exam_date}</TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-xs truncate">{g.note}</TableCell>
                        <TableCell className="text-left">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(g)} data-testid={`edit-grade-${g.id}`}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => removeGrade(g.id)} data-testid={`delete-grade-${g.id}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent data-testid="add-grade-dialog">
          <DialogHeader><DialogTitle>إضافة درجة</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {categories.length > 0 ? (
              <div>
                <Label>التصنيف</Label>
                <Select
                  value={addForm.category_id}
                  onValueChange={(v) => setAddForm({ ...addForm, category_id: v, grade_type: "category" })}
                >
                  <SelectTrigger data-testid="add-grade-category-select"><SelectValue placeholder="اختر تصنيفاً" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name} · {c.weight}%</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">التصنيفات مأخوذة من صفحة &quot;تصنيف الامتحانات&quot;.</p>
              </div>
            ) : (
              <div>
                <Label>نوع الدرجة</Label>
                <Select value={addForm.grade_type} onValueChange={(v) => setAddForm({ ...addForm, grade_type: v })}>
                  <SelectTrigger data-testid="add-grade-type-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">يومي</SelectItem>
                    <SelectItem value="monthly">شهري</SelectItem>
                    <SelectItem value="exam">امتحان</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div><Label>الدرجة</Label><Input data-testid="add-grade-score-input" type="number" step="0.5" value={addForm.score} onChange={(e) => setAddForm({ ...addForm, score: e.target.value })} /></div>
            <div><Label>التاريخ</Label><Input data-testid="add-grade-date-input" type="date" value={addForm.exam_date} onChange={(e) => setAddForm({ ...addForm, exam_date: e.target.value })} /></div>
            <div><Label>ملاحظة</Label><Textarea data-testid="add-grade-note-input" value={addForm.note} onChange={(e) => setAddForm({ ...addForm, note: e.target.value })} rows={2} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>إلغاء</Button>
            <Button onClick={submitAdd} data-testid="add-grade-submit">حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent data-testid="edit-grade-dialog">
          <DialogHeader><DialogTitle>تعديل درجة</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>نوع الدرجة</Label>
                <Select value={editing.grade_type} onValueChange={(v) => setEditing({ ...editing, grade_type: v })}>
                  <SelectTrigger data-testid="edit-grade-type-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">يومي</SelectItem>
                    <SelectItem value="monthly">شهري</SelectItem>
                    <SelectItem value="exam">امتحان</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>الدرجة</Label><Input data-testid="edit-grade-score-input" type="number" step="0.5" value={editing.score} onChange={(e) => setEditing({ ...editing, score: e.target.value })} /></div>
              <div><Label>التاريخ</Label><Input data-testid="edit-grade-date-input" type="date" value={editing.exam_date} onChange={(e) => setEditing({ ...editing, exam_date: e.target.value })} /></div>
              <div><Label>ملاحظة</Label><Textarea data-testid="edit-grade-note-input" value={editing.note || ""} onChange={(e) => setEditing({ ...editing, note: e.target.value })} rows={2} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>إلغاء</Button>
            <Button onClick={submitEdit} data-testid="edit-grade-submit">حفظ التعديلات</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

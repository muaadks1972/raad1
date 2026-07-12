import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, FileType, Printer, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { stageDisplayName } from "@/lib/stage";
import { gradeColorClass } from "@/lib/formula";
import { exportPDF, exportDOCX, printReport } from "@/lib/exportHelpers";

const GRADE_TYPES = [
  { id: "daily", label: "يومي" },
  { id: "monthly", label: "شهري" },
  { id: "exam", label: "امتحان" },
];

const COLUMN_DEFS = [
  { id: "student_name", label: "اسم الطالب" },
  { id: "student_number", label: "رقم الطالب" },
  { id: "grade_level", label: "المرحلة" },
  { id: "section", label: "المرحلة" },
  { id: "subject", label: "المادة" },
  { id: "teacher", label: "المدرس" },
  { id: "category", label: "تصنيف الامتحان" },
  { id: "grade_type", label: "نوع الدرجة" },
  { id: "score", label: "الدرجة" },
  { id: "exam_date", label: "التاريخ" },
  { id: "note", label: "الملاحظة" },
  { id: "created_at", label: "تاريخ الإدخال" },
];

const GRADE_LEVELS_OPT = ["الأول متوسط", "الثاني متوسط", "الثالث متوسط"];

const GRADE_TYPE_LABEL = { daily: "يومي", monthly: "شهري", exam: "امتحان" };

export default function CustomReport() {
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [sel, setSel] = useState({
    section_ids: [], subject_ids: [], grade_types: [], teacher_ids: [], grade_levels: [],
    date_from: "", date_to: "",
    columns: ["student_name", "grade_level", "section", "subject", "category", "score", "exam_date"],
  });
  const [rows, setRows] = useState([]);
  const [categoriesData, setCategoriesData] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [sec, sub, t, st] = await Promise.all([api.get("/sections"), api.get("/subjects"), api.get("/teachers"), api.get("/students")]);
        setSections(sec.data); setSubjects(sub.data); setTeachers(t.data); setStudents(st.data);
      } catch (e) { toast.error(apiError(e)); }
    })();
  }, []);

  const toggle = (key, id) => setSel((s) => ({ ...s, [key]: s[key].includes(id) ? s[key].filter((x) => x !== id) : [...s[key], id] }));

  const run = async () => {
    try {
      const { data } = await api.post("/reports/custom", sel);
      setRows(data.grades);
      setCategoriesData(data.categories || []);
      toast.success(`تم جلب ${data.count} سجل`);
    } catch (e) { toast.error(apiError(e)); }
  };

  const gradeSeq = useMemo(() => {
    const byGroup = {};
    rows.forEach((g) => {
      const key = `${g.student_id}::${g.subject_id}::${g.grade_type}`;
      (byGroup[key] = byGroup[key] || []).push(g);
    });
    const seq = {}; const count = {};
    Object.entries(byGroup).forEach(([k, arr]) => {
      arr.sort((a, b) => (a.exam_date + (a.created_at || "")).localeCompare(b.exam_date + (b.created_at || "")));
      count[k] = arr.length;
      arr.forEach((g, i) => { seq[g.id] = i + 1; });
    });
    return { seq, count };
  }, [rows]);

  const enriched = useMemo(() => rows.map((g) => {
    const st = students.find((x) => x.id === g.student_id);
    const sb = subjects.find((x) => x.id === g.subject_id);
    const sc = sections.find((x) => x.id === g.section_id);
    const tc = teachers.find((x) => x.id === g.teacher_id);
    const cat = categoriesData.find((c) => c.id === g.category_id);
    const key = `${g.student_id}::${g.subject_id}::${g.grade_type}`;
    const typeLabel = (gradeSeq.count[key] || 1) > 1
      ? `${GRADE_TYPE_LABEL[g.grade_type] || g.grade_type} ${gradeSeq.seq[g.id]}`
      : (GRADE_TYPE_LABEL[g.grade_type] || g.grade_type);
    return {
      student_name: st?.full_name || "—",
      student_number: st?.student_number || "",
      section: sc?.name || "",
      grade_level: st?.grade_level || sc?.grade_level || "",
      subject: sb?.name || "",
      teacher: tc?.full_name || "",
      category: cat ? `${cat.name}${cat.weight ? ` (${cat.weight}%)` : ""}` : (typeLabel || "—"),
      grade_type: typeLabel,
      score: g.score,
      exam_date: g.exam_date,
      note: g.note || "",
      created_at: g.created_at?.slice(0, 10),
      _sb: sb,
    };
  }).filter((r) => sel.grade_levels.length === 0 || sel.grade_levels.includes(r.grade_level)), [rows, students, subjects, sections, teachers, categoriesData, gradeSeq, sel.grade_levels]);

  const activeCols = COLUMN_DEFS.filter((c) => sel.columns.includes(c.id));
  const headers = activeCols.map((c) => c.label);
  const scoreIdx = activeCols.findIndex((c) => c.id === "score");
  const exportRows = enriched.map((r) => activeCols.map((c) => r[c.id]));

  return (
    <div data-testid="custom-report-page">
      <PageHeader
        title="تقرير مخصص"
        description="اختر المتغيرات والأعمدة يدوياً وقم بتوليد تقرير خاص"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Card><CardContent className="p-4 space-y-3">
          <div><Label className="mb-2 block">الشعب</Label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-auto p-3 rounded-md border border-border">
              {sections.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-section-${s.id}`}>
                  <Checkbox checked={sel.section_ids.includes(s.id)} onCheckedChange={() => toggle("section_ids", s.id)} />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
          <div><Label className="mb-2 block">المواد</Label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-auto p-3 rounded-md border border-border">
              {subjects.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-subject-${s.id}`}>
                  <Checkbox checked={sel.subject_ids.includes(s.id)} onCheckedChange={() => toggle("subject_ids", s.id)} />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
        </CardContent></Card>

        <Card><CardContent className="p-4 space-y-3">
          <div><Label className="mb-2 block">أنواع الدرجات</Label>
            <div className="flex flex-wrap gap-3">
              {GRADE_TYPES.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-type-${g.id}`}>
                  <Checkbox checked={sel.grade_types.includes(g.id)} onCheckedChange={() => toggle("grade_types", g.id)} />
                  {g.label}
                </label>
              ))}
            </div>
          </div>
          <div><Label className="mb-2 block">المرحلة (الصف)</Label>
            <div className="flex flex-wrap gap-3">
              {GRADE_LEVELS_OPT.map((g) => (
                <label key={g} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-level-${g}`}>
                  <Checkbox checked={sel.grade_levels.includes(g)} onCheckedChange={() => toggle("grade_levels", g)} />
                  {g}
                </label>
              ))}
            </div>
          </div>
          <div><Label className="mb-2 block">المدرسين</Label>
            <div className="grid grid-cols-2 gap-2 max-h-32 overflow-auto p-3 rounded-md border border-border">
              {teachers.map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-teacher-${t.id}`}>
                  <Checkbox checked={sel.teacher_ids.includes(t.id)} onCheckedChange={() => toggle("teacher_ids", t.id)} />
                  {t.full_name}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>من تاريخ</Label><Input data-testid="cr-date-from" type="date" value={sel.date_from} onChange={(e) => setSel({ ...sel, date_from: e.target.value })} /></div>
            <div><Label>إلى تاريخ</Label><Input data-testid="cr-date-to" type="date" value={sel.date_to} onChange={(e) => setSel({ ...sel, date_to: e.target.value })} /></div>
          </div>
        </CardContent></Card>
      </div>

      <Card className="mb-4"><CardContent className="p-4">
        <Label className="mb-2 block">الأعمدة الظاهرة في التقرير</Label>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {COLUMN_DEFS.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer" data-testid={`cr-col-${c.id}`}>
              <Checkbox checked={sel.columns.includes(c.id)} onCheckedChange={() => toggle("columns", c.id)} />
              {c.label}
            </label>
          ))}
        </div>
      </CardContent></Card>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Button onClick={run} data-testid="cr-run-button" className="w-full sm:w-auto"><PlayCircle className="h-4 w-4 me-2" />توليد التقرير</Button>
        <div className="hidden sm:block flex-1" />
        <Button variant="outline" onClick={() => exportPDF("تقرير مخصص", headers, exportRows, { gradeColIndexes: scoreIdx >= 0 ? [scoreIdx] : [], maxScore: 100 })} disabled={!rows.length} data-testid="cr-export-pdf" className="flex-1 sm:flex-none"><FileText className="h-4 w-4 me-2" />PDF</Button>
        <Button variant="outline" onClick={() => exportDOCX("تقرير مخصص", headers, exportRows, { gradeColIndexes: scoreIdx >= 0 ? [scoreIdx] : [], maxScore: 100 })} disabled={!rows.length} data-testid="cr-export-docx" className="flex-1 sm:flex-none"><FileType className="h-4 w-4 me-2" />DOCX</Button>
        <Button variant="outline" onClick={() => printReport("تقرير مخصص", headers, exportRows, { gradeColIndexes: scoreIdx >= 0 ? [scoreIdx] : [], maxScore: 100 })} disabled={!rows.length} data-testid="cr-print" className="flex-1 sm:flex-none"><Printer className="h-4 w-4 me-2" />طباعة</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>{activeCols.map((c) => <TableHead key={c.id}>{c.label}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={activeCols.length || 1} className="text-center text-muted-foreground py-8">لم يتم توليد أي تقرير بعد</TableCell></TableRow>}
              {enriched.map((r, i) => (
                <TableRow key={i} data-testid={`cr-row-${i}`}>
                  {activeCols.map((c) => (
                    <TableCell key={c.id}>
                      {c.id === "score" ? (
                        <span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(r.score, r._sb?.color_thresholds, r._sb?.max_score)}`}>{r.score}</span>
                      ) : r[c.id]}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

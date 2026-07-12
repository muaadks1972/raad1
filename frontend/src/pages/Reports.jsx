import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, FileType, Printer } from "lucide-react";
import { toast } from "sonner";
import { stageDisplayName } from "@/lib/stage";
import { computeFinal, gradeColorClass } from "@/lib/formula";
import { exportPDF, exportDOCX, printReport } from "@/lib/exportHelpers";

const GRADE_TYPE_LABEL = { daily: "يومي", monthly: "شهري", exam: "امتحان" };

function useGradeSeq(grades) {
  return useMemo(() => {
    const byGroup = {};
    grades.forEach((g) => {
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
  }, [grades]);
}

export default function Reports() {
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState([]);
  const [formulas, setFormulas] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selSection, setSelSection] = useState("");
  const [selSubject, setSelSubject] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [sec, sub, f] = await Promise.all([api.get("/sections"), api.get("/subjects"), api.get("/formulas")]);
        setSections(sec.data); setSubjects(sub.data); setFormulas(f.data);
      } catch (e) { toast.error(apiError(e)); }
    })();
  }, []);

  useEffect(() => {
    if (!selSection) { setStudents([]); return; }
    api.get("/students", { params: { section_id: selSection } }).then((r) => setStudents(r.data));
  }, [selSection]);

  useEffect(() => {
    if (!selSection) { setGrades([]); return; }
    const params = { section_id: selSection };
    if (selSubject && selSubject !== "all") params.subject_id = selSubject;
    api.get("/grades", { params }).then((r) => setGrades(r.data));
  }, [selSection, selSubject]);

  useEffect(() => {
    // Load categories for the currently visible grades' subjects so gradeLabel can resolve names.
    if (!selSection) { setCategories([]); return; }
    const subjectIds = selSubject && selSubject !== "all"
      ? [selSubject]
      : Array.from(new Set(grades.map((g) => g.subject_id).filter(Boolean)));
    if (subjectIds.length === 0) { setCategories([]); return; }
    Promise.all(subjectIds.map((sid) => api.get("/grade-categories", { params: { subject_id: sid } }).then((r) => r.data).catch(() => [])))
      .then((lists) => setCategories(lists.flat()));
  }, [selSubject, selSection, grades]);

  const subject = subjects.find((s) => s.id === selSubject);
  const formula = formulas.find((f) => f.subject_id === selSubject);
  const thresholds = formula?.thresholds || subject?.color_thresholds;
  const maxScore = formula?.max_score || subject?.max_score || 100;

  const rows = useMemo(() => {
    return students.map((st) => {
      const g = grades.filter((x) => x.student_id === st.id);
      const c = computeFinal(g, formula?.formula || "(daily+monthly+exam)/3", thresholds, maxScore);
      return {
        student: st,
        grades: g,
        ...c,
      };
    });
  }, [students, grades, formula, thresholds, maxScore]);

  const section = sections.find((s) => s.id === selSection);
  const title = `تقرير ${section?.name || ""}${selSubject && selSubject !== "all" ? ` - ${subject?.name || ""}` : ""}`;
  const contextLines = [
    section?.grade_level ? `الصف: ${section.grade_level}` : null,
    section?.name ? `المرحلة: ${section.name}` : null,
    subject?.name && selSubject !== "all" ? `المادة: ${subject.name}` : null,
    `تاريخ الطباعة: ${new Date().toLocaleDateString("ar-EG")}`,
  ].filter(Boolean);

  const { seq: gradeSeq, count: gradeCount } = useGradeSeq(grades);
  const gradeLabel = (g) => {
    if (g.category_id) {
      const cat = categories.find((c) => c.id === g.category_id);
      if (cat) return cat.name;
    }
    const key = `${g.student_id}::${g.subject_id}::${g.grade_type}`;
    if ((gradeCount[key] || 1) <= 1) return GRADE_TYPE_LABEL[g.grade_type] || g.grade_type;
    return `${GRADE_TYPE_LABEL[g.grade_type] || g.grade_type} ${gradeSeq[g.id]}`;
  };

  const headers = ["الطالب", "الرقم", "المرحلة", "المرحلة", "متوسط يومي", "متوسط شهري", "متوسط امتحان", "النهائي"];
  const exportRows = rows.map((r) => {
    const sec = sections.find((x) => x.id === r.student.section_id);
    return [r.student.full_name, r.student.student_number || "", sec?.name || "", r.student.grade_level || sec?.grade_level || "", r.daily.toFixed(1), r.monthly.toFixed(1), r.exam.toFixed(1), r.final.toFixed(2)];
  });

  // Detailed report per user request: Student + Grade Level + Section + Category + Grade
  const detailedHeaders = ["اسم الطالب", "المرحلة", "المرحلة", "المادة", "تصنيف الامتحان", "الدرجة", "التاريخ"];
  const detailedRows = grades.map((g) => {
    const st = students.find((s) => s.id === g.student_id);
    const sec = sections.find((x) => x.id === g.section_id);
    const sb = subjects.find((x) => x.id === g.subject_id);
    return [
      st?.full_name || "—",
      st?.grade_level || sec?.grade_level || "—",
      sec?.name || "—",
      sb?.name || "—",
      gradeLabel(g),
      g.score,
      g.exam_date,
    ];
  });
  const detailedTitle = `سجل درجات ${section?.name || ""}${selSubject && selSubject !== "all" ? ` - ${subject?.name || ""}` : " (كل المواد)"}`;

  return (
    <div data-testid="reports-page">
      <PageHeader
        title="التقارير"
        description="تقرير طلبة المرحلة مع درجاتهم"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        <div>
          <Label className="text-xs mb-1 block">المرحلة</Label>
          <Select value={selSection} onValueChange={setSelSection}>
            <SelectTrigger data-testid="reports-section-select"><SelectValue placeholder="اختر المرحلة" /></SelectTrigger>
            <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={s.id}>{stageDisplayName(s)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">المادة (اختياري)</Label>
          <Select value={selSubject} onValueChange={setSelSubject}>
            <SelectTrigger data-testid="reports-subject-select"><SelectValue placeholder="كل المواد" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المواد</SelectItem>
              {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-1">
          <Button variant="outline" onClick={() => exportPDF(title, headers, exportRows, { gradeColIndexes: [4, 5, 6, 7], thresholds, maxScore, contextLines })} disabled={!selSection} data-testid="export-pdf-button" className="flex-1 sm:flex-none"><FileText className="h-4 w-4 me-2" />PDF</Button>
          <Button variant="outline" onClick={() => exportDOCX(title, headers, exportRows, { gradeColIndexes: [4, 5, 6, 7], thresholds, maxScore, contextLines })} disabled={!selSection} data-testid="export-docx-button" className="flex-1 sm:flex-none"><FileType className="h-4 w-4 me-2" />DOCX</Button>
          <Button variant="outline" onClick={() => printReport(title, headers, exportRows, { gradeColIndexes: [4, 5, 6, 7], thresholds, maxScore, contextLines })} disabled={!selSection} data-testid="print-button" className="flex-1 sm:flex-none"><Printer className="h-4 w-4 me-2" />طباعة</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الطالب</TableHead>
                <TableHead>الرقم</TableHead>
                <TableHead>المرحلة</TableHead>
                <TableHead>المرحلة</TableHead>
                <TableHead className="text-center">متوسط يومي</TableHead>
                <TableHead className="text-center">متوسط شهري</TableHead>
                <TableHead className="text-center">متوسط امتحان</TableHead>
                <TableHead className="text-center">النهائي</TableHead>
                <TableHead className="text-center">عدد الدرجات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">اختر المرحلة لعرض التقرير</TableCell></TableRow>}
              {rows.map((r) => {
                const sec = sections.find((x) => x.id === r.student.section_id);
                return (
                <TableRow key={r.student.id} data-testid={`report-row-${r.student.id}`}>
                  <TableCell className="font-medium">{r.student.full_name}</TableCell>
                  <TableCell className="tabular-nums">{r.student.student_number || "—"}</TableCell>
                  <TableCell>{sec?.name || "—"}</TableCell>
                  <TableCell>{r.student.grade_level || sec?.grade_level || "—"}</TableCell>
                  <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(r.daily, thresholds, maxScore)}`}>{r.daily.toFixed(1)}</span></TableCell>
                  <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(r.monthly, thresholds, maxScore)}`}>{r.monthly.toFixed(1)}</span></TableCell>
                  <TableCell className="text-center"><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(r.exam, thresholds, maxScore)}`}>{r.exam.toFixed(1)}</span></TableCell>
                  <TableCell className="text-center"><span className={`inline-block px-3 py-1 rounded-md font-mono font-bold ${gradeColorClass(r.final, thresholds, maxScore)}`}>{r.final.toFixed(2)}</span></TableCell>
                  <TableCell className="text-center tabular-nums">{r.grades.length}</TableCell>
                </TableRow>
              );})}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selSection && grades.length > 0 && (
        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-xl font-semibold">سجل الدرجات بالتاريخ (تصنيف الامتحان)</h2>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => exportPDF(detailedTitle, detailedHeaders, detailedRows, { gradeColIndexes: [5], thresholds, maxScore, contextLines })} data-testid="detailed-export-pdf" ><FileText className="h-4 w-4 me-2" />PDF</Button>
              <Button size="sm" variant="outline" onClick={() => exportDOCX(detailedTitle, detailedHeaders, detailedRows, { gradeColIndexes: [5], thresholds, maxScore, contextLines })} data-testid="detailed-export-docx"><FileType className="h-4 w-4 me-2" />DOCX</Button>
              <Button size="sm" variant="outline" onClick={() => printReport(detailedTitle, detailedHeaders, detailedRows, { gradeColIndexes: [5], thresholds, maxScore, contextLines })} data-testid="detailed-print"><Printer className="h-4 w-4 me-2" />طباعة</Button>
            </div>
          </div>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>اسم الطالب</TableHead>
                    <TableHead>المرحلة</TableHead>
                    <TableHead>المرحلة</TableHead>
                    <TableHead>المادة</TableHead>
                    <TableHead>تصنيف الامتحان</TableHead>
                    <TableHead>الدرجة</TableHead>
                    <TableHead>التاريخ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grades.map((g) => {
                    const st = students.find((s) => s.id === g.student_id);
                    const sb = subjects.find((s) => s.id === g.subject_id);
                    const sec = sections.find((s) => s.id === g.section_id);
                    return (
                      <TableRow key={g.id} data-testid={`detailed-row-${g.id}`}>
                        <TableCell className="font-medium">{st?.full_name || "—"}</TableCell>
                        <TableCell>{st?.grade_level || sec?.grade_level || "—"}</TableCell>
                        <TableCell>{sec?.name || "—"}</TableCell>
                        <TableCell>{sb?.name || "—"}</TableCell>
                        <TableCell>{gradeLabel(g)}</TableCell>
                        <TableCell><span className={`inline-block px-2 py-1 rounded-md font-mono ${gradeColorClass(g.score, sb?.color_thresholds, sb?.max_score)}`}>{g.score}</span></TableCell>
                        <TableCell className="tabular-nums">{g.exam_date}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

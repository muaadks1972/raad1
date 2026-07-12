import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ChevronRight, ChevronLeft, Zap, Save, SkipForward, User } from "lucide-react";
import { toast } from "sonner";
import { stageDisplayName } from "@/lib/stage";
import { computeFinal, gradeColorClass } from "@/lib/formula";

const GRADE_TYPE_OPTIONS = [
  { code: "daily", label: "يومي" },
  { code: "monthly", label: "شهري" },
  { code: "exam", label: "امتحان" },
];

export default function QuickEntry() {
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selSection, setSelSection] = useState("");
  const [selSubject, setSelSubject] = useState("");
  const [idx, setIdx] = useState(0);
  const [gradeType, setGradeType] = useState("daily");
  const [categoryId, setCategoryId] = useState("");
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const touchStartX = useRef(null);
  const scoreRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const [sec, sub] = await Promise.all([api.get("/sections"), api.get("/subjects")]);
        setSections(sec.data); setSubjects(sub.data);
      } catch (e) { toast.error(apiError(e)); }
    })();
  }, []);

  useEffect(() => {
    if (!selSection) { setStudents([]); return; }
    api.get("/students", { params: { section_id: selSection } })
      .then((r) => { setStudents(r.data); setIdx(0); })
      .catch((e) => toast.error(apiError(e)));
  }, [selSection]);

  useEffect(() => {
    if (!selSubject) { setCategories([]); return; }
    api.get("/grade-categories", { params: { subject_id: selSubject } })
      .then((r) => {
        setCategories(r.data);
        if (r.data.length > 0) { setCategoryId(r.data[0].id); setGradeType("category"); }
      })
      .catch(() => setCategories([]));
  }, [selSubject]);

  useEffect(() => {
    if (!selSection || !selSubject) { setGrades([]); return; }
    api.get("/grades", { params: { section_id: selSection, subject_id: selSubject } })
      .then((r) => setGrades(r.data))
      .catch(() => setGrades([]));
  }, [selSection, selSubject]);

  const student = students[idx];
  const subject = subjects.find((s) => s.id === selSubject);
  const studentGrades = useMemo(
    () => (student ? grades.filter((g) => g.student_id === student.id) : []),
    [grades, student]
  );
  const thresholds = subject?.color_thresholds;
  const maxScore = subject?.max_score || 100;
  const currentAvg = useMemo(() => {
    if (!studentGrades.length) return null;
    return studentGrades.reduce((a, b) => a + b.score, 0) / studentGrades.length;
  }, [studentGrades]);

  const finalCalc = useMemo(() => {
    if (!student) return null;
    return computeFinal(studentGrades, "(daily+monthly+exam)/3", thresholds, maxScore, categories);
  }, [studentGrades, thresholds, maxScore, categories, student]);

  const goNext = () => {
    if (idx < students.length - 1) {
      setIdx(idx + 1);
      setScore(""); setNote("");
      setTimeout(() => scoreRef.current?.focus(), 100);
    } else {
      toast.info("انتهيت من المرحلة!");
    }
  };
  const goPrev = () => {
    if (idx > 0) {
      setIdx(idx - 1);
      setScore(""); setNote("");
    }
  };

  const save = async (advance = true) => {
    if (!student) return;
    if (score === "" || isNaN(parseFloat(score))) return toast.error("أدخل درجة صحيحة");
    try {
      const payload = {
        student_id: student.id,
        subject_id: selSubject,
        section_id: selSection,
        grade_type: gradeType,
        category_id: categoryId || null,
        score: parseFloat(score),
        exam_date: examDate,
        note,
      };
      const { data } = await api.post("/grades", payload);
      setGrades((g) => [data, ...g]);
      toast.success(`تم حفظ درجة ${student.full_name}`);
      if (advance) goNext();
    } catch (e) { toast.error(apiError(e)); }
  };

  // Swipe gestures
  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 50) return;
    // RTL: swipe right (positive dx) = previous, swipe left = next
    if (dx > 0) goPrev();
    else goNext();
  };

  const progress = students.length ? ((idx + 1) / students.length) * 100 : 0;

  return (
    <div data-testid="quick-entry-page">
      <PageHeader
        title="الإدخال السريع"
        description="أدخل الدرجات طالباً تلو الآخر — مثالي للاستخدام في الفصل من الجوّال"
      />

      {/* Setup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <div>
          <Label className="text-xs mb-1 block">المرحلة</Label>
          <Select value={selSection} onValueChange={setSelSection}>
            <SelectTrigger data-testid="qe-section-select"><SelectValue placeholder="اختر المرحلة" /></SelectTrigger>
            <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={s.id}>{stageDisplayName(s)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">المادة</Label>
          <Select value={selSubject} onValueChange={setSelSubject}>
            <SelectTrigger data-testid="qe-subject-select"><SelectValue placeholder="اختر المادة" /></SelectTrigger>
            <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {(!selSection || !selSubject) ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          <Zap className="mx-auto h-10 w-10 mb-3 opacity-40" />
          اختر المرحلة والمادة للبدء
        </CardContent></Card>
      ) : students.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">لا يوجد طلبة في هذه المرحلة</CardContent></Card>
      ) : !student ? null : (
        <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {/* Progress */}
          <div className="mb-4 flex items-center gap-3">
            <div className="text-sm tabular-nums font-medium">{idx + 1} / {students.length}</div>
            <Progress value={progress} className="flex-1 h-2" />
          </div>

          {/* Student card */}
          <Card className="mb-4" data-testid="qe-student-card">
            <CardContent className="p-6 sm:p-8 text-center">
              <div className="mx-auto h-16 w-16 rounded-full bg-primary/10 text-primary grid place-content-center mb-3">
                <User className="h-8 w-8" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold" data-testid="qe-student-name">{student.full_name}</h2>
              {student.student_number && <div className="text-sm text-muted-foreground mt-1">رقم: {student.student_number}</div>}

              {/* Show existing grades summary */}
              {studentGrades.length > 0 && (
                <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
                  <Badge variant="outline" className="gap-1">درجات مسجلة: <span className="tabular-nums font-bold">{studentGrades.length}</span></Badge>
                  {currentAvg !== null && (
                    <Badge className={`gap-1 ${gradeColorClass(currentAvg, thresholds, maxScore)}`}>
                      المتوسط: <span className="tabular-nums font-bold">{currentAvg.toFixed(1)}</span>
                    </Badge>
                  )}
                  {finalCalc && finalCalc.final > 0 && (
                    <Badge className={`gap-1 ${gradeColorClass(finalCalc.final, thresholds, maxScore)}`}>
                      النهائي: <span className="tabular-nums font-bold">{finalCalc.final.toFixed(2)}</span>
                    </Badge>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Entry form */}
          <Card className="mb-4">
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Category / Type */}
              {categories.length > 0 ? (
                <div>
                  <Label className="text-sm mb-2 block">التصنيف</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => { setCategoryId(c.id); setGradeType("category"); }}
                        data-testid={`qe-cat-${c.id}`}
                        className={`px-3 py-2 rounded-md border text-sm font-medium transition-colors ${categoryId === c.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:bg-muted"}`}
                      >
                        {c.name}
                        <div className="text-[10px] opacity-70">{c.weight}%</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <Label className="text-sm mb-2 block">نوع الدرجة</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {GRADE_TYPE_OPTIONS.map((t) => (
                      <button
                        key={t.code}
                        onClick={() => setGradeType(t.code)}
                        data-testid={`qe-type-${t.code}`}
                        className={`px-3 py-2 rounded-md border text-sm font-medium transition-colors ${gradeType === t.code ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:bg-muted"}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Big score input */}
              <div>
                <Label className="text-sm mb-2 block">الدرجة (من {maxScore})</Label>
                <Input
                  ref={scoreRef}
                  data-testid="qe-score-input"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                  className="h-16 text-3xl text-center font-bold tabular-nums"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs mb-1 block">التاريخ</Label>
                  <Input data-testid="qe-date-input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs mb-1 block">ملاحظة</Label>
                  <Input data-testid="qe-note-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختياري" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Nav + actions */}
          <div className="grid grid-cols-3 gap-2 sticky bottom-16 lg:bottom-0 mb-4">
            <Button variant="outline" onClick={goPrev} disabled={idx === 0} className="h-12" data-testid="qe-prev-button">
              <ChevronRight className="h-5 w-5" />
              السابق
            </Button>
            <Button onClick={() => save(true)} className="h-12" data-testid="qe-save-next-button">
              <Save className="h-4 w-4 me-2" />
              حفظ وتالي
            </Button>
            <Button variant="outline" onClick={goNext} disabled={idx === students.length - 1} className="h-12" data-testid="qe-next-button">
              تخطي
              <ChevronLeft className="h-5 w-5" />
            </Button>
          </div>
          <div className="text-center text-xs text-muted-foreground">
            💡 اسحب يميناً/يساراً للتنقل بين الطلبة
          </div>
        </div>
      )}
    </div>
  );
}

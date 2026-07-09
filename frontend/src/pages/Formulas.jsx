import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Save } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { validateFormula, safeEvalFormula, gradeColorClass } from "@/lib/formula";

const DEFAULT_THRESHOLDS = { excellent: 90, good: 75, medium: 60, weak: 50 };

export default function Formulas() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [formulas, setFormulas] = useState([]);
  const [selTeacher, setSelTeacher] = useState(user.id);
  const [selSubject, setSelSubject] = useState("");
  const [form, setForm] = useState({ formula: "(daily*0.3 + monthly*0.3 + exam*0.4)", max_score: 100, thresholds: DEFAULT_THRESHOLDS });
  const [validation, setValidation] = useState({ valid: true });
  const [preview, setPreview] = useState({ daily: 8, monthly: 9, exam: 85 });

  const load = async () => {
    try {
      const [sub, t, f] = await Promise.all([api.get("/subjects"), isAdmin ? api.get("/teachers") : Promise.resolve({ data: [] }), api.get("/formulas")]);
      setSubjects(sub.data);
      setTeachers(t.data);
      setFormulas(f.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  const availableSubjects = useMemo(() => {
    if (isAdmin) return subjects;
    const teacher = teachers.find((t) => t.id === user.id) || user;
    const ids = teacher.subject_ids || user.subject_ids || [];
    return subjects.filter((s) => ids.includes(s.id));
  }, [subjects, teachers, isAdmin, user]);

  useEffect(() => {
    if (!selSubject) return;
    const existing = formulas.find((f) => f.teacher_id === selTeacher && f.subject_id === selSubject);
    const sub = subjects.find((s) => s.id === selSubject);
    setForm({
      formula: existing?.formula || "(daily*0.3 + monthly*0.3 + exam*0.4)",
      max_score: existing?.max_score || sub?.max_score || 100,
      thresholds: existing?.thresholds || sub?.color_thresholds || DEFAULT_THRESHOLDS,
    });
  }, [selSubject, selTeacher, formulas, subjects]);

  useEffect(() => { setValidation(validateFormula(form.formula)); }, [form.formula]);

  const previewValue = useMemo(() => {
    if (!validation.valid) return null;
    try {
      return safeEvalFormula(form.formula, { ...preview, max: form.max_score });
    } catch { return null; }
  }, [form.formula, form.max_score, preview, validation.valid]);

  const save = async () => {
    if (!selSubject) return toast.error("اختر المادة");
    if (!validation.valid) return toast.error(`المعادلة غير صالحة: ${validation.error}`);
    try {
      await api.post("/formulas", {
        teacher_id: selTeacher,
        subject_id: selSubject,
        formula: form.formula,
        max_score: parseFloat(form.max_score),
        thresholds: form.thresholds,
      });
      toast.success("تم حفظ المعادلة");
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  return (
    <div data-testid="formulas-page">
      <PageHeader
        title="معادلاتي"
        description="اضبط معادلة حساب الدرجة النهائية وعتبات الألوان لكل مادة تدرّسها"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        {isAdmin && (
          <div>
            <Label className="text-xs mb-1 block">المدرس</Label>
            <Select value={selTeacher} onValueChange={setSelTeacher}>
              <SelectTrigger data-testid="formula-teacher-select"><SelectValue placeholder="اختر مدرساً" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={user.id}>—مدير النظام (كل المواد)</SelectItem>
                {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div>
          <Label className="text-xs mb-1 block">المادة</Label>
          <Select value={selSubject} onValueChange={setSelSubject}>
            <SelectTrigger data-testid="formula-subject-select"><SelectValue placeholder="اختر مادة" /></SelectTrigger>
            <SelectContent>{availableSubjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">الدرجة القصوى</Label>
          <Input data-testid="formula-max-input" type="number" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} />
        </div>
      </div>

      {selSubject && (
        <>
          <Card className="mb-4">
            <CardContent className="p-5 space-y-3">
              <div>
                <Label>المعادلة</Label>
                <Input
                  data-testid="formula-input"
                  className="font-mono"
                  value={form.formula}
                  onChange={(e) => setForm({ ...form, formula: e.target.value })}
                  placeholder="(daily*0.3 + monthly*0.3 + exam*0.4)"
                />
                <div className="flex items-center gap-2 mt-2 text-sm">
                  {validation.valid ? (
                    <><CheckCircle2 className="h-4 w-4 text-emerald-600" /><span className="text-emerald-700 dark:text-emerald-400" data-testid="formula-valid">صيغة صحيحة</span></>
                  ) : (
                    <><XCircle className="h-4 w-4 text-destructive" /><span className="text-destructive" data-testid="formula-invalid">{validation.error}</span></>
                  )}
                </div>
                <div className="mt-3 text-xs text-muted-foreground">
                  المتغيرات المسموحة: <code>daily</code>, <code>monthly</code>, <code>exam</code>, <code>max</code>. العمليات: + − × ÷ ( )
                </div>
              </div>

              <div>
                <Label className="mb-2 block">عتبات الألوان (نسبة مئوية)</Label>
                <div className="grid grid-cols-4 gap-2">
                  {["excellent", "good", "medium", "weak"].map((k) => (
                    <div key={k}>
                      <div className="text-xs text-muted-foreground mb-1">{{ excellent: "ممتاز", good: "جيد", medium: "متوسط", weak: "ضعيف" }[k]}</div>
                      <Input
                        data-testid={`formula-threshold-${k}`}
                        type="number"
                        value={form.thresholds[k]}
                        onChange={(e) => setForm({ ...form, thresholds: { ...form.thresholds, [k]: parseFloat(e.target.value) || 0 } })}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <Button onClick={save} disabled={!validation.valid} data-testid="formula-save-button"><Save className="h-4 w-4 me-2" />حفظ المعادلة</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <h3 className="font-display text-lg font-semibold mb-3">معاينة تجريبية</h3>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div><Label>يومي</Label><Input data-testid="preview-daily" type="number" value={preview.daily} onChange={(e) => setPreview({ ...preview, daily: parseFloat(e.target.value) || 0 })} /></div>
                <div><Label>شهري</Label><Input data-testid="preview-monthly" type="number" value={preview.monthly} onChange={(e) => setPreview({ ...preview, monthly: parseFloat(e.target.value) || 0 })} /></div>
                <div><Label>امتحان</Label><Input data-testid="preview-exam" type="number" value={preview.exam} onChange={(e) => setPreview({ ...preview, exam: parseFloat(e.target.value) || 0 })} /></div>
              </div>
              <div className="text-sm text-muted-foreground mb-2">النتيجة:</div>
              <div className="flex items-center gap-3">
                <div className={`inline-block px-4 py-2 rounded-md font-mono text-2xl font-bold ${gradeColorClass(previewValue ?? 0, form.thresholds, form.max_score)}`} data-testid="preview-result">
                  {previewValue !== null ? (Math.round(previewValue * 100) / 100).toFixed(2) : "—"}
                </div>
                <Badge variant="outline">من {form.max_score}</Badge>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

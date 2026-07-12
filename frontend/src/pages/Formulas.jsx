import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Save, Sparkles, Tag, Info } from "lucide-react";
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
  const [categories, setCategories] = useState([]);
  const [selTeacher, setSelTeacher] = useState(user.id);
  const [selSubject, setSelSubject] = useState("");
  const [form, setForm] = useState({ formula: "(daily*0.3 + monthly*0.3 + exam*0.4)", max_score: 100, thresholds: DEFAULT_THRESHOLDS });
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
    if (!selSubject) { setCategories([]); return; }
    api.get("/grade-categories", { params: { subject_id: selSubject, teacher_id: selTeacher } })
      .then((r) => setCategories(r.data))
      .catch(() => setCategories([]));
  }, [selSubject, selTeacher]);

  const catVarNames = useMemo(() => categories.map((_, i) => `c${i + 1}`), [categories]);
  const validation = useMemo(() => validateFormula(form.formula, catVarNames), [form.formula, catVarNames]);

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

  const previewValue = useMemo(() => {
    if (!validation.valid) return null;
    try {
      const extra = {};
      catVarNames.forEach((n, i) => { extra[n] = preview[n] ?? 8; });
      return safeEvalFormula(form.formula, { ...preview, ...extra, max: form.max_score }, catVarNames);
    } catch { return null; }
  }, [form.formula, form.max_score, preview, validation.valid, catVarNames]);

  const insertToken = (token) => {
    setForm((f) => {
      const el = document.querySelector('[data-testid="formula-input"]');
      const cursor = el?.selectionStart ?? f.formula.length;
      const next = f.formula.slice(0, cursor) + token + f.formula.slice(cursor);
      setTimeout(() => { if (el) { el.focus(); el.setSelectionRange(cursor + token.length, cursor + token.length); } }, 0);
      return { ...f, formula: next };
    });
  };

  const autoGenerateFromCategories = () => {
    if (!categories.length) return toast.error("لا توجد تصنيفات لهذه المادة");
    const parts = categories.map((c, i) => {
      const w = (Number(c.weight) || 0) / 100;
      return `c${i + 1}*${w.toFixed(2)}`;
    });
    setForm((f) => ({ ...f, formula: `(${parts.join(" + ")})` }));
    toast.success("تم توليد المعادلة من التصنيفات");
  };

  const totalWeight = useMemo(() => categories.reduce((a, b) => a + (Number(b.weight) || 0), 0), [categories]);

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
        title="معادلاتي المتقدمة"
        description="اضبط معادلة حساب الدرجة النهائية باستخدام التصنيفات أو المتغيرات الأساسية، مع عتبات الألوان"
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
          {/* Categories panel */}
          {categories.length > 0 && (
            <Card className="mb-4 border-primary/20 bg-primary/5" data-testid="formula-categories-panel">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Tag className="h-4 w-4 text-primary" />
                    تصنيفات الامتحان المتاحة
                    <Badge variant="outline" className={totalWeight === 100 ? "border-emerald-500 text-emerald-700" : "border-amber-500 text-amber-700"}>
                      مجموع الأوزان: {totalWeight}%
                    </Badge>
                  </div>
                  <Button size="sm" variant="default" onClick={autoGenerateFromCategories} data-testid="formula-auto-generate-btn">
                    <Sparkles className="h-4 w-4 me-1.5" />
                    توليد تلقائي من التصنيفات
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((c, i) => (
                    <Button
                      key={c.id}
                      size="sm"
                      variant="outline"
                      onClick={() => insertToken(`c${i + 1}`)}
                      data-testid={`formula-cat-token-c${i + 1}`}
                      className="hover:border-primary hover:bg-primary hover:text-primary-foreground"
                    >
                      <span className="font-mono me-1.5 opacity-80">c{i + 1}</span>
                      = {c.name}
                      <Badge variant="secondary" className="ms-1.5 text-[10px]">{c.weight}%</Badge>
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="mb-4">
            <CardContent className="p-5 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label>المعادلة</Label>
                  <div className="flex gap-1">
                    {["daily", "monthly", "exam", "max"].map((t) => (
                      <Button key={t} size="sm" variant="ghost" onClick={() => insertToken(t)} data-testid={`formula-token-${t}`} className="h-7 px-2 font-mono text-xs">{t}</Button>
                    ))}
                    {["+", "-", "*", "/", "(", ")"].map((op) => (
                      <Button key={op} size="sm" variant="ghost" onClick={() => insertToken(op)} className="h-7 w-7 p-0 font-mono">{op}</Button>
                    ))}
                  </div>
                </div>
                <Input
                  data-testid="formula-input"
                  className="font-mono"
                  value={form.formula}
                  onChange={(e) => setForm({ ...form, formula: e.target.value })}
                  placeholder="(daily*0.3 + monthly*0.3 + exam*0.4) أو (c1*0.3 + c2*0.4 + c3*0.3)"
                />
                <div className="flex items-center gap-2 mt-2 text-sm">
                  {validation.valid ? (
                    <><CheckCircle2 className="h-4 w-4 text-emerald-600" /><span className="text-emerald-700 dark:text-emerald-400" data-testid="formula-valid">صيغة صحيحة</span></>
                  ) : (
                    <><XCircle className="h-4 w-4 text-destructive" /><span className="text-destructive" data-testid="formula-invalid">{validation.error}</span></>
                  )}
                </div>
                <div className="mt-3 text-xs text-muted-foreground flex items-start gap-2">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <div>
                    المتغيرات الأساسية: <code className="bg-muted px-1 rounded">daily</code>, <code className="bg-muted px-1 rounded">monthly</code>, <code className="bg-muted px-1 rounded">exam</code>, <code className="bg-muted px-1 rounded">max</code>
                    {categories.length > 0 && <> — التصنيفات: <code className="bg-muted px-1 rounded">{catVarNames.join(", ")}</code></>}
                    <br />العمليات المسموحة: + − × ÷ ( )
                  </div>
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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                <div><Label>يومي</Label><Input data-testid="preview-daily" type="number" value={preview.daily} onChange={(e) => setPreview({ ...preview, daily: parseFloat(e.target.value) || 0 })} /></div>
                <div><Label>شهري</Label><Input data-testid="preview-monthly" type="number" value={preview.monthly} onChange={(e) => setPreview({ ...preview, monthly: parseFloat(e.target.value) || 0 })} /></div>
                <div><Label>امتحان</Label><Input data-testid="preview-exam" type="number" value={preview.exam} onChange={(e) => setPreview({ ...preview, exam: parseFloat(e.target.value) || 0 })} /></div>
                {categories.map((c, i) => (
                  <div key={c.id}>
                    <Label>{c.name} <span className="opacity-60 font-mono text-xs">(c{i + 1})</span></Label>
                    <Input
                      data-testid={`preview-c${i + 1}`}
                      type="number"
                      value={preview[`c${i + 1}`] ?? 8}
                      onChange={(e) => setPreview({ ...preview, [`c${i + 1}`]: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                ))}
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

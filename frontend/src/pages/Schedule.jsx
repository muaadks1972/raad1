import { useEffect, useMemo, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, CalendarClock, Pencil } from "lucide-react";
import { toast } from "sonner";
import { stageDisplayName } from "@/lib/stage";
import { useAuth } from "@/lib/auth";

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];

export default function Schedule() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [sections, setSections] = useState([]);
  const [selTeacher, setSelTeacher] = useState(user.role === "teacher" ? user.id : "");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ day: 0, period: 1, subject_id: "", section_id: "", room: "", start_time: "", end_time: "" });

  const load = async () => {
    try {
      const [t, sub, sec] = await Promise.all([
        isAdmin ? api.get("/teachers") : Promise.resolve({ data: [] }),
        api.get("/subjects"),
        api.get("/sections"),
      ]);
      setTeachers(t.data); setSubjects(sub.data); setSections(sec.data);
    } catch (e) { toast.error(apiError(e)); }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selTeacher && isAdmin) { setItems([]); return; }
    const params = {};
    if (isAdmin && selTeacher) params.teacher_id = selTeacher;
    api.get("/schedule", { params }).then((r) => setItems(r.data)).catch((e) => toast.error(apiError(e)));
  }, [selTeacher, isAdmin]);

  const reload = () => {
    const params = {};
    if (isAdmin && selTeacher) params.teacher_id = selTeacher;
    api.get("/schedule", { params }).then((r) => setItems(r.data));
  };

  const grid = useMemo(() => {
    const g = {};
    items.forEach((i) => { g[`${i.day}::${i.period}`] = i; });
    return g;
  }, [items]);

  const openCell = (day, period) => {
    const key = `${day}::${period}`;
    const existing = grid[key];
    if (existing) {
      setEditing(existing);
      setForm({ day, period, subject_id: existing.subject_id || "", section_id: existing.section_id || "", room: existing.room || "", start_time: existing.start_time || "", end_time: existing.end_time || "" });
    } else {
      setEditing(null);
      setForm({ day, period, subject_id: "", section_id: "", room: "", start_time: "", end_time: "" });
    }
    setOpen(true);
  };

  const save = async () => {
    try {
      await api.post("/schedule", { ...form, teacher_id: selTeacher });
      toast.success("تم الحفظ"); setOpen(false); reload();
    } catch (e) { toast.error(apiError(e)); }
  };

  const remove = async () => {
    if (!editing) return;
    if (!confirm("حذف هذه الحصة؟")) return;
    try { await api.delete(`/schedule/${editing.id}`); toast.success("تم الحذف"); setOpen(false); reload(); }
    catch (e) { toast.error(apiError(e)); }
  };

  const subjectName = (id) => subjects.find((s) => s.id === id)?.name;
  const sectionName = (id) => sections.find((s) => s.id === id)?.name;

  return (
    <div data-testid="schedule-page">
      <PageHeader
        title="الجدول الأسبوعي"
        description={isAdmin ? "قم بإدارة جدول كل مدرس أسبوعياً" : "جدولك الأسبوعي (يديره مدير النظام)"}
      />

      {isAdmin && (
        <div className="mb-4 max-w-md">
          <Label className="text-xs mb-1 block">المدرس</Label>
          <Select value={selTeacher} onValueChange={setSelTeacher}>
            <SelectTrigger data-testid="schedule-teacher-select"><SelectValue placeholder="اختر مدرساً" /></SelectTrigger>
            <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}

      {(!isAdmin || selTeacher) ? (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted/50">
                  <th className="p-3 border-b border-e border-border text-start font-display font-semibold w-24">الحصة</th>
                  {DAYS.map((d) => <th key={d} className="p-3 border-b border-e border-border font-display font-semibold">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((p) => (
                  <tr key={p}>
                    <td className="p-3 border-b border-e border-border bg-muted/30 font-semibold text-center">{p}</td>
                    {DAYS.map((_, dIdx) => {
                      const key = `${dIdx}::${p}`;
                      const cell = grid[key];
                      return (
                        <td key={key} className="border-b border-e border-border align-top">
                          {isAdmin ? (
                            <button
                              onClick={() => openCell(dIdx, p)}
                              data-testid={`schedule-cell-${dIdx}-${p}`}
                              className={`w-full h-full min-h-[70px] p-2 text-start transition-colors ${cell ? "bg-primary/5 hover:bg-primary/10" : "hover:bg-muted"}`}
                            >
                              {cell ? (
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-primary text-xs truncate">{subjectName(cell.subject_id) || "—"}</div>
                                  <div className="text-[11px] text-muted-foreground truncate">{sectionName(cell.section_id) || ""}</div>
                                  {cell.room && <div className="text-[10px] text-muted-foreground">قاعة: {cell.room}</div>}
                                  {(cell.start_time || cell.end_time) && (
                                    <div className="text-[10px] text-primary/80 tabular-nums" data-testid={`schedule-time-${dIdx}-${p}`}>
                                      {cell.start_time || "—"} → {cell.end_time || "—"}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="text-muted-foreground/50 text-center pt-4"><Plus className="mx-auto h-4 w-4" /></div>
                              )}
                            </button>
                          ) : (
                            <div className="p-2 min-h-[70px]">
                              {cell ? (
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-primary text-xs truncate">{subjectName(cell.subject_id) || "—"}</div>
                                  <div className="text-[11px] text-muted-foreground truncate">{sectionName(cell.section_id) || ""}</div>
                                  {cell.room && <div className="text-[10px] text-muted-foreground">قاعة: {cell.room}</div>}
                                  {(cell.start_time || cell.end_time) && (
                                    <div className="text-[10px] text-primary/80 tabular-nums">
                                      {cell.start_time || "—"} → {cell.end_time || "—"}
                                    </div>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          <CalendarClock className="mx-auto h-10 w-10 mb-3 opacity-40" />
          اختر مدرساً لعرض جدوله
        </CardContent></Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="schedule-dialog">
          <DialogHeader><DialogTitle>حصّة {DAYS[form.day]} — الحصة {form.period}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>المادة</Label>
              <Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v })}>
                <SelectTrigger data-testid="schedule-subject-select"><SelectValue placeholder="اختر مادة" /></SelectTrigger>
                <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>المرحلة</Label>
              <Select value={form.section_id} onValueChange={(v) => setForm({ ...form, section_id: v })}>
                <SelectTrigger data-testid="schedule-section-select"><SelectValue placeholder="اختر مرحلة" /></SelectTrigger>
                <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={s.id}>{stageDisplayName(s)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>القاعة</Label><Input value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} data-testid="schedule-room-input" /></div>
              <div><Label>من</Label><Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
              <div><Label>إلى</Label><Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            {editing && <Button variant="destructive" onClick={remove} data-testid="schedule-delete-button"><Trash2 className="h-4 w-4 me-2" />حذف</Button>}
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button onClick={save} data-testid="schedule-save-button"><Pencil className="h-4 w-4 me-2" />حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";
import { Users, BookOpen, UsersRound, GraduationCap, ClipboardList, AlertTriangle, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

const stat = (icon, label, value, to, color) => ({ icon, label, value, to, color });

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ teachers: 0, subjects: 0, sections: 0, students: 0, grades: 0 });
  const [missingCount, setMissingCount] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const [t, sb, sc, st, gr] = await Promise.all([
          user.role === "admin" ? api.get("/teachers") : Promise.resolve({ data: [] }),
          api.get("/subjects"),
          api.get("/sections"),
          api.get("/students"),
          api.get("/grades"),
        ]);
        setStats({
          teachers: t.data.length,
          subjects: sb.data.length,
          sections: sc.data.length,
          students: st.data.length,
          grades: gr.data.length,
        });
        // students with zero grades
        const withGrades = new Set(gr.data.map((g) => g.student_id));
        const missing = st.data.filter((s) => !withGrades.has(s.id));
        setMissingCount(missing.length);
      } catch (e) {
        toast.error(apiError(e));
      }
    })();
  }, [user]);

  const cards = [
    ...(user.role === "admin" ? [stat(Users, "المدرسين", stats.teachers, "/teachers", "text-sky-600")] : []),
    stat(BookOpen, "المواد", stats.subjects, "/subjects", "text-indigo-600"),
    stat(UsersRound, "الشعب", stats.sections, "/sections", "text-emerald-600"),
    stat(GraduationCap, "الطلبة", stats.students, "/students", "text-amber-600"),
    stat(ClipboardList, "الدرجات المسجلة", stats.grades, "/grades", "text-rose-600"),
  ];

  return (
    <div data-testid="dashboard-page">
      <PageHeader
        title={`مرحباً ${user.full_name || user.username}`}
        description="نظرة عامة على النظام"
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
        {cards.map((c) => (
          <Link key={c.label} to={c.to} data-testid={`stat-card-${c.to.slice(1)}`}>
            <Card className="hover:-translate-y-0.5 hover:shadow-md transition-[transform,box-shadow] duration-200 cursor-pointer h-full">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs text-muted-foreground mb-1 truncate">{c.label}</div>
                    <div className="font-display text-2xl sm:text-3xl font-bold tabular-nums">{c.value}</div>
                  </div>
                  <c.icon className={`h-6 w-6 sm:h-8 sm:w-8 shrink-0 ${c.color}`} />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {missingCount > 0 && (
        <Card className="border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 mb-6" data-testid="missing-grades-alert">
          <CardContent className="p-5 flex items-center gap-4">
            <AlertTriangle className="h-8 w-8 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="flex-1">
              <div className="font-display font-semibold text-amber-900 dark:text-amber-200">تحذير</div>
              <div className="text-sm text-amber-800 dark:text-amber-300">
                يوجد <span className="font-bold">{missingCount}</span> طالب/طالبة لا تُوجد لديهم درجات مسجّلة.
              </div>
            </div>
            <Link to="/students" className="text-sm text-primary underline">عرض</Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex items-center gap-3 mb-3">
            <TrendingUp className="h-5 w-5 text-primary" />
            <h2 className="font-display text-lg sm:text-xl font-semibold">روابط سريعة</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 text-sm">
            <Link to="/grades" className="px-3 py-2.5 sm:px-4 sm:py-3 rounded-md border border-border hover:bg-muted transition-colors text-center sm:text-start" data-testid="quick-link-grades">إضافة درجات</Link>
            <Link to="/formulas" className="px-3 py-2.5 sm:px-4 sm:py-3 rounded-md border border-border hover:bg-muted transition-colors text-center sm:text-start" data-testid="quick-link-formulas">ضبط معادلة</Link>
            <Link to="/reports" className="px-3 py-2.5 sm:px-4 sm:py-3 rounded-md border border-border hover:bg-muted transition-colors text-center sm:text-start" data-testid="quick-link-reports">تقارير الشعب</Link>
            <Link to="/guide" className="px-3 py-2.5 sm:px-4 sm:py-3 rounded-md border border-border hover:bg-muted transition-colors text-center sm:text-start" data-testid="quick-link-guide">دليل الاستخدام</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

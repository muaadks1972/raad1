import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  FileText, Smartphone, Tags, FileSpreadsheet, Archive, MessageCircle,
  FileBarChart, ArrowLeft, LogIn, Sparkles, CheckCircle2, ClipboardList,
  BarChart3, Palette, ShieldCheck, Zap, Moon, Sun,
} from "lucide-react";

const WHATSAPP_NUMBER = "+9647711605595";
const WHATSAPP_MSG = encodeURIComponent("السلام عليكم، أرغب بمعرفة المزيد عن نظام سجل الدرجات لمتوسطة كريمة أل البيت.");
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER.replace(/[^0-9]/g, "")}?text=${WHATSAPP_MSG}`;

const FEATURES = [
  { icon: FileText,        title: "تصدير PDF عربي كامل",        desc: "تقارير احترافية بتنسيق RTL، مع تكرار رأس الصفحة تلقائياً في كل صفحة." },
  { icon: Smartphone,      title: "تطبيق قابل للتثبيت (PWA)",     desc: "ثبِّته على الهاتف أو الحاسوب مباشرة من المتصفح دون متجر تطبيقات." },
  { icon: Tags,            title: "تصنيف الامتحانات والمعادلات",  desc: "أنشئ تصنيفاتك (شهري، يومي، فصلي) بأوزان مخصصة وصيغ حساب حرة." },
  { icon: FileSpreadsheet, title: "استيراد Excel جماعي",         desc: "أدخل مئات الطلبة والمدرسين والمواد بضغطة واحدة من ملف Excel." },
  { icon: Archive,         title: "لقطات ونسخ احتياطية سنوية",    desc: "احفظ صورة كاملة للسنة الدراسية قبل التصفير، واستعدها متى شئت." },
  { icon: MessageCircle,   title: "دردشة داخلية للمعلمين",        desc: "قناة تواصل مباشرة بين إدارة المدرسة والهيئة التدريسية." },
  { icon: FileBarChart,    title: "تقارير مخصصة",                desc: "اختر الأعمدة والمرشحات وابنِ تقريرك الخاص بلحظة." },
  { icon: ClipboardList,   title: "إدخال سريع للجوال",           desc: "واجهة Swipe مبسطة لإدخال الدرجات من الهاتف خلال ثوانٍ." },
  { icon: Palette,         title: "ألوان الدرجات الذكية",         desc: "لون تلقائي حسب مستوى الطالب لتحديد المتفوقين والمحتاجين للدعم." },
  { icon: ShieldCheck,     title: "صلاحيات المدرس/الإدارة",       desc: "كل معلم يرى فقط طلاب مادته، والإدارة ترى النظام كاملاً." },
];

function TopBar() {
  const { toggle, theme } = useTheme();
  const { user } = useAuth();
  return (
    <div className="sticky top-0 z-40 backdrop-blur-md bg-background/70 border-b border-border">
      <div className="max-w-6xl mx-auto flex items-center justify-between h-14 px-4 sm:px-6">
        <div className="flex items-center gap-2 font-display font-bold">
          <div className="h-9 w-9 rounded-md bg-primary text-primary-foreground grid place-content-center font-black text-lg">ك</div>
          <span className="text-sm sm:text-base">متوسطة كريمة أل البيت</span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={toggle} data-testid="landing-theme-toggle" aria-label="تبديل الوضع">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {user && user !== false ? (
            <Link to="/dashboard">
              <Button variant="default" size="sm" data-testid="landing-go-dashboard-btn">
                لوحة الأداء
                <ArrowLeft className="h-4 w-4 me-2 rtl:rotate-180" />
              </Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button variant="default" size="sm" data-testid="landing-login-btn">
                <LogIn className="h-4 w-4 me-2" />
                دخول
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="absolute inset-0 -z-10 opacity-40"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, hsl(var(--primary) / 0.35), transparent 55%), radial-gradient(circle at 85% 80%, hsl(var(--primary) / 0.25), transparent 60%)",
        }}
      />
      <div className="absolute inset-0 -z-10 bg-academic-grid opacity-[0.12]" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-24 pb-16 sm:pb-24 grid lg:grid-cols-2 gap-10 items-center">
        <div className="text-center lg:text-right">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-4" data-testid="landing-badge">
            <Sparkles className="h-3.5 w-3.5" />
            نظام سجل الدرجات الأشمل — عربي بالكامل
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.15]">
            سجّل درجات مدرستك
            <br />
            <span className="text-primary">بأناقة واحترافية</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-xl mx-auto lg:mx-0 leading-relaxed">
            منصة متكاملة لإدارة درجات الطلبة، مصممة خصيصاً للمدارس العربية.
            تقارير PDF بالعربية، استيراد من Excel، تطبيق قابل للتثبيت، وأكثر.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
            <Link to="/login">
              <Button size="lg" className="w-full sm:w-auto text-base px-8" data-testid="hero-login-btn">
                <LogIn className="h-5 w-5 me-2" />
                ابدأ الآن — تسجيل الدخول
              </Button>
            </Link>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              <Button size="lg" variant="outline" className="w-full sm:w-auto text-base px-8" data-testid="hero-whatsapp-btn">
                <MessageCircle className="h-5 w-5 me-2 text-green-600" />
                تواصل عبر واتساب
              </Button>
            </a>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-primary" /> RTL كامل</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-primary" /> يعمل بلا إنترنت</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-primary" /> يدعم الهاتف والحاسوب</span>
          </div>
        </div>

        {/* Mock preview */}
        <div className="relative">
          <div className="absolute -inset-6 bg-primary/20 blur-3xl rounded-full -z-10" />
          <Card className="shadow-2xl border-primary/20 rotate-[-1deg] hover:rotate-0 transition-transform duration-500" data-testid="hero-preview-card">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-red-400" />
                  <div className="h-2 w-2 rounded-full bg-amber-400" />
                  <div className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
                <div className="text-xs text-muted-foreground font-mono">grades.school.app</div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">الصف الثاني · شعبة أ</div>
                  <div className="font-display text-lg font-bold">تقرير الرياضيات</div>
                </div>
                <div className="text-xs text-primary font-mono">٤٢ طالب</div>
              </div>
              <div className="space-y-1.5">
                {[
                  { name: "أحمد الحسن", score: 92, color: "bg-emerald-500" },
                  { name: "زينب علي",   score: 85, color: "bg-emerald-500" },
                  { name: "محمد كاظم",  score: 71, color: "bg-blue-500" },
                  { name: "فاطمة حسن",  score: 58, color: "bg-amber-500" },
                  { name: "علي عبدالله", score: 45, color: "bg-red-500" },
                ].map((s, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <span className="flex-1 truncate">{s.name}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className={`h-full ${s.color}`} style={{ width: `${s.score}%` }} />
                    </div>
                    <span className={`w-10 text-center font-mono font-bold text-white text-xs px-1.5 py-0.5 rounded ${s.color}`}>{s.score}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-border text-xs">
                <div className="flex-1 flex items-center gap-1.5 text-muted-foreground">
                  <BarChart3 className="h-3.5 w-3.5" />
                  متوسط: <span className="font-mono font-bold text-foreground">٧٠٫٢</span>
                </div>
                <Button size="sm" variant="outline" className="h-7 text-xs">تصدير PDF</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="py-16 sm:py-24 bg-muted/30 border-y border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold" data-testid="features-heading">كل ما تحتاجه إدارة مدرستك</h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            صُممت كل ميزة لتوفير وقت المعلمين والإدارة، وتُخفف عبء الأعمال اليدوية.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f, i) => {
            const Icon = f.icon;
            return (
              <Card key={i} data-testid={`feature-card-${i}`} className="group hover:border-primary/40 hover:shadow-lg transition-all duration-300">
                <CardContent className="p-6">
                  <div className="h-11 w-11 rounded-lg bg-primary/10 text-primary grid place-content-center mb-4 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display font-bold text-lg mb-1.5">{f.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Screenshots() {
  const mocks = [
    { title: "لوحة الأداء", desc: "نظرة شاملة على الشعب والمواد والمدرسين والدرجات." },
    { title: "إدخال الدرجات", desc: "جدول مرن مع ألوان وأعمدة لكل تصنيف امتحان." },
    { title: "التقارير الاحترافية", desc: "تصدير PDF/DOCX/طباعة بتخطيط عربي كامل." },
  ];
  return (
    <section className="py-16 sm:py-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold">شاشات النظام</h2>
          <p className="mt-3 text-muted-foreground">تصميم عربي أنيق ومتجاوب مع جميع الأجهزة</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {mocks.map((m, i) => (
            <Card key={i} className="overflow-hidden border-primary/10" data-testid={`screenshot-card-${i}`}>
              <div className="h-40 bg-gradient-to-br from-primary/20 to-primary/5 border-b border-border grid place-content-center">
                <Zap className="h-12 w-12 text-primary/50" />
              </div>
              <CardContent className="p-5">
                <h3 className="font-display font-bold text-lg mb-1">{m.title}</h3>
                <p className="text-sm text-muted-foreground">{m.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="py-16 sm:py-20 bg-primary text-primary-foreground">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
        <h2 className="font-display text-3xl sm:text-4xl font-bold mb-4">جاهز لبداية عام دراسي منظّم؟</h2>
        <p className="text-primary-foreground/85 text-base sm:text-lg mb-8 max-w-2xl mx-auto">
          سجّل الدخول لإدارة درجات مدرستك الآن، أو تواصل معنا للحصول على عرض توضيحي.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/login">
            <Button size="lg" variant="secondary" className="w-full sm:w-auto text-base px-8" data-testid="cta-login-btn">
              <LogIn className="h-5 w-5 me-2" />
              تسجيل الدخول
            </Button>
          </Link>
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
            <Button size="lg" variant="outline" className="w-full sm:w-auto text-base px-8 bg-transparent border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" data-testid="cta-whatsapp-btn">
              <MessageCircle className="h-5 w-5 me-2" />
              تواصل واتساب
            </Button>
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const { settings } = useSettings();
  return (
    <footer className="py-8 text-center text-xs text-muted-foreground border-t border-border">
      <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>{settings?.footer_note || "تطوير المهندس معاد كاظم"}</span>
        <span>© {new Date().getFullYear()} {settings?.school_name || "متوسطة كريمة أل البيت"} — جميع الحقوق محفوظة</span>
      </div>
    </footer>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // If auth check completed AND user is logged in, redirect to dashboard.
  // (user === null while loading, false when unauthenticated, object when logged in)
  useEffect(() => {
    if (user && user !== false) {
      // Do not auto-redirect; give the user the choice via the "لوحة الأداء" button.
      // Uncomment the next line to auto-redirect instead.
      // navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  return (
    <div className="min-h-screen bg-background" data-testid="landing-page" dir="rtl">
      <TopBar />
      <Hero />
      <Features />
      <Screenshots />
      <CTA />
      <Footer />
    </div>
  );
}

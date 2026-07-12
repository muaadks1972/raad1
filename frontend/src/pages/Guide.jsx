import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BookOpen, Users, GraduationCap, ClipboardList, FunctionSquare, FileBarChart, HardDriveDownload, FileQuestion } from "lucide-react";

const sections = [
  {
    icon: Users, title: "1. المدرسين",
    content: [
      "من قائمة \"المدرسين\" (مدير النظام فقط) قم بإنشاء حساب لكل مدرس.",
      "حدد المواد التدريسية المرتبطة بالمدرس.",
      "يمكن للمدرس تسجيل الدخول باسم المستخدم وكلمة المرور، وتغييرهما لاحقاً من صفحة \"الحساب\".",
    ],
  },
  {
    icon: BookOpen, title: "2. المواد التدريسية",
    content: [
      "أنشئ المواد وحدّد الدرجة القصوى لكل مادة (مثلاً 100).",
      "اضبط عتبات الألوان الافتراضية: ممتاز/جيد/متوسط/ضعيف.",
    ],
  },
  {
    icon: GraduationCap, title: "3. الشعب والطلبة",
    content: [
      "أنشئ الشعب واربطها بالمدرسين المسؤولين.",
      "أضف الطلبة يدوياً أو استورد قائمة من ملف Excel: العمود الأول اسم الطالب، الثاني اختياري (رقم الطالب).",
      "يمكن نقل أي طالب من مرحلة إلى أخرى مباشرة من صفحة \"الطلبة\".",
    ],
  },
  {
    icon: ClipboardList, title: "4. سجل الدرجات",
    content: [
      "اختر المرحلة والمادة لعرض جميع طلبة المرحلة وحساب المتوسطات والدرجة النهائية تلقائياً.",
      "استخدم زر \"+\" لإضافة درجة يومية أو شهرية أو امتحان لأي طالب.",
      "استخدم قسم \"الدرجات المحفوظة سابقاً\" للتعديل المباشر على الدرجات أو حذفها.",
      "استخدم فلتر التاريخ (من – إلى) للتركيز على فترة زمنية محددة.",
      "الدرجات تُلوّن تلقائياً حسب عتبات المادة/المعادلة.",
    ],
  },
  {
    icon: FunctionSquare, title: "5. المعادلات",
    content: [
      "لكل مادة يدرّسها المدرس، يمكن ضبط معادلة الدرجة النهائية والدرجة القصوى وعتبات الألوان.",
      "المتغيرات المسموحة: daily، monthly، exam، max. العمليات: + − × ÷ ( ).",
      "مثال: (daily*0.3 + monthly*0.3 + exam*0.4)",
      "التحقق الفوري + معاينة تجريبية على قيم يدوية.",
    ],
  },
  {
    icon: FileQuestion, title: "6. أسئلة الامتحانات",
    content: [
      "يستطيع كل مدرس رفع ملفات أسئلة الامتحانات وحفظها لكل مادة.",
      "يمكن تنزيل الملفات لاحقاً أو حذفها.",
    ],
  },
  {
    icon: FileBarChart, title: "7. التقارير",
    content: [
      "شاشة \"التقارير\": تقرير طلبة مرحلة (اختياري بمادة) مع تصدير PDF/DOCX/طباعة، وتلوين الخلايا حسب النسبة.",
      "شاشة \"تقرير مخصص\" للمدير: اختر المتغيرات (شعب/مواد/أنواع/مدرسون/فترة زمنية) والأعمدة يدوياً وقم بالتصدير.",
    ],
  },
  {
    icon: HardDriveDownload, title: "8. النسخ الاحتياطية",
    content: [
      "تحميل نسخة احتياطية JSON كاملة للنظام.",
      "استرجاع نسخة سابقة من ملف JSON (يستبدل جميع البيانات باستثناء حساب المدير).",
      "تصدير قاعدة البيانات بصيغة SQLite أو ZIP بصيغة CSV مناسبة للاستيراد في Microsoft Access.",
    ],
  },
];

export default function Guide() {
  return (
    <div data-testid="guide-page">
      <PageHeader
        title="دليل الاستخدام"
        description="نظام تسجيل الدرجات وسجل المتابعة — متوسطة كريمة أل البيت"
      />

      <Card className="mb-6">
        <CardContent className="p-6 space-y-3">
          <p className="text-sm leading-relaxed">
            هذا النظام مصمم خصيصاً لمتوسطة كريمة أل البيت لتسجيل درجات الطلبة ومتابعتها بسهولة، وإنشاء تقارير قابلة للتصدير والطباعة.
            النظام يدعم الوضعين الفاتح والداكن، ويمكن للمدرسين والمدير العمل جنباً إلى جنب مع صلاحيات مختلفة.
          </p>
          <p className="text-sm">
            <span className="font-semibold">للمدير:</span> إدارة الحسابات، المواد، الشعب، الطلبة، تقارير مخصصة، النسخ الاحتياطية.
          </p>
          <p className="text-sm">
            <span className="font-semibold">للمدرس:</span> تسجيل الدرجات، ضبط المعادلات، رفع أسئلة الامتحانات، توليد التقارير.
          </p>
        </CardContent>
      </Card>

      <Accordion type="single" collapsible className="space-y-2">
        {sections.map((s, i) => (
          <AccordionItem key={i} value={`item-${i}`} className="border rounded-md bg-card px-4" data-testid={`guide-item-${i}`}>
            <AccordionTrigger className="hover:no-underline">
              <div className="flex items-center gap-3">
                <s.icon className="h-4 w-4 text-primary" />
                <span className="font-display font-semibold text-base">{s.title}</span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-2 text-sm leading-relaxed ps-4">
                {s.content.map((c, j) => (
                  <li key={j} className="list-disc">{c}</li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="mt-8 text-center text-sm text-muted-foreground">
        للدعم الفني والمساعدة، تواصل مع مدير النظام. تطوير المهندس معاد كاظم.
      </div>
    </div>
  );
}

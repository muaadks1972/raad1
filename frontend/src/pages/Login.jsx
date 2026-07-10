import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function Login() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  if (user && user !== false) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const ok = await login(username.trim(), password);
    setLoading(false);
    if (ok) {
      toast.success("مرحباً بك");
      navigate("/dashboard", { replace: true });
    } else {
      toast.error("اسم المستخدم أو كلمة المرور غير صحيحة");
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-background p-4 overflow-hidden" data-testid="login-page">
      {/* Backdrop — self-contained gradient (no external dependency) */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          background: "radial-gradient(circle at 20% 20%, hsl(var(--primary) / 0.35), transparent 55%), radial-gradient(circle at 85% 80%, hsl(var(--primary) / 0.25), transparent 60%)",
        }}
      />
      <div className="absolute inset-0 bg-academic-grid opacity-[0.15]" />

      <div className="relative w-full max-w-md space-y-4">
        <div className="text-center space-y-2 mb-6">
          <div className="mx-auto h-12 w-12 sm:h-14 sm:w-14 rounded-md bg-primary text-primary-foreground grid place-content-center font-display font-black text-xl sm:text-2xl shadow-lg">
            ك
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">متوسطة كريمة أل البيت</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">نظام تسجيل الدرجات وسجل المتابعة</p>
        </div>

        <Card className="shadow-xl">
          <CardHeader className="space-y-1">
            <CardTitle className="font-display text-xl flex items-center gap-2">
              <GraduationCap className="h-5 w-5" /> تسجيل الدخول
            </CardTitle>
            <CardDescription>ادخل بيانات حسابك للمتابعة</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">اسم المستخدم</Label>
                <Input
                  id="username"
                  data-testid="login-username-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Admin"
                  autoComplete="username"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">كلمة المرور</Label>
                <Input
                  id="password"
                  data-testid="login-password-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={loading}
                data-testid="login-submit-button"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin me-2" /> : null}
                دخول
              </Button>
            </form>
            <div className="mt-4 text-center text-xs text-muted-foreground">
              افتراضي المدير: <span className="font-mono">Admin / Admin123</span>
            </div>
          </CardContent>
        </Card>
        <div className="text-center text-xs text-muted-foreground">تطوير المهندس معاد كاظم</div>
      </div>
    </div>
  );
}

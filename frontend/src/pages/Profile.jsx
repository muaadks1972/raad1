import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { User, KeyRound } from "lucide-react";

export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({ current_password: "", new_password: "", new_username: user?.username || "" });
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.current_password) return toast.error("أدخل كلمة المرور الحالية");
    setSaving(true);
    try {
      const payload = { current_password: form.current_password };
      if (form.new_password) payload.new_password = form.new_password;
      if (form.new_username && form.new_username !== user.username) payload.new_username = form.new_username;
      await api.post("/auth/change-password", payload);
      toast.success("تم تحديث بيانات الحساب");
      setForm({ ...form, current_password: "", new_password: "" });
      refresh();
    } catch (e) { toast.error(apiError(e)); }
    setSaving(false);
  };

  return (
    <div data-testid="profile-page">
      <PageHeader title="الحساب" description="تغيير اسم المستخدم أو كلمة المرور" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-6 text-center space-y-2">
            <div className="mx-auto h-20 w-20 rounded-full bg-primary/10 text-primary grid place-content-center"><User className="h-10 w-10" /></div>
            <div className="font-display text-lg font-semibold">{user.full_name || user.username}</div>
            <div className="text-xs text-muted-foreground">{user.role === "admin" ? "مدير النظام" : "مدرس"}</div>
            <div className="pt-2 text-xs font-mono text-muted-foreground">@{user.username}</div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label>اسم المستخدم الجديد</Label>
                <Input data-testid="profile-username-input" value={form.new_username} onChange={(e) => setForm({ ...form, new_username: e.target.value })} />
              </div>
              <div>
                <Label>كلمة المرور الحالية</Label>
                <Input data-testid="profile-current-password" type="password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} required />
              </div>
              <div>
                <Label>كلمة المرور الجديدة (اختياري)</Label>
                <Input data-testid="profile-new-password" type="password" value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} />
              </div>
              <Button type="submit" disabled={saving} data-testid="profile-save-button"><KeyRound className="h-4 w-4 me-2" />{saving ? "جاري الحفظ…" : "حفظ التغييرات"}</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

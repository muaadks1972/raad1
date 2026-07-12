import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Database, Server, HardDrive, Layers, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

function humanBytes(n) {
  if (n == null) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let v = n, u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
  return `${v.toFixed(v >= 100 ? 0 : 2)} ${units[u]}`;
}

export default function DbInfoCard() {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/system/db-info");
      setInfo(data);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  if (!info) {
    return (
      <Card data-testid="db-info-card">
        <CardContent className="p-6 text-center text-muted-foreground text-sm">
          {loading ? "جاري تحميل معلومات قاعدة البيانات…" : "لا توجد بيانات"}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="db-info-card" className="border-primary/20">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-lg">
            <Database className="h-5 w-5 text-primary" />
            مواصفات قاعدة البيانات
          </div>
          <Button size="sm" variant="ghost" onClick={load} data-testid="db-info-refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile icon={Database} label="اسم القاعدة" value={info.db_name} testid="db-info-name" />
          <StatTile icon={Server} label="مسار السيرفر" value={info.host} testid="db-info-host" mono />
          <StatTile icon={HardDrive} label="حجم البيانات" value={humanBytes(info.size_bytes)} testid="db-info-size" />
          <StatTile icon={Layers} label="عدد المجموعات" value={String(info.collections_count)} testid="db-info-collections" />
        </div>

        <div>
          <div className="text-xs text-muted-foreground mb-2">تفاصيل المجموعات ({info.objects_count} سجل إجمالي)</div>
          <div className="rounded-md border border-border overflow-hidden max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  <th className="text-start p-2 font-semibold">المجموعة</th>
                  <th className="text-center p-2 font-semibold">عدد السجلات</th>
                  <th className="text-center p-2 font-semibold">حجم البيانات</th>
                  <th className="text-center p-2 font-semibold">حجم التخزين</th>
                </tr>
              </thead>
              <tbody>
                {info.collections.map((c) => (
                  <tr key={c.name} className="border-t border-border" data-testid={`db-col-${c.name}`}>
                    <td className="p-2 font-mono text-xs">{c.name}</td>
                    <td className="p-2 text-center tabular-nums">{c.count}</td>
                    <td className="p-2 text-center tabular-nums">{humanBytes(c.size_bytes)}</td>
                    <td className="p-2 text-center tabular-nums">{humanBytes(c.storage_bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StatTile({ icon: Icon, label, value, testid, mono }) {
  return (
    <div className="rounded-md border border-border p-3 bg-muted/20" data-testid={testid}>
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className={`font-bold text-sm ${mono ? "font-mono break-all" : ""}`}>{value}</div>
    </div>
  );
}

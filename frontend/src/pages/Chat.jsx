import { useEffect, useRef, useState } from "react";
import { api, apiError } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Send, Paperclip, MessageCircle, Download, Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useChatNotifications } from "@/lib/chatNotifications";

export default function Chat() {
  const { user } = useAuth();
  const { unread, refresh: refreshUnread, permission, requestPermission } = useChatNotifications();
  const [threads, setThreads] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [activeThread, setActiveThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({ name: "", participant_ids: [] });
  const [text, setText] = useState("");
  const fileRef = useRef(null);
  const bottomRef = useRef(null);

  const loadThreads = async () => {
    try { setThreads((await api.get("/chat/threads")).data); }
    catch (e) { toast.error(apiError(e)); }
  };
  const loadTeachers = async () => {
    try {
      // admin sees all; teacher sees peer teachers via /teachers if allowed, else empty
      const { data } = await api.get("/teachers");
      setTeachers(data.filter((t) => t.id !== user.id));
    } catch { setTeachers([]); }
  };

  useEffect(() => {
    loadThreads();
    loadTeachers();
    const timer = setInterval(loadThreads, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeThread) { setMessages([]); return; }
    const load = async () => {
      try {
        const { data } = await api.get(`/chat/threads/${activeThread.id}/messages`);
        setMessages(data);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        // Mark thread as read when we look at it
        try {
          await api.post(`/chat/threads/${activeThread.id}/read`);
          refreshUnread();
        } catch { /* non-fatal */ }
      } catch (e) { toast.error(apiError(e)); }
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [activeThread, refreshUnread]);

  const createThread = async () => {
    if (!newForm.name.trim()) return toast.error("أدخل عنوان المحادثة");
    if (newForm.participant_ids.length === 0) return toast.error("اختر مشاركاً واحداً على الأقل");
    try {
      const { data } = await api.post("/chat/threads", newForm);
      toast.success("تم إنشاء المحادثة");
      setNewOpen(false);
      setNewForm({ name: "", participant_ids: [] });
      await loadThreads();
      setActiveThread(data);
    } catch (e) { toast.error(apiError(e)); }
  };

  const send = async () => {
    if (!text.trim() || !activeThread) return;
    try {
      await api.post("/chat/messages", { text, thread_id: activeThread.id });
      setText("");
      const { data } = await api.get(`/chat/threads/${activeThread.id}/messages`);
      setMessages(data);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) { toast.error(apiError(e)); }
  };

  const sendFile = async () => {
    const f = fileRef.current?.files?.[0];
    if (!f || !activeThread) return;
    const fd = new FormData();
    fd.append("file", f);
    fd.append("thread_id", activeThread.id);
    fd.append("text", text || "");
    try {
      await api.post("/chat/attachments", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("تم إرسال الملف");
      fileRef.current.value = "";
      setText("");
      const { data } = await api.get(`/chat/threads/${activeThread.id}/messages`);
      setMessages(data);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) { toast.error(apiError(e)); }
  };

  const downloadAttachment = async (m) => {
    try {
      const res = await api.get(`/chat/messages/${m.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url; a.download = m.filename; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(apiError(e)); }
  };

  const toggleParticipant = (id) => setNewForm((f) => ({
    ...f,
    participant_ids: f.participant_ids.includes(id) ? f.participant_ids.filter((x) => x !== id) : [...f.participant_ids, id],
  }));

  return (
    <div data-testid="chat-page">
      <PageHeader
        title="محادثات المدرسين"
        description="محادثات داخلية خاصة بمشاركيها فقط، مع إمكانية تبادل الوثائق"
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const p = await requestPermission();
                if (p === "granted") toast.success("تم تفعيل الإشعارات");
                else if (p === "denied") toast.error("تم رفض الإشعارات — يمكنك تفعيلها من إعدادات المتصفح");
              }}
              data-testid="chat-notif-permission-btn"
              title="الإشعارات"
            >
              {permission === "granted" ? <Bell className="h-4 w-4 text-emerald-600" /> : <BellOff className="h-4 w-4" />}
              <span className="hidden sm:inline ms-2">{permission === "granted" ? "الإشعارات مفعلة" : "تفعيل الإشعارات"}</span>
            </Button>
            <Dialog open={newOpen} onOpenChange={setNewOpen}>
              <DialogTrigger asChild>
                <Button data-testid="new-thread-button"><Plus className="h-4 w-4 me-2" />محادثة جديدة</Button>
              </DialogTrigger>
              <DialogContent data-testid="new-thread-dialog">
                <DialogHeader><DialogTitle>محادثة جديدة</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>عنوان المحادثة</Label><Input data-testid="thread-name-input" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} /></div>
                  <div>
                    <Label className="mb-2 block">المشاركون</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-auto p-3 rounded-md border border-border">
                      {teachers.length === 0 && <div className="text-sm text-muted-foreground col-span-2">لا يوجد مدرسون آخرون</div>}
                      {teachers.map((t) => (
                        <label key={t.id} className="flex items-center gap-2 cursor-pointer text-sm" data-testid={`participant-${t.id}`}>
                          <Checkbox checked={newForm.participant_ids.includes(t.id)} onCheckedChange={() => toggleParticipant(t.id)} />
                          {t.full_name}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setNewOpen(false)}>إلغاء</Button>
                  <Button onClick={createThread} data-testid="create-thread-submit">إنشاء</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 h-[70vh]">
        {/* Threads list */}
        <Card className={`${activeThread ? "hidden lg:block" : ""} overflow-hidden`}>
          <CardContent className="p-0 h-full overflow-y-auto">
            {threads.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm"><MessageCircle className="mx-auto h-8 w-8 mb-2 opacity-40" />لا توجد محادثات</div>
            ) : (
              threads.map((t) => {
                const cnt = unread.threads?.[t.id] || 0;
                return (
                <button
                  key={t.id}
                  onClick={() => setActiveThread(t)}
                  data-testid={`thread-${t.id}`}
                  className={`w-full text-start p-3 border-b border-border hover:bg-muted transition-colors ${activeThread?.id === t.id ? "bg-primary/5" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <div className="font-display font-semibold truncate flex-1">{t.name}</div>
                    {cnt > 0 && (
                      <span data-testid={`thread-badge-${t.id}`} className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-content-center">
                        {cnt > 9 ? "9+" : cnt}
                      </span>
                    )}
                  </div>
                  <div className={`text-xs truncate ${cnt > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{t.last_message || "لا رسائل بعد"}</div>
                  <div className="text-[10px] text-muted-foreground mt-1">{t.updated_at?.slice(0, 10)}</div>
                </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Messages */}
        <Card className={`${!activeThread ? "hidden lg:flex" : "flex"} flex-col`}>
          {activeThread ? (
            <>
              <div className="p-3 border-b border-border flex items-center justify-between">
                <div>
                  <div className="font-display font-semibold">{activeThread.name}</div>
                  <div className="text-xs text-muted-foreground">{activeThread.participant_ids?.length} مشاركين</div>
                </div>
                <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setActiveThread(null)}>رجوع</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {messages.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-start" : "justify-end"}`}>
                      <div className={`max-w-[75%] rounded-lg p-3 ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        {!mine && <div className="text-[11px] font-semibold mb-1 opacity-80">{m.sender_name}</div>}
                        {m.text && <div className="text-sm whitespace-pre-wrap break-words">{m.text}</div>}
                        {m.filename && (
                          <button onClick={() => downloadAttachment(m)} className={`mt-2 flex items-center gap-2 text-xs underline ${mine ? "text-primary-foreground" : "text-primary"}`} data-testid={`download-attachment-${m.id}`}>
                            <Download className="h-3 w-3" />{m.filename} ({(m.size / 1024).toFixed(1)} KB)
                          </button>
                        )}
                        <div className="text-[10px] opacity-70 mt-1 tabular-nums">{m.created_at?.slice(11, 16)}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              <div className="border-t border-border p-3 space-y-2">
                <div className="flex gap-2">
                  <Input
                    data-testid="message-input"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())}
                    placeholder="اكتب رسالتك…"
                  />
                  <Button onClick={send} disabled={!text.trim()} data-testid="send-message-button"><Send className="h-4 w-4" /></Button>
                </div>
                <div className="flex items-center gap-2">
                  <Input ref={fileRef} type="file" className="flex-1 text-xs" data-testid="attachment-file-input" />
                  <Button variant="outline" size="sm" onClick={sendFile} data-testid="send-attachment-button"><Paperclip className="h-4 w-4 me-1" />إرفاق</Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 grid place-content-center text-muted-foreground p-8">
              <div className="text-center">
                <MessageCircle className="mx-auto h-10 w-10 mb-3 opacity-40" />
                اختر محادثة من القائمة
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

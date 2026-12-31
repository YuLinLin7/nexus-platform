"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { useChat } from "@/components/chat/ChatProvider";

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatDay(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
}

export function ChatView() {
  const {
    conversations,
    unreadCount,
    activeThreadId,
    setActiveThreadId,
    openConversation,
    createConversation,
    sendMessage,
    markAllRead,
    toggleBlock,
    reportUser,
    resetPreview,
  } = useChat();

  const [draft, setDraft] = useState("");
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUid, setNewUid] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
    [conversations],
  );

  const activeThread = useMemo(
    () => conversations.find((c) => c.id === activeThreadId) ?? null,
    [conversations, activeThreadId],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length, activeThreadId]);

  function selectThread(id: string) {
    openConversation(id);
    setMobileShowThread(true);
    setFeedback(null);
    setError(null);
  }

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeThread) return;
    if (!sendMessage(activeThread.id, draft)) {
      setError("消息不能为空或超过 2000 字，且被屏蔽时无法发送。");
      return;
    }
    setDraft("");
    setError(null);
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const created = createConversation(newName, newUid);
    if (!created) {
      setError("用户名需 3~20 位，ID 必须为 11 位纯数字。");
      return;
    }
    setCreateOpen(false);
    setNewName("");
    setNewUid("");
    setError(null);
    setMobileShowThread(true);
    setFeedback("已创建本地预览会话（仅保存在本机浏览器，不会向真实用户发送消息）。");
  }

  function handleReport(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread) return;
    if (reportReason.trim().length < 4) {
      setError("举报理由至少需要 4 个字。");
      return;
    }
    reportUser(activeThread.id, reportReason);
    setReportOpen(false);
    setReportReason("");
    setError(null);
    setFeedback("举报已记录到本地预览；接入 Supabase 后将提交至 chat_reports 供管理员处置。");
  }

  return (
    <div className="mx-auto max-w-6xl">
      {/* 明确标识当前模式，不伪造真实消息收发 */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">本地预览模式 · 尚未接入 Supabase Realtime</p>
            <p className="mt-0.5 leading-relaxed text-amber-800/90">
              会话与消息仅保存在当前浏览器，用于展示入口位置、未读红点与聊天界面，不会发送给任何真实用户。
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={resetPreview}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 重置预览数据
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">私信对话</h1>
          <p className="mt-1 text-sm text-slate-500">
            一对一私密会话 · 未读消息会在右上角头像与侧边栏显示提示
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => {
                markAllRead();
                setFeedback("已全部标记为已读。");
              }}
              className="nexus-btn-secondary px-3 py-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" /> 全部标为已读（{unreadCount}）
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
            className="nexus-btn-primary px-3 py-1.5 text-xs"
          >
            <UserPlus className="h-3.5 w-3.5" /> 新建本地会话
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="关闭提示">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="nexus-card grid min-h-[540px] grid-cols-1 overflow-hidden md:grid-cols-12 md:h-[calc(100vh-17rem)]">
        {/* 会话列表 */}
        <aside
          className={`min-w-0 border-b border-surface-border bg-surface-page md:col-span-4 md:border-b-0 md:border-r ${
            mobileShowThread ? "hidden md:block" : "block"
          }`}
        >
          <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
            <span className="text-xs font-semibold text-slate-600">
              会话列表（{sortedConversations.length}）
            </span>
            <MessageSquare className="h-4 w-4 text-slate-400" />
          </div>

          <div className="max-h-[420px] overflow-y-auto md:max-h-none">
            {sortedConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                暂无会话，点击上方「新建本地会话」创建。
              </div>
            ) : (
              sortedConversations.map((thread) => {
                const last = thread.messages[thread.messages.length - 1];
                const threadUnread = thread.messages.filter(
                  (m) => m.senderId !== "me" && !m.readAt,
                ).length;
                const selected = thread.id === activeThreadId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => selectThread(thread.id)}
                    className={`flex w-full min-w-0 items-center gap-3 overflow-hidden border-b border-slate-100 px-4 py-3 text-left transition-colors ${
                      selected ? "bg-white" : "hover:bg-white/70"
                    }`}
                  >
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">
                      {thread.participant.nickname.slice(0, 1)}
                      {threadUnread > 0 && (
                        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-surface-page" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold text-navy-900">
                          {thread.participant.nickname}
                        </span>
                        {last && (
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {formatDay(last.createdAt)}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-xs text-slate-500">
                          {thread.blockedByMe
                            ? "已屏蔽该用户"
                            : last
                              ? `${last.senderId === "me" ? "我：" : ""}${last.body}`
                              : "暂无消息"}
                        </span>
                        {threadUnread > 0 && (
                          <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                            {threadUnread > 99 ? "99+" : threadUnread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* 会话正文 */}
        <section
          className={`flex min-w-0 flex-col bg-white md:col-span-8 ${
            mobileShowThread ? "flex" : "hidden md:flex"
          }`}
        >
          {activeThread ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-surface-border px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="返回会话列表"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">
                    {activeThread.participant.nickname.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-navy-900">
                        {activeThread.participant.nickname}
                      </h2>
                      {activeThread.participant.isPreview && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          本地演示
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      ID：{activeThread.participant.id}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setBlockConfirmOpen(true);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      activeThread.blockedByMe
                        ? "bg-navy-900 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <UserX className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {activeThread.blockedByMe ? "已屏蔽" : "屏蔽"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setReportOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">举报</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto bg-surface-page/40 px-4 py-5">
                {activeThread.messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
                    <MessageSquare className="h-8 w-8 text-slate-300" />
                    <p className="mt-2">暂无消息，发送第一条本地预览消息吧</p>
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const mine = msg.senderId === "me";
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${mine ? "justify-end" : "justify-start"}`}
                      >
                        <div className={`max-w-[82%] ${mine ? "text-right" : "text-left"}`}>
                          <div
                            className={`inline-block rounded-2xl px-3.5 py-2.5 text-left text-sm leading-relaxed ${
                              mine
                                ? "rounded-br-sm bg-navy-900 text-white"
                                : "rounded-bl-sm border border-surface-border bg-white text-slate-800"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
                            <span>{formatTime(msg.createdAt)}</span>
                            {mine &&
                              (msg.readAt ? (
                                <span className="inline-flex items-center gap-0.5 text-brand-600">
                                  <CheckCheck className="h-3 w-3" /> 已读
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5">
                                  <Check className="h-3 w-3" /> 未读
                                </span>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="border-t border-surface-border p-3 sm:p-4">
                {activeThread.blockedByMe ? (
                  <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-xs text-slate-600">
                    <Lock className="h-3.5 w-3.5" /> 你已屏蔽该用户，解除屏蔽后可发送消息。
                  </div>
                ) : activeThread.blockedMe ? (
                  <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-xs text-slate-600">
                    <Lock className="h-3.5 w-3.5" /> 对方已屏蔽你，当前无法发送消息。
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="输入消息（Enter 发送，Shift + Enter 换行）..."
                      className="min-w-0 flex-1 resize-none rounded-lg border border-surface-border px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim()}
                      className="nexus-btn-primary h-10 shrink-0 px-3.5 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="发送消息"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">发送</span>
                    </button>
                  </div>
                )}
                {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <MessageSquare className="h-6 w-6" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-navy-900">选择左侧会话开始查看</h2>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                接入 Supabase Realtime 后，仅聊天双方可访问会话内容（PostgreSQL RLS 强制隔离），并支持实时收发、未读数、已读状态、屏蔽与举报。
              </p>
            </div>
          )}
        </section>
      </div>

      {/* 新建本地会话弹窗 */}
      {createOpen && (
        <ModalShell title="新建本地预览会话" onClose={() => setCreateOpen(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-500">
              仅在当前浏览器建立本地会话用于界面演示，不会向该 ID 发送任何真实消息。
            </p>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">对方用户名 *</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="3~20 位"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">对方 11 位数字 ID *</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={11}
                value={newUid}
                onChange={(e) => setNewUid(e.target.value.replace(/\D/g, "").slice(0, 11))}
                placeholder="例如 10020260001"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 font-mono text-sm tracking-wider focus:border-brand-600 focus:outline-none"
              />
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="nexus-btn-secondary text-xs"
              >
                取消
              </button>
              <button type="submit" className="nexus-btn-primary text-xs">
                创建会话
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* 举报弹窗 */}
      {reportOpen && activeThread && (
        <ModalShell title={`举报 ${activeThread.participant.nickname}`} onClose={() => setReportOpen(false)}>
          <form onSubmit={handleReport} className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-500">
              举报理由仅记录在本地预览；接入 Supabase 后将写入 chat_reports 并由管理员处置。
            </p>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">举报理由 *</span>
              <textarea
                rows={4}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="请描述具体问题（4~1000 字）"
                className="mt-1 w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="nexus-btn-secondary text-xs"
              >
                取消
              </button>
              <button type="submit" className="nexus-btn-primary text-xs">
                提交举报（本地预览）
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* 屏蔽二次确认 */}
      {blockConfirmOpen && activeThread && (
        <ModalShell title="确认屏蔽用户" onClose={() => setBlockConfirmOpen(false)}>
          <p className="text-xs leading-relaxed text-slate-600">
            {activeThread.blockedByMe
              ? `解除对「${activeThread.participant.nickname}」的屏蔽后，双方可恢复发送本地预览消息。`
              : `屏蔽「${activeThread.participant.nickname}」后，本地预览中将无法互相发送消息。接入 Supabase 后由 RLS 策略强制执行。`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBlockConfirmOpen(false)}
              className="nexus-btn-secondary text-xs"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                toggleBlock(activeThread.id);
                setBlockConfirmOpen(false);
                setFeedback(
                  activeThread.blockedByMe ? "已解除屏蔽。" : "已屏蔽该用户（本地预览）。",
                );
              }}
              className="nexus-btn-primary text-xs"
            >
              {activeThread.blockedByMe ? "确认解除屏蔽" : "确认屏蔽"}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="nexus-card w-full max-w-md p-6 shadow-elevated"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-navy-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="关闭弹窗" className="text-slate-400 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

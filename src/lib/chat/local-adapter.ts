import type { ChatAdapter, ChatConversation } from "./types";

const STORAGE_KEY = "nexus_chat_preview_v1";

/** 明确标注为本地预览的演示会话，用于展示未读红点与会话排版，不代表真实用户消息 */
export function createPreviewConversations(): ChatConversation[] {
  const now = new Date();
  const earlier = new Date(now.getTime() - 12 * 60 * 1000).toISOString();
  const latest = new Date(now.getTime() - 2 * 60 * 1000).toISOString();
  const threadId = "thread-preview-local";

  return [
    {
      id: threadId,
      participant: {
        id: "preview-local",
        username: "本地演示会话",
        nickname: "预览用户（本地演示）",
        isPreview: true,
      },
      blockedByMe: false,
      blockedMe: false,
      reports: [],
      lastMessageAt: latest,
      messages: [
        {
          id: "msg-preview-1",
          threadId,
          senderId: "me",
          body: "这是一条本地预览消息，用于展示一对一会话界面。",
          createdAt: earlier,
          readAt: latest,
        },
        {
          id: "msg-preview-2",
          threadId,
          senderId: "preview-local",
          body: "收到。当前尚未接入 Supabase Realtime，本条未读演示消息仅保存在你的浏览器里，用于展示右上角头像红点与未读计数。",
          createdAt: latest,
          readAt: null,
        },
      ],
    },
  ];
}

export const localChatAdapter: ChatAdapter = {
  load() {
    if (typeof window === "undefined") return createPreviewConversations();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createPreviewConversations();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return createPreviewConversations();
      return parsed as ChatConversation[];
    } catch {
      return createPreviewConversations();
    }
  },
  save(conversations) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {
      // 忽略无痕模式下的存储限制
    }
  },
  clear() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 忽略
    }
  },
};

export const CHAT_STORAGE_KEY = STORAGE_KEY;

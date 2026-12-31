"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  CHAT_STORAGE_KEY,
  createPreviewConversations,
  localChatAdapter,
} from "@/lib/chat/local-adapter";
import type { ChatConversation, ChatMessage } from "@/lib/chat/types";

interface ChatContextValue {
  conversations: ChatConversation[];
  unreadCount: number;
  activeThreadId: string | null;
  hydrated: boolean;
  setActiveThreadId: (id: string | null) => void;
  openConversation: (id: string) => void;
  createConversation: (username: string, numericId: string) => ChatConversation | null;
  sendMessage: (threadId: string, body: string) => boolean;
  markRead: (threadId: string) => void;
  markAllRead: () => void;
  toggleBlock: (threadId: string) => void;
  reportUser: (threadId: string, reason: string) => void;
  resetPreview: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setConversations(localChatAdapter.load());
    setHydrated(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key === CHAT_STORAGE_KEY) {
        setConversations(localChatAdapter.load());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (hydrated) {
      localChatAdapter.save(conversations);
    }
  }, [conversations, hydrated]);

  const markRead = useCallback((threadId: string) => {
    setConversations((prev) =>
      prev.map((thread) => {
        if (thread.id !== threadId) return thread;
        const now = new Date().toISOString();
        const messages = thread.messages.map((msg) =>
          msg.senderId !== "me" && !msg.readAt ? { ...msg, readAt: now } : msg,
        );
        return { ...thread, messages };
      }),
    );
  }, []);

  const openConversation = useCallback(
    (threadId: string) => {
      setActiveThreadId(threadId);
      markRead(threadId);
    },
    [markRead],
  );

  const createConversation = useCallback(
    (username: string, numericId: string): ChatConversation | null => {
      const cleanName = username.trim();
      const cleanId = numericId.trim();
      if (cleanName.length < 3 || cleanName.length > 20 || !/^\d{11}$/.test(cleanId)) {
        return null;
      }
      const existing = conversations.find((c) => c.participant.id === cleanId);
      if (existing) {
        openConversation(existing.id);
        return existing;
      }
      const now = new Date().toISOString();
      const thread: ChatConversation = {
        id: uid(),
        participant: {
          id: cleanId,
          username: cleanName,
          nickname: cleanName,
        },
        messages: [],
        blockedByMe: false,
        blockedMe: false,
        reports: [],
        lastMessageAt: now,
      };
      setConversations((prev) => [thread, ...prev]);
      setActiveThreadId(thread.id);
      return thread;
    },
    [conversations, openConversation],
  );

  const sendMessage = useCallback((threadId: string, body: string): boolean => {
    const text = body.trim();
    if (!text || text.length > 2000) return false;
    let accepted = false;
    setConversations((prev) =>
      prev.map((thread) => {
        if (thread.id !== threadId || thread.blockedByMe || thread.blockedMe) return thread;
        accepted = true;
        const now = new Date().toISOString();
        const message: ChatMessage = {
          id: uid(),
          threadId,
          senderId: "me",
          body: text,
          createdAt: now,
          readAt: null,
        };
        return {
          ...thread,
          messages: [...thread.messages, message],
          lastMessageAt: now,
        };
      }),
    );
    return accepted;
  }, []);

  const markAllRead = useCallback(() => {
    setConversations((prev) =>
      prev.map((thread) => {
        const now = new Date().toISOString();
        return {
          ...thread,
          messages: thread.messages.map((msg) =>
            msg.senderId !== "me" && !msg.readAt ? { ...msg, readAt: now } : msg,
          ),
        };
      }),
    );
  }, []);

  const toggleBlock = useCallback((threadId: string) => {
    setConversations((prev) =>
      prev.map((thread) =>
        thread.id === threadId
          ? { ...thread, blockedByMe: !thread.blockedByMe }
          : thread,
      ),
    );
  }, []);

  const reportUser = useCallback((threadId: string, reason: string) => {
    const text = reason.trim();
    if (text.length < 4 || text.length > 1000) return;
    setConversations((prev) =>
      prev.map((thread) =>
        thread.id === threadId
          ? {
              ...thread,
              reports: [
                ...thread.reports,
                {
                  id: uid(),
                  reason: text,
                  createdAt: new Date().toISOString(),
                  status: "local_only" as const,
                },
              ],
            }
          : thread,
      ),
    );
  }, []);

  const resetPreview = useCallback(() => {
    localChatAdapter.clear();
    setConversations(createPreviewConversations());
    setActiveThreadId("thread-preview-local");
  }, []);

  const unreadCount = useMemo(
    () =>
      conversations.reduce(
        (total, thread) =>
          total +
          thread.messages.filter((msg) => msg.senderId !== "me" && !msg.readAt).length,
        0,
      ),
    [conversations],
  );

  const value: ChatContextValue = {
    conversations,
    unreadCount,
    activeThreadId,
    hydrated,
    setActiveThreadId,
    openConversation,
    createConversation,
    sendMessage,
    markRead,
    markAllRead,
    toggleBlock,
    reportUser,
    resetPreview,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat 必须在 ChatProvider 内使用");
  }
  return ctx;
}

/** 聊天领域模型：与 supabase/migrations/20261231222500_initial_schema.sql 中 chat_* 表保持字段语义一致 */

export interface ChatParticipant {
  /** 用户 11 位数字 ID；本地预览会话使用 preview-* 前缀 */
  id: string;
  username: string;
  nickname: string;
  isPreview?: boolean;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  /** "me" 表示当前浏览者，其余为对方用户 ID */
  senderId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface ChatReportRecord {
  id: string;
  reason: string;
  createdAt: string;
  /** 本地预览模式仅记录在本机，未提交服务端 */
  status: "local_only";
}

export interface ChatConversation {
  id: string;
  participant: ChatParticipant;
  messages: ChatMessage[];
  blockedByMe: boolean;
  blockedMe: boolean;
  reports: ChatReportRecord[];
  lastMessageAt: string;
}

/**
 * 可扩展聊天存储适配器接口。
 * 当前实现为 LocalChatAdapter（本地预览）；阶段 6 接入 Supabase Realtime 时
 * 只需提供 SupabaseChatAdapter 实现相同接口，页面与侧边栏无需改动。
 */
export interface ChatAdapter {
  load(): ChatConversation[];
  save(conversations: ChatConversation[]): void;
  clear(): void;
}

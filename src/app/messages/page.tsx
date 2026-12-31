import { ChatView } from "@/components/chat/ChatView";
import { NewsShell } from "@/components/layout/NewsShell";

export default function MessagesPage() {
  return (
    <NewsShell>
      <ChatView />
    </NewsShell>
  );
}

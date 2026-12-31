import type { Metadata } from "next";
import { ChatProvider } from "@/components/chat/ChatProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEXUS — 个人新闻资讯与数字资源共享平台",
  description: "集结构化新闻资讯、合规自动采集、安全数字资源共享与高效站长管理于一体的现代化平台。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-surface-page font-sans text-slate-900 antialiased">
        <ChatProvider>{children}</ChatProvider>
      </body>
    </html>
  );
}

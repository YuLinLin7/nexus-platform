import type { NewsCategory, SupportedFileExt, UploadPolicyConfig } from "@/types/nexus";

export const SITE_META = {
  name: "NEXUS",
  tagline: "新闻资讯与数字资源共享平台",
  description: "以新闻阅读为核心、其他功能收拢于左侧可收起边栏的现代媒体与 SaaS 平台。",
} as const;

export const UPLOAD_POLICY: UploadPolicyConfig = {
  adminOnlyUpload: true,
  userMaxSizeBytes: 100 * 1024 * 1024, // 100 MB
  adminMaxSizeBytes: 500 * 1024 * 1024, // 500 MB
  allowedExtensions: ["apk", "ipa", "exe", "zip", "rar", "pdf"],
};

export const NEWS_CATEGORIES: NewsCategory[] = [
  { id: "cat-world", slug: "world", name: "国际政治", description: "全球外交与国际局势", weight: 1.2, sortOrder: 10, isEnabled: true },
  { id: "cat-tech", slug: "tech", name: "科技", description: "AI、软件工程与消费电子", weight: 1.4, sortOrder: 20, isEnabled: true },
  { id: "cat-finance", slug: "finance", name: "财经", description: "宏观经济与产业趋势", weight: 1.15, sortOrder: 30, isEnabled: true },
  { id: "cat-ent", slug: "entertainment", name: "影视娱乐", description: "影视、音乐与文化动态", weight: 0.95, sortOrder: 40, isEnabled: true },
  { id: "cat-society", slug: "society", name: "社会", description: "公共事务与城市观察", weight: 1.0, sortOrder: 50, isEnabled: true },
  { id: "cat-science", slug: "science", name: "科学", description: "前沿研究与航天探索", weight: 1.25, sortOrder: 60, isEnabled: true },
  { id: "cat-gaming", slug: "gaming", name: "游戏", description: "主机、PC 与独立游戏", weight: 0.95, sortOrder: 70, isEnabled: true },
  { id: "cat-other", slug: "other", name: "其他", description: "综合资讯", weight: 0.8, sortOrder: 80, isEnabled: true },
];

export const SUPPORTED_FILE_FORMATS: { ext: SupportedFileExt; label: string; category: string }[] = [
  { ext: "apk", label: "APK", category: "Android" },
  { ext: "ipa", label: "IPA", category: "iOS" },
  { ext: "exe", label: "EXE", category: "Windows" },
  { ext: "zip", label: "ZIP", category: "压缩包" },
  { ext: "rar", label: "RAR", category: "压缩包" },
  { ext: "pdf", label: "PDF", category: "文档" },
];

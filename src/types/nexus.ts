export type UserRole = "user" | "moderator" | "admin" | "super_admin";
export type UserStatus = "active" | "suspended" | "banned";
export type FileReviewStatus = "pending" | "approved" | "rejected" | "archived";
export type SourceType = "rss" | "atom" | "api";
export type SupportedFileExt = "apk" | "ipa" | "exe" | "zip" | "rar" | "pdf";

export interface NewsCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  weight: number;
  sortOrder: number;
  isEnabled: boolean;
}

export interface NewsSource {
  id: string;
  name: string;
  sourceType: SourceType;
  endpointUrl: string;
  defaultCategorySlug: string;
  credibilityScore: number;
  fetchIntervalMinutes: number;
  isEnabled: boolean;
  lastFetchedAt: string | null;
  lastStatus: "idle" | "ok" | "error" | "paused";
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  bodyContent: string[];
  summaryType: "source" | "ai_verified";
  originType: "rss" | "api" | "admin_manual";
  categorySlug: string;
  categoryName: string;
  sourceName: string;
  credibilityScore: number;
  coverUrl: string;
  originalUrl: string | null;
  publishedAt: string;
  heatScore: number;
  compositeScore: number;
  isPinned: boolean;
  pinPriority: number;
  status: "draft" | "published" | "hidden";
}

export interface ResourceFile {
  id: string;
  title: string;
  fileName: string;
  fileExt: SupportedFileExt;
  category: "android" | "ios" | "windows" | "archive" | "docs" | "other";
  fileSizeBytes: number;
  version: string;
  changelog: string;
  uploaderName: string;
  reviewStatus: FileReviewStatus;
  downloadCount: number;
  sha256Prefix: string;
  uploadedAt: string;
}

export interface RankingWeightsConfig {
  categoryWeight: number;
  credibilityWeight: number;
  freshnessWeight: number;
  heatWeight: number;
  halfLifeHours: number;
}

export interface UploadPolicyConfig {
  adminOnlyUpload: boolean;
  userMaxSizeBytes: number;
  adminMaxSizeBytes: number;
  allowedExtensions: SupportedFileExt[];
}

export interface ServiceStatusItem {
  key: string;
  label: string;
  provider: string;
  configured: boolean;
  note: string;
}

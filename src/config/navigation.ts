export const SIDEBAR_MAIN_LINKS = [
  { label: "新闻首页", href: "/", icon: "newspaper" },
  { label: "资源中心", href: "/resources", icon: "folder" },
  { label: "用户中心", href: "/account", icon: "user" },
  { label: "站长后台", href: "/admin", icon: "shield" },
] as const;

export const ADMIN_NAV_GROUPS = [
  {
    group: "总览与内容",
    items: [
      { id: "overview", label: "数据统计" },
      { id: "news", label: "新闻管理" },
      { id: "sources", label: "新闻来源管理" },
      { id: "categories", label: "新闻分类管理" },
      { id: "weights", label: "新闻权重管理" },
      { id: "ingestion", label: "自动采集任务管理" },
    ],
  },
  {
    group: "社区与资源",
    items: [
      { id: "users", label: "用户管理" },
      { id: "files", label: "文件管理" },
      { id: "file-review", label: "文件审核" },
      { id: "reports", label: "私聊举报管理" },
    ],
  },
  {
    group: "系统运营",
    items: [
      { id: "announcements", label: "网站公告管理" },
      { id: "settings", label: "网站基础设置" },
      { id: "logs", label: "系统日志" },
    ],
  },
] as const;

export type AdminModuleId = (typeof ADMIN_NAV_GROUPS)[number]["items"][number]["id"];

import { FileArchive, Lock, ShieldCheck, Upload } from "lucide-react";
import { SUPPORTED_FILE_FORMATS, UPLOAD_POLICY } from "@/config/site";
import { getApprovedFiles } from "@/lib/public-data";
import { NewsShell } from "@/components/layout/NewsShell";

export const dynamic = "force-dynamic";

function formatSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function ResourcesPage() {
  const files = await getApprovedFiles();
  const adminMaxMB = Math.round(UPLOAD_POLICY.adminMaxSizeBytes / (1024 * 1024));
  const userMaxMB = Math.round(UPLOAD_POLICY.userMaxSizeBytes / (1024 * 1024));

  return (
    <NewsShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">文件资源中心</h1>
          <p className="mt-1 text-sm text-slate-500">
            支持 APK / IPA / EXE / ZIP / RAR / PDF，强制通过类型、魔数与大小校验，审核后方可公开下载
          </p>
        </div>

        <button
          type="button"
          disabled
          title="目前仅开放管理员上传权限，请前往站长后台上传"
          className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-surface-border bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-500"
        >
          <Lock className="h-3.5 w-3.5" /> 当前仅开放管理员上传
        </button>
      </div>

      {/* 上传权限与大小限制说明 */}
      <div className="mb-6 grid gap-3 rounded-xl border border-brand-100 bg-brand-50/70 p-4 text-xs text-navy-900 sm:grid-cols-3">
        <div>
          <span className="text-slate-500">当前上传权限</span>
          <p className="mt-0.5 font-semibold">仅限管理员（普通用户暂关闭）</p>
        </div>
        <div>
          <span className="text-slate-500">管理员单文件上限</span>
          <p className="mt-0.5 font-semibold">{adminMaxMB} MB</p>
        </div>
        <div>
          <span className="text-slate-500">默认/普通用户单文件上限</span>
          <p className="mt-0.5 font-semibold">{userMaxMB} MB（待后续按需开放）</p>
        </div>
      </div>

      {/* 支持格式标签 */}
      <div className="mb-5 flex flex-wrap gap-2">
        {SUPPORTED_FILE_FORMATS.map((fmt) => (
          <span
            key={fmt.ext}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <Upload className="h-3 w-3 text-brand-600" />
            <strong className="text-navy-900">{fmt.label}</strong>
            <span className="text-slate-400">{fmt.category}</span>
          </span>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {files.map((file) => {
          const approved = file.reviewStatus === "approved";
          return (
            <div key={file.id} className="nexus-card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-subtle text-navy-900">
                  <FileArchive className="h-5 w-5" />
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    approved ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {approved ? (
                    <>
                      <ShieldCheck className="h-3 w-3" /> 已审核
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" /> 待审核 · 禁止下载
                    </>
                  )}
                </span>
              </div>

              <h2 className="mt-4 text-sm font-semibold leading-snug text-navy-900">
                {file.title}
              </h2>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-500">
                {file.changelog}
              </p>
              <div className="mt-3 text-[11px] text-slate-400">
                上传者：{file.uploaderName} · SHA-256：{file.sha256Prefix}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  {file.fileExt.toUpperCase()} · {formatSize(file.fileSizeBytes)} · {file.version}
                </span>
                <button
                  type="button"
                  disabled={!approved}
                  className={`font-medium ${
                    approved ? "text-brand-600" : "cursor-not-allowed text-slate-400"
                  }`}
                >
                  {approved ? "安全下载（待接入 R2）" : "审核中"}
                </button>
              </div>
            </div>
          );
        })}
        {files.length === 0 && (
          <p className="nexus-card col-span-full p-10 text-center text-sm text-slate-500">
            当前暂无已审核通过的资源文件。
          </p>
        )}
      </div>
    </NewsShell>
  );
}

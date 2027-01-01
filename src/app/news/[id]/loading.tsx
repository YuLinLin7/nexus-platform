import { NewsShell } from "@/components/layout/NewsShell";

export default function NewsDetailLoading() {
  return (
    <NewsShell>
      <div className="animate-pulse" aria-busy="true" aria-label="正在加载新闻内容">
        <div className="mb-5 flex items-center justify-between">
          <div className="h-5 w-28 rounded bg-slate-200" />
          <div className="h-8 w-24 rounded-lg bg-slate-200" />
        </div>
        <div className="nexus-card overflow-hidden">
          <div className="aspect-[21/9] w-full bg-slate-200 sm:aspect-[16/9]" />
          <div className="space-y-4 p-6 sm:p-10">
            <div className="flex gap-2">
              <div className="h-5 w-16 rounded bg-slate-200" />
              <div className="h-5 w-24 rounded bg-slate-200" />
            </div>
            <div className="h-8 w-4/5 rounded bg-slate-200" />
            <div className="h-4 w-1/2 rounded bg-slate-200" />
            <div className="space-y-3 pt-4">
              <div className="h-4 w-full rounded bg-slate-200" />
              <div className="h-4 w-11/12 rounded bg-slate-200" />
              <div className="h-4 w-5/6 rounded bg-slate-200" />
              <div className="h-4 w-full rounded bg-slate-200" />
            </div>
          </div>
        </div>
      </div>
    </NewsShell>
  );
}

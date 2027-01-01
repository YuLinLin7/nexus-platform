import { HomeView } from "@/components/home/HomeView";
import { getPublishedArticles } from "@/lib/public-data";

// 公开首页不依赖登录态，60 秒重新生成一次，让 Netlify CDN 直接命中缓存
export const revalidate = 60;

export default async function HomePage() {
  const articles = await getPublishedArticles();
  return <HomeView articles={articles} />;
}

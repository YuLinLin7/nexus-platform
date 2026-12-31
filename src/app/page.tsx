import { HomeView } from "@/components/home/HomeView";
import { getPublishedArticles } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const articles = await getPublishedArticles();
  return <HomeView articles={articles} />;
}

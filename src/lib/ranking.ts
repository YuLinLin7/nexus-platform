import type { RankingWeightsConfig } from "@/types/nexus";

export const DEFAULT_RANKING_WEIGHTS: RankingWeightsConfig = {
  categoryWeight: 0.25,
  credibilityWeight: 0.25,
  freshnessWeight: 0.3,
  heatWeight: 0.2,
  halfLifeHours: 24,
};

export interface RankingInput {
  categoryWeight: number;
  credibilityScore: number; // 0 ~ 100
  ageHours: number;
  heatScore: number; // 0 ~ 100
  isPinned: boolean;
  pinPriority: number;
}

/**
 * 综合新闻排序打分公式（纯函数，前后端通用）。
 * 正式上线后所有权重参数从 site_settings.ranking_weights 读取，无需改代码。
 */
export function computeCompositeScore(
  input: RankingInput,
  weights: RankingWeightsConfig = DEFAULT_RANKING_WEIGHTS,
): number {
  const normalizedCategory = Math.min(100, Math.max(0, input.categoryWeight * 50));
  const lambda = Math.LN2 / Math.max(1, weights.halfLifeHours);
  const freshness = Math.exp(-lambda * Math.max(0, input.ageHours)) * 100;
  const credibility = Math.min(100, Math.max(0, input.credibilityScore));
  const heat = Math.min(100, Math.max(0, input.heatScore));

  const base =
    normalizedCategory * weights.categoryWeight +
    credibility * weights.credibilityWeight +
    freshness * weights.freshnessWeight +
    heat * weights.heatWeight;

  const pinBoost = input.isPinned ? 1000 + input.pinPriority * 10 : 0;
  return Number((base + pinBoost).toFixed(2));
}

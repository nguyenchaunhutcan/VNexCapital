import type { RebalancePlan } from '../types';

/** Use the executable plan's active target, rather than the saved long-term baseline. */
export function activeAllocationTarget(plan: RebalancePlan | null, assetClass: string): number | null {
  const weight = plan?.targetAllocations?.[assetClass]
    ?? (plan?.taaEnabled === true ? plan?.taaTargets?.[assetClass] : plan?.saaTargets?.[assetClass]);
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 1) return null;
  return Number((weight * 100).toFixed(1));
}

/** Something in the family's rewards shop, priced in chore points. */
export interface Reward {
  id: string;
  title: string;
  description: string | null;
  points: number;
  /** One emoji, or null; absent from servers before icons. */
  icon?: string | null;
  /** Who may ask for it; empty or absent means everyone. */
  memberIds?: string[];
}

/** True when the member may ask for the reward: it is for everyone, or for them. */
export function isRewardOfferedTo(reward: Reward, memberId: string): boolean {
  return !reward.memberIds?.length || reward.memberIds.includes(memberId);
}

export type RedemptionStatus =
  | "PENDING"
  | "APPROVED"
  | "DECLINED"
  | "CANCELLED";

/** A member's ask for a reward; its points are held while it waits. */
export interface Redemption {
  id: string;
  rewardId: string | null;
  rewardTitle: string;
  memberId: string;
  memberName: string;
  points: number;
  status: RedemptionStatus;
  requestedAt: string;
}

/** The shop as anyone sees it: what is on offer and which asks are waiting. */
export interface RewardShop {
  rewards: Reward[];
  waiting: Redemption[];
}

/** Adding or changing a reward, with a parent's own PIN. */
export interface RewardWriteRequest {
  approverMemberId: string;
  pin: string;
  title: string;
  description?: string | null;
  points: number;
  /** One emoji; null or omitted for none. */
  icon?: string | null;
  /** Who it is for; omitted or empty means everyone. */
  memberIds?: string[];
}

/** A parent's decision on waiting asks, with their own PIN. */
export interface RedemptionDecisionRequest {
  approverMemberId: string;
  pin: string;
  approve?: string[];
  decline?: string[];
  reason?: string;
}

export interface RedemptionDecisionResult {
  approved: number;
  declined: number;
}

import {
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useContext } from "react";
import { httpClient } from "@/api/client";
import type { ApiResponse, FamilyMember } from "@/lib/types";

const FALLBACK_QUERY_CLIENT = new QueryClient();

export interface AlertItem {
  id: string;
  kind:
    | "PENDING_APPROVALS"
    | "PENDING_INBOX"
    | "ACTIVE_GAME"
    | "INTEGRATION_HEALTH"
    | "REMAINING_CHORES"
    | "REWARD_GOAL_REACHED"
    | "GAMES_UNLOCKED"
    | "LEAVING_SOON"
    | "TOMORROW_HEADS_UP"
    | "WALL_MESSAGES"
    | string;
  severity: "action" | "warning" | "positive" | "info" | string;
  audience: "PARENT" | "KID" | "MEMBER" | "EVERYONE" | string;
  title: string;
  detail: string;
  count: number;
  action:
    | "OPEN_APPROVALS"
    | "OPEN_INBOX"
    | "OPEN_SETTINGS"
    | "NAVIGATE_CHORES"
    | "NAVIGATE_REWARDS"
    | "NAVIGATE_CALENDAR"
    | "NAVIGATE_GAMES"
    | "NAVIGATE_HOME"
    | string;
  memberId: string | null;
}

export interface MemberProgress {
  memberId: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  hat: string | null;
  role: "PARENT" | "KID";
  choresDone: number;
  choresTotal: number;
  choresRemaining: number;
  stars: number;
  rewardGoalReached: boolean;
  gamesUnlocked: boolean;
}

export interface AlertsSummary {
  alerts: AlertItem[];
  memberProgress: MemberProgress[];
  totalCount: number;
  parentAttentionCount: number;
  overflowAttentionCount: number;
}

export interface PushConfig {
  pushEnabled: boolean;
  emailEnabled: boolean;
  ntfyDefaultConfigured: boolean;
  vapidPublicKey: string;
  subscriptionCount: number;
}

export interface DispatchResult {
  pushSent: number;
  emailSent: number;
  ntfySent: number;
  pushConfigured: boolean;
  emailConfigured: boolean;
  ntfyConfigured: boolean;
}

export const alertKeys = {
  all: ["alerts"] as const,
  summary: (memberId: string | null) =>
    ["alerts", "summary", memberId ?? "everyone"] as const,
  pushConfig: ["push", "config"] as const,
};

export function useAlerts(memberId: string | null, enabled = true) {
  const client = useContext(QueryClientContext);
  return useQuery(
    {
      queryKey: alertKeys.summary(memberId),
      queryFn: () => {
        const qs = memberId ? `?memberId=${encodeURIComponent(memberId)}` : "";
        return httpClient.get<ApiResponse<AlertsSummary>>(`/alerts${qs}`);
      },
      select: (res) => res.data,
      enabled: Boolean(client) && enabled,
      staleTime: 30_000,
      refetchInterval: 60_000,
    },
    client ?? FALLBACK_QUERY_CLIENT,
  );
}

export function usePushConfig(enabled = true) {
  return useQuery({
    queryKey: alertKeys.pushConfig,
    queryFn: () => httpClient.get<ApiResponse<PushConfig>>("/push/config"),
    select: (res) => res.data,
    enabled,
    staleTime: 60_000,
  });
}

export function useSubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      endpoint: string;
      p256dh: string;
      auth: string;
      memberId: string | null;
      deviceLabel: string;
    }) => httpClient.post<ApiResponse<unknown>>("/push/subscriptions", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertKeys.pushConfig });
    },
  });
}

export function useUnsubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (endpoint: string) =>
      httpClient.delete<void>("/push/subscriptions", {
        body: JSON.stringify({ endpoint }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertKeys.pushConfig });
    },
  });
}

export function useSendTestAlert() {
  return useMutation({
    mutationFn: (memberId: string | null) =>
      httpClient.post<ApiResponse<DispatchResult>>("/push/test", { memberId }),
  });
}

export function useUpdateMemberNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      memberId,
      email,
      emailAlertsEnabled,
      pushAlertsEnabled,
      ntfyTopicUrl,
      ntfyAlertsEnabled,
    }: {
      memberId: string;
      email?: string;
      emailAlertsEnabled?: boolean;
      pushAlertsEnabled?: boolean;
      ntfyTopicUrl?: string;
      ntfyAlertsEnabled?: boolean;
    }) =>
      httpClient.put<ApiResponse<FamilyMember>>(
        `/family/members/${memberId}/notifications`,
        {
          email,
          emailAlertsEnabled,
          pushAlertsEnabled,
          ntfyTopicUrl,
          ntfyAlertsEnabled,
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["family"] });
    },
  });
}

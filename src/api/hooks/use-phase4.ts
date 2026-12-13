import {
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useContext } from "react";
import { httpClient } from "@/api/client";
import type { ApiResponse } from "@/lib/types";

const FALLBACK_QUERY_CLIENT = new QueryClient();

export interface EventCountdown {
  id: string;
  eventKey: string;
  title: string;
  targetDate: string;
  daysRemaining: number;
}

export interface PollVote {
  memberId: string;
  memberName: string;
  color: string;
  optionIndex: number;
}

export interface FamilyPoll {
  id: string;
  question: string;
  options: string[];
  votes: PollVote[];
  createdAt: string;
}

export interface OnThisDayMemory {
  id: string;
  yearsAgo: number;
  takenDate: string;
  thumbnailUrl: string;
  contentUrl: string;
}

export const phase4Keys = {
  countdowns: ["countdowns"] as const,
  polls: ["polls"] as const,
  memories: ["photos", "on-this-day"] as const,
};

export function useCountdowns(enabled = true) {
  const client = useContext(QueryClientContext);
  return useQuery(
    {
      queryKey: phase4Keys.countdowns,
      queryFn: () =>
        httpClient.get<ApiResponse<EventCountdown[]>>("/countdowns"),
      select: (res) => res.data,
      enabled: Boolean(client) && enabled,
      staleTime: 60_000,
    },
    client ?? FALLBACK_QUERY_CLIENT,
  );
}

export function useToggleCountdown() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      eventKey: string;
      title: string;
      targetDate: string;
      enabled: boolean;
    }) =>
      httpClient.put<ApiResponse<EventCountdown | null>>("/countdowns", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: phase4Keys.countdowns });
    },
  });
}

export function usePolls(enabled = true) {
  const client = useContext(QueryClientContext);
  return useQuery(
    {
      queryKey: phase4Keys.polls,
      queryFn: () => httpClient.get<ApiResponse<FamilyPoll[]>>("/polls"),
      select: (res) => res.data,
      enabled: Boolean(client) && enabled,
      staleTime: 30_000,
    },
    client ?? FALLBACK_QUERY_CLIENT,
  );
}

export function useCreatePoll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { question: string; options: string[] }) =>
      httpClient.post<ApiResponse<FamilyPoll>>("/polls", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: phase4Keys.polls });
    },
  });
}

export function useVotePoll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      pollId,
      memberId,
      optionIndex,
    }: {
      pollId: string;
      memberId: string;
      optionIndex: number;
    }) =>
      httpClient.post<ApiResponse<FamilyPoll>>(`/polls/${pollId}/vote`, {
        memberId,
        optionIndex,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: phase4Keys.polls });
    },
  });
}

export function useClosePoll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pollId: string) =>
      httpClient.post<void>(`/polls/${pollId}/close`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: phase4Keys.polls });
    },
  });
}

export function useOnThisDayMemories(enabled = true) {
  const client = useContext(QueryClientContext);
  return useQuery(
    {
      queryKey: phase4Keys.memories,
      queryFn: () =>
        httpClient.get<ApiResponse<OnThisDayMemory[]>>("/photos/on-this-day"),
      select: (res) => res.data,
      enabled: Boolean(client) && enabled,
      staleTime: 10 * 60_000,
    },
    client ?? FALLBACK_QUERY_CLIENT,
  );
}

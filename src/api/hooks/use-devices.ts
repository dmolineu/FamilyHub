import {
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useContext } from "react";
import { httpClient } from "@/api/client";
import type { ApiResponse, FamilyData } from "@/lib/types";

const FALLBACK_QUERY_CLIENT = new QueryClient();

export interface ObservatoryConfig {
  enabled: boolean;
  webUrl: string;
}

export interface DeviceSummary {
  id: string;
  name: string;
  deviceType: "KIOSK" | "PHONE" | "AUTOMATION" | string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface IssuedDevice {
  device: DeviceSummary;
  token: string;
}

export interface PairingStartResponse {
  pairingId: string;
  code: string;
  expiresAt: string;
}

export interface PairingPollResponse {
  status: "PENDING" | "APPROVED" | "EXPIRED" | "CLAIMED";
  token: string | null;
  family: FamilyData | null;
}

export const deviceKeys = {
  observatory: ["observatory", "config"] as const,
  list: ["devices"] as const,
};

export function useObservatoryConfig(enabled = true) {
  const client = useContext(QueryClientContext);
  return useQuery(
    {
      queryKey: deviceKeys.observatory,
      queryFn: () =>
        httpClient.get<ApiResponse<ObservatoryConfig>>("/observatory/config"),
      select: (res) => res.data,
      enabled: Boolean(client) && enabled,
      staleTime: 5 * 60_000,
    },
    client ?? FALLBACK_QUERY_CLIENT,
  );
}

export function useDevices(enabled = true) {
  return useQuery({
    queryKey: deviceKeys.list,
    queryFn: () => httpClient.get<ApiResponse<DeviceSummary[]>>("/devices"),
    select: (res) => res.data,
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; deviceType: string }) =>
      httpClient.post<ApiResponse<IssuedDevice>>("/devices", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: deviceKeys.list });
    },
  });
}

export function useRevokeDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => httpClient.delete<void>(`/devices/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: deviceKeys.list });
    },
  });
}

export function useApprovePairing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; name?: string }) =>
      httpClient.post<ApiResponse<DeviceSummary>>(
        "/devices/pair/approve",
        body,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: deviceKeys.list });
    },
  });
}

export async function startWallPairing(
  deviceName = "Kitchen Wall",
): Promise<PairingStartResponse> {
  const res = await httpClient.post<ApiResponse<PairingStartResponse>>(
    "/auth/pair/start",
    { deviceName, deviceType: "KIOSK" },
  );
  return res.data;
}

export async function pollWallPairing(
  pairingId: string,
  code: string,
): Promise<PairingPollResponse> {
  const res = await httpClient.post<ApiResponse<PairingPollResponse>>(
    "/auth/pair/poll",
    { pairingId, code },
  );
  return res.data;
}

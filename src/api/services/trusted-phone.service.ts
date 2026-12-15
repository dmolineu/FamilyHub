import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  ParentPass,
  TrustedPhoneIssued,
  TrustedPhoneSummary,
} from "@/lib/types";

const BASE = "/family/trusted-phones";

/** Parents' own phones, which get their unlock without a PIN. */
export const trustedPhoneService = {
  async list(): Promise<ApiResponse<TrustedPhoneSummary[]>> {
    return httpClient.get<ApiResponse<TrustedPhoneSummary[]>>(BASE);
  },

  /** Trusts this phone; needs the pass of a PIN typed on it. */
  async trust(label: string, pass: string): Promise<TrustedPhoneIssued> {
    const response = await httpClient.post<ApiResponse<TrustedPhoneIssued>>(
      BASE,
      { label },
      { headers: { "X-Parent-Pass": pass } },
    );
    return response.data;
  },

  /** Swaps the phone's secret for a 5-minute pass. */
  async unlock(token: string): Promise<ParentPass> {
    const response = await httpClient.post<ApiResponse<ParentPass>>(
      `${BASE}/unlock`,
      { token },
    );
    return response.data;
  },

  async remove(id: string): Promise<void> {
    await httpClient.delete<void>(`${BASE}/${encodeURIComponent(id)}`);
  },
};

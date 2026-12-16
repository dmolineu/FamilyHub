import { httpClient } from "@/api/client";
import type { ApiResponse, Thermostat, ThermostatChange } from "@/lib/types";

/** Where each kind of change goes, and what is sent. */
function request(change: ThermostatChange): [path: string, body: object] {
  switch (change.kind) {
    case "target":
      return ["target", { target: change.target }];
    case "range":
      return ["target", { low: change.low, high: change.high }];
    case "mode":
      return ["mode", { mode: change.mode }];
    case "preset":
      return ["preset", { preset: change.preset }];
  }
}

/**
 * The household's thermostat, through the API (Home Assistant's token stays there). A
 * change needs a parent's unlock, which the HTTP client sends as X-Parent-Pass.
 */
export const thermostatService = {
  async get(): Promise<ApiResponse<Thermostat>> {
    return httpClient.get<ApiResponse<Thermostat>>("/thermostat");
  },

  /** Answers with the thermostat as it is after the change. */
  async change(change: ThermostatChange): Promise<ApiResponse<Thermostat>> {
    const [path, body] = request(change);
    return httpClient.post<ApiResponse<Thermostat>>(
      `/thermostat/${path}`,
      body,
    );
  },
};

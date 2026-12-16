import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { thermostatService } from "@/api/services/thermostat.service";
import type { ApiResponse, Thermostat, ThermostatChange } from "@/lib/types";

/** The live stream's "thermostat" topic refreshes this when another screen changed it. */
export const thermostatKeys = { all: ["thermostat"] as const };

const ONE_MINUTE = 60_000;
/** Home Assistant asks ecobee again just after some changes; by now it has the answer. */
const SETTLED_MS = 5_000;

/** The thermostat now, read again every minute: the wall never reloads. */
export function useThermostat() {
  return useQuery({
    queryKey: thermostatKeys.all,
    queryFn: () => thermostatService.get(),
    select: (response: ApiResponse<Thermostat>) => response.data,
    staleTime: ONE_MINUTE / 2,
    refetchInterval: ONE_MINUTE,
  });
}

/** Changes the thermostat; every screen part shows what it answered,
 * and then what the thermostat settled on. */
export function useChangeThermostat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: ThermostatChange) => thermostatService.change(change),
    onSuccess: (response) => {
      queryClient.setQueryData(thermostatKeys.all, response);
      setTimeout(
        () =>
          void queryClient.invalidateQueries({ queryKey: thermostatKeys.all }),
        SETTLED_MS,
      );
    },
  });
}

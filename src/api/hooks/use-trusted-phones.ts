import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { trustedPhoneService } from "@/api/services/trusted-phone.service";

export const trustedPhoneKeys = {
  all: ["trusted-phones"] as const,
};

/** Every parent's trusted phone in the family, for Settings. */
export function useTrustedPhones() {
  return useQuery({
    queryKey: trustedPhoneKeys.all,
    queryFn: () => trustedPhoneService.list(),
  });
}

/** Cuts a phone off: it must type a PIN again. */
export function useRemoveTrustedPhone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => trustedPhoneService.remove(id),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: trustedPhoneKeys.all }),
  });
}

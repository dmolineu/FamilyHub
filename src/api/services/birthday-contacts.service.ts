import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  BirthdayContact,
  BirthdayContactRequest,
} from "@/lib/types";

/** Relatives and friends kept for their birthdays: anyone in the family may change them, no PIN. */
export const birthdayContactsService = {
  async list(): Promise<ApiResponse<BirthdayContact[]>> {
    return httpClient.get<ApiResponse<BirthdayContact[]>>("/birthday-contacts");
  },

  async add(
    request: BirthdayContactRequest,
  ): Promise<ApiResponse<BirthdayContact>> {
    return httpClient.post<ApiResponse<BirthdayContact>>(
      "/birthday-contacts",
      request,
    );
  },

  async update(
    id: string,
    request: BirthdayContactRequest,
  ): Promise<ApiResponse<BirthdayContact>> {
    return httpClient.put<ApiResponse<BirthdayContact>>(
      `/birthday-contacts/${id}`,
      request,
    );
  },

  async remove(id: string): Promise<void> {
    await httpClient.delete<void>(`/birthday-contacts/${id}`);
  },
};

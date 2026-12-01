import { httpClient } from "@/api/client";
import type {
  AddMemberRequest,
  ApiResponse,
  AuthenticatorSetup,
  FamilyApiResponse,
  FamilyMutationResponse,
  MemberMutationResponse,
  ParentPass,
  ParentPinRequest,
  SetMemberHatRequest,
  SetMemberPinRequest,
  SetMemberRoleRequest,
  SetMemberThemeRequest,
  UpdateFamilyRequest,
  UpdateMemberRequest,
} from "@/lib/types";

export const familyService = {
  /**
   * Get the current family data.
   * Returns null in data field if no family exists (triggers onboarding).
   */
  async getFamily(): Promise<FamilyApiResponse> {
    return httpClient.get<FamilyApiResponse>("/family");
  },

  /**
   * Update family properties (e.g., name).
   */
  async updateFamily(
    request: UpdateFamilyRequest,
  ): Promise<FamilyMutationResponse> {
    return httpClient.put<FamilyMutationResponse>("/family", request);
  },

  /**
   * Add a new member to the family.
   */
  async addMember(request: AddMemberRequest): Promise<MemberMutationResponse> {
    return httpClient.post<MemberMutationResponse>("/family/members", request);
  },

  /**
   * Update an existing member.
   */
  async updateMember(
    id: string,
    request: UpdateMemberRequest,
  ): Promise<MemberMutationResponse> {
    return httpClient.put<MemberMutationResponse>(
      `/family/members/${id}`,
      request,
    );
  },

  /** Sets the look a screen switches to when this member is tapped. */
  async setMemberTheme(
    id: string,
    request: SetMemberThemeRequest,
  ): Promise<MemberMutationResponse> {
    return httpClient.put<MemberMutationResponse>(
      `/family/members/${id}/theme`,
      request,
    );
  },

  /** Sets the look this member's screen switches to after sunset; null keeps their day look. */
  async setMemberNightTheme(
    id: string,
    request: SetMemberThemeRequest,
  ): Promise<MemberMutationResponse> {
    return httpClient.put<MemberMutationResponse>(
      `/family/members/${id}/night-theme`,
      request,
    );
  },

  /** Puts a hat on a member's picture, or (null) takes it off. */
  async setMemberHat(
    id: string,
    request: SetMemberHatRequest,
  ): Promise<MemberMutationResponse> {
    return httpClient.put<MemberMutationResponse>(
      `/family/members/${id}/hat`,
      request,
    );
  },

  /** Makes a member a parent or a kid; needs the family password. */
  async setMemberRole(
    id: string,
    request: SetMemberRoleRequest,
  ): Promise<MemberMutationResponse> {
    return httpClient.put<MemberMutationResponse>(
      `/family/members/${id}/role`,
      request,
    );
  },

  /**
   * Checks a parent's face and PIN (or app code). Answers with a 5-minute pass
   * that later steps send in place of the PIN; a server from before passes
   * answers 204, which comes back as null. A wrong PIN or code is a 403 that
   * counts toward that parent's lockout.
   */
  async unlock(request: ParentPinRequest): Promise<ParentPass | null> {
    const response = await httpClient.post<ApiResponse<ParentPass> | undefined>(
      "/family/unlock",
      request,
    );
    return response?.data ?? null;
  },

  /** Starts adding a parent's authenticator app: a new secret to scan. */
  async startAuthenticator(
    id: string,
    request: ParentPinRequest,
  ): Promise<AuthenticatorSetup> {
    const response = await httpClient.post<ApiResponse<AuthenticatorSetup>>(
      `/family/members/${id}/authenticator`,
      request,
    );
    return response.data;
  },

  /** Turns the app being added on, with a code it shows. */
  async confirmAuthenticator(
    id: string,
    code: string,
  ): Promise<MemberMutationResponse> {
    return httpClient.post<MemberMutationResponse>(
      `/family/members/${id}/authenticator/confirm`,
      { code },
    );
  },

  /** Removes a parent's app (that parent or the other parent). Answers 204. */
  async removeAuthenticator(
    id: string,
    request: ParentPinRequest,
  ): Promise<void> {
    return httpClient.post<void>(
      `/family/members/${id}/authenticator/remove`,
      request,
    );
  },

  /**
   * Sets a parent's own PIN; needs the family password, or a code from that
   * parent's own app. Answers 204.
   */
  async setMemberPin(id: string, request: SetMemberPinRequest): Promise<void> {
    return httpClient.put<void>(`/family/members/${id}/pin`, request);
  },

  /**
   * Remove a member from the family.
   */
  async removeMember(id: string): Promise<void> {
    return httpClient.delete(`/family/members/${id}`);
  },

  /**
   * Delete the entire family (reset).
   */
  async deleteFamily(): Promise<void> {
    return httpClient.delete("/family");
  },
};

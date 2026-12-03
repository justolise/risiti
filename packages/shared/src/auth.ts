export const USER_ROLES = ['OWNER', 'STAFF'] as const;
export type Role = (typeof USER_ROLES)[number];

export interface OrganizationSummary {
  id: string;
  name: string;
  kraPin: string | null;
}

export interface PublicUser {
  id: string;
  orgId: string;
  role: Role;
  email: string;
  fullName: string;
  org?: OrganizationSummary;
}

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  businessName: string;
  kraPin?: string;
}

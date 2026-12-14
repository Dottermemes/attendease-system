import type { UserRole } from '@prisma/client';

export interface AuthUserProfile {
  userId: number;
  idNumber: string;
  fullName: string;
  email: string;
  role: UserRole;
  section: string | null;
  sections: string[];
  isAdviser: boolean;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUserProfile;
}

export type UserRole = 'student' | 'admin';

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileDto {
  fullName?: string;
  avatarUrl?: string | null;
}

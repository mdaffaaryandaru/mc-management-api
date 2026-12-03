export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  roleName: string;
  phone: string;
  businessName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  avatarFileId?: string | null;
  /** URL foto profil relatif (/uploads/user-profile/uuid.ext). */
  avatarUrl?: string | null;
  mustChangePassword: boolean;
  permissions: string[];
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

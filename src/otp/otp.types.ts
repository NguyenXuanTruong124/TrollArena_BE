export interface PendingUserData {
  username: string;
  email: string;
  passwordHash: string;
  displayName: string;
  createdAt: Date;
}

export interface OtpData {
  otp: string;
  expiresAt: Date;
  attempts: number;
}

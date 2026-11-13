export type EmailRecipient = {
  email: string;
  username: string;
};

export interface EmailService {
  sendEmailVerification(recipient: EmailRecipient, verificationUrl: string): Promise<void>;
  sendPasswordReset(recipient: EmailRecipient, resetUrl: string): Promise<void>;
}

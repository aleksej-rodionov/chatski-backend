import {logger} from '../logger/logger.js';
import type {EmailRecipient, EmailService} from './email.service.js';

export class LocalEmailService implements EmailService {
  async sendEmailVerification(recipient: EmailRecipient, verificationUrl: string): Promise<void> {
    logger.info(
      {email: recipient.email, verificationUrl},
      'Local email: verify your email address',
    );
  }

  async sendPasswordReset(recipient: EmailRecipient, resetUrl: string): Promise<void> {
    logger.info({email: recipient.email, resetUrl}, 'Local email: reset your password');
  }
}

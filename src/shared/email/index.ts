import {env} from '../../config/env.js';
import type {EmailService} from './email.service.js';
import {LocalEmailService} from './local-email.service.js';
import {MailgunEmailService} from './mailgun-email.service.js';

function createEmailService(): EmailService {
  if (env.EMAIL_PROVIDER === 'local') {
    return new LocalEmailService();
  }

  if (!env.MAILGUN_API_KEY || !env.MAILGUN_DOMAIN || !env.MAILGUN_BASE_URL) {
    throw new Error('Mailgun configuration is incomplete');
  }

  return new MailgunEmailService({
    apiKey: env.MAILGUN_API_KEY,
    domain: env.MAILGUN_DOMAIN,
    baseUrl: env.MAILGUN_BASE_URL,
  });
}

export const emailService = createEmailService();

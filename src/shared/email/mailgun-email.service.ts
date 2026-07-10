import type {EmailRecipient, EmailService} from './email.service.js';

type MailgunConfig = {
  apiKey: string;
  domain: string;
  baseUrl: string;
};

type Fetch = typeof globalThis.fetch;

export class MailgunEmailService implements EmailService {
  constructor(
    private readonly config: MailgunConfig,
    private readonly fetchImplementation: Fetch = globalThis.fetch,
  ) {}

  sendEmailVerification(recipient: EmailRecipient, verificationUrl: string): Promise<void> {
    return this.send({
      recipient,
      subject: 'Verify your Chatski email address',
      text: `Hi ${recipient.username},\n\nVerify your email address: ${verificationUrl}\n\nThis link expires soon.`,
      html: `<p>Hi ${recipient.username},</p><p><a href="${verificationUrl}">Verify your email address</a></p><p>This link expires soon.</p>`,
    });
  }

  sendPasswordReset(recipient: EmailRecipient, resetUrl: string): Promise<void> {
    return this.send({
      recipient,
      subject: 'Reset your Chatski password',
      text: `Hi ${recipient.username},\n\nReset your password: ${resetUrl}\n\nIgnore this email if you did not request a reset.`,
      html: `<p>Hi ${recipient.username},</p><p><a href="${resetUrl}">Reset your password</a></p><p>Ignore this email if you did not request a reset.</p>`,
    });
  }

  private async send(message: {
    recipient: EmailRecipient;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    const form = new FormData();
    form.set('from', `Chatski <postmaster@${this.config.domain}>`);
    form.set('to', message.recipient.email);
    form.set('subject', message.subject);
    form.set('text', message.text);
    form.set('html', message.html);

    const response = await this.fetchImplementation(
      `${this.config.baseUrl.replace(/\/$/, '')}/v3/${encodeURIComponent(this.config.domain)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`api:${this.config.apiKey}`).toString('base64')}`,
        },
        body: form,
      },
    );

    if (!response.ok) {
      throw new Error(`Mailgun rejected the email request with status ${response.status}`);
    }
  }
}

import {describe, expect, it, vi} from 'vitest';

import {MailgunEmailService} from '../src/shared/email/mailgun-email.service.js';

const config = {
  apiKey: 'secret-api-key',
  domain: 'sandbox-example.mailgun.org',
  baseUrl: 'https://api.mailgun.net',
};

describe('MailgunEmailService', () => {
  it('sends an email through the configured Mailgun API', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 200}));
    const service = new MailgunEmailService(config, fetchMock);

    await service.sendEmailVerification(
      {email: 'user@example.com', username: 'chatski_user'},
      'https://example.com/verify?token=secret',
    );

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.mailgun.net/v3/sandbox-example.mailgun.org/messages',
      expect.objectContaining({method: 'POST'}),
    );
    const options = fetchMock.mock.calls[0]?.[1];
    const body = options?.body as FormData;
    expect(body.get('to')).toBe('user@example.com');
    expect(body.get('subject')).toBe('Verify your Chatski email address');
    expect(body.get('text')).toContain('token=secret');
    expect(options?.headers).toEqual({
      Authorization: `Basic ${Buffer.from('api:secret-api-key').toString('base64')}`,
    });
  });

  it('throws a sanitized error when Mailgun rejects a request', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 401}));
    const service = new MailgunEmailService(config, fetchMock);

    await expect(
      service.sendPasswordReset(
        {email: 'user@example.com', username: 'chatski_user'},
        'https://example.com/reset?token=secret',
      ),
    ).rejects.toThrow('Mailgun rejected the email request with status 401');
  });
});

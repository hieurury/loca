import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

/** SMTP configuration belongs to deployment. Never logs recipient, OTP or credentials. */
@Injectable()
export class CredentialMailService {
  private transporter?: Transporter;
  private configuration() {
    if (process.env.NODE_ENV === 'development' && !process.env.SMTP_HOST) return null;
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === undefined ? port === 465 : process.env.SMTP_SECURE === 'true';
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASSWORD;
    const from = process.env.SMTP_FROM?.trim();
    if (!host || /[\s/]/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 ||
        !user || !pass || !from || /[\r\n]/.test(from) || !from.includes('@') ||
        (process.env.SMTP_SECURE !== undefined && !['true','false'].includes(process.env.SMTP_SECURE)) ||
        (port === 465 && !secure)) {
      throw new ServiceUnavailableException('Tạm thời chưa thể gửi email. Vui lòng thử lại sau');
    }
    return { host, port, secure, user, pass, from };
  }
  assertReady() { this.configuration(); }
  async send(email: string, code: string, purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET') {
    const config = this.configuration();
    if (!config) return; // Existing development-only code response; no fake production success.
    try {
      this.transporter ??= nodemailer.createTransport({
        host: config.host, port: config.port, secure: config.secure,
        requireTLS: !config.secure,
        auth: { user: config.user, pass: config.pass },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000, dnsTimeout: 10000,
        logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
      });
      const verification = purpose === 'EMAIL_VERIFY';
      await this.transporter.sendMail({
        from: config.from, to: { address: email, name: '' },
        subject: verification ? 'LOCA — Mã xác thực email' : 'LOCA — Mã đặt lại mật khẩu',
        text: `Mã ${verification ? 'xác thực email' : 'đặt lại mật khẩu'} của bạn là: ${code}\n\nMã có hiệu lực ${verification ? '24 giờ' : '15 phút'}. Không chia sẻ mã này với người khác. Nếu bạn không thực hiện yêu cầu, hãy bỏ qua email này.`,
      });
    } catch {
      throw new ServiceUnavailableException('Chưa gửi được email. Vui lòng thử lại sau');
    }
  }
}

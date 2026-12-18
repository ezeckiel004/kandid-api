import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

interface SendMailInput {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
}

interface CodeMailOptions {
  subject: string;
  title: string;
  intro: string;
  footerNote: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(input: SendMailInput): Promise<void> {
    const apiKey = (this.config.get<string>("BREVO_API_KEY") ?? "").trim();
    const fromEmail = (this.config.get<string>("BREVO_FROM_EMAIL") ?? "").trim();
    const fromName = (this.config.get<string>("BREVO_FROM_NAME") ?? "Kandid").trim() || "Kandid";

    if (!apiKey || !fromEmail) {
      this.logger.error("Envoi impossible : BREVO_API_KEY ou BREVO_FROM_EMAIL est manquant.");
      throw new ServiceUnavailableException(
        "L'envoi d'emails est indisponible pour le moment. Réessayez plus tard.",
      );
    }

    let response: Response;
    try {
      response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { email: fromEmail, name: fromName },
          to: [{ email: input.to, ...(input.toName ? { name: input.toName } : {}) }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
        }),
        signal: AbortSignal.timeout(10000),
      });
    } catch (error) {
      this.logger.error(
        `Brevo injoignable : ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        "Impossible d'envoyer le code pour le moment. Réessayez dans un instant.",
      );
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      this.logger.error(`Brevo a refusé l'email (${response.status}) : ${body.slice(0, 300)}`);
      throw new ServiceUnavailableException(
        "Impossible d'envoyer le code pour le moment. Réessayez dans un instant.",
      );
    }
  }

  private async sendCode(
    to: string,
    name: string,
    code: string,
    minutes: number,
    options: CodeMailOptions,
  ): Promise<void> {
    const safeName = escapeHtml(name);
    const safeCode = escapeHtml(code);
    const text = [
      `Bonjour ${name},`,
      "",
      options.title,
      "",
      `Votre code Kandid est : ${code}`,
      "",
      `Ce code est valable ${minutes} minutes et ne peut servir qu'une seule fois.`,
      options.footerNote,
      "",
      "L'équipe Kandid",
    ].join("\n");

    const html = `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#F4F6FB;font-family:Arial,Helvetica,sans-serif;color:#0B0F14;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;border:1px solid #0B0F14;overflow:hidden;">
      <tr>
        <td style="background:#0B1A5C;padding:22px 28px;color:#FFFFFF;font-size:22px;font-weight:800;letter-spacing:-0.5px;">
          Kandid<span style="color:#D4F53C;">.</span>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Bonjour ${safeName},</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">${escapeHtml(options.intro)}</p>
          <div style="margin:0 0 20px;padding:18px 12px;text-align:center;background:#F4F6FB;border:1.5px solid #0B0F14;border-radius:14px;font-size:34px;font-weight:800;letter-spacing:10px;color:#0B1A5C;">${safeCode}</div>
          <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#3A4250;">Ce code est valable ${minutes} minutes et ne peut servir qu'une seule fois.</p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#3A4250;">${escapeHtml(options.footerNote)}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;border-top:1px solid #E3E7F0;font-size:12px;color:#6B7280;">
          L'équipe Kandid · Cotonou, Bénin
        </td>
      </tr>
    </table>
  </body>
</html>`;

    await this.send({
      to,
      toName: name,
      subject: options.subject,
      html,
      text,
    });
  }

  async sendVerificationCode(to: string, name: string, code: string, minutes: number): Promise<void> {
    await this.sendCode(to, name, code, minutes, {
      subject: `${code} — votre code de vérification Kandid`,
      title: "Voici votre code de vérification pour créer votre compte Kandid :",
      intro: "Voici votre code de vérification pour créer votre compte Kandid :",
      footerNote: "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
    });
  }

  async sendPasswordResetCode(
    to: string,
    name: string,
    code: string,
    minutes: number,
  ): Promise<void> {
    await this.sendCode(to, name, code, minutes, {
      subject: `${code} — réinitialisation de votre mot de passe Kandid`,
      title: "Voici votre code pour réinitialiser votre mot de passe Kandid :",
      intro: "Voici votre code pour réinitialiser votre mot de passe Kandid :",
      footerNote:
        "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.",
    });
  }
}

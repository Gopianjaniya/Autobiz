import nodemailer from 'nodemailer';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

let transporter = null;

const getTransporter = () => {
    if (!transporter) {
        if (env.SMTP.USER && env.SMTP.PASS && env.SMTP.USER !== 'mock_user') {
            transporter = nodemailer.createTransport({
                host: env.SMTP.HOST,
                port: env.SMTP.PORT,
                secure: env.SMTP.PORT === 465,
                auth: {
                    user: env.SMTP.USER,
                    pass: env.SMTP.PASS
                }
            });
        }
    }
    return transporter;
};

export const emailProvider = {
    sendEmail: async({ to, subject, html, text }) => {
        logger.info(`[EmailProvider] Sending to ${to}: ${subject}`);

        // 1. If Resend API Key is configured
        if (env.RESEND_API_KEY) {
            try {
                const response = await fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        from: env.SMTP.FROM,
                        to: [to],
                        subject,
                        html: html || text,
                        text: text || ''
                    })
                });

                if (!response.ok) {
                    const errBody = await response.text();
                    logger.error(`[EmailProvider] Resend API error: ${errBody}`);
                    throw new Error(`Email provider rejected: ${errBody}`);
                }

                const data = await response.json();
                return { success: true, messageId: data.id, provider: 'resend' };
            } catch (err) {
                logger.error(`[EmailProvider] Resend send failure: ${err.message}`);
                throw err;
            }
        }

        // 2. If SMTP is configured
        const client = getTransporter();
        if (client) {
            try {
                const info = await client.sendMail({
                    from: env.SMTP.FROM,
                    to,
                    subject,
                    text,
                    html
                });
                logger.info(`[EmailProvider] SMTP sent messageId: ${info.messageId}`);
                return { success: true, messageId: info.messageId, provider: 'smtp' };
            } catch (err) {
                logger.error(`[EmailProvider] SMTP send failure: ${err.message}`);
                throw err;
            }
        }

        // 3. Development / Test simulation mode (logs securely and succeeds)
        logger.info(`[EmailProvider] Test/Dev mode simulation for: ${to}`);
        return {
            success: true,
            messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(7)}`,
            to,
            subject,
            simulated: true
        };
    },

    sendEmployeeInvitationEmail: async({ to, name, companyName, category, rawToken }) => {
        const joinUrl = `${env.FRONTEND_URL}/employee/join?token=${encodeURIComponent(rawToken)}`;
        const subject = `You're invited to join ${companyName} on AutoBiz`;

        const greeting = name ? `Hello ${name},` : 'Hello,';
        const textContent = `${greeting}\n\n${companyName} has invited you to join their team on AutoBiz.\n\nCompany: ${companyName}\nYour Category: ${category}\n\nClick below to accept your invitation:\n${joinUrl}\n\nThis invitation expires in 48 hours.\nIf you were not expecting this invitation, you can ignore this email.\n\nAutoBiz Team`;

        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0c1222; color: #f1f5f9; padding: 24px; margin: 0; }
    .card { max-width: 540px; margin: 0 auto; background: #0f172a; border: 1px solid #1e293b; border-radius: 16px; padding: 32px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    .logo { font-size: 22px; font-weight: 800; background: linear-gradient(135deg, #2563EB, #7C3AED); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 24px; }
    h2 { color: #ffffff; font-size: 20px; margin-top: 0; }
    p { color: #94a3b8; line-height: 1.6; font-size: 14px; }
    .details-box { background: #1e293b; border-radius: 10px; padding: 16px; margin: 20px 0; border-left: 4px solid #2563EB; }
    .detail-row { margin: 6px 0; font-size: 14px; }
    .detail-label { color: #94a3b8; }
    .detail-val { color: #ffffff; font-weight: 600; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: linear-gradient(135deg, #2563EB, #7C3AED); color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 14px rgba(37,99,235,0.4); }
    .footer { font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #1e293b; pt: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">AutoBiz</div>
    <h2>Team Invitation</h2>
    <p>${greeting}</p>
    <p><strong style="color:#ffffff;">${companyName}</strong> has invited you to join their team on AutoBiz.</p>
    
    <div class="details-box">
      <div class="detail-row"><span class="detail-label">Company:</span> <span class="detail-val">${companyName}</span></div>
      <div class="detail-row"><span class="detail-label">Your Category:</span> <span class="detail-val">${category} Employee</span></div>
      <div class="detail-row"><span class="detail-label">Access:</span> <span class="detail-val">Role-Based Dashboard</span></div>
    </div>

    <div class="btn-container">
      <a href="${joinUrl}" class="btn">Accept Invitation</a>
    </div>

    <p style="font-size: 12px; color: #94a3b8;">Or copy and paste this link in your browser:<br/><a href="${joinUrl}" style="color: #60a5fa; word-break: break-all;">${joinUrl}</a></p>
    <p style="font-size: 12px; color: #64748b;">This invitation expires in <strong>48 hours</strong>.<br/>If you were not expecting this invitation, you can safely ignore this email.</p>
    <div class="footer">AutoBiz Team • Autonomous Operations Engine</div>
  </div>
</body>
</html>`;

        return await emailProvider.sendEmail({
            to,
            subject,
            text: textContent,
            html: htmlContent
        });
    }
};

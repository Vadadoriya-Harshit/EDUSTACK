const axios = require('axios');
const nodemailer = require('nodemailer');
const config = require('../config/env');

let transporter;
function getTransporter() {
  if (transporter !== undefined) return transporter;
  const { user, pass, host, port } = config.mail;
  if (!user || !pass) return (transporter = null);
  transporter = host
    ? nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } })
    : nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  return transporter;
}

const wrap = (title, body) => `<!doctype html><html><body style="margin:0;background:#f4f5fb;font-family:Inter,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:700;color:#4f46e5">EduStack</td></tr>
<tr><td style="padding-top:20px;font-size:18px;font-weight:600;color:#111827">${title}</td></tr>
<tr><td style="padding-top:12px;font-size:14px;line-height:22px;color:#4b5563">${body}</td></tr>
</table></td></tr></table></body></html>`;

async function send(to, subject, html) {
  if (config.mail.resendKey) {
    try {
      await axios.post(
        'https://api.resend.com/emails',
        { from: config.mail.resendFrom, to: [to], subject, html },
        { headers: { Authorization: `Bearer ${config.mail.resendKey}` }, timeout: 15000 }
      );
      return { ok: true };
    } catch (e) {
      console.error('[mail] Resend failed:', e.response?.data?.message || e.message);
    }
  }
  const t = getTransporter();
  if (t) {
    try {
      await t.sendMail({ from: `"EduStack" <${config.mail.user}>`, to, subject, html });
      return { ok: true };
    } catch (e) {
      console.error('[mail] SMTP failed:', e.message);
    }
  }
  return { ok: false };
}

async function sendOtp(to, otp, purpose) {
  const subject = purpose === 'reset' ? 'Reset your EduStack password' : 'Verify your EduStack account';
  const html = wrap(
    subject,
    `Your verification code is <b style="font-size:24px;letter-spacing:4px;color:#111827">${otp}</b>.<br/>It expires in 10 minutes. If you did not request this, you can ignore this email.`
  );
  return send(to, subject, html);
}

const escHtml = (t = '') => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Title/body come from users (e.g. instructor announcements), so they are always escaped.
const sendNotificationEmail = (to, title, body) => send(to, title, wrap(escHtml(title), escHtml(body).replace(/\n/g, '<br/>')));

module.exports = { sendOtp, sendNotificationEmail };

// Vercel serverless function: POST /api/waitlist
// Saves the signup as a Resend contact and sends the confirmation email.
// Needs RESEND_API_KEY (Full access) in Vercel → Settings → Environment Variables.

import { unsubscribeUrl } from "./unsubscribe.js";

const FROM = "Mouthfuls <hello@playmouthfuls.com>";
const SEND_CONFIRMATION = true;

// Where the landing page is hosted — the email loads its images from here.
const SITE_URL = "https://www.playmouthfuls.com"; // email images load from here
const TIKTOK_URL = "https://www.tiktok.com/@playmouthfuls";
const INSTAGRAM_URL = "https://www.instagram.com/playmouthfuls";
const CONTACT_EMAIL = "hello@playmouthfuls.com";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method_not_allowed" });

  const params = req.body || {};
  if (params._gotcha) return res.json({ ok: true }); // bot

  const email = String(params.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: "invalid_email" });
  }

  try {
    const existing = await resend("GET", "/contacts/" + encodeURIComponent(email));
    if (existing.ok) return res.json({ ok: true, duplicate: true });

    const created = await resend("POST", "/contacts", { email, unsubscribed: false });
    if (!created.ok) throw new Error("contact " + created.status + ": " + (await created.text()));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: "signup_failed" });
  }

  if (SEND_CONFIRMATION) {
    // Don't fail the signup if the email can't be sent (e.g. daily quota hit).
    const sent = await sendConfirmation(email).catch((err) => err);
    if (!sent || !sent.ok) console.error("confirmation email failed", sent && sent.status, sent && (await sent.text?.()));
  }

  return res.json({ ok: true });
}

export function sendConfirmation(to, subject = "You're on the Mouthfuls waitlist!") {
  const optOut = unsubscribeUrl(to);
  return resend("POST", "/emails", {
    from: FROM,
    to,
    reply_to: CONTACT_EMAIL,
    subject,
    // Lets Gmail, Apple Mail etc. show their own "Unsubscribe" button.
    headers: { "List-Unsubscribe": "<" + optOut + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    html: confirmationHtml(optOut),
    text:
      "Your seat is saved!\n\nThanks for joining the Mouthfuls waitlist. " +
      "We'll let you know the moment we launch. In the meantime, follow along while we are building.\n\n" +
      "TikTok: " + TIKTOK_URL + "\nInstagram: " + INSTAGRAM_URL + "\n\n— The Mouthfuls team\n\n" +
      "Don't want these emails? Unsubscribe: " + optOut,
  });
}

function resend(method, path, body) {
  return fetch("https://api.resend.com" + path, {
    method,
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

function confirmationHtml(optOut) {
  const img = (name) => SITE_URL + "/assets/" + name;
  const display = "DynaPuff, 'Arial Rounded MT Bold', Helvetica, Arial, sans-serif";
  const text = "Figtree, Helvetica, Arial, sans-serif";
  const pill = (href, label) =>
    '<a href="' + href + '" style="font-family:' + display + ';font-weight:700;font-size:15px;text-decoration:none;' +
    'color:#6E1221;background:#85C2FF;border-right:4px solid #FA3520;border-bottom:4px solid #FA3520;padding:10px 22px;border-radius:999px;display:inline-block;margin:0 8px;">' + label + "</a>";

  return (
    '<!doctype html><html style="background:#6E1221;"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link href="https://fonts.googleapis.com/css2?family=DynaPuff:wght@700&family=Figtree:wght@400;700&display=swap" rel="stylesheet"></head>' +
    '<body style="margin:0;padding:0;background:#6E1221;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#6E1221;color:#6E1221;font-family:' + text + ';">' +

    // Header (full width)
    '<tr><td align="center" style="background:#85C2FF;padding:40px 24px;">' +
    '<img src="' + img("logo.png") + '" width="300" alt="Mouthfuls" style="display:block;width:300px;max-width:100%;height:auto;border:0;margin:0 auto;">' +
    "</td></tr>" +

    // Body (centered, max 600px)
    '<tr><td align="center" style="background:#FFF3EA;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;"><tr>' +
    '<td align="center" style="padding:56px 48px;text-align:center;">' +
    '<h1 style="margin:0 0 24px;font-family:' + display + ';font-weight:700;font-size:44px;line-height:1.05;color:#6E1221;">Your seat is saved!</h1>' +
    '<p style="margin:0 0 56px;font-size:18px;line-height:1.6;color:#6E1221;">Thanks for joining the Mouthfuls waitlist. We’ll let you know the moment we launch. In the meantime, follow along while we are building.</p>' +
    pill(TIKTOK_URL, "TikTok") + pill(INSTAGRAM_URL, "Instagram") +
    "</td></tr></table></td></tr>" +

    // Footer (full width, text kept within 600px)
    '<tr><td align="center" style="background:#6E1221;padding:36px 24px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;"><tr><td align="center" style="text-align:center;">' +
    '<img src="' + img("mark.png") + '" width="44" alt="" style="display:block;width:44px;height:auto;border:0;margin:0 auto 14px;">' +
    '<p style="margin:0;font-size:13px;line-height:1.6;color:#FFF3EA;">You’re getting this because you joined the Mouthfuls waitlist.<br>Questions? Shoot us a note at ' +
    '<a href="mailto:' + CONTACT_EMAIL + '" style="color:#FF98DD;">' + CONTACT_EMAIL + "</a>.</p>" +
    '<p style="margin:14px 0 0;font-size:12px;line-height:1.6;color:#FFF3EA;opacity:0.8;">Don’t want these emails? ' +
    '<a href="' + optOut + '" style="color:#FFF3EA;text-decoration:underline;">Unsubscribe</a></p>' +
    "</td></tr></table></td></tr>" +

    "</table></body></html>"
  );
}

// Vercel serverless function: /api/unsubscribe?e=<email>&t=<token>
// GET shows a confirm page; POST (the button, or Gmail/Apple Mail's one-click
// unsubscribe) marks the Resend contact as unsubscribed.
// The token is a signature made with RESEND_API_KEY, so a link only works for
// the address it was sent to. No extra setup needed.

import crypto from "node:crypto";

const SITE_URL = "https://www.playmouthfuls.com";

function tokenFor(email) {
  return crypto
    .createHmac("sha256", "unsubscribe:" + (process.env.RESEND_API_KEY || ""))
    .update(email)
    .digest("base64url")
    .slice(0, 32);
}

export function unsubscribeUrl(email) {
  return SITE_URL + "/api/unsubscribe?e=" + encodeURIComponent(email) + "&t=" + tokenFor(email);
}

function validToken(email, token) {
  const expected = Buffer.from(tokenFor(email));
  const given = Buffer.from(String(token || ""));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export default async function handler(req, res) {
  const params = { ...(req.query || {}), ...(typeof req.body === "object" ? req.body : {}) };
  const email = String(params.e || "").trim().toLowerCase();
  const token = String(params.t || "");

  if (!email || !validToken(email, token)) {
    return page(res, 400, "Link not recognised", "This unsubscribe link doesn’t look right. Try the link in your latest email again.");
  }

  if (req.method === "GET") {
    return page(
      res,
      200,
      "Unsubscribe?",
      "Click below and we’ll stop sending emails to <strong>" + escape(email) + "</strong>.",
      '<form method="post" action="/api/unsubscribe?e=' + encodeURIComponent(email) + "&t=" + token + '">' +
        '<button type="submit">Unsubscribe</button></form>'
    );
  }

  if (req.method !== "POST") return res.status(405).end();

  const updated = await fetch("https://api.resend.com/contacts/" + encodeURIComponent(email), {
    method: "PATCH",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ unsubscribed: true }),
  }).catch((err) => err);

  // 404 means they're not on the list anymore, which is what they wanted.
  if (!updated || (!updated.ok && updated.status !== 404)) {
    console.error("unsubscribe failed", updated && updated.status, updated && (await updated.text?.()));
    return page(res, 500, "Something went wrong", "We couldn’t unsubscribe you just now. Please try again in a minute.");
  }

  return page(res, 200, "You’re unsubscribed", "We won’t send any more emails to <strong>" + escape(email) + "</strong>. Sorry to see you go!");
}

function escape(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function page(res, status, title, message, extra = "") {
  res.status(status).setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + title + " · Mouthfuls</title>" +
      '<meta name="robots" content="noindex">' +
      '<link href="https://fonts.googleapis.com/css2?family=DynaPuff:wght@700&family=Figtree:wght@400;700&display=swap" rel="stylesheet">' +
      "<style>" +
      "body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FFF3EA;color:#6E1221;font-family:Figtree,Helvetica,Arial,sans-serif;padding:24px;box-sizing:border-box;text-align:center}" +
      "main{max-width:480px}" +
      "img{width:220px;max-width:100%;margin-bottom:32px}" +
      "h1{font-family:DynaPuff,'Arial Rounded MT Bold',sans-serif;font-size:36px;line-height:1.1;margin:0 0 16px}" +
      "p{font-size:18px;line-height:1.6;margin:0 0 28px}" +
      "button,a.btn{font-family:DynaPuff,'Arial Rounded MT Bold',sans-serif;font-weight:700;font-size:16px;color:#6E1221;background:#85C2FF;border:0;border-radius:999px;padding:12px 28px;box-shadow:4px 4px 0 #FA3520;cursor:pointer;text-decoration:none;display:inline-block}" +
      "</style></head><body><main>" +
      '<img src="/assets/logo.png" alt="Mouthfuls">' +
      "<h1>" + title + "</h1><p>" + message + "</p>" +
      (extra || '<a class="btn" href="/">Back to Mouthfuls</a>') +
      "</main></body></html>"
  );
}

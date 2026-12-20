// Optional real-time pings for high-signal events (someone opened your resume, left feedback…).
//   Telegram: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
//   Discord / Slack: NOTIFY_WEBHOOK_URL
//   Which events: NOTIFY_EVENTS (comma list), default below.

const DEFAULT_EVENTS = 'RESUME_OPEN,MASCOT_FEEDBACK,FEEDBACK,COPY_EMAIL,CHAT,ALL_EGGS';

export function shouldNotify(type) {
  const list = (process.env.NOTIFY_EVENTS || DEFAULT_EVENTS).split(',').map((s) => s.trim());
  return list.includes(type);
}

export function describe(e) {
  const where = [e.city, e.country].filter(Boolean).join(', ') || 'somewhere';
  const from = e.src ? ` via ${e.src}` : e.ref && e.ref !== 'direct' ? ` from ${e.ref}` : '';
  switch (e.type) {
    case 'RESUME_OPEN':
      return `📄 ${String(e.resume || '').toUpperCase()} resume opened · ${where} · ${e.device}${from}`;
    case 'COPY_EMAIL':
      return `📋 Someone copied your email · ${where}${from}`;
    case 'MASCOT_FEEDBACK':
      return `🗣️ Feedback: "${e.text}" · ${where}`;
    case 'FEEDBACK':
      return `⚡ Ultra mode rated ${e.rating} · ${where}`;
    case 'CHAT':
      return `💬 Asked: "${e.question}" · ${where}`;
    case 'ALL_EGGS':
      return `🥚 Someone found every secret · ${where}`;
    default:
      return `${e.type} · ${where}`;
  }
}

export async function notify(text) {
  const jobs = [];
  const { TELEGRAM_BOT_TOKEN: tg, TELEGRAM_CHAT_ID: chat, NOTIFY_WEBHOOK_URL: hook } = process.env;
  if (tg && chat) {
    jobs.push(
      fetch(`https://api.telegram.org/bot${tg}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      })
    );
  }
  if (hook) {
    jobs.push(
      fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Discord reads `content`, Slack reads `text`.
        body: JSON.stringify(hook.includes('discord') ? { content: text } : { text }),
      })
    );
  }
  if (!jobs.length) return;
  // Serverless functions freeze after responding, so wait (briefly) here.
  await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 2500))]);
}

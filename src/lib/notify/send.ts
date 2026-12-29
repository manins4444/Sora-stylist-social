export type NotifyChannel = "none" | "email" | "sms";

export type NotifyResult = {
  sent: boolean;
  dryRun: boolean;
  channel: NotifyChannel;
  reason: string;
};

export function notifyDryRun(): boolean {
  if (process.env.NOTIFY_DRY_RUN === "false" && process.env.NODE_ENV === "production") return false;
  return true;
}

export function isNotifyChannel(value: string): value is NotifyChannel {
  return value === "none" || value === "email" || value === "sms";
}

export async function sendNotice(input: {
  channel: NotifyChannel;
  email?: string | null;
  phone?: string | null;
  subject: string;
  body: string;
}): Promise<NotifyResult> {
  if (input.channel === "none") return { sent: false, dryRun: true, channel: "none", reason: "This stylist asked for no weekly message." };
  if (notifyDryRun()) {
    return { sent: false, dryRun: true, channel: input.channel, reason: "Development and tests do not send email or texts." };
  }
  if (input.channel === "email") {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from || !input.email) return { sent: false, dryRun: false, channel: "email", reason: "Email is not set up yet." };
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.email], subject: input.subject, text: input.body }),
    });
    return { sent: response.ok, dryRun: false, channel: "email", reason: response.ok ? "Sent." : "Email provider refused the message." };
  }
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from || !input.phone) return { sent: false, dryRun: false, channel: "sms", reason: "Text messages are not set up yet." };
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const body = new URLSearchParams({ From: from, To: input.phone, Body: input.body });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  return { sent: response.ok, dryRun: false, channel: "sms", reason: response.ok ? "Sent." : "Text provider refused the message." };
}

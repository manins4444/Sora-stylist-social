import { vapidPublicKey } from "@/lib/push/send";

export async function GET() {
  const publicKey = vapidPublicKey();
  if (!publicKey) return Response.json({ publicKey: null });
  return Response.json({ publicKey });
}

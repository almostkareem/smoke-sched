import { smsGateConfig } from "./config";

export interface SendMessageRequest {
  id: string;
  phoneNumbers: string[];
  text: string;
  scheduleAt?: Date;
}

export type SendMessageResult =
  | { status: "enqueued"; id: string }
  | { status: "already_scheduled"; id: string }
  | { status: "error"; id: string; error: string };

function authHeader(): string {
  const token = Buffer.from(`${smsGateConfig.username}:${smsGateConfig.password}`).toString(
    "base64"
  );
  return `Basic ${token}`;
}

export async function sendMessage(req: SendMessageRequest): Promise<SendMessageResult> {
  const body: Record<string, unknown> = {
    id: req.id,
    phoneNumbers: req.phoneNumbers,
    textMessage: { text: req.text },
  };
  if (req.scheduleAt) body.scheduleAt = req.scheduleAt.toISOString();
  if (smsGateConfig.deviceId) body.deviceId = smsGateConfig.deviceId;

  let res: Response;
  try {
    res = await fetch(`${smsGateConfig.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader(),
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    return { status: "error", id: req.id, error: (err as Error).message };
  }

  if (res.status === 202) {
    return { status: "enqueued", id: req.id };
  }
  if (res.status === 409) {
    return { status: "already_scheduled", id: req.id };
  }

  const text = await res.text().catch(() => "");
  return { status: "error", id: req.id, error: `HTTP ${res.status}: ${text}` };
}

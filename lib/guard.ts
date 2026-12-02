import type { ChatMessage } from "@/lib/schema";

export const LIMITS = {
  maxMessages: 40,
  maxMessageChars: 4000,
  maxTotalChars: 30000,
  maxBodyBytes: 150_000,
};

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// Best-effort, per-instance limiter. On Vercel each warm instance keeps its own
// counts, so this blocks casual abuse and runaway loops but is not a hard global
// cap. For a hard cap, swap the store for a shared one (Upstash Redis etc.).
export function rateLimit(
  req: Request,
  name: string,
  max: number,
  windowMs: number,
): Response | null {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }

  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown";
  const key = `${name}:${ip}`;
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (bucket.count >= max) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return Response.json(
      { error: "Too many requests. Please wait a little and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  bucket.count++;
  return null;
}

export async function readMessages(
  req: Request,
): Promise<{ messages: ChatMessage[] } | { error: Response }> {
  const bad = (msg: string, status = 400) => ({
    error: Response.json({ error: msg }, { status }),
  });

  const len = Number(req.headers.get("content-length") || 0);
  if (len > LIMITS.maxBodyBytes) return bad("Request too large.", 413);

  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > LIMITS.maxBodyBytes)
      return bad("Request too large.", 413);
    body = JSON.parse(text);
  } catch {
    return bad("Invalid JSON body.");
  }

  const raw = (body as { messages?: unknown })?.messages;
  if (!Array.isArray(raw) || raw.length === 0) {
    return bad("messages must be a non-empty conversation");
  }
  if (raw.length > LIMITS.maxMessages)
    return bad("Conversation is too long.", 413);

  let total = 0;
  const messages: ChatMessage[] = [];
  for (const m of raw) {
    const role = (m as ChatMessage)?.role;
    const content = (m as ChatMessage)?.content;
    if (
      (role !== "user" && role !== "assistant") ||
      typeof content !== "string"
    ) {
      return bad("Invalid message format.");
    }
    if (content.length > LIMITS.maxMessageChars)
      return bad("A message is too long.", 413);
    total += content.length;
    messages.push({ role, content });
  }
  if (total > LIMITS.maxTotalChars)
    return bad("Conversation is too long.", 413);

  return { messages };
}

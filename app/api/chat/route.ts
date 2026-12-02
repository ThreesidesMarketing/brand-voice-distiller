import { streamText } from "ai";
import { getPrompt } from "@/lib/prompts";
import { rateLimit, readMessages } from "@/lib/guard";

export const maxDuration = 60;

export async function POST(req: Request) {
  const limited = rateLimit(req, "chat", 40, 10 * 60 * 1000);
  if (limited) return limited;

  const parsed = await readMessages(req);
  if ("error" in parsed) return parsed.error;
  const { messages } = parsed;

  if (messages[messages.length - 1].role !== "user") {
    return Response.json(
      { error: "messages must be a non-empty list ending on a user turn" },
      { status: 400 }
    );
  }

  let primer: string;
  try {
    primer = getPrompt("SYSTEM_PRIMER");
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server is not configured." }, { status: 500 });
  }

  const result = streamText({
    model: process.env.CHAT_MODEL || "anthropic/claude-sonnet-4-5",
    messages: [{ role: "user", content: primer }, ...messages],
    maxOutputTokens: 1000,
  });

  return result.toTextStreamResponse();
}

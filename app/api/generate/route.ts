import { generateObject, generateText } from "ai";
import { getPrompt } from "@/lib/prompts";
import { ProfileSchema } from "@/lib/schema";
import { rateLimit, readMessages } from "@/lib/guard";

export const maxDuration = 60;

export async function POST(req: Request) {
  const limited = rateLimit(req, "generate", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const parsed = await readMessages(req);
  if ("error" in parsed) return parsed.error;
  const { messages } = parsed;

  const model = process.env.GENERATE_MODEL || "anthropic/claude-opus-4-5";

  let primer: string, profileInstruction: string, guideInstruction: string;
  try {
    primer = getPrompt("SYSTEM_PRIMER");
    profileInstruction = getPrompt("PROFILE_INSTRUCTION");
    guideInstruction = getPrompt("GUIDE_INSTRUCTION");
  } catch (err) {
    console.error(err);
    return Response.json(
      { error: "Server is not configured." },
      { status: 500 },
    );
  }

  const base = [{ role: "user" as const, content: primer }, ...messages];

  try {
    const [profileResult, guideResult] = await Promise.all([
      generateObject({
        model,
        schema: ProfileSchema,
        messages: [...base, { role: "user", content: profileInstruction }],
      }),
      generateText({
        model,
        messages: [...base, { role: "user", content: guideInstruction }],
      }),
    ]);

    return Response.json({
      profile: profileResult.object,
      guide: guideResult.text,
    });
  } catch (err) {
    console.error("generate failed", err);
    return Response.json(
      { error: "Something went wrong generating the profile. Try again." },
      { status: 502 },
    );
  }
}

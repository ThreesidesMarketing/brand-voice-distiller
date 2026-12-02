import { z } from "zod";

export const ProfileSchema = z.object({
  brand: z.string().describe("The client's business or brand name"),
  summary: z.string().describe("One or two sentences summarising the voice"),
  voice_traits: z
    .array(
      z.object({
        trait: z
          .string()
          .describe("A single word or short phrase describing the voice"),
        why: z
          .string()
          .describe("The concrete reason or example behind this trait"),
      }),
    )
    .describe(
      "Three to five voice traits, each grounded in something the client said",
    ),
  audience: z
    .string()
    .describe(
      "Who the brand is talking to, and how formal or casual that audience expects",
    ),
  formality: z
    .string()
    .describe("Where the voice sits on formal to casual, in plain words"),
  phrases_to_use: z
    .array(z.string())
    .describe("Words or phrases the client wants to use"),
  phrases_to_avoid: z
    .array(z.string())
    .describe("Words or phrases the client wants to avoid"),
  example_rewrites: z
    .array(
      z.object({
        context: z
          .string()
          .describe(
            "What kind of line this is, for example a website intro or a social caption",
          ),
        example: z
          .string()
          .describe("An example line written in the client's voice"),
      }),
    )
    .describe("A few short example lines written in the client's voice"),
  channel_notes: z.object({
    website: z
      .string()
      .describe(
        "Anything specific to how the brand should sound on its website",
      ),
    social: z
      .string()
      .describe(
        "Anything specific to how the brand should sound on social media",
      ),
    email: z
      .string()
      .describe(
        "Anything specific to how the brand should sound in email or newsletters",
      ),
  }),
});

export type Profile = z.infer<typeof ProfileSchema>;

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

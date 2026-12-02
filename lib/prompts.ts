// Server-only. The prompts live in environment variables so they are not in the repo.
// Never import this from a client component (the values would be empty there anyway).

export class MissingPromptError extends Error {}

type PromptName = "SYSTEM_PRIMER" | "PROFILE_INSTRUCTION" | "GUIDE_INSTRUCTION";

export function getPrompt(name: PromptName): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new MissingPromptError(`Missing environment variable ${name}`);
  }
  // Allow single-line storage with literal \n sequences as well as real newlines.
  return value.replace(/\\n/g, "\n");
}

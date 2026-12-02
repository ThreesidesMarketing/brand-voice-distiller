# Brand voice distiller (standalone)

A guided AI interview that helps a client put words to their own brand voice, then produces a
structured tone of voice profile (JSON) and a draft guide (Markdown) for Threesides to review.

This is the standalone version: it runs on its own domain through Vercel and the Vercel AI
Gateway, so a client can open the link directly and it works, unlike the claude.ai artifact
version (which only runs the AI interview while viewed inside an active Claude session).

## What it needs

- A Vercel account.
- An AI Gateway API key, created in the Vercel dashboard under AI Gateway. This is what lets the
  app call Claude (or another model) without you managing a separate Anthropic API key, billing
  routes through your Vercel account.

## Deploy steps

1. Push this folder to a GitHub repository (or use the Vercel CLI to deploy directly, see below).
2. In the Vercel dashboard, import the repository as a new project. Vercel detects Next.js
   automatically, no build settings to change.
3. Before the first deploy, or straight after, add these environment variables under
   Settings > Environment Variables:
   - `AI_GATEWAY_API_KEY`, the key from your Vercel AI Gateway dashboard.
   - `CHAT_MODEL`, optional, defaults to `anthropic/claude-sonnet-4-5`. This is the model used for
     the back and forth interview, keep it fast and cheap.
   - `GENERATE_MODEL`, optional, defaults to `anthropic/claude-opus-4-5`. This is the model used
     for the one-off synthesis step at the end, worth using a stronger model here.
   - `SYSTEM_PRIMER`, `PROFILE_INSTRUCTION` and `GUIDE_INSTRUCTION`, required. These are the
     interview and synthesis prompts. They are kept out of the repo on purpose. Get the values from
     the team's password manager or from a teammate's `.env.local`, and paste them in as they are
     (multi-line is fine). The app returns a 500 "Server is not configured" error if any are missing.
   - Check the AI Gateway model catalog in your dashboard for the current model id strings, these
     change as providers update their line-up.
4. Redeploy if you added the environment variables after the first deploy.

### Or deploy straight from this folder with the CLI

```
npm install -g vercel
cd brand-voice-web
vercel
```

Follow the prompts to link or create a project, then set the environment variables above either
when prompted or afterwards in the dashboard, and run `vercel --prod` to go live.

## Local development

```
npm install
cp .env.example .env.local
# fill in AI_GATEWAY_API_KEY and the three prompt variables in .env.local
npm run dev
```

Then open http://localhost:3000.

## How it is put together

- `app/page.tsx`, the whole client-facing flow: welcome screen, chat interview, result screen with
  copy and download actions. Styled with Threesides design system tokens in `app/globals.css`
  (colours, type and the square, hairline-bordered look, no rounded corners or shadows).
- `app/api/chat/route.ts`, streams one interview reply at a time using the Vercel AI SDK's
  `streamText`, with the interview instructions from `lib/prompts.ts` prepended to the
  conversation on every call (the model is stateless between requests, the whole transcript is
  sent each time).
- `app/api/generate/route.ts`, runs once when the client clicks Generate profile. Calls the model
  twice in parallel: `generateObject` with a Zod schema (`lib/schema.ts`) for the structured JSON
  profile, and `generateText` for the Markdown guide. Using a schema here means the JSON is
  always valid, rather than parsing it back out of a free-text reply.
- `lib/prompts.ts`, reads the interview framing and the two synthesis instructions from the
  `SYSTEM_PRIMER`, `PROFILE_INSTRUCTION` and `GUIDE_INSTRUCTION` environment variables (server only).
  `lib/copy.ts` holds the opening question, which is shown to the client on screen and so is not secret.
- The combined download button zips the guide and the profile together client-side with JSZip, no
  server round trip needed for that part.

## Things worth knowing before sending this to a client

- Nothing is saved anywhere between visits. If a client closes the tab mid-interview, that
  conversation is gone, there is no database behind this. If you want submissions saved for
  review rather than relying on the client emailing you the download, that is a further step
  (a small database, or writing to a Google Sheet, or similar) and not yet built in.
- The output is explicitly marked a draft on screen. Review it before it goes anywhere near a
  client-facing brand context.
- Cost is pay-as-you-go through your AI Gateway key, every interview exchange and every generate
  click is a model call. Keep an eye on usage in the Vercel AI Gateway dashboard, particularly
  if this gets shared widely.

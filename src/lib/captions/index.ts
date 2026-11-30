import { templateCaptionGenerator } from "@/lib/captions/template";
import {
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  type CaptionContext,
  type CaptionDraft,
  type CaptionOptions,
  buildUserPrompt,
  parseCaptionJson,
  validateCaption,
} from "@/lib/captions/prompt";

export interface ChatClient {
  complete(system: string, user: string): Promise<string>;
}

export interface CaptionGenerator {
  readonly id: string;
  generate(input: CaptionContext, options?: CaptionOptions): Promise<CaptionDraft[]>;
}

export function createOpenAiChatClient(apiKey: string, model: string): ChatClient {
  return {
    async complete(system, user) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`Caption model request failed (${response.status}).`);
      }
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim()) throw new Error("Caption model returned an empty response.");
      return text;
    },
  };
}

export class LlmCaptionGenerator implements CaptionGenerator {
  readonly id: string;

  constructor(
    private readonly chat: ChatClient,
    id = "openai",
  ) {
    this.id = id;
  }

  async generate(ctx: CaptionContext, options?: CaptionOptions): Promise<CaptionDraft[]> {
    const blocked = options?.blockedNames ?? [];
    const user = buildUserPrompt(ctx);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const extra = attempt === 0 ? "" : "\n\nThe previous output broke the rules. Return only the JSON object.";
        const raw = await this.chat.complete(SYSTEM_PROMPT, user + extra);
        const parsed = parseCaptionJson(raw);
        if (!parsed) continue;
        const drafts: CaptionDraft[] = parsed.map((item) => ({
          ...item,
          model: this.id,
          promptVersion: PROMPT_VERSION,
        }));
        const valid = drafts.every((item) => validateCaption(item.text, ctx, blocked).ok);
        if (valid) return drafts;
      } catch {
        // One retry, then the template generator.
      }
    }
    const fallback = await templateCaptionGenerator.generate(ctx, options);
    return fallback.map((item) => ({ ...item, model: "template-fallback" }));
  }
}

export function getCaptionGenerator(env: NodeJS.ProcessEnv = process.env): CaptionGenerator {
  const provider = (env.CAPTION_PROVIDER || "template").toLowerCase();
  if (provider === "openai" && env.OPENAI_API_KEY) {
    return new LlmCaptionGenerator(createOpenAiChatClient(env.OPENAI_API_KEY, env.OPENAI_MODEL || "gpt-4o-mini"));
  }
  return templateCaptionGenerator;
}

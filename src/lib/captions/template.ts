import {
  PROMPT_VERSION,
  type CaptionContext,
  type CaptionDraft,
  type CaptionOptions,
  type CaptionStyle,
  pickHashtags,
  stylistHandle,
  validateCaption,
} from "@/lib/captions/prompt";

function servicesLabel(names: string[]): string {
  return names.filter(Boolean).join(" and ") || "the service";
}

function closing(ctx: CaptionContext, tags: string[]): string {
  return [`${ctx.editDisclosure}`, ctx.salonName, ctx.salonPhone, `Book Now: ${ctx.bookingLink}`, tags.join(" ")]
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

function draft(style: CaptionStyle, body: string, ctx: CaptionContext, tags: string[]): string {
  return `${body}\n\n${closing(ctx, tags)}`;
}

export class TemplateCaptionGenerator {
  readonly id = "template";

  async generate(ctx: CaptionContext, options?: CaptionOptions): Promise<CaptionDraft[]> {
    const handle = stylistHandle(ctx.stylistHandle);
    const service = servicesLabel(ctx.serviceNames);
    const who = handle ? `${ctx.stylistDisplayName} (${handle})` : ctx.stylistDisplayName;
    const tags = pickHashtags(ctx.serviceNames, ctx.hashtagPool);
    const bodies: Record<CaptionStyle, string> = {
      warm: `${service} with ${who} at ${ctx.salonName} in ${ctx.city}. Real color, same light, nothing retouched.`,
      short: `${service} by ${who} at ${ctx.salonName}, ${ctx.city}.`,
      expert: `${service} finished in the chair at ${ctx.salonName} in ${ctx.city} with ${who}.`,
    };
    const styles: CaptionStyle[] = ["warm", "short", "expert"];
    const drafts = styles.map((style) => ({
      style,
      text: draft(style, bodies[style], ctx, tags),
      model: this.id,
      promptVersion: PROMPT_VERSION,
    }));
    for (const item of drafts) {
      const check = validateCaption(item.text, ctx, options?.blockedNames ?? []);
      if (!check.ok) {
        throw new Error(`Template caption failed validation: ${check.errors.join(" ")}`);
      }
    }
    return drafts;
  }
}

export const templateCaptionGenerator = new TemplateCaptionGenerator();

import { afterEach, describe, expect, it } from "vitest";
import { LlmCaptionGenerator, getCaptionGenerator, type ChatClient } from "@/lib/captions";
import {
  SYSTEM_PROMPT,
  assertCaptionContext,
  buildUserPrompt,
  clientNamesToBlock,
  validateCaption,
  type CaptionContext,
} from "@/lib/captions/prompt";
import { templateCaptionGenerator } from "@/lib/captions/template";
import { SALON } from "@/lib/salon";

const context: CaptionContext = {
  salonName: SALON.name,
  salonVoice: SALON.voice,
  stylistDisplayName: "Alicia Vega",
  stylistHandle: "hairbyalicia",
  serviceNames: ["Full Balayage"],
  city: SALON.city,
  bookingLink: SALON.bookingUrl,
  salonPhone: SALON.phone,
  editDisclosure: SALON.disclosure,
  hashtagPool: [...SALON.hashtags],
  bannedWords: [...SALON.bannedWords],
  language: "en",
  emojiAllowed: false,
};

describe("caption generator", () => {
  it("writes three valid templates with salon, city, stylist, service, booking link, and disclosure", async () => {
    const drafts = await templateCaptionGenerator.generate(context, { blockedNames: ["Maya"] });
    expect(drafts.map((draft) => draft.style)).toEqual(["warm", "short", "expert"]);
    expect(new Set(drafts.map((draft) => draft.text)).size).toBe(3);
    for (const draft of drafts) {
      expect(draft.model).toBe("template");
      expect(validateCaption(draft.text, context, ["Maya"])).toEqual({ ok: true });
      expect(draft.text).toContain("Salon Sora");
      expect(draft.text).toContain("Boca Raton");
      expect(draft.text).toContain("@hairbyalicia");
      expect(draft.text).toContain("Full Balayage");
      expect(draft.text).toContain(SALON.bookingUrl);
      expect(draft.text).toContain(SALON.phone);
      expect(draft.text).toContain("Book Now:");
      expect(draft.text).toContain(SALON.disclosure);
      expect(draft.text).not.toMatch(/\bMaya\b/);
      expect(draft.text.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0).toBeLessThanOrEqual(5);
    }
  });

  it("rejects client names, extra hashtags, missing disclosure, banned claims, and emoji", () => {
    expect(validateCaption(`Love this for Maya\n${SALON.disclosure}\n${SALON.name}\n${SALON.phone}\nBook Now: ${SALON.bookingUrl}`, context, ["Maya"]).ok).toBe(
      false,
    );
    const tooMany = `${context.editDisclosure}\n${SALON.name}\n${SALON.phone}\nBook Now: ${context.bookingLink}\n@hairbyalicia #SalonSora #BocaRatonHair #BocaRaton #Balayage #Haircut #Gloss`;
    expect(validateCaption(tooMany, context).ok).toBe(false);
    expect(validateCaption(`Guaranteed gloss by @hairbyalicia\n${SALON.disclosure}\n${SALON.name}\n${SALON.phone}\nBook Now: ${SALON.bookingUrl}`, context).ok).toBe(
      false,
    );
    expect(validateCaption(`Soft gloss @hairbyalicia\nBook Now: ${SALON.bookingUrl}`, context).ok).toBe(false);
    expect(validateCaption(`Soft gloss ✨ @hairbyalicia\n${SALON.disclosure}\n${SALON.name}\n${SALON.phone}\nBook Now: ${SALON.bookingUrl}`, context).ok).toBe(false);
  });

  it("keeps client fields out of the prompt", () => {
    expect(SYSTEM_PROMPT).toContain("Never mention");
    expect(SYSTEM_PROMPT).toContain("at most 5 hashtags");
    const prompt = buildUserPrompt(context);
    expect(prompt).toContain("Full Balayage");
    expect(prompt).not.toContain("Maya");
    expect(clientNamesToBlock("Maya", "Alicia Vega")).toEqual(["Maya"]);
    expect(clientNamesToBlock("Alicia", "Alicia Vega")).toEqual([]);
    expect(() => assertCaptionContext({ ...context, firstName: "Maya" } as CaptionContext)).toThrow(/firstName/);
  });

  it("uses a valid model response and falls back after two bad ones", async () => {
    const good = new LlmCaptionGenerator({
      async complete() {
        const samples = await templateCaptionGenerator.generate(context);
        return JSON.stringify({ variants: samples.map((item) => ({ style: item.style, text: item.text })) });
      },
    });
    const used = await good.generate(context, { blockedNames: ["Maya"] });
    expect(used[0]?.model).toBe("openai");

    let calls = 0;
    const badClient: ChatClient = {
      async complete() {
        calls += 1;
        return JSON.stringify({
          variants: [
            { style: "warm", text: "Maya loved it" },
            { style: "short", text: "Maya" },
            { style: "expert", text: "Maya again" },
          ],
        });
      },
    };
    const fallback = await new LlmCaptionGenerator(badClient).generate(context, { blockedNames: ["Maya"] });
    expect(calls).toBe(2);
    expect(fallback[0]?.model).toBe("template-fallback");
    expect(fallback[0]?.text).not.toMatch(/\bMaya\b/);
  });

  it("stays on the template generator when no API key is configured", () => {
    expect(getCaptionGenerator({ CAPTION_PROVIDER: "openai" }).id).toBe("template");
    expect(getCaptionGenerator({ CAPTION_PROVIDER: "template", OPENAI_API_KEY: "sk-test" }).id).toBe("template");
  });
});

afterEach(() => {
  delete process.env.OPENAI_API_KEY;
});

export type LookLayout = "side" | "stacked" | "split";
export type LookShape = "portrait" | "square" | "story" | "landscape";
export type LookOutput = "auto" | "picture" | "video";
export type LookVideoStyle = "reel" | "wipe" | "fade";
export type LookDivider = "line" | "thick" | "none";
export type LookBackground = "solid" | "blur";
export type LookTemplate = "classic" | "clean" | "story" | "salon";
export type LookLabelStyle = "classic" | "modern" | "bubble" | "strong";
export type LookLabelPosition = "bottom" | "top";
export type LookQuality = "standard" | "high";
export type LookVideoSeconds = 5 | 10 | 15;

export type Look = {
  template: LookTemplate;
  layout: LookLayout;
  shape: LookShape;
  labels: boolean;
  beforeLabel: string;
  afterLabel: string;
  labelStyle: LookLabelStyle;
  labelPosition: LookLabelPosition;
  divider: LookDivider;
  dividerColor: string;
  background: LookBackground;
  backgroundColor: string;
  output: LookOutput;
  videoStyle: LookVideoStyle;
  videoSeconds: LookVideoSeconds;
  zoomBefore: number;
  zoomAfter: number;
  offsetBeforeX: number;
  offsetBeforeY: number;
  offsetAfterX: number;
  offsetAfterY: number;
  swapped: boolean;
  watermark: boolean;
  quality: LookQuality;
  split: number;
  enhanceBefore: number;
  enhanceAfter: number;
  cta: string;
};

export const DEFAULT_LOOK: Look = {
  template: "classic",
  layout: "side",
  shape: "portrait",
  labels: true,
  beforeLabel: "Before",
  afterLabel: "After",
  labelStyle: "classic",
  labelPosition: "bottom",
  divider: "line",
  dividerColor: "#1c1614",
  background: "solid",
  backgroundColor: "#1c1614",
  output: "auto",
  videoStyle: "reel",
  videoSeconds: 5,
  zoomBefore: 100,
  zoomAfter: 100,
  offsetBeforeX: 0,
  offsetBeforeY: 0,
  offsetAfterX: 0,
  offsetAfterY: 0,
  swapped: false,
  watermark: false,
  quality: "standard",
  split: 50,
  enhanceBefore: 1,
  enhanceAfter: 1,
  cta: "Contact me to learn more.",
};

export const LOOK_TEMPLATES: Record<LookTemplate, Partial<Look> & { name: string; plain: string }> = {
  classic: { name: "Classic", plain: "Side by side, like a salon post.", layout: "side", shape: "portrait", labels: true, divider: "line", background: "solid" },
  clean: { name: "Clean", plain: "One photo above the other.", layout: "stacked", shape: "portrait", labels: true, divider: "none", background: "solid" },
  story: { name: "Tall", plain: "A tall picture for a story or TikTok.", layout: "stacked", shape: "story", labels: true, divider: "thick", background: "solid" },
  salon: { name: "Salon", plain: "Soft blurred edges around the hair.", layout: "side", shape: "portrait", labels: true, divider: "line", background: "blur" },
};

export const LOOK_COLORS = ["#1c1614", "#ffffff", "#7d2e3a", "#f3eee7"] as const;

export function shapeSize(shape: LookShape, quality: LookQuality = "standard"): { width: number; height: number } {
  const scale = quality === "high" ? 2 : 1;
  switch (shape) {
    case "square":
      return { width: 1080 * scale, height: 1080 * scale };
    case "portrait":
      return { width: 1080 * scale, height: 1350 * scale };
    case "story":
      return { width: 1080 * scale, height: 1920 * scale };
    case "landscape":
      return { width: 1920 * scale, height: 1080 * scale };
    default: {
      const neverShape: never = shape;
      return neverShape;
    }
  }
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

function isLayout(value: unknown): value is LookLayout {
  return value === "side" || value === "stacked" || value === "split";
}
function isShape(value: unknown): value is LookShape {
  return value === "portrait" || value === "square" || value === "story" || value === "landscape";
}
function isOutput(value: unknown): value is LookOutput {
  return value === "auto" || value === "picture" || value === "video";
}
function isVideoStyle(value: unknown): value is LookVideoStyle {
  return value === "reel" || value === "wipe" || value === "fade";
}
function isDivider(value: unknown): value is LookDivider {
  return value === "line" || value === "thick" || value === "none";
}
function isBackground(value: unknown): value is LookBackground {
  return value === "solid" || value === "blur";
}
function isTemplate(value: unknown): value is LookTemplate {
  return value === "classic" || value === "clean" || value === "story" || value === "salon";
}
function isLabelStyle(value: unknown): value is LookLabelStyle {
  return value === "classic" || value === "modern" || value === "bubble" || value === "strong";
}
function isLabelPosition(value: unknown): value is LookLabelPosition {
  return value === "bottom" || value === "top";
}
function isQuality(value: unknown): value is LookQuality {
  return value === "standard" || value === "high";
}
function isVideoSeconds(value: unknown): value is LookVideoSeconds {
  return value === 5 || value === 10 || value === 15;
}

export function parseLook(value: unknown): Look {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const template = isTemplate(record.template) ? record.template : DEFAULT_LOOK.template;
  const preset = LOOK_TEMPLATES[template];
  return {
    template,
    layout: isLayout(record.layout) ? record.layout : (preset.layout ?? DEFAULT_LOOK.layout),
    shape: isShape(record.shape) ? record.shape : (preset.shape ?? DEFAULT_LOOK.shape),
    labels: record.labels === false ? false : true,
    beforeLabel: typeof record.beforeLabel === "string" && record.beforeLabel.trim() ? record.beforeLabel.trim().slice(0, 24) : DEFAULT_LOOK.beforeLabel,
    afterLabel: typeof record.afterLabel === "string" && record.afterLabel.trim() ? record.afterLabel.trim().slice(0, 24) : DEFAULT_LOOK.afterLabel,
    labelStyle: isLabelStyle(record.labelStyle) ? record.labelStyle : DEFAULT_LOOK.labelStyle,
    labelPosition: isLabelPosition(record.labelPosition) ? record.labelPosition : DEFAULT_LOOK.labelPosition,
    divider: isDivider(record.divider) ? record.divider : (preset.divider ?? DEFAULT_LOOK.divider),
    dividerColor: color(record.dividerColor, DEFAULT_LOOK.dividerColor),
    background: isBackground(record.background) ? record.background : (preset.background ?? DEFAULT_LOOK.background),
    backgroundColor: color(record.backgroundColor, DEFAULT_LOOK.backgroundColor),
    output: isOutput(record.output) ? record.output : DEFAULT_LOOK.output,
    videoStyle: isVideoStyle(record.videoStyle) ? record.videoStyle : DEFAULT_LOOK.videoStyle,
    videoSeconds: isVideoSeconds(record.videoSeconds) ? record.videoSeconds : DEFAULT_LOOK.videoSeconds,
    zoomBefore: clamp(record.zoomBefore, 50, 200, DEFAULT_LOOK.zoomBefore),
    zoomAfter: clamp(record.zoomAfter, 50, 200, DEFAULT_LOOK.zoomAfter),
    offsetBeforeX: clamp(record.offsetBeforeX, -40, 40, 0),
    offsetBeforeY: clamp(record.offsetBeforeY, -40, 40, 0),
    offsetAfterX: clamp(record.offsetAfterX, -40, 40, 0),
    offsetAfterY: clamp(record.offsetAfterY, -40, 40, 0),
    swapped: record.swapped === true,
    watermark: record.watermark === true,
    quality: isQuality(record.quality) ? record.quality : DEFAULT_LOOK.quality,
    split: clamp(record.split, 20, 80, DEFAULT_LOOK.split),
    enhanceBefore: clamp(record.enhanceBefore, 0.85, 1.2, 1),
    enhanceAfter: clamp(record.enhanceAfter, 0.85, 1.2, 1),
    cta: typeof record.cta === "string" && record.cta.trim() ? record.cta.trim().slice(0, 80) : DEFAULT_LOOK.cta,
  };
}

export function applyTemplate(template: LookTemplate, current: Look = DEFAULT_LOOK): Look {
  return parseLook({ ...current, ...LOOK_TEMPLATES[template], template });
}

export function resetFraming(look: Look): Look {
  return parseLook({
    ...look,
    zoomBefore: 100,
    zoomAfter: 100,
    offsetBeforeX: 0,
    offsetBeforeY: 0,
    offsetAfterX: 0,
    offsetAfterY: 0,
  });
}

export function chosenOutput(look: Look, bothVideos: boolean): "picture" | "video" {
  if (look.output === "picture") return "picture";
  if (look.output === "video") return "video";
  return bothVideos ? "video" : "picture";
}

export function outputPlain(output: "picture" | "video"): string {
  return output === "video" ? "Short video" : "Picture";
}

export function parseLookHistory(value: unknown): Look[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-12).map((item) => parseLook(item));
}

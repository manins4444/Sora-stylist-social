export type LookLayout = "side" | "stacked" | "split";
export type LookShape = "portrait" | "square" | "story" | "landscape";
export type LookOutput = "auto" | "picture" | "video";
export type LookVideoStyle = "reel" | "wipe" | "fade";
export type LookDivider = "line" | "thick" | "none";
export type LookBackground = "solid" | "blur";
export type LookTemplate = "classic" | "clean" | "story" | "salon";

export type Look = {
  template: LookTemplate;
  layout: LookLayout;
  shape: LookShape;
  labels: boolean;
  beforeLabel: string;
  afterLabel: string;
  divider: LookDivider;
  background: LookBackground;
  output: LookOutput;
  videoStyle: LookVideoStyle;
};

export const DEFAULT_LOOK: Look = {
  template: "classic",
  layout: "side",
  shape: "portrait",
  labels: true,
  beforeLabel: "Before",
  afterLabel: "After",
  divider: "line",
  background: "solid",
  output: "auto",
  videoStyle: "reel",
};

export const LOOK_TEMPLATES: Record<LookTemplate, Partial<Look> & { name: string; plain: string }> = {
  classic: { name: "Classic", plain: "Side by side, like a salon post.", layout: "side", shape: "portrait", labels: true, divider: "line", background: "solid" },
  clean: { name: "Clean", plain: "One photo above the other.", layout: "stacked", shape: "portrait", labels: true, divider: "none", background: "solid" },
  story: { name: "Tall", plain: "A tall picture for a story or TikTok.", layout: "stacked", shape: "story", labels: true, divider: "thick", background: "solid" },
  salon: { name: "Salon", plain: "Soft blurred edges around the hair.", layout: "side", shape: "portrait", labels: true, divider: "line", background: "blur" },
};

export function shapeSize(shape: LookShape): { width: number; height: number } {
  switch (shape) {
    case "square":
      return { width: 1080, height: 1080 };
    case "portrait":
      return { width: 1080, height: 1350 };
    case "story":
      return { width: 1080, height: 1920 };
    case "landscape":
      return { width: 1920, height: 1080 };
    default: {
      const neverShape: never = shape;
      return neverShape;
    }
  }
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
    divider: isDivider(record.divider) ? record.divider : (preset.divider ?? DEFAULT_LOOK.divider),
    background: isBackground(record.background) ? record.background : (preset.background ?? DEFAULT_LOOK.background),
    output: isOutput(record.output) ? record.output : DEFAULT_LOOK.output,
    videoStyle: isVideoStyle(record.videoStyle) ? record.videoStyle : DEFAULT_LOOK.videoStyle,
  };
}

export function applyTemplate(template: LookTemplate, current: Look = DEFAULT_LOOK): Look {
  return parseLook({ ...current, ...LOOK_TEMPLATES[template], template });
}

export function chosenOutput(look: Look, bothVideos: boolean): "picture" | "video" {
  if (look.output === "picture") return "picture";
  if (look.output === "video") return bothVideos ? "video" : "picture";
  return bothVideos ? "video" : "picture";
}

export function outputPlain(output: "picture" | "video"): string {
  return output === "video" ? "Short video" : "Picture";
}

export type ShareOptionId =
  | "caption"
  | "cta"
  | "look"
  | "shape"
  | "layout"
  | "labels"
  | "words"
  | "wordStyle"
  | "wordPlace"
  | "moveBefore"
  | "moveAfter"
  | "zoom"
  | "divider"
  | "background"
  | "swap"
  | "undo"
  | "reset"
  | "light"
  | "salonName"
  | "remember"
  | "quality"
  | "compare"
  | "pictureOrVideo"
  | "videoChange"
  | "videoLength"
  | "privateLink"
  | "save"
  | "connections"
  | "tiktokHelp";

export type ShareGroupId = "words" | "look" | "size" | "position" | "save";

export type ShareOption = {
  id: ShareOptionId;
  label: string;
  help: string;
};

export type ShareGroup = {
  id: ShareGroupId;
  label: string;
  help: string;
  options: ShareOptionId[];
};

export const SHARE_OPTIONS: ShareOption[] = [
  { id: "caption", label: "Change the words", help: "These words go with the picture. You can pick other words or type your own." },
  { id: "cta", label: "Change the closing line", help: "Every post ends with a short line that asks people to get in touch. Contact me to learn more is already picked." },
  { id: "look", label: "Change the look", help: "This changes the overall style of the finished picture." },
  { id: "shape", label: "Change the size", help: "This changes whether the picture is tall, square, or wide." },
  { id: "layout", label: "Change how the photos sit", help: "This puts the photos side by side, one above the other, or split down the middle." },
  { id: "labels", label: "Show or hide Before and After", help: "This turns the Before and After words on or off." },
  { id: "words", label: "Change the Before and After words", help: "Type the words you want on each photo, then save them." },
  { id: "wordStyle", label: "Change how the words look", help: "Classic words are plain. Soft words sit in a rounded label." },
  { id: "wordPlace", label: "Move the words", help: "Put the Before and After words at the top or the bottom." },
  { id: "moveBefore", label: "Move the before photo", help: "Drag the before photo until the hair sits where you want it." },
  { id: "moveAfter", label: "Move the after photo", help: "Drag the after photo until the hair sits where you want it." },
  { id: "zoom", label: "Make a photo bigger or smaller", help: "Zoom in to see the hair closer, or start the size over." },
  { id: "divider", label: "Change the line between photos", help: "This changes the color of the line between the two photos." },
  { id: "background", label: "Change the background", help: "This changes what sits behind the photos." },
  { id: "swap", label: "Swap the two photos", help: "This switches which photo is on the before side and which is on the after side." },
  { id: "undo", label: "Undo the last change", help: "This puts back the look from just before your last change." },
  { id: "reset", label: "Start the look over", help: "This returns the picture to the usual salon look." },
  { id: "light", label: "Even the light", help: "This makes the light and framing match on both photos. It does not change the hair." },
  { id: "salonName", label: "Show or hide the salon name", help: "This turns the salon name on the picture on or off." },
  { id: "remember", label: "Remember this look", help: "Next time, the app will start with this same look." },
  { id: "quality", label: "Change the picture quality", help: "Higher quality makes a larger file. Standard quality is fine for most posts." },
  { id: "compare", label: "Slide to compare", help: "Drag across the picture to see the before and after." },
  { id: "pictureOrVideo", label: "Make a picture or a short video", help: "A picture is one still image. A short video moves from before to after." },
  { id: "videoChange", label: "Change how the video moves", help: "A wipe slides from before to after. A fade slowly changes from one photo to the other." },
  { id: "videoLength", label: "Change how long the video is", help: "Choose 5, 10, or 15 seconds." },
  { id: "privateLink", label: "Copy a private link", help: "This copies a link you can send. It stops working if the client takes consent back." },
  { id: "save", label: "Save a copy", help: "Save the finished picture, the video, or one of the two photos to this phone." },
  { id: "connections", label: "Connect Instagram, Facebook, or TikTok", help: "Connect an account once so the app can post for you." },
  { id: "tiktokHelp", label: "I need a TikTok account", help: "This opens a short guide for making a TikTok account." },
];

export const SHARE_GROUPS: ShareGroup[] = [
  {
    id: "words",
    label: "Words",
    help: "Change the post words, the closing line, or the Before and After labels.",
    options: ["caption", "cta", "labels", "words", "wordStyle", "wordPlace"],
  },
  {
    id: "look",
    label: "Look",
    help: "Change the style, line, background, light, or whether this is a picture or a short video.",
    options: ["look", "divider", "background", "salonName", "light", "quality", "pictureOrVideo", "videoChange", "videoLength", "remember", "undo", "reset"],
  },
  {
    id: "size",
    label: "Size",
    help: "This changes whether the picture is tall, square, or wide.",
    options: ["shape"],
  },
  {
    id: "position",
    label: "Photo position",
    help: "Move, zoom, swap, or compare the two photos.",
    options: ["layout", "moveBefore", "moveAfter", "zoom", "swap", "compare"],
  },
  {
    id: "save",
    label: "Save or send a link",
    help: "Save a copy, copy a private link, or connect an account.",
    options: ["save", "privateLink", "connections", "tiktokHelp"],
  },
];

export function shareOption(id: ShareOptionId): ShareOption {
  const found = SHARE_OPTIONS.find((option) => option.id === id);
  if (!found) return SHARE_OPTIONS[0]!;
  return found;
}

export function shareGroup(id: ShareGroupId): ShareGroup {
  const found = SHARE_GROUPS.find((group) => group.id === id);
  if (!found) return SHARE_GROUPS[0]!;
  return found;
}

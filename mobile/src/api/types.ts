export type SessionRole = "stylist" | "manager";

export type SessionInfo = {
  name: string;
  staffCode: string;
  role: SessionRole;
  needsOnboarding?: boolean;
};

export type CaptionCard = {
  id: string;
  style: string;
  text: string;
  chosen: boolean;
};

export type CaptureMediaType = "image" | "video";
export type CaptureStep = "before" | "consent" | "after" | "caption" | "share" | "shared" | "declined" | "withdrawn";
export type ConsentState = "none" | "granted" | "declined" | "withdrawn";
export type Likeness = "face" | "back_of_head";

export type CaptureView = {
  appointmentId: string;
  clientFirstName: string;
  serviceName: string;
  timeLabel: string;
  step: CaptureStep;
  consent: ConsentState;
  manualTakedown: boolean;
  honestEdit: boolean;
  beforeVersion: string | null;
  afterVersion: string | null;
  compositeVersion: string | null;
  beforeMediaType: CaptureMediaType | null;
  afterMediaType: CaptureMediaType | null;
  beforePosterVersion: string | null;
  afterPosterVersion: string | null;
  reelVersion: string | null;
  variants: CaptionCard[];
  chosenText: string | null;
  shareStatus: string | null;
  look?: {
    template: string;
    layout: string;
    shape: string;
    labels: boolean;
    beforeLabel: string;
    afterLabel: string;
    divider: string;
    background: string;
    output: string;
    videoStyle: string;
    zoomBefore?: number;
    zoomAfter?: number;
    offsetBeforeX?: number;
    offsetBeforeY?: number;
    offsetAfterX?: number;
    offsetAfterY?: number;
    swapped?: boolean;
    watermark?: boolean;
    cta?: string;
    labelStyle?: string;
    labelPosition?: string;
    quality?: string;
  };
  output?: "picture" | "video";
  contact?: { salonName: string; phone: string; phoneTel: string; bookingUrl: string; stylistName?: string };
};

export type SocialStatus = {
  instagramReady: boolean;
  tiktokReady: boolean;
  facebookReady: boolean;
  instagram: { platform: string; username: string } | null;
  tiktok: { platform: string; username: string } | null;
  facebook: { platform: string; username: string } | null;
  meevo: { connected: boolean; ready: boolean; message: string };
  suggestedTikTokUsername: string;
};

export type DashboardReport = {
  posts: number;
  lastWeekPosts: number;
  likes: number | null;
  comments: number | null;
  views: number | null;
  shares: number | null;
  engagementReady: boolean;
  tips: string[];
  comparedWithSalon: boolean;
  notices: { id: string; title: string; body: string; href?: string; createdAt: string }[];
  notifyChannel: string;
  weeklyOptOut: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
};

export type TodayCard = {
  id: string;
  time: string;
  name: string;
  service: string;
  status: string;
  hasBefore: boolean;
  shared: boolean;
  upNext: boolean;
  due: boolean;
};

export type TodayBook = {
  label: string;
  stylistName: string;
  staffCode: string;
  role: SessionRole;
  services: string[];
  upcoming: TodayCard[];
  appointments: TodayCard[];
  currentVisit: { appointmentId: string; clientFirstName: string; serviceName: string } | null;
  shareReminder: { appointmentId: string; title: string; body: string } | null;
};

export type CapturedMedia = {
  uri: string;
  mimeType: string;
  fileName: string;
  kind: "image" | "video";
};

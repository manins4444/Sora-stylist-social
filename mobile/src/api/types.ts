export type SessionRole = "stylist" | "manager";

export type SessionInfo = {
  name: string;
  staffCode: string;
  role: SessionRole;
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
};

export type CapturedMedia = {
  uri: string;
  mimeType: string;
  fileName: string;
  kind: "image" | "video";
};

import type { ConsentState, CaptureStep } from "@/lib/consent/policy";

export type CaptionCard = {
  id: string;
  style: string;
  text: string;
  chosen: boolean;
};

export type CaptureMediaType = "image" | "video";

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
  look: {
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
    cta: string;
  };
  output: "picture" | "video";
  contact: { salonName: string; phone: string; phoneTel: string; bookingUrl: string; stylistName: string };
};

export class ActionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

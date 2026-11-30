import type { ParsedAppointment } from "@/lib/booking/csv-import";

export type CanonicalAppointment = {
  externalId: string;
  stylistName: string;
  serviceName: string;
  clientFirstName: string;
  clientExternalId: string | null;
  startAt: Date;
  status: ParsedAppointment["status"];
  provider: string;
};

export type ConnectionStatus = { ok: boolean; message: string };

export interface BookingConnector {
  readonly provider: string;
  connect(): Promise<ConnectionStatus>;
  listAppointments(args: { from: Date; to: Date }): Promise<CanonicalAppointment[]>;
}

export class CsvReportConnector implements BookingConnector {
  readonly provider = "csv";

  constructor(private readonly rows: CanonicalAppointment[]) {}

  async connect(): Promise<ConnectionStatus> {
    return { ok: true, message: "Appointment report loaded." };
  }

  async listAppointments(args: { from: Date; to: Date }): Promise<CanonicalAppointment[]> {
    return this.rows.filter((row) => row.startAt >= args.from && row.startAt < args.to);
  }
}

/**
 * Meevo's public API is not connected. Credentials, the subscriber agreement,
 * and webhook permission are still outstanding. CSV import is the live path.
 */
export class MeevoApiConnector implements BookingConnector {
  readonly provider = "meevo";

  constructor(
    private readonly creds: { clientId?: string; clientSecret?: string; tenantId?: string; locationId?: string } = {},
  ) {}

  async connect(): Promise<ConnectionStatus> {
    if (!this.creds.clientId || !this.creds.clientSecret) {
      return { ok: false, message: "Meevo API credentials are not configured." };
    }
    return {
      ok: false,
      message: "Meevo API adapter is a stub. Import a Meevo appointment report (CSV or XLSX) until API access is approved.",
    };
  }

  async listAppointments(): Promise<CanonicalAppointment[]> {
    throw new Error("Meevo API adapter is not implemented. Import a Meevo appointment report (CSV or XLSX) instead.");
  }
}

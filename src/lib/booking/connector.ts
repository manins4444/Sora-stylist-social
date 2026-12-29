import type { ParsedAppointment } from "@/lib/booking/csv-import";
import { listMeevoAppointments, meevoConfig, meevoRequirements } from "@/lib/booking/meevo";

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
 * Read-only Meevo Public API. Credentials come from the salon server, never from a stylist password.
 * CSV import stays available when the official App ID is not issued yet.
 */
export class MeevoApiConnector implements BookingConnector {
  readonly provider = "meevo";

  async connect(): Promise<ConnectionStatus> {
    const config = meevoConfig();
    if (!config) return { ok: false, message: meevoRequirements() };
    try {
      await listMeevoAppointments(config, new Date(), new Date(Date.now() + 60_000));
      return { ok: true, message: "Meevo appointments are connected. This connection is read-only." };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Meevo could not be reached." };
    }
  }

  async listAppointments(args: { from: Date; to: Date }): Promise<CanonicalAppointment[]> {
    const config = meevoConfig();
    if (!config) throw new Error("Meevo API credentials are not configured. Import a Meevo appointment report instead.");
    return listMeevoAppointments(config, args.from, args.to);
  }
}

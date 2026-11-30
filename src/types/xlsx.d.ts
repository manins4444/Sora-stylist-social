declare module "xlsx" {
  export function read(data: Buffer | Uint8Array, opts?: Record<string, unknown>): WorkBook;
  export const utils: {
    sheet_to_json<T = unknown>(sheet: WorkSheet, opts?: Record<string, unknown>): T[];
    book_new(): WorkBook;
    aoa_to_sheet(data: unknown[][]): WorkSheet;
    book_append_sheet(workbook: WorkBook, sheet: WorkSheet, name: string): void;
  };
  export function write(workbook: WorkBook, opts?: Record<string, unknown>): Buffer;
  export interface WorkBook {
    SheetNames: string[];
    Sheets: Record<string, WorkSheet>;
  }
  export interface WorkSheet {
    [key: string]: unknown;
  }
}

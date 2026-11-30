import { ImportForm } from "@/components/AdminForms";

export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <main>
      <h2>Import a Meevo report</h2>
      <p className="muted">
        Upload the appointment export as CSV or Excel. Only the client&apos;s first name is kept. Match employees to stylists
        already on the list.
      </p>
      <ImportForm />
    </main>
  );
}

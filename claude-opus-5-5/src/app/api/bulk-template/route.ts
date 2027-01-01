import { buildBulkTemplate } from "@/lib/domain/bulk";

// Public by design: a blank spreadsheet template with no data in it.
export async function GET() {
  const body = await buildBulkTemplate();
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="bulk-booking-template.xlsx"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}

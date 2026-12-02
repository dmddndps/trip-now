export async function GET() {
  return Response.json(
    { ok: true, status: "healthy" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() {
  return Response.json({
    status: "ok",
    application: "academic-tm",
    version: "0.2.0",
  });
}

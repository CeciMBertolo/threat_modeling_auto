export async function GET(request: Request) {
  return Response.json({
    status: "ok",
    application: "academic-tm",
    version: "0.2.0",
  });
}

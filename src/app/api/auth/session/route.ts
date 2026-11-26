import { currentUser } from "@/server/security/auth";
export async function GET(request: Request) {
  const user = await currentUser();
  const authenticated = Boolean(user);
  return Response.json(
    { authenticated, user },
    {
      status: authenticated ? 200 : 401,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

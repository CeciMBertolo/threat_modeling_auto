import { z } from "zod";
import { login, sameOrigin } from "@/server/security/auth";
import { body, errorResponse } from "@/server/security/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const input = z
      .object({
        email: z.email().max(200),
        password: z.string().min(1).max(200),
      })
      .parse(await body(request, 1000));
    await login(input.email, input.password);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

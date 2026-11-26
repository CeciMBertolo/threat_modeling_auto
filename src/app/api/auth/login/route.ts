import { z } from "zod";
import { login, sameOrigin } from "@/server/security/auth";
import { body, errorResponse } from "@/server/security/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const input = z
      .object({
        username: z
          .string()
          .trim()
          .regex(/^[a-zA-Z0-9_.-]{3,64}$/),
        password: z.string().min(1).max(200),
      })
      .parse(await body(request, 1000));
    await login(input.username, input.password);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

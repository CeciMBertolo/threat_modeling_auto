import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import { endSession } from "../src/shared/end-session";

async function withServer(
  handler: RequestListener,
  run: (url: string) => Promise<void>,
) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  try {
    await run(`http://127.0.0.1:${address.port}/api/auth/logout`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("sign-out waits for an explicit POST revocation acknowledgment", async () => {
  await withServer(
    (req, res) => {
      assert.equal(req.method, "POST");
      assert.equal(req.url, "/api/auth/logout");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
    },
    async (url) => {
      await endSession(url);
    },
  );
});

test("HTML proxy errors and false acknowledgments do not masquerade as logout", async () => {
  for (const [status, body] of [
    [502, "<html>Bad Gateway</html>"],
    [200, '{"ok":false}'],
    [403, '{"error":"Origin"}'],
  ] as const) {
    await withServer(
      (_req, res) => {
        res.writeHead(status);
        res.end(body);
      },
      async (url) => {
        await assert.rejects(endSession(url), /no confirmó el cierre/);
      },
    );
  }
});

test("a dropped connection produces a useful failure that can be retried", async () => {
  let calls = 0;
  await withServer(
    (_req, res) => {
      if (++calls === 1) res.destroy();
      else {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end('{"ok":true}');
      }
    },
    async (url) => {
      await assert.rejects(endSession(url), /Volvé a intentarlo/);
      await endSession(url);
      assert.equal(calls, 2);
    },
  );
});

test("an unresponsive logout endpoint has a bounded wait", async () => {
  await withServer(
    () => {},
    async (url) => {
      await assert.rejects(endSession(url, 50), /No pudimos contactar/);
    },
  );
});

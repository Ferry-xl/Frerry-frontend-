// Standalone mock backend: serves the MSW handlers over real HTTP so the
// Next.js server (proxy, route handlers, server components) can call it.
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { getResponse } from "msw";
import { createHandlers } from "./handlers";

const port = Number(process.env.MOCK_API_PORT ?? 9090);
const handlers = createHandlers({ base: "*/v1", strict: true });
// Small delay so loading states are visible in development.
const latencyMs = Number(process.env.MOCK_LATENCY_MS ?? 150);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? `localhost:${port}`}`);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v !== undefined) headers.set(k, v);
    }
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const request = new Request(url, {
      method: req.method,
      headers,
      body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
      // @ts-expect-error Node fetch needs duplex for streamed bodies.
      duplex: hasBody ? "half" : undefined,
    });

    if (latencyMs) await new Promise((r) => setTimeout(r, latencyMs));
    const response = await getResponse(handlers, request);
    if (!response) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "not_found", message: `No mock for ${req.method} ${url.pathname}` }));
      return;
    }
    res.statusCode = response.status;
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie") res.setHeader(name, value);
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) res.setHeader("Set-Cookie", cookies);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ code: "mock_error", message: "Mock server error." }));
  }
});

server.listen(port, () => console.log(`Relay mock API on http://localhost:${port}/v1`));

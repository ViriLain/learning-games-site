/** Cloudflare Worker entry point. */
import handler from "vinext/server/app-router-entry";

/**
 * Only what the request handler actually consumes. `.openai/hosting.json`
 * leaves D1 and R2 unset, so no other binding exists at runtime; declaring one
 * here would just be a type that lies.
 */
interface Env {
  ASSETS?: {
    fetch(request: Request): Promise<Response> | Response;
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/**
 * Safe for a static, form-free site: none of these can change how a page
 * renders. A Content-Security-Policy is deliberately not set here — Next's RSC
 * runtime injects inline script, so a policy needs nonce plumbing and a real
 * browser verification pass before it can ship.
 */
const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

const worker = {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const response = await handler.fetch(request, env, ctx);
    const headers = new Headers(response.headers);

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(name, value);
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};

export default worker;

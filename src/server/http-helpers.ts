import type { IncomingMessage, ServerResponse } from 'node:http';

export function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  const content = JSON.stringify(body);
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(content),
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  response.end(content);
}

/** What a mutating request must carry: an expected origin, the session token, and JSON. */
export type MutationGuard = {
  expectedOrigins: ReadonlySet<string>;
  sessionToken?: string;
};

/**
 * Checks a mutating request and reads its JSON body. Sends the error response
 * itself and returns undefined when the request is refused.
 */
export async function readMutation(
  request: IncomingMessage,
  response: ServerResponse,
  guard: MutationGuard,
  maxBytes: number,
): Promise<{ body: unknown } | undefined> {
  const origin = request.headers.origin;
  if (
    !origin ||
    !guard.expectedOrigins.has(origin) ||
    !guard.sessionToken ||
    request.headers['x-workspace-token'] !== guard.sessionToken ||
    request.headers['content-type']?.split(';')[0] !== 'application/json'
  ) {
    sendJson(response, 403, { error: 'request-not-allowed' });
    return undefined;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBytes) {
      sendJson(response, 413, { error: 'too-large' });
      return undefined;
    }
    chunks.push(bytes);
  }
  try {
    return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    sendJson(response, 400, { error: 'invalid-json' });
    return undefined;
  }
}

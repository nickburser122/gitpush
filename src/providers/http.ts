export class Expired extends Error {
  constructor() {
    super("Token expired or revoked. Sign in again.");
  }
}
export class ProviderError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
export async function request<T>(
  method: Method,
  url: string,
  {
    token,
    body,
    onHeaders,
  }: { token: string; body?: unknown; onHeaders?: (headers: Headers) => void },
): Promise<T> {
  const hub = url.startsWith("https://api.github.com/");
  if (!hub && !url.startsWith("https://gitlab.com/api/v4/"))
    throw Error("Unknown provider.");
  if (!token.trim()) throw Error("Enter your access token.");
  const r = await fetch(url, {
    method,
    headers: {
      ...(token.startsWith("Bearer ") && !hub
        ? { Authorization: token }
        : hub
          ? { Authorization: `Bearer ${token}` }
          : { "PRIVATE-TOKEN": token }),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(60000),
  }).catch(() => {
    throw Error(
      "Could not reach the provider. Check your network and fetch origin before retrying a write.",
    );
  });
  const h = r.headers;
  if (r.status === 401) throw new Expired();
  if (
    r.status === 429 ||
    (r.status === 403 &&
      (h.get("x-ratelimit-remaining") === "0" || h.has("retry-after")))
  ) {
    const retry = h.get("retry-after"),
      reset = Number(h.get("x-ratelimit-reset"));
    const seconds = Math.max(
      1,
      Math.ceil(
        (retry
          ? Number(retry) || (Date.parse(retry) - Date.now()) / 1000
          : reset
            ? reset - Date.now() / 1000
            : 60) || 60,
      ),
    );
    throw Error(
      `Provider rate limit reached. Wait ${seconds} seconds before retrying.`,
    );
  }
  if (r.status === 404)
    throw new ProviderError(
      404,
      "Repository or resource not found, or your token cannot see this private repository. Check the path and access.",
    );
  if (r.ok && method === "HEAD") return h as T;
  if (r.status === 204) return undefined as T;
  const json = (await r.json().catch(() => null)) as {
    errors?: (string | { message?: string; type?: string })[];
    message?: unknown;
  } | null;
  if (!r.ok || !json || json.errors?.length) {
    const first = json?.errors?.[0];
    const raw =
      (typeof first === "string" ? first : first?.message) || json?.message;
    if (
      r.status === 413 &&
      (typeof raw !== "string" || !/payload cannot be larger than/i.test(raw))
    )
      throw Error(
        "Provider rejected the request size. Select fewer files and review again.",
      );
    if (
      typeof raw === "string" &&
      /secondary rate limit|rate limit exceeded/i.test(raw)
    )
      throw Error(
        "Provider rate limit reached. Wait at least 60 seconds and check your remaining quota.",
      );
    const msg =
      typeof raw === "string"
        ? raw
            .split(token.replace(/^Bearer /, ""))
            .join("[redacted]")
            .slice(0, 260)
        : "Provider rejected the request.";
    throw new ProviderError(
      r.status,
      msg +
        (method === "GET"
          ? " Check access and try again."
          : " Fetch origin before retrying."),
      typeof first === "object" ? first?.type : undefined,
    );
  }
  onHeaders?.(h);
  return json as T;
}
export function validateRepo(repo: string, hub: boolean) {
  const parts = repo.split("/");
  if (
    parts.length < 2 ||
    (hub && parts.length !== 2) ||
    parts.some((p) => !/^[-\w.]+$/.test(p) || /^\.+$/.test(p))
  )
    throw Error("Enter a valid repository path.");
}

// Some hosts suppress pagination headers; only then infer from a full page.
export async function paged<T>(url: string, token: string, size = 100) {
  let more: boolean | undefined;
  const entries = await request<T[]>("GET", url, {
    token,
    onHeaders(headers) {
      if (headers.has("x-next-page")) more = !!headers.get("x-next-page");
      else if (headers.has("link"))
        more = /rel="next"/.test(headers.get("link")!);
    },
  });
  return { entries, hasMore: more ?? entries.length === size };
}

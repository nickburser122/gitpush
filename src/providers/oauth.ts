export const client = process.env.NEXT_PUBLIC_GITLAB_CLIENT_ID;
const url64 = (a: Uint8Array) =>
  btoa(String.fromCharCode(...a))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export async function authorize() {
  if (!client)
    throw Error("GitLab OAuth is not configured for this deployment.");
  const popup = window.open(
    "about:blank",
    "_blank",
    "popup,width=540,height=700",
  );
  if (!popup) throw Error("Allow popups to continue.");
  const state = url64(crypto.getRandomValues(new Uint8Array(32))),
    verifier = url64(crypto.getRandomValues(new Uint8Array(64))),
    redirect_uri = location.origin + "/oauth.html";
  try {
    const challenge = url64(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(verifier),
        ),
      ),
    );
    const code = await new Promise<string>((resolve, reject) => {
      function done(code?: string) {
        clearInterval(timer);
        window.removeEventListener("message", receive);
        if (code) resolve(code);
        else reject(Error("Sign-in cancelled, expired or invalid."));
      }
      function receive(e: MessageEvent) {
        if (
          e.source !== popup ||
          e.origin !== location.origin ||
          e.data?.type !== "gitpush-auth"
        )
          return;
        done(e.data.state === state ? e.data.code : undefined);
      }
      const start = Date.now(),
        timer = setInterval(() => {
          if (popup.closed || Date.now() - start > 180000) done();
        }, 500);
      window.addEventListener("message", receive);
      popup.location.href =
        "https://gitlab.com/oauth/authorize?" +
        new URLSearchParams({
          client_id: client!,
          redirect_uri,
          response_type: "code",
          scope: "api",
          state,
          code_challenge: challenge,
          code_challenge_method: "S256",
        });
    });
    popup.close();
    const result = await fetch("https://gitlab.com/oauth/token", {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
      body: new URLSearchParams({
        client_id: client,
        code,
        grant_type: "authorization_code",
        redirect_uri,
        code_verifier: verifier,
      }),
    });
    const data = await result.json();
    if (
      !result.ok ||
      !data.access_token ||
      !data.scope?.split(" ").includes("api")
    )
      throw Error(
        "GitLab authorization failed. Check the redirect URI and api scope.",
      );
    return "Bearer " + data.access_token;
  } finally {
    popup.close();
  }
}

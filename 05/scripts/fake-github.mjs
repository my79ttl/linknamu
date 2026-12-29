// E2E 테스트용 가짜 GitHub. 실제 GitHub처럼 state를 돌려주고 PKCE, client_secret, 일회용 code를 검사한다.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const USERS = { alice: 1001, bob: 1002 };
const AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="teal"/></svg>`;

export function startFakeGitHub({ port, clientId, clientSecret }) {
  const codes = new Map(); // code → { login, challenge, redirectUri }
  const tokens = new Map(); // token → login
  const base = `http://localhost:${port}`;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, base);
    const json = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };

    if (url.pathname === "/login/oauth/authorize") {
      const q = url.searchParams;
      if (q.get("client_id") !== clientId || q.get("code_challenge_method") !== "S256") return json(400, { error: "bad_request" });
      const back = (params) => {
        const to = new URL(q.get("redirect_uri"));
        for (const [k, v] of Object.entries({ ...params, state: q.get("state") })) to.searchParams.set(k, v);
        return to.href.replaceAll("&", "&amp;");
      };
      const links = Object.keys(USERS).map((login) => {
        const code = randomUUID();
        codes.set(code, { login, challenge: q.get("code_challenge"), redirectUri: q.get("redirect_uri") });
        return `<p><a href="${back({ code })}">${login}</a></p>`;
      });
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(`<h1>Fake GitHub</h1>${links.join("")}<p><a href="${back({ error: "access_denied" })}">cancel</a></p>`);
    }

    if (url.pathname === "/login/oauth/access_token" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const p = new URLSearchParams(body);
      const grant = codes.get(p.get("code"));
      codes.delete(p.get("code"));
      const ok =
        grant &&
        p.get("client_id") === clientId &&
        p.get("client_secret") === clientSecret &&
        p.get("redirect_uri") === grant.redirectUri &&
        createHash("sha256").update(p.get("code_verifier") ?? "").digest("base64url") === grant.challenge;
      if (!ok) return json(200, { error: "bad_verification_code" });
      const token = randomUUID();
      tokens.set(token, grant.login);
      return json(200, { access_token: token, scope: "", token_type: "bearer" });
    }

    if (url.pathname === "/user") {
      const login = tokens.get(req.headers.authorization?.replace("Bearer ", ""));
      if (!login) return json(401, { message: "Bad credentials" });
      return json(200, { id: USERS[login], login, avatar_url: `${base}/avatar.svg` });
    }

    if (url.pathname === "/avatar.svg") {
      res.writeHead(200, { "content-type": "image/svg+xml" });
      return res.end(AVATAR);
    }
    json(404, { message: "Not Found" });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => resolve({ url: base, close: () => server.close() }));
  });
}

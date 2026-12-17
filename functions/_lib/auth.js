/*
  Admin security check (server side).

  Cloudflare Access login ke baad har request ke saath ek signed token
  (JWT) aata hai. Yahan hum khud verify karte hain ki:
    1. token Cloudflare ne hi sign kiya hai (public keys se),
    2. token expire nahi hua,
    3. token isi Access app ka hai (AUD),
    4. email allowed list mein hai.
  Kuch bhi missing / galat ho toh request reject — "fail closed".

  Cloudflare Pages settings mein ye variables chahiye:
    ACCESS_TEAM_DOMAIN  e.g. "neerajvfx.cloudflareaccess.com"
    ACCESS_AUD          Access app ka "Application Audience (AUD) Tag"
                        (ek se zyada ho toh comma se alag karo)
    ADMIN_EMAILS        allowed email(s), comma se alag

  Local testing: .dev.vars file mein DEV_ADMIN_BYPASS=true — ye sirf
  localhost / 127.0.0.1 par kaam karta hai, live site par kabhi nahi.
*/

/* Default settings (secret nahi hain — Cloudflare variables inhe badal sakte hain) */
const DEFAULTS = {
    team: "summer-frog-e146.cloudflareaccess.com",
    audiences: [
        "94cafb7b1915569e169628ac1901c6d8b252ee34bcc91670a373e832c1740a7d", // NeerajVFX Admin (neerajvfx.com)
        "f17f615d1788691a00c981e51ebbaeba7bd1e794215472e4caf414cd95e7bfe8", // Preview links (*.neerajvfx.pages.dev)
    ],
    emails: ["neerajbairwa18@gmail.com"],
};

const certCache = { team: null, keys: [], fetchedAt: 0 };
const CERT_TTL_MS = 60 * 60 * 1000;

function splitList(value) {
    return String(value || "").split(",").map(s => s.trim()).filter(Boolean);
}

function b64urlToBytes(str) {
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(str.length / 4) * 4, "=");
    const bin = atob(b64);
    return Uint8Array.from(bin, c => c.charCodeAt(0));
}

function b64urlToJson(str) {
    return JSON.parse(new TextDecoder().decode(b64urlToBytes(str)));
}

function getCookie(request, name) {
    const cookie = request.headers.get("Cookie") || "";
    for (const part of cookie.split(";")) {
        const [k, ...v] = part.trim().split("=");
        if (k === name) return v.join("=");
    }
    return null;
}

async function getCerts(team, forceRefresh = false) {
    const fresh = certCache.team === team && Date.now() - certCache.fetchedAt < CERT_TTL_MS;
    if (fresh && !forceRefresh) return certCache.keys;
    const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!res.ok) throw new Error("Could not load Access certs");
    const data = await res.json();
    certCache.team = team;
    certCache.keys = data.keys || [];
    certCache.fetchedAt = Date.now();
    return certCache.keys;
}

async function verifyAccessJwt(token, { team, audiences }) {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("Malformed token");
    const [h, p, s] = parts;
    const header = b64urlToJson(h);
    const payload = b64urlToJson(p);
    if (header.alg !== "RS256") throw new Error("Unexpected token algorithm");

    let keys = await getCerts(team);
    let jwk = keys.find(k => k.kid === header.kid);
    if (!jwk) {
        keys = await getCerts(team, true);
        jwk = keys.find(k => k.kid === header.kid);
    }
    if (!jwk) throw new Error("Unknown signing key");

    const key = await crypto.subtle.importKey(
        "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
    );
    const valid = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5", key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`)
    );
    if (!valid) throw new Error("Bad signature");

    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) throw new Error("Token expired");
    if (payload.nbf && payload.nbf > now + 60) throw new Error("Token not yet valid");
    if (payload.iss !== `https://${team}`) throw new Error("Wrong issuer");

    const tokenAud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!tokenAud.some(a => audiences.includes(a))) throw new Error("Wrong audience");

    return payload;
}

function jsonError(status, error, message) {
    return new Response(JSON.stringify({ error, message }), {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
}

/* Returns { email } if allowed, otherwise a Response to send back */
export async function requireAdmin(context) {
    const { request, env } = context;
    const host = new URL(request.url).hostname;

    if (env.DEV_ADMIN_BYPASS === "true" && (host === "localhost" || host === "127.0.0.1")) {
        return { email: "local-dev@localhost", dev: true };
    }

    const team = String(env.ACCESS_TEAM_DOMAIN || DEFAULTS.team).replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const audiences = env.ACCESS_AUD ? splitList(env.ACCESS_AUD) : DEFAULTS.audiences;
    const allowedEmails = (env.ADMIN_EMAILS ? splitList(env.ADMIN_EMAILS) : DEFAULTS.emails).map(e => e.toLowerCase());

    if (!team || audiences.length === 0 || allowedEmails.length === 0) {
        return jsonError(503, "security_not_configured",
            "Admin security setup abhi poora nahi hua hai (ACCESS_TEAM_DOMAIN / ACCESS_AUD / ADMIN_EMAILS).");
    }

    const token = request.headers.get("Cf-Access-Jwt-Assertion") || getCookie(request, "CF_Authorization");
    if (!token) return jsonError(401, "login_required", "Login required.");

    let payload;
    try {
        payload = await verifyAccessJwt(token, { team, audiences });
    } catch (err) {
        return jsonError(401, "login_invalid", "Login invalid or expired. Page reload karke dobara login karo.");
    }

    const email = String(payload.email || "").toLowerCase();
    if (!allowedEmails.includes(email)) {
        return jsonError(403, "not_allowed", "Is email ko admin access nahi hai.");
    }
    return { email };
}

export { jsonError };

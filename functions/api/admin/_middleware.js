/*
  /api/admin/* — har request se pehle security check.
  1. Cloudflare Access login verify (functions/_lib/auth.js)
  2. Data badalne wali requests (POST/PUT/DELETE) sirf isi website ke
     admin page se aani chahiye (dusri website se nahi).
*/
import { requireAdmin, jsonError } from "../../_lib/auth.js";

async function guard(context) {
    const { request } = context;

    const admin = await requireAdmin(context);
    if (admin instanceof Response) return admin;

    if (request.method !== "GET" && request.method !== "HEAD") {
        const origin = request.headers.get("Origin");
        const selfOrigin = new URL(request.url).origin;
        if (origin && origin !== selfOrigin) return jsonError(403, "bad_origin", "Request blocked.");
        if (request.headers.get("X-Admin-Request") !== "1") return jsonError(403, "bad_request", "Request blocked.");
    }

    context.data.admin = admin;
    const response = await context.next();
    const res = new Response(response.body, response);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Content-Type-Options", "nosniff");
    return res;
}

export const onRequest = [guard];

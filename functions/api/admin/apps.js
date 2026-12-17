/*
  GET /api/admin/apps — saare apps (draft bhi)
  PUT /api/admin/apps — poori list save (turant live)
*/
import { readApps, writeApps, validateApps } from "../../_lib/apps.js";

export async function onRequestGet(context) {
    return Response.json(await readApps(context));
}

export async function onRequestPut(context) {
    const { request, data } = context;
    let body;
    try { body = await request.json(); } catch (e) { body = null; }
    const apps = body && body.apps;
    const problem = validateApps(apps);
    if (problem) return Response.json({ error: "invalid", message: problem }, { status: 400 });

    try {
        await writeApps(context, apps, data.admin.email);
    } catch (err) {
        if (err.code === "kv_not_configured") {
            return Response.json({ error: "kv_not_configured", message: "Data storage (PROJECTS_KV) abhi connect nahi hai." }, { status: 503 });
        }
        return Response.json({ error: "save_failed", message: "Save nahi ho paya. Dobara try karo." }, { status: 500 });
    }
    return Response.json({ ok: true, count: apps.length });
}

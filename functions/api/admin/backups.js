/*
  GET  /api/admin/backups — purane saves ki list
  POST /api/admin/backups { key } — kisi backup ko wapas live karna
*/
import { listBackups, writeProjects, validateProjects, BACKUP_PREFIX } from "../../_lib/projects.js";

export async function onRequestGet(context) {
    return Response.json({ backups: await listBackups(context.env) });
}

export async function onRequestPost(context) {
    const { request, env, data } = context;
    if (!env.PROJECTS_KV) return Response.json({ error: "kv_not_configured", message: "Data storage connect nahi hai." }, { status: 503 });

    let body;
    try { body = await request.json(); } catch (e) { body = null; }
    const key = body && body.key;
    if (typeof key !== "string" || !key.startsWith(BACKUP_PREFIX)) {
        return Response.json({ error: "bad_key", message: "Backup nahi mila." }, { status: 400 });
    }
    const stored = await env.PROJECTS_KV.get(key, { type: "json" });
    if (!stored || validateProjects(stored.projects)) {
        return Response.json({ error: "bad_backup", message: "Backup nahi mila ya kharab hai." }, { status: 404 });
    }
    await writeProjects(context, stored.projects, data.admin.email);
    return Response.json({ ok: true, count: stored.projects.length });
}

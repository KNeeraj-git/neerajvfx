/*
  GET    /api/admin/backups — purane saves ki list (projects + apps)
  POST   /api/admin/backups { key } — kisi backup ko wapas live karna
  DELETE /api/admin/backups { key } — kisi purane backup ko hamesha ke liye hatana
*/
import { listBackups, writeProjects, validateProjects, BACKUP_PREFIX } from "../../_lib/projects.js";
import { writeApps, validateApps, APPS_BACKUP_PREFIX } from "../../_lib/apps.js";

const KINDS = [
    { type: "projects", prefix: BACKUP_PREFIX, validate: validateProjects, write: writeProjects },
    { type: "apps", prefix: APPS_BACKUP_PREFIX, validate: validateApps, write: writeApps },
];

/* Sirf backup keys chalengi — live data ("projects" / "apps") kabhi nahi */
async function readKey(request) {
    let body;
    try { body = await request.json(); } catch (e) { body = null; }
    const key = body && body.key;
    const kind = typeof key === "string" ? KINDS.find(k => key.startsWith(k.prefix) && key.length > k.prefix.length) : null;
    return { key, kind };
}

const noStorage = () => Response.json({ error: "kv_not_configured", message: "Data storage connect nahi hai." }, { status: 503 });
const badKey = () => Response.json({ error: "bad_key", message: "Backup nahi mila." }, { status: 400 });

export async function onRequestGet(context) {
    const lists = await Promise.all(KINDS.map(async k =>
        (await listBackups(context.env, k.prefix)).map(b => ({ ...b, type: k.type }))));
    return Response.json({ backups: lists.flat().sort((a, b) => b.time.localeCompare(a.time)) });
}

export async function onRequestPost(context) {
    const { request, env, data } = context;
    if (!env.PROJECTS_KV) return noStorage();
    const { key, kind } = await readKey(request);
    if (!kind) return badKey();

    const stored = await env.PROJECTS_KV.get(key, { type: "json" });
    const list = stored && stored[kind.type];
    if (!stored || kind.validate(list)) {
        return Response.json({ error: "bad_backup", message: "Backup nahi mila ya kharab hai." }, { status: 404 });
    }
    await kind.write(context, list, data.admin.email);
    return Response.json({ ok: true, type: kind.type, count: list.length });
}

export async function onRequestDelete(context) {
    const { request, env } = context;
    if (!env.PROJECTS_KV) return noStorage();
    const { key, kind } = await readKey(request);
    if (!kind) return badKey();
    await env.PROJECTS_KV.delete(key);
    return Response.json({ ok: true });
}

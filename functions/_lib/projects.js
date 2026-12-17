/*
  Projects data — ek hi jagah se padhna / likhna.

  Live data Cloudflare KV (binding naam: PROJECTS_KV) mein rehta hai.
  Agar KV abhi connect nahi hai ya khaali hai, toh website ki
  data/projects.json file use hoti hai (purana tareeka, fallback).
  Har save se pehle purana data "backup:<time>" naam se save hota hai.
*/
export const KV_KEY = "projects";
export const BACKUP_PREFIX = "backup:";
const BACKUP_TTL_SECONDS = 180 * 24 * 60 * 60;   // backups 180 din rakhe jaate hain
const MAX_BYTES = 1024 * 1024;                   // 1 MB se bada data reject

export async function readProjectsFile(context) {
    const { request, env } = context;
    const url = new URL("/data/projects.json", request.url);
    const res = env && env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
    if (!res.ok) throw new Error("projects.json not found");
    const data = await res.json();
    return Array.isArray(data.projects) ? data.projects : [];
}

/* Returns { projects, source: "kv" | "file", updatedAt, updatedBy } */
export async function readProjects(context) {
    const { env } = context;
    if (env && env.PROJECTS_KV) {
        const stored = await env.PROJECTS_KV.get(KV_KEY, { type: "json" });
        if (stored && Array.isArray(stored.projects)) {
            return { projects: stored.projects, source: "kv", updatedAt: stored.updatedAt || null, updatedBy: stored.updatedBy || null };
        }
    }
    return { projects: await readProjectsFile(context), source: "file", updatedAt: null, updatedBy: null };
}

export function publishedOnly(projects) {
    return projects.filter(p => p && p.status === "published");
}

/* Data check — galat data save hone se website na toote */
export function validateProjects(projects) {
    if (!Array.isArray(projects)) return "projects must be a list";
    const slugs = new Set();
    const ids = new Set();
    for (const p of projects) {
        if (!p || typeof p !== "object") return "Invalid project entry";
        if (typeof p.title !== "string" || !p.title.trim()) return "Har project ka title zaroori hai";
        if (typeof p.slug !== "string" || !/^[a-z0-9_-]+$/i.test(p.slug)) return `Slug galat hai: "${p.slug}"`;
        if (slugs.has(p.slug)) return `Slug do baar hai: "${p.slug}"`;
        slugs.add(p.slug);
        if (typeof p.id !== "string" || !p.id) return `Project "${p.title}" ka id missing hai`;
        if (ids.has(p.id)) return `Id do baar hai: "${p.id}"`;
        ids.add(p.id);
        if (p.status !== "published" && p.status !== "draft") return `Status galat hai: "${p.title}"`;
        if (p.video && (typeof p.video !== "object" || typeof p.video.sources !== "object")) return `Video data galat hai: "${p.title}"`;
    }
    return null;
}

/* KV mein list save karo — pehle purana data backup hota hai.
   kind: { kvKey, backupPrefix, listName } (projects aur apps dono yahi use karte hain) */
export async function saveListWithBackup(env, kind, list, updatedBy) {
    if (!env || !env.PROJECTS_KV) {
        const err = new Error("PROJECTS_KV binding is not configured");
        err.code = "kv_not_configured";
        throw err;
    }
    const body = JSON.stringify({ [kind.listName]: list, updatedAt: new Date().toISOString(), updatedBy });
    if (body.length > MAX_BYTES) throw new Error("Data too large");

    // Purana data backup karo (agar hai)
    const previous = await env.PROJECTS_KV.get(kind.kvKey);
    if (previous) {
        let count = 0;
        try { count = (JSON.parse(previous)[kind.listName] || []).length; } catch (e) { /* ignore */ }
        await env.PROJECTS_KV.put(`${kind.backupPrefix}${new Date().toISOString()}`, previous, {
            expirationTtl: BACKUP_TTL_SECONDS,
            metadata: { count },
        });
    }
    await env.PROJECTS_KV.put(kind.kvKey, body);
}

export async function writeProjects(context, projects, updatedBy) {
    await saveListWithBackup(context.env, { kvKey: KV_KEY, backupPrefix: BACKUP_PREFIX, listName: "projects" }, projects, updatedBy);
}

export async function listBackups(env, prefix = BACKUP_PREFIX) {
    if (!env || !env.PROJECTS_KV) return [];
    const out = [];
    let cursor;
    do {
        const page = await env.PROJECTS_KV.list({ prefix, cursor });
        out.push(...page.keys.map(k => ({ key: k.name, time: k.name.slice(prefix.length), count: k.metadata ? k.metadata.count : null })));
        cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return out.sort((a, b) => b.time.localeCompare(a.time));
}

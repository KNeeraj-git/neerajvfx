/*
  Apps data (neerajvfx.com/app) — projects jaisa hi system.

  Live data usi Cloudflare KV (PROJECTS_KV) mein "apps" naam se rehta hai.
  KV khaali ho toh data/apps.json file use hoti hai.
  Har save se pehle purana data "backup-apps:<time>" naam se save hota hai.

  App ki .exe file yahan nahi rehti — sirf uska download link.
*/
import { saveListWithBackup } from "./projects.js";

export const APPS_KV_KEY = "apps";
export const APPS_BACKUP_PREFIX = "backup-apps:";

async function readAppsFile(context) {
    const { request, env } = context;
    const url = new URL("/data/apps.json", request.url);
    const res = env && env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
    if (!res.ok) throw new Error("apps.json not found");
    const data = await res.json();
    return Array.isArray(data.apps) ? data.apps : [];
}

/* Returns { apps, source: "kv" | "file" } */
export async function readApps(context) {
    const { env } = context;
    if (env && env.PROJECTS_KV) {
        const stored = await env.PROJECTS_KV.get(APPS_KV_KEY, { type: "json" });
        if (stored && Array.isArray(stored.apps)) return { apps: stored.apps, source: "kv" };
    }
    return { apps: await readAppsFile(context), source: "file" };
}

export function publishedApps(apps) {
    return apps.filter(a => a && a.status === "published");
}

const isText = (v, max) => v === undefined || (typeof v === "string" && v.length <= max);
const isWebUrl = (v) => {
    if (typeof v !== "string") return false;
    try { return ["https:", "http:"].includes(new URL(v).protocol); } catch (e) { return false; }
};
/* Image: pura https link, ya website ki apni file (/assets/...) */
const isImageUrl = (v) => isWebUrl(v) || (typeof v === "string" && /^\/assets\/[\w./-]+$/.test(v) && !v.includes(".."));

/* Data check — galat data save hone se page na toote */
export function validateApps(apps) {
    if (!Array.isArray(apps)) return "apps must be a list";
    const slugs = new Set();
    const ids = new Set();
    for (const a of apps) {
        if (!a || typeof a !== "object") return "Invalid app entry";
        if (typeof a.title !== "string" || !a.title.trim() || a.title.length > 200) return "Har app ka naam zaroori hai";
        const name = `"${a.title}"`;
        if (typeof a.slug !== "string" || !/^[a-z0-9_-]+$/.test(a.slug)) return `${name} ka slug galat hai`;
        if (slugs.has(a.slug)) return `Slug do baar hai: "${a.slug}"`;
        slugs.add(a.slug);
        if (typeof a.id !== "string" || !a.id) return `${name} ka id missing hai`;
        if (ids.has(a.id)) return `Id do baar hai: "${a.id}"`;
        ids.add(a.id);
        if (a.status !== "published" && a.status !== "draft") return `${name} ka status galat hai`;
        if (!isText(a.tagline, 300) || !isText(a.overview, 10000) || !isText(a.platform, 100)
            || !isText(a.version, 50) || !isText(a.size, 50) || !isText(a.date, 20)) return `${name} mein koi text galat ya bahut lamba hai`;
        if (a.icon && !isImageUrl(a.icon)) return `${name} ka icon link galat hai`;
        if (a.downloadUrl && !isWebUrl(a.downloadUrl)) return `${name} ka download link https:// se shuru hona chahiye`;
        if (a.supportUrl && !isWebUrl(a.supportUrl)) return `${name} ka support link https:// se shuru hona chahiye`;
        if (a.screenshots !== undefined && (!Array.isArray(a.screenshots) || !a.screenshots.every(isImageUrl))) return `${name} ke kisi screenshot ka link galat hai`;
        if (a.features !== undefined && (!Array.isArray(a.features) || !a.features.every(f =>
            f && typeof f.title === "string" && Array.isArray(f.points) && f.points.every(p => typeof p === "string")))) return `${name} ke features galat hain`;
        if (a.faqs !== undefined && (!Array.isArray(a.faqs) || !a.faqs.every(f =>
            f && typeof f.question === "string" && typeof f.answer === "string"))) return `${name} ke support sawaal galat hain`;
    }
    return null;
}

export async function writeApps(context, apps, updatedBy) {
    await saveListWithBackup(context.env, { kvKey: APPS_KV_KEY, backupPrefix: APPS_BACKUP_PREFIX, listName: "apps" }, apps, updatedBy);
}

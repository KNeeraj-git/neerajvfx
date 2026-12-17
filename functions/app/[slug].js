/*
  /app/<slug> — ek app ka page (jaise /app/neeraj-yt-downloader).
  Wahi app.html page bhejta hai, bas title / description / preview image
  us app ke hisaab se badal deta hai (WhatsApp wagairah par share ke liye).
*/
import { readApps } from "../_lib/apps.js";

export async function onRequestGet(context) {
    const { request, env, params } = context;
    const slug = String(params.slug || "");

    let app;
    try {
        const { apps } = await readApps(context);
        app = apps.find(a => a.slug === slug && a.status === "published");
    } catch (err) {
        app = null;
    }

    if (!app) {
        const notFound = await env.ASSETS.fetch(new URL("/404", request.url));
        return new Response(notFound.body, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    const page = await env.ASSETS.fetch(new URL("/app", request.url));
    if (!page.ok) return page;

    const title = `${app.title} | Neeraj VFX`;
    const description = (app.tagline || app.overview || "").replace(/\s+/g, " ").trim().slice(0, 150);
    const pageUrl = `https://neerajvfx.com/app/${app.slug}`;
    const image = app.icon ? new URL(app.icon, "https://neerajvfx.com").href : "https://neerajvfx.com/assets/logos/social_preview.webp";
    const setContent = (value) => ({ element(e) { e.setAttribute("content", value); } });

    const res = new HTMLRewriter()
        .on("title", { element(e) { e.setInnerContent(title); } })
        .on('link[rel="canonical"]', { element(e) { e.setAttribute("href", pageUrl); } })
        .on('meta[name="description"]', setContent(description))
        .on('meta[property="og:url"]', setContent(pageUrl))
        .on('meta[property="og:title"]', setContent(title))
        .on('meta[property="og:description"]', setContent(description))
        .on('meta[property="og:image"]', setContent(image))
        .transform(page);
    const headers = new Headers(res.headers);
    headers.delete("ETag");                       // app ka data badle toh purana page na dikhe
    headers.set("Cache-Control", "no-cache");
    return new Response(res.body, { status: 200, headers });
}

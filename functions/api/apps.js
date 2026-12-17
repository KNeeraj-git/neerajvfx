/*
  GET /api/apps — public website ke liye sirf PUBLISHED apps.
*/
import { readApps, publishedApps } from "../_lib/apps.js";

export async function onRequestGet(context) {
    try {
        const { apps } = await readApps(context);
        return Response.json({ apps: publishedApps(apps) }, { headers: { "Cache-Control": "no-cache" } });
    } catch (err) {
        return Response.json({ apps: [], error: "unavailable" }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
}

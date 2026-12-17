/*
  GET /api/projects — public website ke liye sirf PUBLISHED projects.
  (Draft projects bahar nahi jaate.)
*/
import { readProjects, publishedOnly } from "../_lib/projects.js";

export async function onRequestGet(context) {
    try {
        const { projects } = await readProjects(context);
        return new Response(JSON.stringify({ projects: publishedOnly(projects) }), {
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-cache",
            },
        });
    } catch (err) {
        return new Response(JSON.stringify({ projects: [], error: "unavailable" }), {
            status: 500,
            headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        });
    }
}

/*
  GET /api/admin/projects — saare projects (draft bhi)
  PUT /api/admin/projects — poori list save (turant live)
*/
import { readProjects, writeProjects, validateProjects } from "../../_lib/projects.js";

export async function onRequestGet(context) {
    const result = await readProjects(context);
    return Response.json(result);
}

export async function onRequestPut(context) {
    const { request, data } = context;
    let body;
    try {
        body = await request.json();
    } catch (e) {
        return Response.json({ error: "bad_json", message: "Invalid JSON" }, { status: 400 });
    }
    const projects = body && body.projects;
    const problem = validateProjects(projects);
    if (problem) return Response.json({ error: "invalid", message: problem }, { status: 400 });

    try {
        await writeProjects(context, projects, data.admin.email);
    } catch (err) {
        if (err.code === "kv_not_configured") {
            return Response.json({ error: "kv_not_configured", message: "Data storage (PROJECTS_KV) abhi connect nahi hai." }, { status: 503 });
        }
        return Response.json({ error: "save_failed", message: "Save nahi ho paya. Dobara try karo." }, { status: 500 });
    }
    return Response.json({ ok: true, count: projects.length });
}

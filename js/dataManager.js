/* ==========================================
   Neeraj VFX CMS
   Data Manager v4 — Server (Cloudflare) based
   ------------------------------------------
   Public pages : /api/projects (sirf published)  → fallback data/projects.json
   Admin panel  : /api/admin/projects (login ke baad, draft bhi) — save turant live
========================================== */

class DataManager {

    constructor() {
        this.projects = [];
        this.source = null;          // "kv" | "file"
        this.oldStorageKey = "neerajvfx_cms_projects";   // purana localStorage (ab use nahi hota)
    }

    /* ---------- PUBLIC WEBSITE ---------- */
    async loadProjects() {
        try {
            this.projects = await this.fetchJsonProjects(CMS_CONFIG.paths.api);
        } catch (apiError) {
            // API na mile (jaise simple local server) toh file se padho
            try {
                this.projects = await this.fetchJsonProjects(CMS_CONFIG.paths.projects);
            } catch (fileError) {
                console.error("Failed to load projects:", fileError);
                this.projects = [];
            }
        }
        return this.projects;
    }

    async fetchJsonProjects(url) {
        const response = await fetch(url, { cache: "no-cache" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        if (!Array.isArray(data.projects)) throw new Error("Invalid data");
        return data.projects;
    }

    /* ---------- ADMIN (server) ---------- */
    async adminRequest(path, { method = "GET", body } = {}) {
        const options = { method, headers: {}, credentials: "same-origin", cache: "no-store" };
        if (method !== "GET") {
            options.headers["Content-Type"] = "application/json";
            options.headers["X-Admin-Request"] = "1";
            options.body = JSON.stringify(body || {});
        }
        const response = await fetch(path, options);
        let data = null;
        try { data = await response.json(); } catch (e) { /* not JSON */ }
        if (!response.ok || !data) {
            const err = new Error((data && data.message) || `Server error (HTTP ${response.status})`);
            err.status = response.status;
            err.code = data && data.error;
            throw err;
        }
        return data;
    }

    async loadAdminProjects() {
        const data = await this.adminRequest("/api/admin/projects");
        this.projects = data.projects || [];
        this.source = data.source;
        try { localStorage.removeItem(this.oldStorageKey); } catch (e) { /* ignore */ }
        return this.projects;
    }

    /* Current list server par save — turant live */
    async saveToServer(projects = this.projects) {
        await this.adminRequest("/api/admin/projects", { method: "PUT", body: { projects } });
        this.projects = projects;
        this.source = "kv";
    }

    /* ---------- HELPERS ---------- */
    getProjects() {
        return this.projects;
    }

    getProjectById(id) {
        return this.projects.find(project => project.id === id);
    }

    getProjectBySlug(slug) {
        return this.projects.find(project => project.slug === slug);
    }

    getProjectsByCategory(category) {
        return this.projects.filter(project => project.category === category);
    }

    /* Duplicate slug check — excludeId isliye hai taaki edit
       karte waqt project khud ke slug se conflict na kare */
    isSlugTaken(slug, excludeId = null) {
        return this.projects.some(p => p.slug === slug && p.id !== excludeId);
    }

    /* Ye teen functions NAYI list banate hain (server par save adminManager karta hai).
       Save fail ho toh purani list wapas aa jaati hai. */
    withAddedProject(project) {
        const item = { ...project, id: "proj_" + Date.now() };
        if (!item.date) item.date = new Date().toISOString().split("T")[0];
        if (!item.status) item.status = "draft";
        return [...this.projects, item];
    }

    withUpdatedProject(id, updatedData) {
        return this.projects.map(p => p.id === id ? { ...p, ...updatedData, id } : p);
    }

    withoutProject(id) {
        return this.projects.filter(project => project.id !== id);
    }

    exportJSON() {
        const dataStr = JSON.stringify({ projects: this.projects }, null, 2);
        const blob = new Blob([dataStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = "projects.json";
        link.click();

        URL.revokeObjectURL(url);
    }

    /* Import: file padh kar list lautao (save adminManager karta hai) */
    parseImport(fileText) {
        const data = JSON.parse(fileText);
        if (!data || !Array.isArray(data.projects)) throw new Error("projects list nahi mili");
        return data.projects;
    }

}

const dataManager = new DataManager();

/*
===========================================
Neeraj VFX — Apps page
  /app          → saare published apps ke cards
  /app/<slug>   → ek app: Overview / Features / Support tabs
Data: /api/apps (admin panel se), fallback /data/apps.json
===========================================
*/

class AppManager {

    constructor(root) {
        this.root = root;
        this.slug = decodeURIComponent((location.pathname.match(/^\/app\/([^/]+)/) || [])[1] || "");
    }

    async init() {
        const apps = await this.loadApps();
        if (!apps) {
            this.root.innerHTML = `<p class="apps-message">Apps could not be loaded. Please refresh the page.</p>`;
            return;
        }
        if (!this.slug) { this.renderList(apps); return; }

        const app = apps.find(a => a.slug === this.slug);
        if (app) this.renderApp(app);
        else this.root.innerHTML = `<p class="apps-message">This app was not found. <a href="/app">See all apps</a></p>`;
    }

    async loadApps() {
        for (const url of ["/api/apps", "/data/apps.json"]) {
            try {
                const res = await fetch(url, { cache: "no-cache" });
                if (!res.ok) continue;
                const data = await res.json();
                if (Array.isArray(data.apps)) return data.apps.filter(a => a.status === "published");
            } catch (e) { /* agla source try karo */ }
        }
        return null;
    }

    /* ---------- HELPERS ---------- */
    esc(text) {
        return String(text ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    icon(app) {
        return app.icon
            ? `<img class="app-icon" src="${this.esc(app.icon)}" alt="">`
            : `<div class="app-icon app-icon-letter" aria-hidden="true">${this.esc((app.title || "A").trim()[0])}</div>`;
    }

    formatDate(value) {
        const d = new Date(value);
        return value && !isNaN(d) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
    }

    metaText(app) {
        const date = this.formatDate(app.date);
        return [app.version && `Version ${app.version.replace(/^v(?=\d)/i, "")}`, app.size, date && `Updated ${date}`]
            .filter(Boolean).join(" · ");
    }

    /* ---------- /app ---------- */
    renderList(apps) {
        const cards = apps.map(app => `
            <a class="work-card app-card" href="/app/${encodeURIComponent(app.slug)}">
                <div class="app-card-art">${this.icon(app)}</div>
                <div class="work-info">
                    ${app.platform ? `<div class="category">${this.esc(app.platform)}</div>` : ""}
                    <h3>${this.esc(app.title)}</h3>
                    <p>${this.esc(app.tagline)}</p>
                </div>
            </a>`).join("");

        this.root.innerHTML = `
            <div class="section-header">
                <div class="section-tag">APPS</div>
                <h2>Tools I <span>Built</span></h2>
                <p>Free desktop apps I made. Pick one to see its features, get help or download it.</p>
            </div>
            ${apps.length ? `<div class="apps-grid">${cards}</div>` : `<p class="apps-message">No apps here yet.</p>`}`;
    }

    /* ---------- /app/<slug> ---------- */
    renderApp(app) {
        document.title = `${app.title} | Neeraj VFX`;

        const panels = [
            { id: "overview", label: "Overview", html: this.overviewHtml(app) },
            { id: "features", label: "Features", html: this.featuresHtml(app) },
            { id: "support", label: "Support", html: this.supportHtml(app) },
        ].filter(p => p.html);

        const platform = app.platform ? ` for ${this.esc(app.platform)}` : "";
        const button = app.downloadUrl
            ? `<a class="btn" id="app-download-btn" href="${this.esc(app.downloadUrl)}" rel="noopener">Download${platform}</a>`
            : `<span class="btn" aria-disabled="true">Coming soon</span>`;

        this.root.innerHTML = `
            <a class="app-back" href="/app">← All apps</a>
            <header class="app-head">
                ${this.icon(app)}
                <div>
                    <h1>${this.esc(app.title)}</h1>
                    ${app.tagline ? `<p class="app-tagline">${this.esc(app.tagline)}</p>` : ""}
                    <div class="app-download">${button}<span class="app-meta" id="app-meta">${this.esc(this.metaText(app))}</span></div>
                </div>
            </header>
            <div class="app-tabs" role="tablist" aria-label="${this.esc(app.title)}">
                ${panels.map(p => `<button class="app-tab" role="tab" id="tab-${p.id}" aria-controls="panel-${p.id}" data-tab="${p.id}">${p.label}</button>`).join("")}
            </div>
            ${panels.map(p => `<section class="app-panel" role="tabpanel" id="panel-${p.id}" aria-labelledby="tab-${p.id}">${p.html}</section>`).join("")}`;

        this.setupTabs(panels.map(p => p.id));
        this.setupViewer(app);
        this.loadLatestRelease(app);
    }

    overviewHtml(app) {
        const shots = (app.screenshots || []).map((src, i) => `
            <button type="button" class="app-shot" data-index="${i}" aria-label="Open screenshot ${i + 1}">
                <img src="${this.esc(src)}" alt="${this.esc(app.title)} screenshot ${i + 1}" loading="lazy">
            </button>`).join("");
        return (app.overview ? `<p class="app-overview">${this.esc(app.overview)}</p>` : "")
            + (shots ? `<h2>Screenshots</h2><div class="app-shots">${shots}</div>` : "");
    }

    featuresHtml(app) {
        const items = (app.features || []).map(f => `
            <article class="app-feature">
                <h3>${this.esc(f.title)}</h3>
                <ul>${(f.points || []).map(p => `<li>${this.esc(p)}</li>`).join("")}</ul>
            </article>`).join("");
        return items ? `<div class="app-features">${items}</div>` : "";
    }

    supportHtml(app) {
        const faqs = (app.faqs || []).map(f => `
            <details class="app-faq"><summary>${this.esc(f.question)}</summary><p>${this.esc(f.answer)}</p></details>`).join("");
        const report = app.supportUrl
            ? `<a class="btn" href="${this.esc(app.supportUrl)}" target="_blank" rel="noopener">Report a problem</a>` : "";
        return `
            ${faqs ? `<h2>Common questions</h2><div class="app-faqs">${faqs}</div>` : ""}
            <h2>Still need help?</h2>
            <p class="app-contact-text">Found a bug or want a new feature? Let me know.</p>
            <div class="app-contact-links">
                ${report}
                <a class="btn btn-outline" href="https://www.instagram.com/kneeraj.ig" target="_blank" rel="noopener">Message on Instagram</a>
            </div>`;
    }

    /* Tab link mein bhi rehta hai: /app/<slug>#features */
    setupTabs(ids) {
        const tabs = [...this.root.querySelectorAll(".app-tab")];
        const show = (id) => {
            tabs.forEach(t => {
                const on = t.dataset.tab === id;
                t.setAttribute("aria-selected", on);
                t.tabIndex = on ? 0 : -1;
                document.getElementById(`panel-${t.dataset.tab}`).hidden = !on;
            });
        };
        const fromHash = () => { const id = location.hash.slice(1); return ids.includes(id) ? id : ids[0]; };

        tabs.forEach((tab, i) => {
            tab.addEventListener("click", () => { history.replaceState(null, "", `#${tab.dataset.tab}`); show(tab.dataset.tab); });
            tab.addEventListener("keydown", (e) => {
                const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                const next = tabs[(i + step + tabs.length) % tabs.length];
                next.focus();
                next.click();
            });
        });
        window.addEventListener("hashchange", () => show(fromHash()));
        show(fromHash());
    }

    /* Screenshot bada karke dekhna */
    setupViewer(app) {
        const shots = app.screenshots || [];
        if (!shots.length) return;

        const viewer = document.createElement("dialog");
        viewer.className = "app-viewer";
        viewer.setAttribute("aria-label", "Screenshot");
        viewer.innerHTML = `<img alt="">
            <button type="button" class="viewer-close" aria-label="Close">×</button>
            ${shots.length > 1 ? `<button type="button" class="viewer-prev" aria-label="Previous">‹</button>
            <button type="button" class="viewer-next" aria-label="Next">›</button>` : ""}`;
        this.root.appendChild(viewer);

        let index = 0;
        const img = viewer.querySelector("img");
        const show = (i) => {
            index = (i + shots.length) % shots.length;
            img.src = shots[index];
            img.alt = `${app.title} screenshot ${index + 1}`;
        };

        this.root.querySelectorAll(".app-shot").forEach(btn =>
            btn.addEventListener("click", () => { show(Number(btn.dataset.index)); viewer.showModal(); }));
        viewer.addEventListener("click", (e) => {
            if (e.target.closest(".viewer-prev")) show(index - 1);
            else if (e.target.closest(".viewer-next")) show(index + 1);
            else viewer.close();
        });
        viewer.addEventListener("keydown", (e) => {
            if (e.key === "ArrowLeft") show(index - 1);
            if (e.key === "ArrowRight") show(index + 1);
        });
    }

    /* GitHub Releases wala link ho toh naya version, size aur link apne aap.
       GitHub jawab na de toh admin mein bhara hua link / version hi rehta hai. */
    async loadLatestRelease(app) {
        if (!app.autoUpdate) return;
        const latest = await AppManager.latestRelease(app.downloadUrl);
        if (!latest) return;
        const btn = document.getElementById("app-download-btn");
        if (btn) btn.href = latest.downloadUrl;
        document.getElementById("app-meta").textContent = this.metaText(latest);
    }

    static async latestRelease(downloadUrl) {
        const m = String(downloadUrl || "").match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/releases(?:\/|$)/i);
        if (!m) return null;
        try {
            const res = await fetch(`https://api.github.com/repos/${m[1]}/${m[2]}/releases/latest`);
            if (!res.ok) return null;
            const release = await res.json();
            const assets = release.assets || [];
            const fileName = decodeURIComponent(downloadUrl.split("/").pop());
            const ext = (fileName.match(/\.[a-z0-9]+$/i) || [".exe"])[0].toLowerCase();
            const asset = assets.find(a => a.name === fileName) || assets.find(a => a.name.toLowerCase().endsWith(ext));
            if (!asset) return null;
            return {
                downloadUrl: asset.browser_download_url,
                version: release.tag_name || "",
                size: `${(asset.size / (1024 * 1024)).toFixed(1)} MB`,
                date: (release.published_at || "").slice(0, 10),
            };
        } catch (e) {
            return null;
        }
    }
}

const appRoot = document.getElementById("app-root");
if (appRoot) new AppManager(appRoot).init();

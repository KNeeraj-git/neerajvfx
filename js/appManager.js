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
                <p>Apps and tools I have built. Pick one to see what it does and download it.</p>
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
        this.setupSlider(app);
        this.loadLatestRelease(app);
    }

    overviewHtml(app) {
        const shots = (app.screenshots || []).map((src, i) => `
            <button type="button" class="app-slide" data-index="${i}">
                <img src="${this.esc(src)}" alt="${this.esc(app.title)} screenshot ${i + 1}">
            </button>`).join("");
        const arrows = (app.screenshots || []).length > 1
            ? `<button type="button" class="slider-btn slider-prev" aria-label="Previous screenshot">${AppManager.ARROW_LEFT}</button>
               <button type="button" class="slider-btn slider-next" aria-label="Next screenshot">${AppManager.ARROW_RIGHT}</button>` : "";
        return (app.overview ? `<p class="app-overview">${this.esc(app.overview)}</p>` : "")
            + (shots ? `<h2>Screenshots</h2>
                <div class="app-slider" role="group" aria-label="Screenshots">${shots}${arrows}</div>
                <p class="slider-hint">Click the image to see it bigger</p>` : "");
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

    /* Screenshots: beech mein ek, dono side dhundhle, button se aage-peeche.
       Beech wale par click = popup mein bada. */
    setupSlider(app) {
        const shots = app.screenshots || [];
        const slider = this.root.querySelector(".app-slider");
        if (!slider) return;

        const slides = [...slider.querySelectorAll(".app-slide")];
        const wrap = (i) => (i + shots.length) % shots.length;
        let index = 0;

        const go = (i) => {
            index = wrap(i);
            slides.forEach((slide, n) => {
                const place = n === index ? "center" : n === wrap(index + 1) ? "next" : n === wrap(index - 1) ? "prev" : "hidden";
                slide.dataset.place = place;
                slide.tabIndex = place === "center" ? 0 : -1;
                slide.setAttribute("aria-hidden", place !== "center");
            });
        };

        const viewer = this.createViewer(app, go);
        slides.forEach((slide, n) => slide.addEventListener("click", () => {
            if (n === index) viewer.open(index);
            else go(n);
        }));
        slider.querySelector(".slider-prev")?.addEventListener("click", () => go(index - 1));
        slider.querySelector(".slider-next")?.addEventListener("click", () => go(index + 1));
        slider.addEventListener("keydown", (e) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step) return;
            go(index + step);
            slides[index].focus({ preventScroll: true });
        });
        this.onSwipe(slider, (step) => go(index + step));
        go(0);
    }

    /* Popup — band karne par slider usi screenshot par rehta hai */
    createViewer(app, onClose) {
        const shots = app.screenshots;
        const dialog = document.createElement("dialog");
        dialog.className = "app-viewer";
        dialog.setAttribute("aria-label", "Screenshot");
        dialog.innerHTML = `<img alt="">
            <button type="button" class="slider-btn viewer-close" aria-label="Close">×</button>
            ${shots.length > 1 ? `<button type="button" class="slider-btn slider-prev" aria-label="Previous screenshot">${AppManager.ARROW_LEFT}</button>
            <button type="button" class="slider-btn slider-next" aria-label="Next screenshot">${AppManager.ARROW_RIGHT}</button>` : ""}`;
        this.root.appendChild(dialog);

        let index = 0;
        const img = dialog.querySelector("img");
        const show = (i) => {
            index = (i + shots.length) % shots.length;
            img.src = shots[index];
            img.alt = `${app.title} screenshot ${index + 1}`;
        };

        dialog.addEventListener("click", (e) => {
            if (e.target.closest(".slider-prev")) show(index - 1);
            else if (e.target.closest(".slider-next")) show(index + 1);
            else if (e.target !== img) dialog.close();
        });
        dialog.addEventListener("keydown", (e) => {
            if (e.key === "ArrowLeft") show(index - 1);
            if (e.key === "ArrowRight") show(index + 1);
        });
        dialog.addEventListener("close", () => onClose(index));
        this.onSwipe(dialog, (step) => show(index + step));
        return { open: (i) => { show(i); dialog.showModal(); } };
    }

    /* Phone par ungli se left / right */
    onSwipe(el, move) {
        let x = null, y = null;
        el.addEventListener("touchstart", (e) => { [x, y] = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : [null, null]; }, { passive: true });
        el.addEventListener("touchend", (e) => {
            if (x === null) return;
            const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
            x = null;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
        }, { passive: true });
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

AppManager.ARROW_LEFT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
AppManager.ARROW_RIGHT = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;

const appRoot = document.getElementById("app-root");
if (appRoot) new AppManager(appRoot).init();

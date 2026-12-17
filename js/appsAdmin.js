/*
====================================
Neeraj VFX CMS — Apps (neerajvfx.com/app)
- Save: /api/admin/apps (turant live)
- App ki file upload nahi hoti, sirf download link
- Icon / screenshots: chune hue R2 account mein, ya seedha image link
Upload aur storage ka code adminManager se hi use hota hai.
====================================
*/

class AppsAdmin {

    constructor(admin) {
        this.admin = admin;
        this.apps = null;            // pehli baar kholne par server se aata hai
        this.editingId = null;
        this.shots = [];
    }

    async load() {
        if (!this.apps) this.apps = (await dataManager.adminRequest("/api/admin/apps")).apps || [];
        return this.apps;
    }

    async save(list) {
        await dataManager.adminRequest("/api/admin/apps", { method: "PUT", body: { apps: list } });
        this.apps = list;
    }

    el(id) { return document.getElementById(id); }

    openForm(id = null) {
        this.editingId = id;
        this.admin.loadPage("admin/app-form.html");
    }

    /* ---------- LIST ---------- */
    async renderList() {
        const box = this.el("apps-list");
        this.el("add-app").onclick = () => this.openForm();
        box.innerHTML = `<p>Loading...</p>`;
        try {
            await this.load();
        } catch (err) {
            box.innerHTML = `<div class="card"><p></p></div>`;
            box.querySelector("p").textContent = "Apps load nahi hue: " + err.message;
            return;
        }
        if (!box.isConnected) return;     // itni der mein page badal gaya
        if (this.apps.length === 0) {
            box.innerHTML = `<div class="card"><p>Abhi koi app nahi hai. "Add App" se pehla app banao.</p></div>`;
            return;
        }

        box.innerHTML = "";
        this.apps.forEach(app => {
            const live = app.status === "published";
            const row = document.createElement("div");
            row.className = "card project-row";
            row.innerHTML = `
                <div class="app-row-info">
                    <img alt="" ${app.icon ? "" : "hidden"}>
                    <div><h3></h3><p class="app-row-tagline"></p>
                    <p><b style="font-weight:500; color:${live ? "#4caf50" : "#ff9800"}">${live ? "published" : "draft"}</b></p></div>
                </div>
                <div class="actions">
                    ${live ? `<a class="publish-btn btn-secondary app-row-btn" target="_blank" href="/app/${encodeURIComponent(app.slug)}">View</a>` : ""}
                    <button class="publish-btn app-row-btn edit">Edit</button>
                    <button class="publish-btn btn-secondary app-row-btn delete">Delete</button>
                </div>`;
            if (app.icon) row.querySelector("img").src = app.icon;
            row.querySelector("h3").textContent = app.title;
            row.querySelector(".app-row-tagline").textContent = app.tagline || "";
            row.querySelector(".edit").onclick = () => this.openForm(app.id);
            row.querySelector(".delete").onclick = async (e) => {
                if (!confirm(`Delete "${app.title}"? Website se turant hat jayega. (Import / Export page ke Backups se wapas la sakte ho.)`)) return;
                e.target.disabled = true;
                try {
                    await this.save(this.apps.filter(a => a.id !== app.id));
                } catch (err) {
                    alert("Delete nahi hua: " + err.message);
                    e.target.disabled = false;
                    return;
                }
                this.renderList();
            };
            box.appendChild(row);
        });
    }

    /* ---------- FORM ---------- */
    setupForm() {
        const app = this.editingId ? this.apps.find(a => a.id === this.editingId) : null;
        const set = (id, value) => { this.el(id).value = value || ""; };

        this.admin.setupStorageSelect();
        if (this.admin.readyStorageAccounts().length > 0) this.el("storage-note").textContent = "Sirf icon aur screenshots is account mein jaate hain. App ki file nahi.";
        else ["upload-icon", "upload-shots"].forEach(id => { this.el(id).hidden = true; });

        this.el("app-form-title").textContent = app ? "Edit App" : "Add App";
        this.el("save-app").textContent = app ? "Update App" : "Save App";

        set("app-title", app?.title);
        set("app-slug", app?.slug);
        set("app-tagline", app?.tagline);
        set("app-overview", app?.overview);
        set("app-download", app?.downloadUrl);
        set("app-version", app?.version);
        set("app-size", app?.size);
        set("app-date", app?.date);
        set("app-support", app?.supportUrl);
        set("app-platform", app ? app.platform : "Windows");
        set("app-icon", app?.icon);
        this.el("app-status").value = app?.status || "published";
        this.el("app-auto").checked = app ? !!app.autoUpdate : true;

        this.setupSlug(!!app);
        this.setupDownload();
        this.setupImages(app?.screenshots || []);

        (app?.features || []).forEach(f => this.addFeature(f));
        (app?.faqs || []).forEach(f => this.addFaq(f));
        if (!app) { this.addFeature(); this.addFaq(); }
        this.el("add-feature").onclick = () => this.addFeature().querySelector("input").focus();
        this.el("add-faq").onclick = () => this.addFaq().querySelector("input").focus();

        this.el("app-form").addEventListener("submit", (e) => e.preventDefault());
        this.el("save-app").onclick = () => this.submit(app);
    }

    setupSlug(editing) {
        const title = this.el("app-title"), slug = this.el("app-slug");
        let manual = editing;
        const preview = () => { this.el("app-slug-preview").textContent = slug.value || "..."; };
        slug.addEventListener("input", () => { manual = true; preview(); });
        title.addEventListener("input", () => { if (!manual) { slug.value = this.admin.slugify(title.value); preview(); } });
        preview();
    }

    /* Link paste karte hi GitHub se version / size bhar do */
    setupDownload() {
        const link = this.el("app-download"), auto = this.el("app-auto"), status = this.el("app-release-status");
        const check = async () => {
            const url = link.value.trim();
            if (!auto.checked || !url) { this.admin.setStatus(status, "", ""); return; }
            this.admin.setStatus(status, "busy", "GitHub par check ho raha hai...");
            const latest = await AppManager.latestRelease(url);
            if (!status.isConnected || link.value.trim() !== url) return;
            if (!latest) {
                this.admin.setStatus(status, "error", "GitHub se version nahi mila. Link check karo, ya version neeche khud likh do.");
                return;
            }
            this.el("app-version").value = latest.version;
            this.el("app-size").value = latest.size;
            this.el("app-date").value = latest.date;
            this.admin.setStatus(status, "done", `✔ GitHub par latest: ${latest.version} (${latest.size})`);
        };
        link.addEventListener("change", check);
        auto.addEventListener("change", check);
        check();
    }

    /* ---------- FEATURES / QUESTIONS ROWS ---------- */
    addRow(containerId, inputHint, areaHint, inputValue, areaValue) {
        const row = document.createElement("div");
        row.className = "repeat-row";
        row.innerHTML = `
            <div class="input-with-btn"><input type="text"><button type="button" class="upload-btn remove-row">Remove</button></div>
            <textarea rows="3"></textarea>`;
        const input = row.querySelector("input"), area = row.querySelector("textarea");
        input.placeholder = inputHint; input.setAttribute("aria-label", inputHint); input.value = inputValue || "";
        area.placeholder = areaHint; area.setAttribute("aria-label", areaHint); area.value = areaValue || "";
        row.querySelector(".remove-row").onclick = () => row.remove();
        this.el(containerId).appendChild(row);
        return row;
    }

    addFeature(f) { return this.addRow("app-features", "Feature ka naam", "Har point nayi line mein likho", f?.title, (f?.points || []).join("\n")); }
    addFaq(f) { return this.addRow("app-faqs", "Sawaal", "Jawaab", f?.question, f?.answer); }

    rows(containerId) {
        return [...this.el(containerId).querySelectorAll(".repeat-row")]
            .map(r => ({ head: r.querySelector("input").value.trim(), text: r.querySelector("textarea").value.trim() }));
    }

    /* ---------- IMAGES ---------- */
    setupImages(shots) {
        this.shots = [...shots];
        const icon = this.el("app-icon"), img = this.el("app-icon-img"), empty = this.el("app-icon-empty");
        const preview = () => {
            img.hidden = true; empty.hidden = false;
            if (icon.value.trim()) img.src = icon.value.trim();
        };
        img.onload = () => { img.hidden = false; empty.hidden = true; };
        icon.addEventListener("input", preview);
        preview();

        this.el("upload-icon").onclick = async () => {
            const [url] = await this.upload("icon", false, this.el("icon-status"));
            if (url) { icon.value = url; preview(); }
        };
        this.el("upload-shots").onclick = async () => {
            this.shots.push(...await this.upload("screenshot", true, this.el("shots-status")));
            this.renderShots();
        };
        this.el("add-shot-url").onclick = () => {
            const input = this.el("app-shot-url");
            if (!input.value.trim()) return;
            this.shots.push(input.value.trim());
            input.value = "";
            this.renderShots();
        };
        this.renderShots();
    }

    async upload(kind, multiple, status) {
        const account = this.admin.selectedStorageAccount();
        const slug = this.admin.slugify(this.el("app-slug").value.trim());
        if (!slug) { alert("Pehle App Name / Slug bharo. Images usi naam ke folder mein jaayengi."); return []; }

        const files = await this.admin.pickFiles({ accept: "image/*", multiple });
        if (files.length === 0) return [];
        const stamp = Date.now();
        const items = files.map((file, i) => {
            const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
            return { file, key: `apps/${slug}/${kind}-${stamp}-${i + 1}.${ext}` };
        });
        try {
            const urls = await this.admin.uploadFiles(account, items, status);
            return items.map(it => urls[it.key]);
        } catch (err) {
            this.admin.setStatus(status, "error", "Upload fail: " + err.message);
            return [];
        }
    }

    renderShots() {
        const box = this.el("app-shots");
        if (!box) return;
        box.innerHTML = "";
        this.shots.forEach((src, i) => {
            const item = document.createElement("div");
            item.className = "admin-shot";
            item.innerHTML = `<img alt="Screenshot ${i + 1}">
                <div><button type="button" class="move" aria-label="Pehle lao" ${i === 0 ? "disabled" : ""}>←</button>
                <button type="button" class="remove" aria-label="Hatao">×</button></div>`;
            item.querySelector("img").src = src;
            item.querySelector(".move").onclick = () => { this.shots.splice(i - 1, 0, this.shots.splice(i, 1)[0]); this.renderShots(); };
            item.querySelector(".remove").onclick = () => { this.shots.splice(i, 1); this.renderShots(); };
            box.appendChild(item);
        });
    }

    /* ---------- SAVE ---------- */
    async submit(existing) {
        if (this.admin.uploading > 0) { alert("Upload complete hone do, phir save karo."); return; }
        const val = (id) => this.el(id).value.trim();

        const app = {
            ...(existing || {}),
            id: existing ? existing.id : "app_" + Date.now(),
            title: val("app-title"),
            slug: val("app-slug").toLowerCase(),
            tagline: val("app-tagline"),
            overview: val("app-overview"),
            platform: val("app-platform"),
            status: val("app-status"),
            icon: val("app-icon"),
            screenshots: [...this.shots],
            downloadUrl: val("app-download"),
            autoUpdate: this.el("app-auto").checked,
            version: val("app-version"),
            size: val("app-size"),
            date: val("app-date"),
            supportUrl: val("app-support"),
            features: this.rows("app-features").filter(r => r.head || r.text)
                .map(r => ({ title: r.head, points: r.text.split("\n").map(p => p.trim()).filter(Boolean) })),
            faqs: this.rows("app-faqs").filter(r => r.head || r.text).map(r => ({ question: r.head, answer: r.text })),
        };

        if (!app.title) { alert("App Name zaroori hai."); return; }
        if (!/^[a-z0-9_-]+$/.test(app.slug)) { alert("Slug mein sirf a-z, 0-9 aur - use karo."); return; }
        if (this.apps.some(a => a.slug === app.slug && a.id !== app.id)) { alert(`Slug "${app.slug}" pehle se kisi app ka hai.`); return; }
        if (app.features.some(f => !f.title)) { alert("Kisi feature ka naam khaali hai. Naam likho ya use Remove karo."); return; }
        if (app.faqs.some(f => !f.question || !f.answer)) { alert("Support mein kisi sawaal ya jawaab ka box khaali hai. Bharo ya Remove karo."); return; }
        if (app.status === "published" && !app.downloadUrl
            && !confirm("Download link khaali hai. Page par \"Coming soon\" dikhega. Save karein?")) return;

        const btn = this.el("save-app"), idle = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Saving...";
        try {
            await this.save(existing ? this.apps.map(a => a.id === app.id ? app : a) : [...this.apps, app]);
        } catch (err) {
            alert("Save nahi hua: " + err.message);
            btn.disabled = false;
            btn.textContent = idle;
            return;
        }
        alert(app.status === "published"
            ? `App save ho gaya aur LIVE hai: neerajvfx.com/app/${app.slug}`
            : "App Draft mein save ho gaya (website par nahi dikhega).");
        this.editingId = null;
        this.admin.loadPage("admin/apps.html");
    }
}

const appsAdmin = new AppsAdmin(adminManager);

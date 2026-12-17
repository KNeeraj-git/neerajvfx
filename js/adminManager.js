/*
====================================
Neeraj VFX CMS
Admin Manager v8.0 (Secure Server Admin + Multi-Account R2 Upload)
------------------------------------
- Login: Cloudflare Access (server har request verify karta hai)
- Save: seedha Cloudflare par — turant live (export/push ki zarurat nahi)
- Upload: thumbnail / MP4 / HLS folder → chuna hua content account (R2)
====================================
*/

class AdminManager {

    constructor() {
        this.content = document.getElementById("admin-content");
        this.menuButtons = document.querySelectorAll(".menu-btn");
        this.currentPage = "";
        this.editingProjectId = null;
        this.slugManuallyEdited = false;
        this.searchTerm = "";
        this.me = null;
        this.uploading = 0;

        // Thumbnail State Management
        this.thumbSourceType = "url";
        this.isThumbValid = false;
        this.currentThumbUrl = "";

        // Predefined VFX Industry Tags
        this.availableTags = [
            "CGI Compositing", "Compositing", "Paint & Prep", "Rotoscoping",
            "Matchmove", "Camera Tracking", "Object Tracking", "Keying",
            "Set Extension", "Look Development", "FX Integration", "3D Integration",
            "Projection", "Environment Extension", "Beauty Work"
        ];

        this.init();
    }

    async init() {
        this.bindMenu();

        try {
            this.me = await dataManager.adminRequest("/api/admin/me");
            await dataManager.loadAdminProjects();
        } catch (err) {
            this.showGate(err);
            return;
        }

        this.renderUserBox();

        window.addEventListener("beforeunload", (e) => {
            if (this.uploading > 0) {
                e.preventDefault();
                e.returnValue = "";
            }
        });

        this.loadPage("admin/dashboard.html");
    }

    /* Login / setup problem ho toh admin band, sirf message */
    showGate(err) {
        this.menuButtons.forEach(btn => { btn.disabled = true; btn.style.opacity = "0.4"; });

        let title = "Admin Not Available";
        let message = "Server se connect nahi ho paya. Internet check karke page reload karo.";

        if (err && (err.status === 401)) {
            title = "Login Required";
            message = "Aapka login expire ho gaya hai. Page reload karke dobara login karo.";
        } else if (err && err.status === 403) {
            title = "Access Denied";
            message = "Is account ko admin access nahi hai.";
        } else if (err && err.code === "security_not_configured") {
            title = "Security Setup Pending";
            message = "Admin security (Cloudflare Access) ka setup abhi poora nahi hua hai. Setup guide follow karo.";
        } else if (err && (err.status === 404 || err.status === 405 || err.status === 501)) {
            title = "Server Required";
            message = "Admin panel ko Cloudflare server chahiye. Live site par ya local test server (wrangler) se kholo.";
        }

        this.content.innerHTML = `
            <div class="page-header"><h1>${title}</h1></div>
            <div class="card"><p>${message}</p>
            <br><button class="publish-btn" onclick="location.reload()">Reload</button></div>`;
    }

    renderUserBox() {
        const box = document.getElementById("admin-user");
        if (!box || !this.me) return;
        const devBadge = this.me.devMode ? `<div class="admin-user-badge">LOCAL TEST MODE</div>` : "";
        const logout = this.me.devMode ? "" : `<a class="admin-logout" href="/cdn-cgi/access/logout">Logout</a>`;
        box.innerHTML = `
            ${devBadge}
            <div class="admin-user-label">Logged in as</div>
            <div class="admin-user-email"></div>
            ${logout}`;
        box.querySelector(".admin-user-email").textContent = this.me.email;
    }

    bindMenu() {
        this.menuButtons.forEach((button) => {
            button.addEventListener("click", () => {
                if (button.disabled) return;
                this.setActiveMenu(button);
                const page = button.textContent.trim();
                switch (page) {
                    case "Dashboard": this.loadPage("admin/dashboard.html"); break;
                    case "Add Project":
                        this.editingProjectId = null;
                        this.loadPage("admin/add-project.html");
                        break;
                    case "All Projects":
                        this.searchTerm = "";
                        this.loadPage("admin/all-projects.html");
                        break;
                    case "Apps": this.loadPage("admin/apps.html"); break;
                    case "Import / Export": this.loadPage("admin/import-export.html"); break;
                    case "Settings": this.loadPage("admin/settings.html"); break;
                }
            });
        });
    }

    setActiveMenu(activeButton) {
        this.menuButtons.forEach(btn => btn.classList.remove("active"));
        if (activeButton) activeButton.classList.add("active");
    }

    goToDashboard() {
        const dashboardBtn = [...this.menuButtons].find(btn => btn.textContent.trim() === "Dashboard");
        this.setActiveMenu(dashboardBtn);
        this.loadPage("admin/dashboard.html");
    }

    async loadPage(file) {
        if (this.uploading > 0 && !confirm("Upload abhi chal raha hai. Page badalne se upload ruk jayega. Continue?")) return;
        try {
            const response = await fetch(file, { cache: "no-cache" });
            if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}`);
            const html = await response.text();
            this.content.innerHTML = html;
            this.currentPage = file;
            this.afterPageLoad();
        } catch (error) {
            console.error(error);
            this.content.innerHTML = `<h2>Page Load Error</h2><p>${file} not found.</p>`;
        }
    }

    afterPageLoad() {
        if (this.currentPage.includes("add-project")) {
            this.slugManuallyEdited = false;

            // Reset state
            this.thumbSourceType = "url";
            this.isThumbValid = false;
            this.currentThumbUrl = "";

            this.setupStorageSelect();
            this.setupSlugAutoGenerate();
            this.setupTagsSystem();
            this.setupThumbnailUI();
            this.setupVideoFields();
            this.setupSaveProject();

            if (this.editingProjectId) {
                this.prefillProjectForm(this.editingProjectId);
            }
        }
        // Apps section: js/appsAdmin.js
        if (this.currentPage.includes("admin/apps.html")) appsAdmin.renderList();
        if (this.currentPage.includes("app-form")) appsAdmin.setupForm();

        if (this.currentPage.includes("dashboard")) {
            this.updateDashboard();
        }
        if (this.currentPage.includes("all-projects")) {
            this.setupSearch();
            this.renderAllProjects();
        }
        if (this.currentPage.includes("import-export")) {
            this.setupImportExport();
            this.renderBackups();
        }
        if (this.currentPage.includes("settings")) {
            this.renderSettings();
        }
    }

    /* ---------- SLUG ---------- */
    slugify(text) {
        return text.toString().toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-");
    }

    setupSlugAutoGenerate() {
        const titleInput = document.getElementById("project-title");
        const slugInput = document.getElementById("project-slug");
        if (!titleInput || !slugInput) return;

        slugInput.addEventListener("input", () => { this.slugManuallyEdited = true; });
        titleInput.addEventListener("input", () => {
            if (!this.slugManuallyEdited && !this.editingProjectId) {
                slugInput.value = this.slugify(titleInput.value);
            }
        });
    }

    /* ---------- TAGS SYSTEM ---------- */
    setupTagsSystem(selectedTags = []) {
        const container = document.getElementById("tags-container");
        if (!container) return;

        container.innerHTML = "";

        this.availableTags.forEach(tag => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tag-btn";
            btn.textContent = tag;
            btn.dataset.tag = tag;

            if (selectedTags.includes(tag)) {
                btn.classList.add("active");
            }

            btn.addEventListener("click", () => {
                btn.classList.toggle("active");
            });

            container.appendChild(btn);
        });
    }

    getSelectedTags() {
        const container = document.getElementById("tags-container");
        if (!container) return [];

        const activeBtns = container.querySelectorAll(".tag-btn.active");
        return Array.from(activeBtns).map(btn => btn.dataset.tag);
    }

    /* ---------- STORAGE ACCOUNT (kahan upload karna hai) ---------- */
    readyStorageAccounts() {
        return (this.me && this.me.storage ? this.me.storage : []).filter(a => a.ready);
    }

    setupStorageSelect() {
        const select = document.getElementById("storage-account");
        const note = document.getElementById("storage-note");
        const accounts = this.readyStorageAccounts();
        if (!select) return;

        if (accounts.length === 0) {
            select.innerHTML = `<option value="">— Upload setup baaki hai —</option>`;
            select.disabled = true;
            if (note) note.textContent = "Abhi upload band hai. Link paste karke project bana sakte ho. (Settings page par status dekho.)";
            return;
        }

        const saved = localStorage.getItem("neerajvfx_admin_storage");
        select.innerHTML = accounts.map(a => `<option value="${a.id}">${a.label} (${a.bucket})</option>`).join("");
        if (saved && accounts.some(a => a.id === saved)) select.value = saved;
        select.addEventListener("change", () => localStorage.setItem("neerajvfx_admin_storage", select.value));
        if (note) note.textContent = "Thumbnail aur video isi account ki R2 bucket mein upload honge.";
    }

    selectedStorageAccount() {
        const select = document.getElementById("storage-account");
        return select && !select.disabled ? select.value : "";
    }

    /* ---------- THUMBNAIL UI & LOGIC ---------- */
    setupThumbnailUI() {
        const tabs = document.querySelectorAll(".thumb-tab");
        const panels = document.querySelectorAll(".thumb-panel");
        const fileInput = document.getElementById("thumbnail-file");
        const urlInput = document.getElementById("thumbnail-url");
        const status = document.getElementById("thumb-upload-status");

        tabs.forEach(tab => {
            tab.addEventListener("click", () => {
                tabs.forEach(t => t.classList.remove("active"));
                panels.forEach(p => p.classList.remove("active"));
                tab.classList.add("active");
                this.thumbSourceType = tab.dataset.target;
                document.getElementById(`thumb-panel-${this.thumbSourceType}`).classList.add("active");
            });
        });

        urlInput.addEventListener("input", (e) => {
            const url = e.target.value.trim();
            if (url) this.loadImagePreview(url);
            else this.clearPreview();
        });

        // Upload setup nahi hai toh seedha "Image URL" tab dikhao
        if (this.readyStorageAccounts().length === 0) {
            const urlTab = document.querySelector('.thumb-tab[data-target="url"]');
            if (urlTab) urlTab.click();
        }

        if (fileInput) fileInput.addEventListener("change", async (e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file) return;

            const account = this.selectedStorageAccount();
            if (!account) { alert("Upload ke liye storage account setup nahi hai. Image URL paste karo."); return; }
            const folder = this.uploadFolder();
            if (!folder) return;

            const ext = (file.name.split(".").pop() || "webp").toLowerCase().replace(/[^a-z0-9]/g, "") || "webp";
            const key = `${folder}/thumbnail-${Date.now()}.${ext}`;

            try {
                const urls = await this.uploadFiles(account, [{ file, key }], status);
                const publicUrl = urls[key];
                urlInput.value = publicUrl;
                this.loadImagePreview(publicUrl);
                document.querySelector('.thumb-tab[data-target="url"]').click();
            } catch (err) {
                this.setStatus(status, "error", "Upload fail: " + err.message);
            }
        });
    }

    loadImagePreview(url) {
        const previewImg = document.getElementById("thumb-preview-img");
        const placeholder = document.getElementById("thumb-placeholder");

        previewImg.onload = () => {
            previewImg.style.display = "block";
            if (placeholder) placeholder.style.display = "none";
            this.isThumbValid = true;
        };
        previewImg.onerror = () => {
            this.clearPreview();
        };
        previewImg.src = url;
    }

    clearPreview() {
        const previewImg = document.getElementById("thumb-preview-img");
        const placeholder = document.getElementById("thumb-placeholder");

        previewImg.removeAttribute("src");
        previewImg.style.display = "none";
        if (placeholder) placeholder.style.display = "block";
        this.isThumbValid = false;
    }

    /* ---------- VIDEO FIELDS ---------- */
    setupVideoFields() {
        const select = document.getElementById("video-type");
        const container = document.getElementById("video-fields");
        if (!select || !container) return;

        const canUpload = this.readyStorageAccounts().length > 0;
        const field = (label, attrs, uploadKind) => {
            const btn = canUpload && uploadKind
                ? `<button type="button" class="upload-btn" data-upload="${uploadKind}">${uploadKind === "hls" ? "Upload HLS Folder" : "Upload MP4"}</button>`
                : "";
            return `<div class="form-group"><label>${label}</label>
                <div class="input-with-btn"><input type="text" class="vid-input" ${attrs}>${btn}</div>
                <div class="upload-status"></div></div>`;
        };

        const render = () => {
            let html = "";
            switch (select.value) {
                case "single-mp4":
                    html = field("Video URL (.mp4)", `placeholder="video.mp4"`, "file");
                    break;
                case "multi-mp4":
                    html = field("720p URL", `data-quality="720p"`, "file")
                         + field("1080p URL", `data-quality="1080p"`, "file")
                         + field("1440p URL", `data-quality="1440p"`, "file")
                         + field("4K URL", `data-quality="4K"`, "file");
                    break;
                case "hls":
                    html = field("Master Playlist (.m3u8)", `placeholder="master.m3u8"`, "hls");
                    break;
                case "external":
                    html = field("External Video URL", `placeholder="https://"`, null);
                    break;
            }
            container.innerHTML = html;
        };
        render();
        select.addEventListener("change", render);

        container.onclick = (e) => {
            const btn = e.target.closest(".upload-btn");
            if (!btn) return;
            const group = btn.closest(".form-group");
            const input = group.querySelector(".vid-input");
            const status = group.querySelector(".upload-status");
            if (btn.dataset.upload === "hls") this.pickAndUploadHls(input, status);
            else this.pickAndUploadVideo(input, status);
        };
    }

    collectVideoSources(videoType) {
        const inputs = document.querySelectorAll(".vid-input");
        const sources = {};
        if (videoType === "single-mp4" || videoType === "hls" || videoType === "external") {
            if (inputs[0] && inputs[0].value.trim()) sources["Auto"] = inputs[0].value.trim();
        } else if (videoType === "multi-mp4") {
            inputs.forEach(input => {
                if (input.value.trim()) sources[input.dataset.quality] = input.value.trim();
            });
        }
        return sources;
    }

    fillVideoSources(videoType, sources) {
        if (!sources) return;
        const inputs = document.querySelectorAll(".vid-input");
        if (videoType === "single-mp4" || videoType === "hls" || videoType === "external") {
            if (inputs[0] && sources["Auto"]) inputs[0].value = sources["Auto"];
        } else if (videoType === "multi-mp4") {
            inputs.forEach(input => {
                if (sources[input.dataset.quality]) input.value = sources[input.dataset.quality];
            });
        }
    }

    /* ---------- UPLOAD ENGINE ---------- */

    /* Har project ki files uske slug wale folder mein jaati hain */
    uploadFolder() {
        const slugInput = document.getElementById("project-slug");
        const slug = slugInput ? this.slugify(slugInput.value.trim()) : "";
        if (!slug) {
            alert("Upload se pehle Project Title / Slug bharo — files usi naam ke folder mein jaayengi.");
            return null;
        }
        return slug;
    }

    safeFileName(name) {
        const cleaned = name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|-+$/g, "");
        return cleaned || "file";
    }

    contentTypeFor(file) {
        const ext = (file.name.split(".").pop() || "").toLowerCase();
        const map = {
            m3u8: "application/vnd.apple.mpegurl", ts: "video/mp2t", m4s: "video/iso.segment",
            mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm",
            webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
            vtt: "text/vtt", key: "application/octet-stream",
        };
        return map[ext] || file.type || "application/octet-stream";
    }

    pickFiles({ accept = "", folder = false, multiple = false } = {}) {
        return new Promise((resolve) => {
            const input = document.createElement("input");
            input.type = "file";
            if (accept) input.accept = accept;
            if (multiple) input.multiple = true;
            if (folder) { input.webkitdirectory = true; input.multiple = true; }
            input.onchange = () => resolve([...input.files]);
            input.oncancel = () => resolve([]);
            input.click();
        });
    }

    async pickAndUploadVideo(targetInput, status) {
        const account = this.selectedStorageAccount();
        if (!account) { alert("Storage account select karo."); return; }
        const folder = this.uploadFolder();
        if (!folder) return;

        const [file] = await this.pickFiles({ accept: "video/*,.mp4,.mov,.m4v,.webm" });
        if (!file) return;

        const key = `${folder}/video-${Date.now()}-${this.safeFileName(file.name)}`;
        try {
            const urls = await this.uploadFiles(account, [{ file, key }], status);
            targetInput.value = urls[key];
        } catch (err) {
            this.setStatus(status, "error", "Upload fail: " + err.message);
        }
    }

    async pickAndUploadHls(targetInput, status) {
        const account = this.selectedStorageAccount();
        if (!account) { alert("Storage account select karo."); return; }
        const folder = this.uploadFolder();
        if (!folder) return;

        const files = (await this.pickFiles({ folder: true })).filter(f => !/(^|\/)(\.|Thumbs\.db$|desktop\.ini$)/i.test(f.webkitRelativePath || f.name));
        if (files.length === 0) return;

        // "MyFolder/720p/seg1.ts" → "720p/seg1.ts" (naam bilkul same rehte hain — playlist inhi naamon ko dhoondti hai)
        const relPath = (f) => (f.webkitRelativePath || f.name).split("/").slice(1).join("/") || f.name;
        const playlists = files.filter(f => f.name.toLowerCase().endsWith(".m3u8"))
            .sort((a, b) => relPath(a).split("/").length - relPath(b).split("/").length);
        if (playlists.length === 0) {
            alert("Is folder mein koi .m3u8 playlist nahi mili. HLS output folder select karo (jisme master.m3u8 ho).");
            return;
        }
        const master = playlists.find(f => f.name.toLowerCase() === "master.m3u8") || playlists[0];

        const totalMB = files.reduce((s, f) => s + f.size, 0) / (1024 * 1024);
        if (!confirm(`${files.length} files (${totalMB.toFixed(1)} MB) upload hongi. Playlist: ${relPath(master)}\nContinue?`)) return;

        const base = `${folder}/hls-${Date.now()}`;
        const items = files.map(file => ({ file, key: `${base}/${relPath(file)}` }));
        try {
            const urls = await this.uploadFiles(account, items, status);
            targetInput.value = urls[`${base}/${relPath(master)}`];
        } catch (err) {
            this.setStatus(status, "error", "Upload fail: " + err.message);
        }
    }

    setStatus(el, kind, text) {
        if (!el) return;
        el.className = `upload-status ${kind}`;
        el.textContent = text;
    }

    xhrPut(url, file, contentType, onProgress) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", url);
            xhr.setRequestHeader("Content-Type", contentType);
            xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded); };
            xhr.onload = () => (xhr.status >= 200 && xhr.status < 300) ? resolve() : reject(new Error(`R2 HTTP ${xhr.status}`));
            xhr.onerror = () => reject(new Error("Network / CORS error (R2 bucket ka CORS setup check karo)"));
            xhr.send(file);
        });
    }

    /* items: [{ file, key }] → { key: publicUrl } */
    async uploadFiles(account, items, statusEl) {
        this.uploading++;
        const totalBytes = items.reduce((s, it) => s + it.file.size, 0) || 1;
        const loaded = new Map();
        let doneFiles = 0;
        const show = () => {
            const bytes = [...loaded.values()].reduce((s, v) => s + v, 0);
            const pct = Math.min(100, Math.floor((bytes / totalBytes) * 100));
            const filesText = items.length > 1 ? ` · ${doneFiles}/${items.length} files` : "";
            this.setStatus(statusEl, "busy", `Uploading ${pct}%${filesText} — page band mat karna`);
        };

        try {
            show();
            // 1. Server se upload links lo (ek baar mein 100 tak)
            const signed = {};
            for (let i = 0; i < items.length; i += 100) {
                const batch = items.slice(i, i + 100);
                const res = await dataManager.adminRequest("/api/admin/upload-urls", {
                    method: "POST",
                    body: { account, files: batch.map(it => ({ key: it.key })) },
                });
                res.files.forEach(f => { signed[f.key] = f; });
            }

            // 2. Files seedha R2 mein bhejo (4 ek saath, fail ho toh 2 baar dobara)
            let next = 0;
            const worker = async () => {
                while (next < items.length) {
                    const it = items[next++];
                    let attempt = 0;
                    while (true) {
                        try {
                            await this.xhrPut(signed[it.key].uploadUrl, it.file, this.contentTypeFor(it.file), (b) => { loaded.set(it.key, b); show(); });
                            break;
                        } catch (err) {
                            if (++attempt > 2) throw new Error(`${it.file.name}: ${err.message}`);
                            await new Promise(r => setTimeout(r, 1500 * attempt));
                        }
                    }
                    loaded.set(it.key, it.file.size);
                    doneFiles++;
                    show();
                }
            };
            await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker));

            this.setStatus(statusEl, "done", `✔ Upload complete${items.length > 1 ? ` (${items.length} files)` : ""}`);
            const out = {};
            items.forEach(it => { out[it.key] = signed[it.key].publicUrl; });
            return out;
        } finally {
            this.uploading--;
        }
    }

    /* ---------- SAVE PROJECT ---------- */
    setupSaveProject() {
        const saveBtn = document.getElementById("save-project");
        if (!saveBtn) return;

        const idleText = this.editingProjectId ? "Update Project" : "Save Project";
        saveBtn.textContent = idleText;

        saveBtn.onclick = async (e) => {
            e.preventDefault();

            if (this.uploading > 0) { alert("Upload complete hone do, phir save karo."); return; }

            const title = document.getElementById("project-title").value.trim();
            const slug = document.getElementById("project-slug").value.trim();
            const tags = this.getSelectedTags();
            const overview = document.getElementById("project-overview").value.trim();
            const videoType = document.getElementById("video-type").value;
            const statusEl = document.getElementById("project-status");
            const featuredEl = document.getElementById("project-featured");
            const showreelEl = document.getElementById("project-showreel");

            if (!title) { alert("Project Title is required."); return; }
            if (!slug) { alert("Project Slug is required."); return; }
            if (!/^[a-z0-9_-]+$/i.test(slug)) { alert("Slug mein sirf a-z, 0-9 aur - use karo."); return; }
            if (tags.length === 0) { alert("Please select at least one Tag."); return; }

            if (dataManager.isSlugTaken(slug, this.editingProjectId)) {
                alert(`Slug "${slug}" is already in use. Please choose another.`);
                return;
            }

            if (!this.isThumbValid) {
                alert("Thumbnail Image load nahi ho payi. Please upload karo ya sahi URL do.");
                return;
            }

            const videoSources = this.collectVideoSources(videoType);
            if (Object.keys(videoSources).length === 0) {
                alert("Kam se kam ek video URL daalna zaroori hai.");
                return;
            }

            const isHomeShowreel = showreelEl ? showreelEl.checked : false;

            const project = {
                title, slug, tags, overview,
                thumbnail: document.getElementById("thumbnail-url").value.trim(),
                status: statusEl ? statusEl.value : "draft",
                featured: featuredEl ? featuredEl.checked : false,
                isHomeShowreel: isHomeShowreel,
                video: { type: videoType, sources: videoSources }
            };

            let newList = this.editingProjectId
                ? dataManager.withUpdatedProject(this.editingProjectId, project)
                : dataManager.withAddedProject(project);

            // Sirf ek hi Home Showreel ho sakta hai
            if (isHomeShowreel) {
                const targetId = this.editingProjectId || newList[newList.length - 1].id;
                newList = newList.map(p => p.id === targetId ? p : { ...p, isHomeShowreel: false });
            }

            saveBtn.disabled = true;
            saveBtn.textContent = "Publishing...";
            try {
                await dataManager.saveToServer(newList);
            } catch (err) {
                alert("Save nahi hua: " + err.message);
                saveBtn.disabled = false;
                saveBtn.textContent = idleText;
                return;
            }

            alert(project.status === "published"
                ? "Project save ho gaya aur website par LIVE hai."
                : "Project Draft mein save ho gaya (website par nahi dikhega).");
            this.editingProjectId = null;
            this.goToDashboard();
        };
    }

    /* ---------- PREFILL (EDIT MODE) ---------- */
    prefillProjectForm(id) {
        const project = dataManager.getProjectById(id);
        if (!project) return;

        document.getElementById("project-title").value = project.title || "";
        document.getElementById("project-slug").value = project.slug || "";
        document.getElementById("project-overview").value = project.overview || "";

        if (project.tags && Array.isArray(project.tags)) {
            this.setupTagsSystem(project.tags);
        } else if (project.category) {
            this.setupTagsSystem([project.category]);
        }

        const statusEl = document.getElementById("project-status");
        const featuredEl = document.getElementById("project-featured");
        const showreelEl = document.getElementById("project-showreel");

        if (statusEl) statusEl.value = project.status || "draft";
        if (featuredEl) featuredEl.checked = !!project.featured;
        if (showreelEl) showreelEl.checked = !!project.isHomeShowreel;

        this.slugManuallyEdited = true;

        if (project.thumbnail) {
            this.currentThumbUrl = project.thumbnail;
            const urlTab = document.querySelector('.thumb-tab[data-target="url"]');
            if (urlTab) urlTab.click();

            const urlInput = document.getElementById("thumbnail-url");
            if (urlInput) {
                urlInput.value = project.thumbnail;
                this.loadImagePreview(project.thumbnail);
            }
        }

        const videoTypeSelect = document.getElementById("video-type");
        if (project.video && project.video.type) {
            videoTypeSelect.value = project.video.type;
            videoTypeSelect.dispatchEvent(new Event("change"));
            setTimeout(() => { this.fillVideoSources(project.video.type, project.video.sources); }, 0);
        }
    }

    /* ---------- DASHBOARD / LIST / SEARCH ---------- */
    setupSearch() {
        const searchInput = document.getElementById("project-search");
        if (!searchInput) return;
        searchInput.value = this.searchTerm;
        searchInput.addEventListener("input", () => {
            this.searchTerm = searchInput.value.trim().toLowerCase();
            this.renderAllProjects();
        });
    }

    renderAllProjects() {
        const container = document.getElementById("all-projects-list");
        if (!container) return;

        let projects = dataManager.getProjects();
        if (this.searchTerm) {
            projects = projects.filter(p => {
                const titleMatch = (p.title || "").toLowerCase().includes(this.searchTerm);
                const tagMatch = p.tags ? p.tags.some(tag => tag.toLowerCase().includes(this.searchTerm)) : false;
                return titleMatch || tagMatch;
            });
        }

        if (projects.length === 0) {
            container.innerHTML = `<div class="card"><p>${this.searchTerm ? "Koi matching project nahi mila." : 'Abhi koi project nahi hai. "Add Project" se ek naya project banao.'}</p></div>`;
            return;
        }

        container.innerHTML = projects.map(project => {
            const displayTags = (project.tags && project.tags.length > 0) ? project.tags.join(', ') : (project.category || "—");
            const showreelBadge = project.isHomeShowreel ? `<span style="font-size: 1.1em; margin-left: 6px;" title="Set as Home Showreel">🏠</span>` : "";

            return `
            <div class="card project-row">
                <div>
                    <h3>${project.title || "(Untitled)"} ${project.featured ? "⭐" : ""} ${showreelBadge}</h3>
                    <p style="color:#e50914; font-weight:500; font-size:13px; margin-bottom:4px;">${displayTags}</p>
                    <p><b style="font-weight:500; color: ${project.status === 'published' ? '#4caf50' : '#ff9800'}">${project.status || "draft"}</b> · ${project.date || "—"}</p>
                </div>
                <div class="actions">
                    <button class="publish-btn edit-project-btn" style="padding: 8px 16px; font-size: 13px;" data-id="${project.id}">Edit</button>
                    <button class="publish-btn delete-project-btn" style="padding: 8px 16px; font-size: 13px; background:#2a2a2a; color:#fff;" data-id="${project.id}" data-title="${(project.title || "this project").replace(/"/g, "&quot;")}">Delete</button>
                </div>
            </div>
            `;
        }).join("");

        container.querySelectorAll(".delete-project-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                if (!confirm(`Delete "${btn.dataset.title}"? Website se turant hat jayega. (Import / Export page ke Backups se wapas la sakte ho.)`)) return;
                btn.disabled = true;
                try {
                    await dataManager.saveToServer(dataManager.withoutProject(btn.dataset.id));
                } catch (err) {
                    alert("Delete nahi hua: " + err.message);
                    btn.disabled = false;
                    return;
                }
                this.renderAllProjects();
            });
        });

        container.querySelectorAll(".edit-project-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                this.editingProjectId = btn.dataset.id;
                this.loadPage("admin/add-project.html");
            });
        });
    }

    /* ---------- IMPORT / EXPORT / BACKUPS ---------- */
    setupImportExport() {
        const exportBtn = document.getElementById("export-btn");
        const importBtn = document.getElementById("import-btn");
        const fileInput = document.getElementById("import-file");

        if (exportBtn) exportBtn.onclick = () => dataManager.exportJSON();

        if (importBtn) {
            importBtn.onclick = () => {
                const file = fileInput.files[0];
                if (!file) { alert("Pehle ek JSON file select karo."); return; }

                const reader = new FileReader();
                reader.onload = async (e) => {
                    let list;
                    try {
                        list = dataManager.parseImport(e.target.result);
                    } catch (err) {
                        alert("Invalid JSON file: " + err.message);
                        return;
                    }
                    if (!confirm(`${list.length} projects import honge aur website ka current data replace ho jayega (turant live). Continue?`)) return;
                    try {
                        await dataManager.saveToServer(list);
                    } catch (err) {
                        alert("Import nahi hua: " + err.message);
                        return;
                    }
                    alert("Import successful — website update ho gayi.");
                    this.goToDashboard();
                };
                reader.readAsText(file);
            };
        }
    }

    /*
      Cloudflare KV ki list ko kisi delete ki khabar duniya bhar mein pahunchne mein
      ~1 minute lagta hai. Isliye jo backup abhi delete kiya, use yahan yaad rakhte hain
      (10 min tak) aur list mein dobara nahi dikhate — chahe server ki list purani ho.
    */
    deletedBackups() {
        let map = {};
        try { map = JSON.parse(sessionStorage.getItem("neerajvfx_deleted_backups") || "{}") || {}; } catch (e) { map = {}; }
        const cutoff = Date.now() - 10 * 60 * 1000;
        Object.keys(map).forEach(k => { if (map[k] < cutoff) delete map[k]; });
        return map;
    }

    rememberDeletedBackup(key) {
        const map = this.deletedBackups();
        map[key] = Date.now();
        try { sessionStorage.setItem("neerajvfx_deleted_backups", JSON.stringify(map)); } catch (e) { /* ignore */ }
    }

    async renderBackups() {
        const container = document.getElementById("backups-list");
        if (!container) return;
        container.innerHTML = `<p>Loading...</p>`;

        let backups;
        try {
            backups = (await dataManager.adminRequest("/api/admin/backups")).backups;
        } catch (err) {
            container.innerHTML = `<p>Backups load nahi hue: ${err.message}</p>`;
            return;
        }
        const deleted = this.deletedBackups();
        backups = backups.filter(b => !deleted[b.key]);
        const emptyMessage = `<p>Abhi koi backup nahi hai. Har save ke saath purana data yahan apne aap aa jayega.</p>`;
        if (backups.length === 0) {
            container.innerHTML = emptyMessage;
            return;
        }

        container.innerHTML = backups.slice(0, 50).map(b => {
            const when = new Date(b.time).toLocaleString();
            const count = b.count != null ? `${b.count} ${b.type === "apps" ? "apps" : "projects"}` : "";
            const key = b.key.replace(/"/g, "&quot;");
            return `<div class="backup-row">
                <div><b>${when}</b> <small>${count}</small></div>
                <div class="backup-actions">
                    <button class="publish-btn restore-btn" data-key="${key}">Restore</button>
                    <button class="publish-btn delete-backup-btn" data-key="${key}" data-when="${when}">Delete</button>
                </div>
            </div>`;
        }).join("");

        container.querySelectorAll(".delete-backup-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                if (!confirm(`${btn.dataset.when} wala backup hamesha ke liye delete karein?\n\nIse wapas nahi la sakte. Website ka current data par koi asar nahi padega.`)) return;
                btn.disabled = true;
                try {
                    await dataManager.adminRequest("/api/admin/backups", { method: "DELETE", body: { key: btn.dataset.key } });
                } catch (err) {
                    alert("Backup delete nahi hua: " + err.message);
                    btn.disabled = false;
                    return;
                }
                // Server se list dobara mangne ke bajaye row ko turant hata do
                this.rememberDeletedBackup(btn.dataset.key);
                const row = btn.closest(".backup-row");
                if (row) row.remove();
                if (!container.querySelector(".backup-row")) container.innerHTML = emptyMessage;
            });
        });

        container.querySelectorAll(".restore-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                if (!confirm("Is backup ko wapas live karein? Current data bhi pehle backup ho jayega.")) return;
                btn.disabled = true;
                try {
                    await dataManager.adminRequest("/api/admin/backups", { method: "POST", body: { key: btn.dataset.key } });
                    await dataManager.loadAdminProjects();
                    appsAdmin.apps = null;      // apps list bhi dobara server se aaye
                } catch (err) {
                    alert("Restore nahi hua: " + err.message);
                    btn.disabled = false;
                    return;
                }
                alert("Backup restore ho gaya — website update ho gayi.");
                this.goToDashboard();
            });
        });
    }

    /* ---------- SETTINGS (status) ---------- */
    renderSettings() {
        const box = document.getElementById("settings-status");
        if (!box || !this.me) return;

        const ok = (v) => v ? `<span class="status-ok">✔ Ready</span>` : `<span class="status-bad">✖ Setup baaki</span>`;
        const storageRows = (this.me.storage || []).map(a => `
            <tr>
                <td>${a.label}</td>
                <td>${a.bucket || "—"}</td>
                <td>${ok(a.ready)}${a.ready ? "" : `<div class="missing">Missing: ${a.missing.join(", ")}</div>`}</td>
            </tr>`).join("");

        box.innerHTML = `
            <div class="card">
                <h3>Login</h3>
                <p>Logged in as: <b class="settings-email"></b>${this.me.devMode ? " (local test mode)" : ""}</p>
            </div>
            <div class="card" style="margin-top:20px;">
                <h3>Projects Data</h3>
                <p>Cloudflare KV (PROJECTS_KV): ${ok(this.me.kvReady)}</p>
                <p>Abhi data aa raha hai: <b>${dataManager.source === "kv" ? "Cloudflare KV (live)" : "data/projects.json file (pehli save ke baad KV)"}</b></p>
            </div>
            <div class="card" style="margin-top:20px;">
                <h3>Upload Storage Accounts</h3>
                <table class="status-table">
                    <thead><tr><th>Account</th><th>Bucket</th><th>Status</th></tr></thead>
                    <tbody>${storageRows}</tbody>
                </table>
            </div>`;
        box.querySelector(".settings-email").textContent = this.me.email;
    }

    updateDashboard() {
        if (typeof dataManager === "undefined") return;
        const projects = dataManager.getProjects();

        let allTags = [];
        projects.forEach(p => {
            if (p.tags) allTags = allTags.concat(p.tags);
            else if (p.category) allTags.push(p.category);
        });
        const uniqueTags = [...new Set(allTags)];

        let totalSources = 0;
        projects.forEach(project => {
            if (!project.video) return;
            if (project.video.type === "multi-mp4" && project.video.sources) totalSources += Object.keys(project.video.sources).length;
            else totalSources++;
        });

        const pCount = document.getElementById("dashboard-total-projects");
        const cCountHeading = document.querySelector("#dashboard-total-categories")?.previousElementSibling;
        if(cCountHeading) cCountHeading.textContent = "Tags Used";

        const cCount = document.getElementById("dashboard-total-categories");
        const sCount = document.getElementById("dashboard-total-sources");

        if (pCount) pCount.textContent = projects.length;
        if (cCount) cCount.textContent = uniqueTags.length;
        if (sCount) sCount.textContent = totalSources;
    }
}
const adminManager = new AdminManager();

/*
  Cloudflare Pages Function — /project?slug=...
  Har project page ka title, description, thumbnail aur canonical URL
  server par hi set karta hai, taaki Google aur WhatsApp / LinkedIn
  previews mein sahi project dikhe.

  Note: file ka naam "project.js" hai kyunki Cloudflare /project.html ko
  /project par redirect kar deta hai — function isi route par chalta hai.
*/
export async function onRequestGet(context) {
    const { request, next, env } = context;
    const url = new URL(request.url);
    const slug = url.searchParams.get('slug');

    // 1. Original project.html page
    const response = await next();

    // Slug nahi hai ya page theek se nahi aaya, toh normal page bhej do
    if (!slug || !response.ok) return response;

    try {
        // 2. projects.json padho (static files se seedha)
        const dataUrl = new URL('/data/projects.json', request.url);
        const dataRes = env && env.ASSETS ? await env.ASSETS.fetch(dataUrl) : await fetch(dataUrl);
        if (!dataRes.ok) return response;
        const data = await dataRes.json();

        // 3. Slug ke hisaab se published project dhoondo
        const project = (data.projects || []).find(p => p.slug === slug && p.status === 'published');
        if (!project) return response;

        // 4. SEO data
        const title = `${project.title} | Neeraj VFX`;

        const rawDesc = (project.overview || "Watch the VFX breakdown and cinematic compositing work by Neeraj Kumar.")
            .replace(/[\r\n]+/g, ' ').trim();
        const description = rawDesc.length > 150 ? rawDesc.substring(0, 147) + "..." : rawDesc;

        let image = project.thumbnail || "https://neerajvfx.com/assets/logos/social_preview.webp";
        if (!image.startsWith('http')) {
            image = new URL(image, request.url).href; // Relative path ko full URL banata hai
        }

        // Canonical hamesha main domain par (www / preview link par bhi)
        const pageUrl = `https://neerajvfx.com/project?slug=${encodeURIComponent(project.slug)}`;

        const setContent = (value) => ({ element(e) { e.setAttribute('content', value); } });

        // 5. HTMLRewriter se tags badal kar bhej do
        return new HTMLRewriter()
            .on('title', { element(e) { e.setInnerContent(title); } })
            .on('link[rel="canonical"]', { element(e) { e.setAttribute('href', pageUrl); } })
            .on('meta[name="title"]', setContent(title))
            .on('meta[name="description"]', setContent(description))
            .on('meta[property="og:url"]', setContent(pageUrl))
            .on('meta[property="og:title"]', setContent(title))
            .on('meta[property="og:description"]', setContent(description))
            .on('meta[property="og:image"]', setContent(image))
            .on('meta[property="twitter:title"]', setContent(title))
            .on('meta[property="twitter:description"]', setContent(description))
            .on('meta[property="twitter:image"]', setContent(image))
            .transform(response);

    } catch (err) {
        // Koi error aaye toh website na toote, normal page dikha do
        return response;
    }
}

/*
  /admin/* — agar koi admin ko neerajvfx.pages.dev (bina login gate wala
  purana address) se khole, toh use neerajvfx.com par bhej do, jahan
  Cloudflare Access login laga hai. (Data waise bhi server par protected hai.)
*/
export async function onRequest(context) {
    const url = new URL(context.request.url);
    if (url.hostname === "neerajvfx.pages.dev") {
        return Response.redirect(`https://neerajvfx.com${url.pathname}${url.search}`, 302);
    }
    return context.next();
}

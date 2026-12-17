/* /apps likhne par bhi /app khule */
export function onRequestGet(context) {
    return Response.redirect(new URL("/app", context.request.url).href, 302);
}

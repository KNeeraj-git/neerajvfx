/*
  POST /api/admin/upload-urls
  { account: "content1", files: [{ key: "slug/thumb-123.webp" }, ...] }
  → har file ke liye 1 ghante wala upload link + upload ke baad ka public link.
  Browser file seedha us account ki R2 mein bhejta hai.
*/
import { getAccount } from "../../_lib/storage.js";
import { presignR2Put, encodeKeyPath } from "../../_lib/s3presign.js";

const MAX_FILES = 100;

function isSafeKey(key) {
    return typeof key === "string"
        && key.length > 0 && key.length <= 512
        && !key.startsWith("/") && !key.includes("\\")
        && !key.split("/").some(part => part === "" || part === "." || part === "..")
        && !/[\u0000-\u001f\u007f]/.test(key);
}

export async function onRequestPost(context) {
    const { request, env } = context;
    let body;
    try { body = await request.json(); } catch (e) { body = null; }
    if (!body || typeof body.account !== "string" || !Array.isArray(body.files)) {
        return Response.json({ error: "bad_request", message: "Invalid request" }, { status: 400 });
    }
    if (body.files.length === 0 || body.files.length > MAX_FILES) {
        return Response.json({ error: "bad_request", message: `1 se ${MAX_FILES} files ek baar mein` }, { status: 400 });
    }

    const account = getAccount(env, body.account);
    if (!account) {
        return Response.json({ error: "storage_not_ready", message: "Ye storage account abhi setup nahi hai." }, { status: 400 });
    }

    const results = [];
    for (const f of body.files) {
        const key = f && f.key;
        if (!isSafeKey(key)) return Response.json({ error: "bad_key", message: `File path galat hai: ${key}` }, { status: 400 });
        const uploadUrl = await presignR2Put({
            accountId: account.accountId,
            bucket: account.bucket,
            key,
            accessKeyId: account.accessKeyId,
            secretAccessKey: account.secretAccessKey,
            expiresIn: 3600,
        });
        results.push({ key, uploadUrl, publicUrl: `${account.publicUrl.replace(/\/+$/, "")}/${encodeKeyPath(key)}` });
    }
    return Response.json({ files: results });
}

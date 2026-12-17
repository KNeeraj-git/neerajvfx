/*
  R2 / S3 presigned URL (AWS Signature V4) — bina kisi library ke.
  Admin ko ek temporary (1 ghante wala) upload link milta hai, jisse
  browser file seedha content account ki R2 bucket mein bhejta hai.
  Secret key kabhi browser tak nahi jaati.
*/
const enc = new TextEncoder();

function toHex(buffer) {
    return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(key, data) {
    const rawKey = typeof key === "string" ? enc.encode(key) : key;
    const cryptoKey = await crypto.subtle.importKey("raw", rawKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(data)));
}

async function sha256Hex(text) {
    return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export function encodeRfc3986(str) {
    return encodeURIComponent(str).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

/* Object key ko URL path mein badalna: har "/" wala hissa alag se encode */
export function encodeKeyPath(key) {
    return key.split("/").map(encodeRfc3986).join("/");
}

export async function presignUrl({
    method = "PUT",
    host,
    path,               // already-encoded path, e.g. "/bucket/folder/file.mp4"
    region = "auto",
    service = "s3",
    accessKeyId,
    secretAccessKey,
    expiresIn = 3600,
    date = new Date(),
}) {
    const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");   // 20130524T000000Z
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${region}/${service}/aws4_request`;

    const params = {
        "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
        "X-Amz-Credential": `${accessKeyId}/${scope}`,
        "X-Amz-Date": amzDate,
        "X-Amz-Expires": String(expiresIn),
        "X-Amz-SignedHeaders": "host",
    };
    const canonicalQuery = Object.keys(params).sort()
        .map(k => `${encodeRfc3986(k)}=${encodeRfc3986(params[k])}`)
        .join("&");

    const canonicalRequest = [
        method,
        path,
        canonicalQuery,
        `host:${host}\n`,
        "host",
        "UNSIGNED-PAYLOAD",
    ].join("\n");

    const stringToSign = [
        "AWS4-HMAC-SHA256",
        amzDate,
        scope,
        await sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = await hmac("AWS4" + secretAccessKey, dateStamp);
    const kRegion = await hmac(kDate, region);
    const kService = await hmac(kRegion, service);
    const kSigning = await hmac(kService, "aws4_request");
    const signature = toHex(await hmac(kSigning, stringToSign));

    return `https://${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/* R2 ke liye: account + bucket + key se upload (PUT) link */
export function presignR2Put({ accountId, bucket, key, accessKeyId, secretAccessKey, expiresIn = 3600 }) {
    return presignUrl({
        method: "PUT",
        host: `${accountId}.r2.cloudflarestorage.com`,
        path: `/${encodeRfc3986(bucket)}/${encodeKeyPath(key)}`,
        region: "auto",
        accessKeyId,
        secretAccessKey,
        expiresIn,
    });
}

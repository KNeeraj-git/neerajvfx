/*
  Content storage accounts (alag-alag Cloudflare accounts ki R2 buckets).

  Yahan sirf PUBLIC jaankari hai (account ID, bucket naam, public link).
  Upload keys (secret) yahan NAHI hain — wo Cloudflare Pages ke
  "Variables and Secrets" mein encrypted rakhi jaati hain:

      R2_<ID>_ACCESS_KEY_ID
      R2_<ID>_SECRET_ACCESS_KEY

  <ID> = neeche wala "id" CAPITAL letters mein. Example: id "content1" →
      R2_CONTENT1_ACCESS_KEY_ID  aur  R2_CONTENT1_SECRET_ACCESS_KEY

  Naya account jodna ho toh bas list mein ek entry badhao + uski 2 secrets.
*/
export const STORAGE_ACCOUNTS = [
    {
        id: "content1",
        label: "Content Account 1",
        accountId: "debf0a0a681b5bfc6348acbe7010a7e3",                 // Cloudflare Account ID
        bucket: "neerajvfx-assets",                                     // R2 bucket ka naam
        publicUrl: "https://pub-66ab9d6fa4d24e1cbadbe0b3f79ffa0c.r2.dev", // public link (end mein / nahi)
    },
    {
        id: "content2",
        label: "Content Account 2",
        accountId: "",
        bucket: "",
        publicUrl: "",
    },
];

function secretNames(id) {
    const ID = id.toUpperCase().replace(/[^A-Z0-9]/g, "_");
    return { keyId: `R2_${ID}_ACCESS_KEY_ID`, secret: `R2_${ID}_SECRET_ACCESS_KEY`, prefix: `R2_${ID}_` };
}

/* accountId / bucket / publicUrl — upar list se, ya Cloudflare variables se:
   R2_<ID>_ACCOUNT_ID, R2_<ID>_BUCKET, R2_<ID>_PUBLIC_URL */
function resolve(env, a) {
    const { prefix } = secretNames(a.id);
    return {
        ...a,
        accountId: a.accountId || env[`${prefix}ACCOUNT_ID`] || "",
        bucket: a.bucket || env[`${prefix}BUCKET`] || "",
        publicUrl: (a.publicUrl || env[`${prefix}PUBLIC_URL`] || "").replace(/\/+$/, ""),
    };
}

/* Browser ko dikhane layak list (secrets ke bina) */
export function describeAccounts(env) {
    return STORAGE_ACCOUNTS.map(raw => {
        const a = resolve(env, raw);
        const names = secretNames(a.id);
        const missing = [];
        if (!a.accountId) missing.push("accountId");
        if (!a.bucket) missing.push("bucket");
        if (!a.publicUrl) missing.push("publicUrl");
        if (!env[names.keyId]) missing.push(names.keyId);
        if (!env[names.secret]) missing.push(names.secret);
        return { id: a.id, label: a.label, bucket: a.bucket, publicUrl: a.publicUrl, ready: missing.length === 0, missing };
    });
}

/* Server ke andar use: secrets ke saath poori jaankari */
export function getAccount(env, id) {
    const raw = STORAGE_ACCOUNTS.find(x => x.id === id);
    if (!raw) return null;
    const a = resolve(env, raw);
    const names = secretNames(a.id);
    const accessKeyId = env[names.keyId];
    const secretAccessKey = env[names.secret];
    if (!a.accountId || !a.bucket || !a.publicUrl || !accessKeyId || !secretAccessKey) return null;
    return { ...a, accessKeyId, secretAccessKey };
}

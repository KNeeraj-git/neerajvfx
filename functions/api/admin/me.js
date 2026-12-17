/* GET /api/admin/me — kaun login hai + setup ka status */
import { describeAccounts } from "../../_lib/storage.js";

export async function onRequestGet(context) {
    const { env, data } = context;
    return Response.json({
        email: data.admin.email,
        devMode: !!data.admin.dev,
        kvReady: !!env.PROJECTS_KV,
        storage: describeAccounts(env),
    });
}

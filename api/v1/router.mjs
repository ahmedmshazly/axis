import {createApp} from '../_app.mjs';

// Vercel serverless function for every /api/v1/* path that has no
// dedicated function file (D-122). The vercel.json rewrite forwards
// unmatched /api/v1/* requests here; the shared Express app routes
// them internally, exactly as the local server (api/server.mjs) does.
// That is what wires /api/v1/account, /api/v1/billing/* (checkout,
// portal, status, webhook) and /api/v1/admin/* on Vercel — without
// this file + rewrite those routes 404 at the platform level even
// though the app registers them (the deployment only had api/server,
// api/v1/health and api/v1/workspace as functions).
// Existing files win: /api/v1/health and /api/v1/workspace are served
// by their own functions first, because Vercel checks the filesystem
// before applying rewrites. The webhook's raw-body ordering is
// preserved because this exports the whole app, not one route.
// Env vars required at import time: AXIS_ORIGIN,
// GOOGLE_CLOUD_PROJECT, and either ADC or FIREBASE_SERVICE_ACCOUNT_JSON.
export default createApp();

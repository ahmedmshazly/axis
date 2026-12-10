import {createApp} from '../_app.mjs';

// Vercel serverless function for /api/v1/workspace (GET + PUT + PATCH)
// and /api/v1/workspace/first-run-seen (POST). The shared Express app
// already mounts these exact paths, so the default export is the app
// itself. Env vars required at import time: AXIS_ORIGIN,
// GOOGLE_CLOUD_PROJECT, and either ADC or FIREBASE_SERVICE_ACCOUNT_JSON.
// Slice 18 (D-42): no AXIS_OWNER_UID — any verified UID owns its own doc.
export default createApp();

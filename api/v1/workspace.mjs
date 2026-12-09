import {createApp} from '../_app.mjs';

// Vercel serverless function for /api/v1/workspace (GET + PUT).
// The shared Express app already mounts this exact path, so the default
// export is the app itself. Env vars required at import time:
// AXIS_OWNER_UID, AXIS_ORIGIN, GOOGLE_CLOUD_PROJECT, and either ADC or
// FIREBASE_SERVICE_ACCOUNT_JSON.
export default createApp();

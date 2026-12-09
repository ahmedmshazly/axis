// Vercel serverless function for /api/v1/health. Process-only check on
// purpose: it answers without touching Firebase, so it proves the function
// itself is up even before credentials are configured.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.json({status: 'ok', scope: 'process-only'});
}

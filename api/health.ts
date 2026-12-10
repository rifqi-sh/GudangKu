export default function handler(_req: any, res: any) {
  return res.status(200).json({
    ok: true,
    runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-express',
    envConfigured: Boolean(process.env.GAS_WEB_APP_URL),
    hasSecret: Boolean(process.env.GAS_API_SECRET),
    timestamp: new Date().toISOString(),
  });
}

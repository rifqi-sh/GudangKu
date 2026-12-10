const ALLOWED_INITIAL_HOSTS = new Set(['script.google.com']);
const ALLOWED_REDIRECT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

export function validateGasWebAppUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!ALLOWED_INITIAL_HOSTS.has(parsed.hostname)) return null;
    if (!parsed.pathname.startsWith('/macros/s/') || !parsed.pathname.endsWith('/exec')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function forwardToGas(options: {
  method: string;
  targetUrl: URL;
  secret?: string;
  authToken?: string;
  queryAction?: string;
  bodyPayload?: Record<string, unknown>;
}): Promise<{ status: number; data: unknown }> {
  const { method, targetUrl, secret, authToken, queryAction, bodyPayload } = options;

  let currentUrl = new URL(targetUrl.toString());
  let currentMethod = method === 'POST' ? 'POST' : 'GET';
  let currentBody: string | undefined;

  if (currentMethod === 'GET') {
    if (queryAction) {
      currentUrl.searchParams.set('action', queryAction);
    }
    if (secret) {
      currentUrl.searchParams.set('secret', secret);
    }
    if (authToken) {
      currentUrl.searchParams.set('authToken', authToken);
    }
  } else {
    const payload = {
      ...(bodyPayload || {}),
      ...(secret ? { secret } : {}),
      ...(authToken && !(bodyPayload && 'authToken' in bodyPayload) ? { authToken } : {}),
    };
    currentBody = JSON.stringify(payload);
  }

  // Follow up to 4 Google Apps Script redirects safely on allowlisted hosts only
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(currentUrl.toString(), {
      method: currentMethod,
      headers: currentMethod === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: currentMethod === 'POST' ? currentBody : undefined,
      redirect: 'manual',
      cache: 'no-store',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          status: 502,
          data: { ok: false, error: 'Google Apps Script mengembalikan redirect kosong.' },
        };
      }
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.protocol !== 'https:' || !ALLOWED_REDIRECT_HOSTS.has(nextUrl.hostname)) {
        return {
          status: 502,
          data: { ok: false, error: 'Host redirect Google Apps Script tidak diizinkan.' },
        };
      }
      currentUrl = nextUrl;
      // GAS 302 redirects convert POST to GET for reading ContentService output
      currentMethod = 'GET';
      currentBody = undefined;
      continue;
    }

    const rawText = await response.text();
    try {
      const parsed = JSON.parse(rawText);
      return { status: response.ok ? 200 : response.status, data: parsed };
    } catch {
      return {
        status: 502,
        data: {
          ok: false,
          error:
            'Respons dari Google Apps Script bukan JSON valid. Pastikan Deployment diset "Who has access: Anyone".',
        },
      };
    }
  }

  return {
    status: 502,
    data: { ok: false, error: 'Terlalu banyak redirect dari Google Apps Script.' },
  };
}

export default async function handler(req: any, res: any) {
  try {
    const envUrl = process.env.GAS_WEB_APP_URL || '';
    const envSecret = process.env.GAS_API_SECRET || '';

    const headerUrl =
      typeof req.headers?.['x-gas-url'] === 'string' ? req.headers['x-gas-url'] : '';
    const headerSecret =
      typeof req.headers?.['x-gas-secret'] === 'string' ? req.headers['x-gas-secret'] : '';
    const authHeader =
      typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : typeof req.query?.authToken === 'string'
      ? req.query.authToken
      : '';

    const rawTarget = envUrl || headerUrl;
    if (!rawTarget) {
      return res.status(400).json({
        ok: false,
        error:
          'GAS_WEB_APP_URL belum dikonfigurasi di Vercel Environment Variables maupun header koneksi.',
      });
    }

    const validUrl = validateGasWebAppUrl(rawTarget);
    if (!validUrl) {
      return res.status(400).json({
        ok: false,
        error:
          'URL Google Apps Script tidak valid. Harus diawali https://script.google.com/macros/s/ dan diakhiri /exec',
      });
    }

    const activeSecret = envUrl ? envSecret : headerSecret;
    const action =
      typeof req.query?.action === 'string' ? req.query.action : 'bootstrap';

    let parsedBody: Record<string, unknown> | undefined;
    if (req.method === 'POST') {
      if (typeof req.body === 'string') {
        parsedBody = JSON.parse(req.body || '{}');
      } else if (req.body && typeof req.body === 'object') {
        parsedBody = req.body as Record<string, unknown>;
      } else {
        parsedBody = {};
      }
    }

    const result = await forwardToGas({
      method: req.method || 'GET',
      targetUrl: validUrl,
      secret: activeSecret,
      authToken: bearerToken,
      queryAction: action,
      bodyPayload: parsedBody,
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.status(result.status).json(result.data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return res.status(500).json({ ok: false, error: message });
  }
}

/**
 * Vercel Serverless Function: proxy server-to-server tới Cổng EMRHUB (Bộ Y Tế).
 * Loại bỏ hoàn toàn header Origin / Referer của trình duyệt để tránh lỗi Spring Security
 * "HTTP 403 Invalid CORS request" từ api.emrhub.vn / api-sandbox.emrhub.vn.
 */

export const config = {
  api: {
    bodyParser: false,
  },
};

const TARGETS = {
  prod: 'https://api.emrhub.vn',
  sandbox: 'https://api-sandbox.emrhub.vn',
};

async function readRawBody(req) {
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length > 0) return Buffer.concat(chunks);
  }
  if (req && req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body) || typeof req.body === 'string') return req.body;
    return JSON.stringify(req.body);
  }
  return undefined;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, service-type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const rawUrl = String(req.url || '');
    const queryTMatch = rawUrl.match(/[?&]t=([^&]+)/);
    const rawT = req.query?.t || (queryTMatch ? decodeURIComponent(queryTMatch[1]) : 'prod');
    const t = String(Array.isArray(rawT) ? rawT[0] : rawT || 'prod');
    const base = TARGETS[t] || TARGETS.prod;

    let p = '';
    if (Array.isArray(req.query?.match)) {
      p = req.query.match.join('/');
    } else if (req.query?.match) {
      p = String(req.query.match);
    } else if (Array.isArray(req.query?.p)) {
      p = req.query.p.join('/');
    } else if (req.query?.p) {
      p = String(req.query.p);
    }

    const matchQueryP = rawUrl.match(/[?&]p=([^&]+)/);
    if (matchQueryP) {
      const decoded = decodeURIComponent(matchQueryP[1]);
      if (decoded.length > p.length) p = decoded;
    }
    const directPathMatch = rawUrl.match(/\/api\/emrhub-(?:prod|sandbox)\/(.+?)(?:\?|$)/);
    if (directPathMatch) {
      const decoded = decodeURIComponent(directPathMatch[1]);
      if (decoded.length > p.length) p = decoded;
    }

    p = p.replace(/^\/+/, '');
    if (!p || p.includes('..') || /^https?:/i.test(p)) {
      return res.status(400).json({ message: 'Đường dẫn đích EMRHUB không hợp lệ.' });
    }

    const url = `${base}/${p}`;
    const method = String(req.method || 'GET').toUpperCase();
    const hasBody = !['GET', 'HEAD'].includes(method);
    const body = hasBody ? await readRawBody(req) : undefined;

    const reqHeaders = {
      'Content-Type': req.headers?.['content-type'] || 'application/json; charset=utf-8',
      Accept: 'application/json',
    };
    if (req.headers?.['authorization']) {
      reqHeaders['Authorization'] = req.headers['authorization'];
    }
    if (req.headers?.['service-type']) {
      reqHeaders['service-type'] = req.headers['service-type'];
    }

    const upstream = await fetch(url, {
      method,
      headers: reqHeaders,
      body: hasBody && body && body.length !== 0 ? body : undefined,
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(text);
  } catch (e) {
    return res.status(502).json({
      message: `EMRHUB proxy error: ${e && e.message ? e.message : e}`,
    });
  }
}

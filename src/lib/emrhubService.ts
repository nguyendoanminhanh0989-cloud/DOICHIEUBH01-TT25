/**
 * SERVICE ĐẨY HỒ SƠ KHÁM SỨC KHỎE LÊN CỔNG EMRHUB (BỘ Y TẾ)
 * -------------------------------------------------------------------------
 * Theo "Tài liệu hướng dẫn liên thông API" chính thức của Bộ Y Tế & đặc tả kỹ thuật:
 *   1. POST {base}/api/auth/login                 -> JWT Bearer (3600s, cache RAM, refresh trước 60s)
 *   2. POST {base}/api/platform/data-sync/push    -> envelope { header, data, signature }
 *
 * Header chuẩn (theo ảnh Postman thực tế của BYT):
 *   version: "1.0.6"
 *   sender_id: <Mã GLN 13 số của CSKCB>
 *   receiver_id: "emrhub" (chuẩn Cổng EMRHUB tiếp nhận)
 *   txn_type: "sync_checkup"
 *   msg_type: "101"
 *   data_type: "xml/base64"
 *   send_datetime: Unix timestamp 13 số (Long)
 *   msg_id: <sender_id><YYMMDD><UUIDv4_HEX_32>
 *
 * Chữ ký kép:
 *   header_sha   = SHA256(json_compact(header)).HEX.upper()
 *   data_sha     = SHA256(data_base64.strip()).HEX.upper()
 *   compare_data = `${header_sha}.${data_sha}`
 *   signature    = BASE64(RSA_PKCS1_V15_SHA256(compare_data, private_key))
 */

export interface EmrhubConfig {
  apiUrl: string;           // kskUrlDomain
  loginUrl?: string;        // kskLoginUrl
  pushUrl?: string;         // kskPushUrl
  senderId: string;         // kskSenderId (Username chính cổng KSK toàn dân)
  username: string;         // kskUsername (Username API cổng KSK toàn dân)
  password?: string;        // kskPassword (Password API cổng KSK toàn dân)
  version?: string;         // kskVersion
  serviceType?: string;     // kskServiceType
  receiverId?: string;      // kskReceiverId
  txnType?: string;         // kskTxnType
  msgType?: string;         // kskMsgType
  publicKey?: string;       // kskPublicKey
  privateKey: string;       // kskPrivateKey (PEM PKCS#8)
  guiCongVneidMoi?: string; // kskGuiCongVneidMoi
}

export const EMRHUB_DEFAULT_BASE_URL = 'https://api.emrhub.vn';
export const EMRHUB_DEFAULT_LOGIN_URL = '/api/auth/login';
export const EMRHUB_DEFAULT_PUSH_URL = '/api/platform/data-sync/push';
export const EMRHUB_DEFAULT_RECEIVER_ID = 'TTYQG';
export const EMRHUB_PROTOCOL_VERSION = '1.0.6';
export const EMRHUB_SERVICE_TYPE = '100';
export const EMRHUB_DEFAULT_TXN_TYPE = 'sync_checkup';
export const EMRHUB_DEFAULT_MSG_TYPE = '101';
export const EMRHUB_DEFAULT_GUI_CONG_VNEID_MOI = '1';

export interface EmrhubPushResult {
  ok: boolean;
  httpStatus: number;
  code?: string | number;
  message?: string;
  syncCode?: string;
  msgId: string;
  rawResponse?: string;
  jwtClaims?: Record<string, any> | null;
}

/** Giải mã payload của JWT token (hỗ trợ UTF-8 & base64url, dùng để chẩn đoán mã cơ sở trong token) */
export function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const b64url = parts[1];
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const jsonStr = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
}

export function formatJwtClaimsSummary(claims: Record<string, any> | null | undefined): string {
  if (!claims || typeof claims !== 'object') return '';
  const skip = new Set(['exp', 'iat', 'nbf', 'jti']);
  return Object.entries(claims)
    .filter(([k]) => !skip.has(k))
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(', ');
}

interface CachedToken {
  key: string;
  token: string;
  expiresAt: number;
}
let tokenCache: CachedToken | null = null;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Lấy origin của cổng (chấp nhận người dùng dán cả đường dẫn đầy đủ) */
export function normalizeBaseUrl(apiUrl?: string): string {
  const raw = (apiUrl || '').trim();
  if (!raw) return EMRHUB_DEFAULT_BASE_URL;
  try {
    return new URL(raw).origin;
  } catch {
    return EMRHUB_DEFAULT_BASE_URL;
  }
}

/** Chuyển sang đường dẫn proxy nội bộ nếu gọi từ trình duyệt bị chặn CORS */
function resolveProxyBaseUrl(base: string): string {
  const lower = base.toLowerCase();
  if (lower.includes('api-sandbox.emrhub.vn')) return '/api/emrhub-sandbox';
  if (lower.includes('api.emrhub.vn')) return '/api/emrhub-prod';
  return base;
}

async function fetchWithCorsFallback(base: string, path: string, init: RequestInit): Promise<Response> {
  const isBrowser =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol || '');
  const proxyBase = resolveProxyBaseUrl(base);

  if (isBrowser && proxyBase !== base) {
    return await fetch(`${proxyBase}${path}`, init);
  }

  try {
    return await fetch(`${base}${path}`, init);
  } catch (err) {
    if (proxyBase !== base) {
      return await fetch(`${proxyBase}${path}`, init);
    }
    throw err;
  }
}

/** Tài khoản API chuẩn: <MÃ_GLN>_api */
export function resolveUsername(cfg: EmrhubConfig): string {
  const u = (cfg.username || '').trim();
  return u || `${(cfg.senderId || '').trim()}_api`;
}

const bytesToHexUpper = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();

const bytesToBase64 = (bytes: Uint8Array): string => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

export const utf8ToBase64 = (s: string): string => bytesToBase64(new TextEncoder().encode(s));

async function sha256HexUpper(s: string): Promise<string> {
  return bytesToHexUpper(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

/** msg_id = <SENDER_ID><YYMMDD><UUID_HEX_32> */
export function buildMsgId(senderId: string, now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const uuidHex = crypto.randomUUID().replace(/-/g, '');
  return `${senderId}${yy}${mm}${dd}${uuidHex}`;
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  if (/BEGIN RSA PRIVATE KEY/.test(pem)) {
    throw new Error('Private Key định dạng PKCS#1 (BEGIN RSA PRIVATE KEY) chưa được hỗ trợ. Hãy chuyển sang PKCS#8 (BEGIN PRIVATE KEY).');
  }
  const b64 = stripPemBody(pem);
  if (!b64) throw new Error('Chưa cấu hình Private Key để ký số.');
  const der = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

function stripPemBody(pem: string): string {
  return String(pem || '')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
}

async function importPublicKey(pem: string): Promise<CryptoKey> {
  if (/BEGIN (RSA )?PRIVATE KEY/.test(pem)) {
    throw new Error('Chuỗi này là PRIVATE KEY, không phải Public Key (SPKI).');
  }
  const b64 = stripPemBody(pem);
  if (!b64) throw new Error('Chưa cấu hình Public Key.');
  const der = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return crypto.subtle.importKey('spki', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

/** Ký chuỗi compare_data = header_sha.data_sha */
export async function signEnvelope(header: Record<string, any>, dataBase64: string, privateKeyPem: string): Promise<string> {
  // JSON rút gọn: không khoảng trắng sau ':' và ',' (JSON.stringify mặc định đã đúng)
  const headerSha = await sha256HexUpper(JSON.stringify(header));
  const dataSha = await sha256HexUpper(dataBase64.trim());
  const compareData = `${headerSha}.${dataSha}`;
  const key = await importPrivateKey(privateKeyPem);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(compareData));
  return bytesToBase64(new Uint8Array(sig));
}

export async function emrhubLogin(cfg: EmrhubConfig, force = false): Promise<string> {
  const base = normalizeBaseUrl(cfg.apiUrl);
  const username = resolveUsername(cfg);
  const key = `${base}|${username}`;
  if (!force && tokenCache && tokenCache.key === key && tokenCache.expiresAt - 60_000 > Date.now()) {
    return tokenCache.token;
  }

  const loginPath = (cfg.loginUrl || EMRHUB_DEFAULT_LOGIN_URL).trim();
  const res = await fetchWithCorsFallback(base, loginPath.startsWith('/') ? loginPath : `/${loginPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ username, password: cfg.password || '' }),
  });
  const rawText = await res.text().catch(() => '');
  let json: any = {};
  try {
    json = rawText ? JSON.parse(rawText) : {};
  } catch {
    json = {};
  }
  const token = json?.data?.token;
  if (!res.ok || !token) {
    tokenCache = null;
    const errMsg =
      json?.header?.res_msg ||
      json?.header?.res_code ||
      json?.message ||
      rawText.trim().slice(0, 180) ||
      'Không nhận được token xác thực';
    throw new Error(`Đăng nhập EMRHUB thất bại (HTTP ${res.status}): ${errMsg}`);
  }
  const expiresIn = Number(json?.data?.expires_in) || 3600;
  tokenCache = { key, token, expiresAt: Date.now() + expiresIn * 1000 };
  return token;
}

export function clearEmrhubToken() {
  tokenCache = null;
}

/**
 * Đẩy 1 file XML KSK (đã sinh theo chuẩn TT25/2026 của BYT) lên Cổng EMRHUB.
 * - Retry tối đa 3 lần khi lỗi mạng / HTTP 504 (nghỉ 2 giây)
 * - HTTP 401: xóa cache token, đăng nhập lại và gửi lại
 */
export async function pushKskXml(
  cfg: EmrhubConfig,
  xmlContent: string,
  fallbackSignature?: string
): Promise<EmrhubPushResult> {
  const senderId = (cfg.senderId || '').trim();
  if (!senderId) throw new Error('Thiếu Username chính / sender_id (kskSenderId) trong cấu hình EMRHUB.');

  const base = normalizeBaseUrl(cfg.apiUrl);
  const pushPathRaw = (cfg.pushUrl || EMRHUB_DEFAULT_PUSH_URL).trim();
  const pushPath = pushPathRaw.startsWith('/') ? pushPathRaw : `/${pushPathRaw}`;
  const dataBase64 = utf8ToBase64(xmlContent).trim();
  const receiverId = (cfg.receiverId || '').trim() || EMRHUB_DEFAULT_RECEIVER_ID;
  const version = (cfg.version || '').trim() || EMRHUB_PROTOCOL_VERSION;
  const txnType = (cfg.txnType || '').trim() || EMRHUB_DEFAULT_TXN_TYPE;
  const msgType = (cfg.msgType || '').trim() || EMRHUB_DEFAULT_MSG_TYPE;
  const serviceType = (cfg.serviceType || '').trim() || EMRHUB_SERVICE_TYPE;

  // Header chuẩn đúng thứ tự theo tài liệu Postman chính thức của BYT
  const header = {
    version,
    sender_id: senderId,
    receiver_id: receiverId,
    txn_type: txnType,
    msg_type: msgType,
    data_type: 'xml/base64',
    send_datetime: Date.now(),
    msg_id: buildMsgId(senderId),
  };

  let signature = '';
  if ((cfg.privateKey || '').trim()) {
    signature = await signEnvelope(header, dataBase64, cfg.privateKey);
  } else if (fallbackSignature) {
    signature = fallbackSignature.replace(/\s+/g, '');
  } else {
    throw new Error('Chưa có Private Key hoặc Chữ ký số (Token/SmartCA) để ký gói tin gửi EMRHUB.');
  }

  const body = JSON.stringify({ header, data: dataBase64, signature });

  let relogged = false;
  let lastErr: any = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const token = await emrhubLogin(cfg);
      const res = await fetchWithCorsFallback(base, pushPath, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'service-type': serviceType,
        },
        body,
      });

      if (res.status === 401 && !relogged) {
        relogged = true;
        clearEmrhubToken();
        attempt--; // không tính vào số lần thử lại
        continue;
      }
      if (res.status === 504 && attempt < 3) {
        await sleep(2000);
        continue;
      }

      const json: any = await res.json().catch(() => ({}));

      // Kiểm tra phản hồi theo cả 2 định dạng (chuẩn Cổng EMRHUB thực tế & fallback)
      // Khi thành công: json.data.data_state === "0" hoặc HTTP 200 không có res_code lỗi
      const isSuccess = res.ok && (
        json?.data?.data_state === '0' ||
        json?.code === 200 ||
        (!json?.header?.res_code && !json?.header?.res_msg) ||
        json?.header?.res_code === 'CM_SUCCESS'
      );

      const resCode = json?.header?.res_code || json?.code;
      const msgParts = [
        json?.header?.res_msg,
        json?.data?.message_notify || json?.data?.data_state_msg || json?.message,
      ]
        .map(v => (typeof v === 'string' ? v.trim() : ''))
        .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
      const resMsg = msgParts.join(' — ');
      const syncCode = json?.header?.ref_msg_id || json?.header?.msg_id || json?.data?.sync_code || header.msg_id;

      return {
        ok: isSuccess,
        httpStatus: res.status,
        code: resCode,
        message: resMsg,
        syncCode,
        msgId: header.msg_id,
        rawResponse: JSON.stringify(json).slice(0, 600),
        jwtClaims: decodeJwtPayload(token),
      };
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(2000);
    }
  }
  throw new Error(`Không kết nối được Cổng EMRHUB: ${lastErr?.message || lastErr}`);
}

export type EmrhubCheckStatus = 'ok' | 'warn' | 'error';

export interface EmrhubDiagnosticItem {
  id: 'fields' | 'publicKey' | 'privateKey' | 'keyPair' | 'login';
  label: string;
  status: EmrhubCheckStatus;
  detail: string;
}

export interface EmrhubDiagnosticReport {
  overallOk: boolean;
  hasError: boolean;
  hasWarning: boolean;
  durationMs: number;
  items: EmrhubDiagnosticItem[];
}

/**
 * Chẩn đoán toàn diện cấu hình & kết nối Cổng EMRHUB (không đẩy hồ sơ thật):
 * 1. Kiểm tra đủ 5 trường bắt buộc + quy ước Username/SenderId/URL
 * 2. Kiểm tra định dạng kskPublicKey (SPKI)
 * 3. Kiểm tra định dạng kskPrivateKey (PKCS#8) & phát hiện dán nhầm/dán trùng Public Key
 * 4. Ký thử & đối chiếu khớp cặp khóa Private <-> Public (RSASSA-PKCS1-v1_5 SHA-256)
 * 5. Gọi API đăng nhập thật (POST /api/auth/login) kiểm tra username/password & kết nối mạng
 */
export async function testEmrhubConfig(cfg: EmrhubConfig): Promise<EmrhubDiagnosticReport> {
  const startedAt = Date.now();
  const items: EmrhubDiagnosticItem[] = [];

  const username = (cfg.username || '').trim();
  const password = cfg.password || '';
  const senderId = (cfg.senderId || '').trim();
  const publicKeyPem = (cfg.publicKey || '').trim();
  const privateKeyPem = (cfg.privateKey || '').trim();
  const apiUrl = normalizeBaseUrl(cfg.apiUrl);

  // 1. Kiểm tra các trường cơ bản
  const missing: string[] = [];
  if (!username) missing.push('kskUsername');
  if (!password) missing.push('kskPassword');
  if (!senderId) missing.push('kskSenderId');
  if (!privateKeyPem) missing.push('kskPrivateKey');

  if (missing.length > 0) {
    items.push({
      id: 'fields',
      label: '1. Thông tin tài khoản & đường dẫn',
      status: 'error',
      detail: `Thiếu trường bắt buộc: ${missing.join(', ')}.`,
    });
  } else {
    const hints: string[] = [];
    if (!username.toLowerCase().endsWith('_api')) {
      hints.push('kskUsername thường có hậu tố "_api" (VD: 8934285069839_api)');
    }
    if (senderId.toLowerCase().endsWith('_api')) {
      hints.push('kskSenderId là Username chính (không có "_api")');
    }
    if (!publicKeyPem) {
      hints.push('Chưa nhập kskPublicKey nên không kiểm tra đối chiếu được cặp khóa');
    }
    const envLabel = apiUrl.includes('sandbox') ? 'Sandbox' : 'Production (Chính thức)';
    items.push({
      id: 'fields',
      label: '1. Thông tin tài khoản & đường dẫn',
      status: hints.length > 0 ? 'warn' : 'ok',
      detail:
        hints.length > 0
          ? `Đủ trường chính (${envLabel} • ${apiUrl}). Lưu ý: ${hints.join('; ')}.`
          : `Hợp lệ (${envLabel} • ${apiUrl} • sender_id: ${senderId}).`,
    });
  }

  // 2. Kiểm tra kskPublicKey
  let parsedPublicKey: CryptoKey | null = null;
  if (!publicKeyPem) {
    items.push({
      id: 'publicKey',
      label: '2. Khóa công khai (kskPublicKey)',
      status: 'warn',
      detail: 'Đang bỏ trống kskPublicKey (cần nhập để kiểm tra khớp cặp với Private Key).',
    });
  } else {
    try {
      parsedPublicKey = await importPublicKey(publicKeyPem);
      const hasPemWrap = /-----BEGIN PUBLIC KEY-----/.test(publicKeyPem) && /-----END PUBLIC KEY-----/.test(publicKeyPem);
      items.push({
        id: 'publicKey',
        label: '2. Khóa công khai (kskPublicKey)',
        status: hasPemWrap ? 'ok' : 'warn',
        detail: hasPemWrap
          ? 'Định dạng RSA Public Key (SPKI) hợp lệ.'
          : 'Giải mã được khóa công khai nhưng thiếu dòng -----BEGIN PUBLIC KEY----- / -----END PUBLIC KEY----- (nên giữ nguyên khung PEM).',
      });
    } catch (err: any) {
      items.push({
        id: 'publicKey',
        label: '2. Khóa công khai (kskPublicKey)',
        status: 'error',
        detail: `kskPublicKey không hợp lệ: ${err?.message || String(err)}`,
      });
    }
  }

  // 3. Kiểm tra kskPrivateKey
  let parsedPrivateKey: CryptoKey | null = null;
  const pubBody = stripPemBody(publicKeyPem);
  const privBody = stripPemBody(privateKeyPem);

  if (!privateKeyPem) {
    items.push({
      id: 'privateKey',
      label: '3. Khóa bí mật (kskPrivateKey)',
      status: 'error',
      detail: 'Chưa nhập kskPrivateKey (PKCS#8) để ký số gói tin gửi EMRHUB.',
    });
  } else if (pubBody && privBody && pubBody === privBody) {
    items.push({
      id: 'privateKey',
      label: '3. Khóa bí mật (kskPrivateKey)',
      status: 'error',
      detail: 'Ô kskPrivateKey đang bị dán TRÙNG với kskPublicKey! Hãy vào admin.emrhub.vn/profile sao chép đúng Private Key (chuỗi dài hơn, bắt đầu bằng -----BEGIN PRIVATE KEY-----).',
    });
  } else if (/-----BEGIN PUBLIC KEY-----/i.test(privateKeyPem)) {
    items.push({
      id: 'privateKey',
      label: '3. Khóa bí mật (kskPrivateKey)',
      status: 'error',
      detail: 'Chuỗi trong ô kskPrivateKey đang có tiêu đề PUBLIC KEY, không phải Private Key PKCS#8!',
    });
  } else {
    try {
      parsedPrivateKey = await importPrivateKey(privateKeyPem);
      const hasPemWrap = /-----BEGIN PRIVATE KEY-----/.test(privateKeyPem) && /-----END PRIVATE KEY-----/.test(privateKeyPem);
      items.push({
        id: 'privateKey',
        label: '3. Khóa bí mật (kskPrivateKey)',
        status: hasPemWrap ? 'ok' : 'warn',
        detail: hasPemWrap
          ? 'Định dạng RSA Private Key (PKCS#8) hợp lệ.'
          : 'Giải mã được Private Key nhưng thiếu dòng -----BEGIN PRIVATE KEY----- / -----END PRIVATE KEY----- (nên giữ nguyên khung PEM).',
      });
    } catch (err: any) {
      // Kiểm tra xem có phải người dùng dán nhầm Public Key (kể cả khi thiếu BEGIN/END) vào ô Private Key hay không
      let isActuallyPublicKey = false;
      try {
        await importPublicKey(privateKeyPem);
        isActuallyPublicKey = true;
      } catch { }

      items.push({
        id: 'privateKey',
        label: '3. Khóa bí mật (kskPrivateKey)',
        status: 'error',
        detail: isActuallyPublicKey
          ? 'Chuỗi trong ô kskPrivateKey thực chất là PUBLIC KEY (SPKI), không phải Private Key PKCS#8! Hãy thay bằng Private Key.'
          : `kskPrivateKey không hợp lệ: ${err?.message || String(err)}`,
      });
    }
  }

  // 4. Ký thử & đối chiếu khớp cặp khóa
  if (!parsedPrivateKey) {
    items.push({
      id: 'keyPair',
      label: '4. Ký thử & khớp cặp khóa (RSA-SHA256)',
      status: 'error',
      detail: 'Không thể ký thử vì kskPrivateKey chưa hợp lệ.',
    });
  } else {
    try {
      const sampleBytes = new TextEncoder().encode('EMRHUB_DIAGNOSTIC_SAMPLE');
      const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', parsedPrivateKey, sampleBytes);
      if (parsedPublicKey) {
        const matched = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', parsedPublicKey, sig, sampleBytes);
        items.push({
          id: 'keyPair',
          label: '4. Ký thử & khớp cặp khóa (RSA-SHA256)',
          status: matched ? 'ok' : 'error',
          detail: matched
            ? 'Ký thử thành công và xác thực khớp 100% với kskPublicKey.'
            : 'kskPrivateKey ký được nhưng KHÔNG KHỚP với kskPublicKey! Hai khóa không thuộc cùng một cặp.',
        });
      } else {
        items.push({
          id: 'keyPair',
          label: '4. Ký thử & khớp cặp khóa (RSA-SHA256)',
          status: 'warn',
          detail: 'kskPrivateKey ký thử thành công, nhưng chưa có kskPublicKey hợp lệ để đối chiếu khớp cặp.',
        });
      }
    } catch (err: any) {
      items.push({
        id: 'keyPair',
        label: '4. Ký thử & khớp cặp khóa (RSA-SHA256)',
        status: 'error',
        detail: `Lỗi ký thử RSA-SHA256: ${err?.message || String(err)}`,
      });
    }
  }

  // 5. Gọi API đăng nhập thật lên EMRHUB
  if (!username || !password) {
    items.push({
      id: 'login',
      label: '5. Kết nối & Đăng nhập Cổng EMRHUB',
      status: 'error',
      detail: 'Chưa thể thử đăng nhập vì thiếu kskUsername hoặc kskPassword.',
    });
  } else {
    try {
      const t0 = Date.now();
      const token = await emrhubLogin(cfg, true);
      const loginMs = Date.now() - t0;
      const expiresSec = tokenCache ? Math.max(0, Math.round((tokenCache.expiresAt - Date.now()) / 1000)) : 3600;
      const claims = decodeJwtPayload(token);
      const claimSummary = formatJwtClaimsSummary(claims);
      items.push({
        id: 'login',
        label: '5. Kết nối & Đăng nhập Cổng EMRHUB',
        status: 'ok',
        detail: `Đăng nhập thành công (${loginMs} ms) • Đã nhận JWT Token (hiệu lực ~${Math.round(expiresSec / 60)} phút, độ dài ${token.length} ký tự)${claimSummary ? ` • Token claims: ${claimSummary}` : ''}.`,
      });
    } catch (err: any) {
      const msg = String(err?.message || err);
      let hint = '';
      if (/Invalid CORS/i.test(msg)) {
        hint = ' — Máy chủ EMRHUB từ chối header Origin của trình duyệt (cần đi qua proxy server-to-server).';
      } else if (/HTTP 401/i.test(msg)) {
        hint = ' — Kiểm tra lại kskUsername / kskPassword hoặc đúng môi trường Sandbox/Production.';
      } else if (/HTTP 403/i.test(msg)) {
        hint = ' — Tài khoản chưa được cấp quyền API hoặc bị giới hạn IP.';
      } else if (/HTTP 404/i.test(msg)) {
        hint = ' — Sai đường dẫn kskUrlDomain hoặc kskLoginUrl.';
      } else if (/Failed to fetch|NetworkError|fetch/i.test(msg)) {
        hint = ' — Không gọi được tới máy chủ EMRHUB (lỗi mạng, proxy hoặc CORS).';
      }
      items.push({
        id: 'login',
        label: '5. Kết nối & Đăng nhập Cổng EMRHUB',
        status: 'error',
        detail: `${msg}${hint}`,
      });
    }
  }

  const hasError = items.some(i => i.status === 'error');
  const hasWarning = items.some(i => i.status === 'warn');
  return {
    overallOk: !hasError,
    hasError,
    hasWarning,
    durationMs: Date.now() - startedAt,
    items,
  };
}

/**
 * LƯU CẤU HÌNH EMRHUB CỤC BỘ CHỈ TRÊN TRÌNH DUYỆT MÁY HIỆN TẠI (100% LOCAL)
 * -------------------------------------------------------------------------
 * - Tuyệt đối KHÔNG gửi hay đồng bộ khóa / mật khẩu EMRHUB lên máy chủ / Supabase.
 * - Tách riêng khỏi `bhxh_session_cache_db_v1` để khi TẮT TRÌNH DUYỆT vẫn giữ nguyên, không bị xóa.
 * - Lưu song song `localStorage` + `IndexedDB` để tự phục hồi nếu một trong hai lớp bị trống.
 */
export const EMRHUB_LOCAL_STORAGE_KEY = 'ksk_config';
const EMRHUB_LOCAL_IDB_NAME = 'emrhub_local_device_config_v1';
const EMRHUB_LOCAL_IDB_STORE = 'kv';

function hasAnyEmrhubCredential(cfg: Partial<EmrhubConfig> | null | undefined): cfg is EmrhubConfig {
  if (!cfg || typeof cfg !== 'object') return false;
  return Boolean(
    (cfg.username || '').trim() ||
    (cfg.senderId || '').trim() ||
    (cfg.password || '').trim() ||
    (cfg.publicKey || '').trim() ||
    (cfg.privateKey || '').trim()
  );
}

function openEmrhubLocalIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(EMRHUB_LOCAL_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EMRHUB_LOCAL_IDB_STORE)) {
        db.createObjectStore(EMRHUB_LOCAL_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Đọc đồng bộ cấu hình EMRHUB từ localStorage trình duyệt máy này */
export function loadLocalEmrhubConfigSync(): EmrhubConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(EMRHUB_LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as EmrhubConfig) : null;
  } catch {
    return null;
  }
}

/** Đọc cấu hình EMRHUB cục bộ (tự phục hồi từ IndexedDB nếu localStorage trống) */
export async function loadLocalEmrhubConfig(): Promise<EmrhubConfig | null> {
  const syncCfg = loadLocalEmrhubConfigSync();
  if (hasAnyEmrhubCredential(syncCfg)) {
    return syncCfg;
  }
  try {
    const db = await openEmrhubLocalIdb();
    const stored = await new Promise<EmrhubConfig | null>((resolve) => {
      const tx = db.transaction(EMRHUB_LOCAL_IDB_STORE, 'readonly');
      const req = tx.objectStore(EMRHUB_LOCAL_IDB_STORE).get(EMRHUB_LOCAL_STORAGE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === 'object' ? (val as EmrhubConfig) : null);
      };
      req.onerror = () => resolve(null);
    });
    if (stored && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(EMRHUB_LOCAL_STORAGE_KEY, JSON.stringify(stored));
      } catch { }
    }
    return stored || syncCfg;
  } catch {
    return syncCfg;
  }
}

/** Lưu cấu hình EMRHUB bền vững chỉ trên trình duyệt máy hiện tại */
export async function saveLocalEmrhubConfig(cfg: EmrhubConfig): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(EMRHUB_LOCAL_STORAGE_KEY, JSON.stringify(cfg));
    }
  } catch { }
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => { });
    }
  } catch { }
  try {
    const db = await openEmrhubLocalIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(EMRHUB_LOCAL_IDB_STORE, 'readwrite');
      tx.objectStore(EMRHUB_LOCAL_IDB_STORE).put(cfg, EMRHUB_LOCAL_STORAGE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { }
}

/** Xóa toàn bộ cấu hình EMRHUB đã lưu cục bộ trên trình duyệt máy này */
export async function clearLocalEmrhubConfig(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(EMRHUB_LOCAL_STORAGE_KEY);
    }
  } catch { }
  try {
    const db = await openEmrhubLocalIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(EMRHUB_LOCAL_IDB_STORE, 'readwrite');
      tx.objectStore(EMRHUB_LOCAL_IDB_STORE).delete(EMRHUB_LOCAL_STORAGE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { }
}

/** Lấy mã GLN 13 số (kskSenderId) đang cấu hình cục bộ để gắn mặc định vào XML KSK */
export function getConfiguredEmrhubGln(): string {
  const cfg = loadLocalEmrhubConfigSync();
  if (!cfg) return '';
  const senderId = (cfg.senderId || '').trim();
  if (senderId) return senderId;
  return (cfg.username || '').trim().replace(/_api$/i, '');
}

/** Trích giá trị hiện tại của <MACSKCB>, <MA_CSKCB>, <MA_GTIN_CSKCB> trong XML để chẩn đoán lỗi */
export function extractXmlFacilityCodes(xml: string): { macskcb: string; maCskcb: string; maGtin: string } {
  const s = String(xml || '');
  const pick = (tag: string) => {
    const m = s.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return m ? m[1].trim() : '';
  };
  return {
    macskcb: pick('MACSKCB'),
    maCskcb: pick('MA_CSKCB'),
    maGtin: pick('MA_GTIN_CSKCB'),
  };
}

/** Đồng bộ thẻ <MACSKCB>, <MA_GTIN_CSKCB> (và tùy chọn <MA_CSKCB>) trong XML KSK */
export function syncXmlFacilityGln(
  xml: string,
  gln: string,
  options?: { alsoSyncMaCskcb?: boolean; macskcb?: string; maCskcb?: string }
): string {
  const trimmed = String(gln || '').trim();
  if (!xml || !trimmed) return xml;
  const escXml = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeGtin = escXml(trimmed);
  const safeMacskcb = escXml(options?.macskcb?.trim() || trimmed);
  const explicitMaCskcb = options?.maCskcb?.trim();
  let out = xml
    .replace(/<MACSKCB>[\s\S]*?<\/MACSKCB>|<MACSKCB\s*\/>/g, `<MACSKCB>${safeMacskcb}</MACSKCB>`)
    .replace(/<MA_GTIN_CSKCB>[\s\S]*?<\/MA_GTIN_CSKCB>|<MA_GTIN_CSKCB\s*\/>/g, `<MA_GTIN_CSKCB>${safeGtin}</MA_GTIN_CSKCB>`);
  if (explicitMaCskcb) {
    const safeMaCskcb = escXml(explicitMaCskcb);
    out = out.replace(/<MA_CSKCB>[\s\S]*?<\/MA_CSKCB>|<MA_CSKCB\s*\/>/g, `<MA_CSKCB>${safeMaCskcb}</MA_CSKCB>`);
  } else if (options?.alsoSyncMaCskcb) {
    out = out.replace(/<MA_CSKCB>[\s\S]*?<\/MA_CSKCB>|<MA_CSKCB\s*\/>/g, `<MA_CSKCB>${safeGtin}</MA_CSKCB>`);
  }
  return out;
}

/**
 * MODULE TÍCH HỢP CHỮ KÝ SỐ TỪ XA VIETTEL MYSIGN (REMOTE SIGNING / CLOUD-CA)
 * Chuẩn kết nối theo tài liệu chính thức:
 * "Tài liệu tích hợp dịch vụ chữ ký số MySign Viettel — Phiên bản 1.8 (02/2025)"
 *
 * Các API chuẩn (Base URL Production: https://remotesigning.viettel.vn):
 * 1. POST /vtss/service/ras/v1/login          (Xác thực lấy Bearer access_token)
 * 2. POST /vtss/service/certificates/info     (Lấy danh sách credential_id, SerialNumber & chuỗi chứng thư X.509)
 * 3. POST /vtss/service/signHash              (Gửi yêu cầu ký Hash SHA-256 Base64, async = 2)
 * 4. POST /vtss/service/requests/status       (Tra cứu trạng thái ký giao dịch theo transactionId)
 */

import type { SmartCAConfig, SmartCATestResult, CertificateInfo } from './vnptSmartCaService';

export const VIETTEL_MYSIGN_DEFAULTS = {
  baseUrl: 'https://remotesigning.viettel.vn',
  testBaseUrl: 'https://remotesigning-test.viettel.vn',
  profileId: 'adss:ras:profile:001',
  altProfileId: 'ADSS RAS Profile 001',
  hashAlgo: '2.16.840.1.101.3.4.2.1', // SHA-256 OID
  signAlgo: '1.2.840.113549.1.1.1',   // RSA OID
};

export const MYSIGN_STATUS_MESSAGES: Record<string, string> = {
  '1': 'Ký số thành công',
  '4000': 'Đang chờ người dùng xác nhận trên ứng dụng Viettel MySign',
  '4001': 'Quá thời gian chờ xác nhận trên ứng dụng Viettel MySign (Timeout)',
  '4002': 'Người dùng đã từ chối yêu cầu ký trên ứng dụng Viettel MySign',
  '4003': 'Đang xử lý xác nhận ký trên máy chủ MySign',
  '4004': 'Ký số thất bại trên máy chủ Viettel MySign',
  '4005': 'Tài khoản thuê bao không đủ lượt ký / số dư gói cước',
  '4006': 'Chứng thư số chưa được chấp nhận hoặc chưa kích hoạt',
  '4007': 'Đang tạo chữ ký số trên HSM Viettel',
  '4008': 'Thông tin thuê bao không hợp lệ',
  '6000': 'Người dùng đã xác nhận, đang chờ hoàn tất chữ ký số',
  '13003': 'Chứng thư số đã hết hạn hoặc không hợp lệ',
  '13004': 'Chứng thư số đã bị thu hồi hoặc tạm dừng',
  '50000': 'Lỗi hệ thống máy chủ Viettel MySign (50000)',
};

const PENDING_STATUS_CODES = new Set(['4000', '4003', '4007', '6000']);

// Bộ nhớ đệm access_token theo từng bộ cấu hình
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

export function clearMySignTokenCache(): void {
  tokenCache.clear();
}

/**
 * Chuẩn hóa chuỗi đầu vào thành SHA-256 dạng Base64 theo đúng yêu cầu MySign signHash.
 * Nếu đầu vào là chuỗi Hex 64 ký tự -> tự chuyển sang Base64 44 ký tự.
 */
export function ensureSha256Base64(hashInput: string): string {
  const cleaned = String(hashInput || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(cleaned)) {
    let binary = '';
    for (let i = 0; i < cleaned.length; i += 2) {
      binary += String.fromCharCode(parseInt(cleaned.slice(i, i + 2), 16));
    }
    return btoa(binary);
  }
  return cleaned.replace(/\s+/g, '');
}

/**
 * Chuẩn hóa mô tả / tên tài liệu sang chuỗi ASCII-only (chỉ gồm [a-zA-Z0-9 _-])
 * rồi mã hóa Base64 với độ dài < 100 ký tự (raw ASCII <= 72 ký tự) theo đặc tả Viettel MySign v1.8.
 */
export function encodeMySignAsciiBase64(rawText: string, fallback = 'Ky so ho so BHYT'): string {
  const withoutDiacritics = String(rawText || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const safeAscii = (withoutDiacritics || fallback).slice(0, 72).trim() || 'Ky so BHYT';
  return btoa(safeAscii);
}

/**
 * Chuẩn hóa URL kết nối Viettel MySign qua proxy tránh lỗi CORS trên trình duyệt.
 */
export function resolveMySignProxyUrl(rawBaseUrl?: string): string {
  const cleaned = (rawBaseUrl || VIETTEL_MYSIGN_DEFAULTS.baseUrl).trim().replace(/\/+$/, '');
  if (/remotesigning-test\.viettel\.vn/i.test(cleaned)) {
    return cleaned.replace(/^https?:\/\/remotesigning-test\.viettel\.vn/i, '/api/mysign-test');
  }
  if (/remotesigning\.viettel\.vn/i.test(cleaned)) {
    return cleaned.replace(/^https?:\/\/remotesigning\.viettel\.vn/i, '/api/mysign');
  }
  return cleaned;
}

/**
 * Tạo danh sách ứng viên profile_id tự động dự phòng (tài liệu Viettel v1.8 dùng cả
 * "ADSS RAS Profile 001" ở API login và "adss:ras:profile:001" ở API certificates/info).
 */
export function getMySignProfileIdCandidates(inputProfileId?: string, preferSpaceFormat = false): string[] {
  const raw = (inputProfileId || '').trim();
  const colonFmt = VIETTEL_MYSIGN_DEFAULTS.profileId;
  const spaceFmt = VIETTEL_MYSIGN_DEFAULTS.altProfileId;
  const list: string[] = [];
  if (raw) list.push(raw);
  if (preferSpaceFormat) {
    if (!list.includes(spaceFmt)) list.push(spaceFmt);
    if (!list.includes(colonFmt)) list.push(colonFmt);
  } else {
    if (!list.includes(colonFmt)) list.push(colonFmt);
    if (!list.includes(spaceFmt)) list.push(spaceFmt);
  }
  return list;
}

function formatMySignServerError(data: any, httpStatus: number): string {
  if (!data || typeof data !== 'object') return `HTTP ${httpStatus}`;
  const code = data.code || data.error || '';
  const desc = data.error_description || data.codeDesc || data.message || '';
  if (code && desc) return `[${code}] ${desc}`;
  return desc || code || `HTTP ${httpStatus}: ${JSON.stringify(data).slice(0, 240)}`;
}

/**
 * Danh sách endpoint ứng viên cho Viettel MySign:
 * 1. Agent cục bộ (127.0.0.1:18088) nếu đang chạy trên máy tính (IP Việt Nam)
 * 2. Proxy server (/api/mysign/...) trên Vercel / Vite dev (tránh CORS)
 * 3. Gọi trực tiếp (khi cấu hình custom gateway hỗ trợ CORS)
 */
export function buildMySignCandidates(config: SmartCAConfig, relativePath: string): string[] {
  const rel = relativePath.replace(/^\/+/, '');
  const rawBase = (config.mysignBaseUrl || VIETTEL_MYSIGN_DEFAULTS.baseUrl).trim().replace(/\/+$/, '');
  const proxyBase = resolveMySignProxyUrl(rawBase);

  const directUrl = `${rawBase}/${rel}`;
  const proxyUrl = `${proxyBase}/${rel}`;
  const localAgentUrl = `http://127.0.0.1:18088/smartca-proxy?url=${encodeURIComponent(directUrl)}`;

  return Array.from(new Set([localAgentUrl, proxyUrl, directUrl]));
}

async function postMySignJson(
  config: SmartCAConfig,
  relativePath: string,
  payload: Record<string, any>,
  bearerToken?: string,
  timeoutMs = 15000
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const candidates = buildMySignCandidates(config, relativePath);
  let lastError = '';

  for (const url of candidates) {
    const isLocalAgent = url.startsWith('http://127.0.0.1:18088');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isLocalAgent ? 3500 : timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (bearerToken) {
        headers['Authorization'] = `Bearer ${bearerToken}`;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await res.text();
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (data === null) {
        lastError = `[${url}]: Máy chủ không phản hồi JSON hợp lệ (HTTP ${res.status}).`;
        continue;
      }

      // Nếu proxy local/Vercel trả về lỗi 502 kết nối mạng -> thử ứng viên tiếp theo
      if (res.status === 502 || (data && data.status_code === 502 && !data.access_token && !data.transactionId)) {
        lastError = `[${url}]: ${data.message || 'Lỗi kết nối trung gian (502)'}`;
        continue;
      }

      return { ok: res.ok, status: res.status, data };
    } catch (err: any) {
      clearTimeout(timer);
      lastError = `[${url}]: ${err?.name === 'AbortError' ? 'Quá thời gian phản hồi' : err?.message || String(err)}`;
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    error: lastError || 'Không thể kết nối máy chủ Viettel MySign.',
  };
}

/**
 * API 1: POST /vtss/service/ras/v1/login
 * Lấy Bearer access_token để gọi các API tiếp theo.
 */
export async function mySignLogin(config: SmartCAConfig, forceRefresh = false): Promise<string> {
  const clientId = (config.clientId || '').trim();
  const clientSecret = (config.clientSecret || '').trim();
  const userId = (config.userId || '').trim();
  const profileId = (config.mysignProfileId || VIETTEL_MYSIGN_DEFAULTS.profileId).trim();
  const baseUrl = (config.mysignBaseUrl || VIETTEL_MYSIGN_DEFAULTS.baseUrl).trim();

  if (!clientId || !clientSecret || !userId || !profileId) {
    throw new Error(
      'Thiếu thông tin cấu hình Viettel MySign (cần đủ Client ID, Client Secret, Profile ID và User ID).'
    );
  }

  const cacheKey = `${baseUrl}|${clientId}|${profileId}|${userId}`;
  const cached = tokenCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const profileCandidates = getMySignProfileIdCandidates(profileId, true);
  let lastErr = '';

  for (const candProfile of profileCandidates) {
    const res = await postMySignJson(config, 'vtss/service/ras/v1/login', {
      client_id: clientId,
      client_secret: clientSecret,
      profile_id: candProfile,
      user_id: userId,
    });

    if (!res.data) {
      lastErr = res.error || 'Không có phản hồi từ máy chủ.';
      break;
    }

    const accessToken = res.data.access_token || res.data.data?.access_token;
    if (accessToken && typeof accessToken === 'string') {
      const expiresInSec = Number(res.data.expires_in) || 3600;
      tokenCache.set(cacheKey, {
        token: accessToken,
        expiresAt: Date.now() + expiresInSec * 1000,
      });
      return accessToken;
    }

    lastErr = formatMySignServerError(res.data, res.status);
    // Nếu lỗi do sai credentials/client_secret thì dừng ngay, chỉ thử profile_id dự phòng khi có thể là lỗi profile
    const lowerErr = lastErr.toLowerCase();
    if (lowerErr.includes('secret') || lowerErr.includes('unauthorized') || res.status === 401) {
      break;
    }
  }

  throw new Error(`Đăng nhập Viettel MySign thất bại: ${lastErr || 'Không nhận được access_token.'}`);
}

/**
 * Chuẩn hóa 1 phần tử chứng thư từ phản hồi POST /vtss/service/certificates/info
 */
export function normalizeMySignCertItem(item: any, fallbackUserId = ''): CertificateInfo {
  const certObj = item?.cert && typeof item.cert === 'object' ? item.cert : item || {};
  const certChain: string[] = Array.isArray(certObj.certificates)
    ? certObj.certificates
        .map((c: any) =>
          String(c || '')
            .replace(/-----[^\n]+-----/g, '')
            .replace(/\s+/g, '')
        )
        .filter(Boolean)
    : [];

  const endEntityCert = certChain[0] || '';
  const caCert = certChain[1] || '';

  const credentialId = String(item?.credential_id || item?.credentialID || item?.cert_id || '').trim();
  const serialNumber = String(
    certObj.SerialNumber ||
      certObj.serialNumber ||
      certObj.serial_number ||
      item?.SerialNumber ||
      item?.serialNumber ||
      item?.serial_number ||
      ''
  ).trim();

  const subject = String(
    certObj.subjectDN ||
      certObj.subject_dn ||
      certObj.subject ||
      item?.subjectDN ||
      (fallbackUserId ? `Thuê bao Viettel MySign (${fallbackUserId})` : 'Chứng thư số Viettel MySign')
  ).trim();

  const issuer = String(
    certObj.issuerDN || certObj.issuer_dn || certObj.issuer || 'Viettel-CA (MySign)'
  ).trim();

  return {
    certId: credentialId,
    subject,
    serialNumber,
    issuer,
    validFrom: String(certObj.validFrom || certObj.valid_from || ''),
    validTo: String(certObj.validTo || certObj.valid_to || ''),
    rawCertBase64: endEntityCert,
    caCertBase64: caCert,
  };
}

/**
 * API 2: POST /vtss/service/certificates/info
 * Kiểm tra kết nối và lấy danh sách chứng thư số của thuê bao trên Viettel MySign.
 */
export async function testMySignConnection(config: SmartCAConfig): Promise<SmartCATestResult> {
  const clientId = (config.clientId || '').trim();
  const clientSecret = (config.clientSecret || '').trim();
  const userId = (config.userId || '').trim();
  const profileId = (config.mysignProfileId || VIETTEL_MYSIGN_DEFAULTS.profileId).trim();
  const requestedSerial = (config.serialNumber || '').trim();
  const requestedCredId = (config.mysignCredentialId || config.certId || '').trim();

  if (!clientId || !clientSecret || !userId || !profileId) {
    return {
      status: 'error',
      message: 'THIẾU THÔNG TIN CẤU HÌNH VIETTEL MYSIGN',
      details:
        'Theo tài liệu Viettel MySign v1.8, vui lòng nhập đầy đủ:\n' +
        '• Client ID (do Viettel cấp)\n' +
        '• Client Secret (do Viettel cấp)\n' +
        '• Profile ID (VD: adss:ras:profile:001 hoặc ADSS RAS Profile 001)\n' +
        '• User ID (VD: MST_0100109106-998 hoặc CCCD của thuê bao)\n' +
        '(Credential ID và Serial Number sẽ được tự động lấy về khi bấm "Lấy CKS & Serial").',
    };
  }

  let token = '';
  try {
    token = await mySignLogin(config, true);
  } catch (err: any) {
    return {
      status: 'error',
      message: 'ĐĂNG NHẬP VIETTEL MYSIGN THẤT BẠI',
      details:
        `${err?.message || String(err)}\n\n` +
        '💡 GỢI Ý KIỂM TRA:\n' +
        '• Kiểm tra lại Client ID, Client Secret, Profile ID và User ID do Viettel cung cấp.\n' +
        '• Nếu máy chủ Viettel chặn IP quốc tế từ Cloud Vercel, hãy chạy file "Chay_Ky_So_USB_Token.bat" trên máy tính để đi qua IP Việt Nam.',
    };
  }

  const certProfileCandidates = getMySignProfileIdCandidates(profileId, false);
  let certRes: { ok: boolean; status: number; data: any; error?: string } = {
    ok: false,
    status: 0,
    data: null,
  };

  for (const candProfile of certProfileCandidates) {
    certRes = await postMySignJson(
      config,
      'vtss/service/certificates/info',
      {
        client_id: clientId,
        client_secret: clientSecret,
        profile_id: candProfile,
        user_id: userId,
        certificates: 'chain',
        certInfo: true,
        authInfo: true,
      },
      token
    );
    if (
      Array.isArray(certRes.data) ||
      Array.isArray(certRes.data?.data) ||
      Array.isArray(certRes.data?.certificates) ||
      certRes.data?.credential_id ||
      certRes.data?.cert
    ) {
      break;
    }
    if (!certRes.data) break;
  }

  if (!certRes.data) {
    return {
      status: 'error',
      message: 'KHÔNG LẤY ĐƯỢC DANH SÁCH CHỨNG THƯ VIETTEL MYSIGN',
      details: certRes.error || 'Máy chủ không phản hồi dữ liệu chứng thư.',
    };
  }

  let rawList: any[] = [];
  if (Array.isArray(certRes.data)) {
    rawList = certRes.data;
  } else if (Array.isArray(certRes.data?.data)) {
    rawList = certRes.data.data;
  } else if (Array.isArray(certRes.data?.certificates)) {
    rawList = certRes.data.certificates;
  } else if (certRes.data?.credential_id || certRes.data?.cert) {
    rawList = [certRes.data];
  } else {
    const errMsg =
      certRes.data?.error_description ||
      certRes.data?.message ||
      certRes.data?.error ||
      JSON.stringify(certRes.data).slice(0, 300);
    return {
      status: 'error',
      message: 'VIETTEL MYSIGN TRẢ VỀ LỖI KHI LẤY CHỨNG THƯ',
      details: errMsg,
    };
  }

  if (rawList.length === 0) {
    return {
      status: 'error',
      message: 'KHÔNG TÌM THẤY CHỨNG THƯ SỐ VIETTEL MYSIGN',
      details: `Thuê bao (${userId}) không có chứng thư số nào đang hoạt động trên Viettel MySign.`,
    };
  }

  // Ưu tiên chứng thư đang valid và key ENABLED lên đầu
  const sortedRaw = [...rawList].sort((a, b) => {
    const aValid = String(a?.cert?.status || '').toLowerCase() === 'valid' && String(a?.key?.status || '').toUpperCase() === 'ENABLED' ? 1 : 0;
    const bValid = String(b?.cert?.status || '').toLowerCase() === 'valid' && String(b?.key?.status || '').toUpperCase() === 'ENABLED' ? 1 : 0;
    return bValid - aValid;
  });

  const allCertificates: CertificateInfo[] = sortedRaw.map(item => normalizeMySignCertItem(item, userId));

  let selectedCert = allCertificates[0];
  let autoNote = '';

  if (requestedCredId) {
    const byCred = allCertificates.find(c => (c.certId || '').toLowerCase() === requestedCredId.toLowerCase());
    if (byCred) selectedCert = byCred;
  }
  if (requestedSerial) {
    const bySerial = allCertificates.find(
      c => c.serialNumber.toLowerCase() === requestedSerial.toLowerCase()
    );
    if (bySerial) {
      selectedCert = bySerial;
    } else if (!requestedCredId) {
      autoNote = `\n⚠️ Lưu ý: Serial nhập (${requestedSerial}) không khớp, đã tự động chọn Serial thực tế: ${selectedCert.serialNumber}`;
    }
  } else {
    autoNote = `\n✅ Đã tự động điền Credential ID & Serial Number từ Viettel MySign.`;
  }

  let details =
    `• Chủ thể (Subject): ${selectedCert.subject}\n` +
    `• Credential ID: ${selectedCert.certId || '(không có)'}\n` +
    `• Số Serial: ${selectedCert.serialNumber || '(không có)'}\n` +
    `• Đơn vị cấp (Issuer): ${selectedCert.issuer}\n` +
    `• Độ dài chứng thư X.509 (Base64): ${selectedCert.rawCertBase64?.length || 0} ký tự`;

  if (selectedCert.validFrom && selectedCert.validTo) {
    details += `\n• Thời hạn: ${selectedCert.validFrom} → ${selectedCert.validTo}`;
  }
  if (allCertificates.length > 1) {
    details += `\n• Tổng số chứng thư số trên tài khoản: ${allCertificates.length} chứng thư`;
  }
  if (autoNote) details += autoNote;

  return {
    status: 'success',
    message: 'LẤY CHỨNG THƯ SỐ VIETTEL MYSIGN THÀNH CÔNG',
    details,
    certificate: selectedCert,
    allCertificates,
  };
}

/**
 * API 3 & 4: POST /vtss/service/signHash (async = 2) + Poll POST /vtss/service/requests/status
 * Thực hiện ký số mã băm SHA-256 trên Viettel MySign (xác nhận qua ứng dụng MySign trên điện thoại).
 */
export async function signMySignHash(
  config: SmartCAConfig,
  hashInput: string,
  onProgress?: (msg: string) => void,
  docTitle?: string
): Promise<string> {
  const clientId = (config.clientId || '').trim();
  const clientSecret = (config.clientSecret || '').trim();
  const userId = (config.userId || '').trim();

  if (!clientId || !clientSecret || !userId) {
    throw new Error('Thiếu thông tin cấu hình Viettel MySign (Client ID, Client Secret, User ID).');
  }

  let credentialId = (config.mysignCredentialId || config.certId || '').trim();
  if (!credentialId) {
    onProgress?.('🔑 Đang lấy Credential ID từ Viettel MySign...');
    const certRes = await testMySignConnection(config);
    if (certRes.status !== 'success' || !certRes.certificate?.certId) {
      throw new Error(
        `Không lấy được Credential ID từ Viettel MySign: ${certRes.details || certRes.message}`
      );
    }
    credentialId = certRes.certificate.certId;
  }

  onProgress?.('🔐 Đang đăng nhập phiên ký Viettel MySign...');
  let token = await mySignLogin(config, false);

  const hashBase64 = ensureSha256Base64(hashInput);
  const docId = `DOC_${Date.now().toString().slice(-8)}`;
  const rawLabel = docTitle || `Ky so ho so BHYT ${docId}`;
  const descB64 = encodeMySignAsciiBase64(rawLabel, `Ky so ${docId}`);
  const docNameB64 = encodeMySignAsciiBase64(docTitle || `${docId}.xml`, `${docId}.xml`);

  const signPayload = {
    credentialID: credentialId,
    client_id: clientId,
    client_secret: clientSecret,
    numSignatures: 1,
    description: descB64,
    documents: [
      {
        document_id: docId,
        document_name: docNameB64,
      },
    ],
    hash: [hashBase64],
    hashAlgo: VIETTEL_MYSIGN_DEFAULTS.hashAlgo,
    signAlgo: VIETTEL_MYSIGN_DEFAULTS.signAlgo,
    async: 2,
  };

  onProgress?.(`📲 Đang gửi yêu cầu ký số tới ứng dụng Viettel MySign (${docId})...`);
  let signRes = await postMySignJson(config, 'vtss/service/signHash', signPayload, token, 25000);

  // Nếu token hết hạn (HTTP 401), tự động đăng nhập lại 1 lần
  if (signRes.status === 401) {
    token = await mySignLogin(config, true);
    signRes = await postMySignJson(config, 'vtss/service/signHash', signPayload, token, 25000);
  }

  if (!signRes.data) {
    throw new Error(`Không gửi được yêu cầu ký Viettel MySign: ${signRes.error || 'Không có phản hồi.'}`);
  }

  // Trường hợp máy chủ trả về chữ ký ngay lập tức
  if (Array.isArray(signRes.data.signatures) && signRes.data.signatures[0]) {
    return String(signRes.data.signatures[0]).replace(/\s+/g, '');
  }

  const transactionId =
    signRes.data.transactionId ||
    signRes.data.transaction_id ||
    signRes.data.data?.transactionId ||
    '';

  if (!transactionId) {
    const errMsg =
      signRes.data.error_description ||
      signRes.data.message ||
      signRes.data.error ||
      JSON.stringify(signRes.data).slice(0, 300);
    throw new Error(`Viettel MySign từ chối khởi tạo giao dịch ký: ${errMsg}`);
  }

  // Poll trạng thái giao dịch mỗi 2 giây, tối đa 60 lần (~120 giây)
  const maxAttempts = 60;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onProgress?.(
      `📲 Đang chờ bạn bấm "Xác nhận" trên ứng dụng Viettel MySign điện thoại (${docId} — ${attempt}/${maxAttempts})...`
    );
    await new Promise(resolve => setTimeout(resolve, 2000));

    const statusRes = await postMySignJson(
      config,
      'vtss/service/requests/status',
      { transactionId },
      token,
      15000
    );

    if (!statusRes.data) continue;

    const statusCode = String(statusRes.data.status ?? statusRes.data.code ?? '').trim();
    const sigs = statusRes.data.signatures || statusRes.data.data?.signatures;

    if (Array.isArray(sigs) && sigs[0] && (statusCode === '1' || statusCode === '' || statusCode === '200')) {
      return String(sigs[0]).replace(/\s+/g, '');
    }

    if (statusCode === '6000' || statusCode === '4003' || statusCode === '4007') {
      onProgress?.(`🔐 Đã xác nhận trên app MySign, máy chủ Viettel đang tạo chữ ký số (${docId})...`);
      continue;
    }

    if (statusCode === '4000' || PENDING_STATUS_CODES.has(statusCode) || statusCode === '') {
      continue;
    }

    // Mã lỗi kết thúc (4001 timeout, 4002 user reject, 4004 sign fail, 4005 hết lượt, 13003/13004 cert invalid...)
    const knownDesc = MYSIGN_STATUS_MESSAGES[statusCode] || statusRes.data.error_description || statusRes.data.message || '';
    throw new Error(
      `Viettel MySign dừng giao dịch (Mã ${statusCode}): ${knownDesc || 'Không thể hoàn tất chữ ký số.'}`
    );
  }

  throw new Error(
    `Quá thời gian chờ (120 giây) xác nhận trên ứng dụng Viettel MySign cho tài liệu ${docId}. Vui lòng mở ứng dụng MySign trên điện thoại và thử lại.`
  );
}

import { parse, format, isValid } from 'date-fns';
import { TemplateRow, ColumnMapping } from '../types';

export const b64DecodeUnicode = (str: string) => {
  try {
    const binString = atob(str);
    const bytes = new Uint8Array(binString.length);
    for (let i = 0; i < binString.length; i++) {
      bytes[i] = binString.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) {
    return '';
  }
};

export const parseGiamDinhXml = (xmlStr: string): any[] => {
  const results: any[] = [];
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, "text/xml");
  
  const fileHosos = xmlDoc.getElementsByTagName('FILEHOSO');
  for (let i = 0; i < fileHosos.length; i++) {
    const fileHoso = fileHosos[i];
    const loaiHosoNode = fileHoso.getElementsByTagName('LOAIHOSO')[0];
    if (loaiHosoNode && loaiHosoNode.textContent === 'XML1') {
      const noiDungNode = fileHoso.getElementsByTagName('NOIDUNGFILE')[0];
      if (noiDungNode && noiDungNode.textContent) {
        try {
          const decoded = b64DecodeUnicode(noiDungNode.textContent);
          if (decoded) {
            const tongHopDoc = parser.parseFromString(decoded, "text/xml");
            const tongHopNode = tongHopDoc.getElementsByTagName('TONG_HOP')[0] || tongHopDoc.documentElement;
            if (tongHopNode) {
              const rowData: any = {};
              for (let j = 0; j < tongHopNode.children.length; j++) {
                const child = tongHopNode.children[j];
                rowData[child.tagName] = child.textContent;
              }
              results.push(rowData);
            }
          }
        } catch (e) {
          console.error('Error decoding XML1 base64', e);
        }
      }
    }
  }

  // Fallback direct XML1 or TONG_HOP or CHITIET_HS01BH tags
  if (results.length === 0) {
    const fallbackTags = ['TONG_HOP', 'CHITIET_HS01BH'];
    for (const tag of fallbackTags) {
      const nodes = xmlDoc.getElementsByTagName(tag);
      if (nodes.length > 0) {
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          const rowData: any = {};
          for (let j = 0; j < node.children.length; j++) {
            const child = node.children[j];
            rowData[child.tagName] = child.textContent;
          }
          results.push(rowData);
        }
        break;
      }
    }
  }

  return results;
};

export const normalizeValue = (val: any): string => {
  if (val === null || val === undefined) return '';
  return String(val).trim();
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatUtcExcelDate = (d: Date, withTime: boolean): string => {
  const ymd = `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
  if (!withTime) return ymd;
  return `${ymd}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
};

export const parseDateStr = (val: any): string => {
  if (!val) return '';
  
  if (val instanceof Date) {
    if (isValid(val)) return format(val, 'yyyyMMddHHmm');
  }

  // Try to parse Excel Serial Date (UTC-aligned to avoid UTC+7 day rollover after 17:00)
  if (typeof val === 'number') {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (isValid(date)) return formatUtcExcelDate(date, true);
  }

  const s = normalizeValue(val);
  
  // Common string formats
  const formats = [
    'dd/MM/yyyy HH:mm:ss',
    'dd/MM/yyyy HH:mm',
    'yyyy-MM-dd HH:mm:ss',
    'dd/MM/yyyy',
    'yyyy-MM-dd',
    'yyyy/MM/dd'
  ];

  for (const fmt of formats) {
    try {
      const parsed = parse(s, fmt, new Date());
      if (isValid(parsed)) return format(parsed, 'yyyyMMddHHmm');
    } catch (e) {
      // Continue
    }
  }

  const native = new Date(s);
  if (isValid(native)) {
     return format(native, 'yyyyMMddHHmm');
  }

  const digits = s.replace(/[^0-9]/g, ''); 
  if (digits.length >= 12) {
    return digits.substring(0, 12);
  }
  if (digits.length === 8) {
    return digits + '0000';
  }

  return digits.padEnd(12, '0').substring(0, 12);
};

export const parseShortDateStr = (val: any): string => {
  if (!val) return '';
  
  if (val instanceof Date) {
    if (isValid(val)) return format(val, 'yyyyMMdd');
  }

  if (typeof val === 'number') {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (isValid(date)) return formatUtcExcelDate(date, false);
  }

  const s = normalizeValue(val);
  
  const formats = [
    'dd/MM/yyyy',
    'yyyy-MM-dd',
    'yyyy/MM/dd'
  ];

  for (const fmt of formats) {
    try {
      const parsed = parse(s, fmt, new Date());
      if (isValid(parsed)) return format(parsed, 'yyyyMMdd');
    } catch (e) {
      // Continue
    }
  }

  const native = new Date(s);
  if (isValid(native)) {
     return format(native, 'yyyyMMdd');
  }

  const digits = s.replace(/[^0-9]/g, ''); 
  if (digits.length >= 8) {
    return digits.substring(0, 8);
  }

  return digits.padEnd(8, '0');
};

/**
 * Làm sạch sai số dấu phẩy động (giữ tối đa 2 chữ số thập phân, không ép làm tròn số nguyên).
 * Số tiền trên biểu chỉ hiển thị đến đơn vị đồng, còn lưu trữ & tính toán giữ đúng giá trị thực.
 */
export const normalizeBh01RawMoney = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  const cleaned = Math.round(val * 100) / 100;
  return cleaned === 0 ? 0 : cleaned;
};

export const normalizeBh01RawMoneyNullable = (val: number | null | undefined): number | null => {
  if (val === null || val === undefined) return null;
  return normalizeBh01RawMoney(val);
};

/**
 * Làm tròn chuẩn số tiền BH01 về đơn vị đồng để hiển thị/đối chiếu (< 0.5 làm tròn xuống 0, >= 0.5 làm tròn lên 1).
 */
export const roundBh01Money = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  const rounded = val >= 0 ? Math.floor(val + 0.5) : -Math.floor(-val + 0.5);
  return rounded === 0 ? 0 : rounded;
};

export const roundBh01MoneyNullable = (val: number | null | undefined): number | null => {
  if (val === null || val === undefined) return null;
  return roundBh01Money(val);
};

export const roundTemplateRowMoney = (row: TemplateRow): TemplateRow => ({
  ...row,
  T_TONGCHI_BV: roundBh01MoneyNullable(row.T_TONGCHI_BV),
  T_TONGCHI_BH: roundBh01MoneyNullable(row.T_TONGCHI_BH),
  T_BHTT: roundBh01MoneyNullable(row.T_BHTT),
  T_BNCCT: roundBh01MoneyNullable(row.T_BNCCT),
  T_BNTT: roundBh01MoneyNullable(row.T_BNTT),
  T_NGUONKHAC: roundBh01MoneyNullable(row.T_NGUONKHAC),
});

export const parseLocaleNumber = (val: unknown): number | null => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;

  let cleanStr = String(val).trim();
  if (cleanStr === '') return null;

  if (cleanStr.includes('.') && cleanStr.includes(',')) {
    const lastComma = cleanStr.lastIndexOf(',');
    const lastDot = cleanStr.lastIndexOf('.');
    if (lastComma > lastDot) {
      cleanStr = cleanStr.replace(/\./g, '').replace(',', '.');
    } else {
      cleanStr = cleanStr.replace(/,/g, '');
    }
  } else if (cleanStr.includes(',')) {
    if (cleanStr.split(',').length > 2 || cleanStr.length - cleanStr.lastIndexOf(',') === 4) {
      cleanStr = cleanStr.replace(/,/g, '');
    } else {
      cleanStr = cleanStr.replace(',', '.');
    }
  } else if (cleanStr.includes('.')) {
    if (cleanStr.split('.').length > 2 || cleanStr.length - cleanStr.lastIndexOf('.') === 4) {
      cleanStr = cleanStr.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(cleanStr);
  return Number.isFinite(parsed) ? parsed : null;
};

export const getNumericValue = (item: any, column: string): number | null => {
  if (!column) return null;
  const val = item[column];
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string' && val.trim() === '') return null;

  const parsed = parseLocaleNumber(val);
  return parsed === null ? 0 : parsed;
};

export const mapExcelToRow = (data: any[], mapping: ColumnMapping, source: 'BHXH' | 'HIS'): TemplateRow[] => {
  const resolveCol = (item: any, key: keyof ColumnMapping): string => {
    const primary = mapping[key];
    if (primary && Object.prototype.hasOwnProperty.call(item, primary)) {
      return primary;
    }
    const rowMapping = item?.__rowMapping as Partial<ColumnMapping> | undefined;
    const fallback = rowMapping?.[key];
    if (fallback && Object.prototype.hasOwnProperty.call(item, fallback)) {
      return fallback;
    }
    if (Object.prototype.hasOwnProperty.call(item, key)) {
      return key;
    }
    return primary || fallback || '';
  };

  // Đánh lại STT liên tục 1..N nếu cột STT bị trống hoặc bị trùng lặp / khởi động lại từ 1 khi gộp nhiều file
  const rawSttList = data.map(item => normalizeValue(item[resolveCol(item, 'STT')]));
  const needsSequentialStt =
    data.length > 1 &&
    (rawSttList.some(s => !s) || new Set(rawSttList).size < data.length);

  return data.map((item, index) => {
    const t_tongchi_bv = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_TONGCHI_BV')));
    const t_bhtt = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_BHTT')));
    const t_bncct = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_BNCCT')));
    const t_bntt = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_BNTT')));
    const t_nguonkhac = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_NGUONKHAC')));
    const original_t_tongchi_bh = normalizeBh01RawMoneyNullable(getNumericValue(item, resolveCol(item, 'T_TONGCHI_BH')));

    const rawSumBh = normalizeBh01RawMoney((t_bhtt ?? 0) + (t_bncct ?? 0));
    const derivedFromBv =
      t_tongchi_bv !== null
        ? normalizeBh01RawMoney(t_tongchi_bv - (t_bntt ?? 0) - (t_nguonkhac ?? 0))
        : null;
    const t_tongchi_bh =
      original_t_tongchi_bh !== null
        ? original_t_tongchi_bh
        : derivedFromBv !== null && derivedFromBv >= 0 && Math.abs(rawSumBh - derivedFromBv) <= 1.01
          ? derivedFromBv
          : rawSumBh;

    const maThe = normalizeValue(item[resolveCol(item, 'MA_THE_BHYT')]);
    const ngaySinh = parseShortDateStr(item[resolveCol(item, 'NGAY_SINH')]);
    const ngayVao = parseDateStr(item[resolveCol(item, 'NGAY_VAO')]);
    
    let maLk = normalizeValue(item[resolveCol(item, 'MA_LK')]);
    const rawStt = normalizeValue(item[resolveCol(item, 'STT')]);

    return {
      STT: needsSequentialStt || !rawStt ? String(index + 1) : rawStt,
      MA_LK: maLk,
      HO_TEN: normalizeValue(item[resolveCol(item, 'HO_TEN')]),
      NGAY_SINH: ngaySinh,
      GIOI_TINH: normalizeValue(item[resolveCol(item, 'GIOI_TINH')]),
      MA_THE_BHYT: maThe,
      MA_BENH_CHINH: normalizeValue(item[resolveCol(item, 'MA_BENH_CHINH')]),
      NGAY_VAO: ngayVao,
      NGAY_VAO_NOI_TRU: parseDateStr(item[resolveCol(item, 'NGAY_VAO_NOI_TRU')]),
      NGAY_RA: parseDateStr(item[resolveCol(item, 'NGAY_RA')]),
      SO_NGAY_DTRI: normalizeValue(item[resolveCol(item, 'SO_NGAY_DTRI')]),
      MA_LOAI_KCB: normalizeValue(item[resolveCol(item, 'MA_LOAI_KCB')]),
      T_TONGCHI_BV: t_tongchi_bv,
      T_TONGCHI_BH: t_tongchi_bh,
      T_BHTT: t_bhtt,
      T_BNCCT: t_bncct,
      T_BNTT: t_bntt,
      T_NGUONKHAC: t_nguonkhac,
      MA_CSKCB: normalizeValue(item[resolveCol(item, 'MA_CSKCB')]),
      NAM_QT: normalizeValue(item[resolveCol(item, 'NAM_QT')]),
      THANG_QT: normalizeValue(item[resolveCol(item, 'THANG_QT')]),
      source,
      originalData: item
    };
  });
};

/** Đảm bảo STT luôn liên tục 1..N khi gộp nhiều file hoặc khôi phục từ cache */
export const ensureSequentialStt = (rows: TemplateRow[]): TemplateRow[] => {
  if (rows.length <= 1) return rows;
  const sttList = rows.map(r => String(r.STT ?? '').trim());
  const needsFix = sttList.some(s => !s) || new Set(sttList).size < rows.length;
  if (!needsFix) return rows;
  return rows.map((r, idx) => ({ ...r, STT: String(idx + 1) }));
};

/** Chuẩn hóa tên bệnh nhân để ghép key đối chiếu không phân biệt hoa/thường, Unicode NFD/NFC hay khoảng trắng thừa */
export const normalizeNameForKey = (name?: string | null): string =>
  String(name ?? '')
    .normalize('NFC')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');

/** Trích năm sinh (4 chữ số đầu) từ NGAY_SINH */
export const extractBirthYear = (ngaySinh?: string | null): string =>
  String(ngaySinh ?? '')
    .replace(/\D/g, '')
    .substring(0, 4);

/** Chuẩn hóa Mã loại KCB về dạng 2 chữ số ('1' -> '01', '3' -> '03', 'Nội trú' -> '03') */
export const normalizeLoaiKcb = (val?: string | number | null): string => {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(\d+)/);
  if (m) {
    const n = parseInt(m[1], 10);
    if (!isNaN(n)) return n < 10 ? `0${n}` : String(n);
  }
  const norm = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (norm.includes('noi tru ban ngay')) return '04';
  if (norm.includes('noi tru')) return '03';
  if (norm.includes('dieu tri ngoai tru') || norm.includes('ngoai tru')) return '02';
  if (norm.includes('kham benh')) return '01';
  if (norm.includes('nhan thuoc')) return '09';
  return s.toUpperCase();
};

/** Chuẩn hóa MA_LK (bỏ số 0 ở đầu nếu thuần số để khớp '73426' với '000000000073426') */
export const normalizeMaLk = (val?: string | number | null): string => {
  const s = String(val ?? '').trim().toUpperCase();
  if (!s) return '';
  if (/^\d+$/.test(s)) return s.replace(/^0+/, '') || '0';
  return s;
};

/**
 * Tạo khóa đối chiếu chính cho 1 dòng hồ sơ:
 * - Nếu có MA_LK: gộp MA_LK + Mã loại KCB (tránh ghép nhầm Ngoại trú 01 và Nội trú 03 cùng mã)
 * - Nếu không có MA_LK: gộp Họ tên + Năm sinh + Ngày ra + Mã loại KCB + Tổng chi phí
 */
export const generateKey = (row: TemplateRow): string => {
  const loaiKcb = normalizeLoaiKcb(row.MA_LOAI_KCB);
  const maLk = normalizeMaLk(row.MA_LK);
  if (maLk !== '') {
    return `LK:${maLk}|${loaiKcb}`;
  }
  const hoTen = normalizeNameForKey(row.HO_TEN);
  const namSinh = extractBirthYear(row.NGAY_SINH);
  const ngayRa = (row.NGAY_RA || row.NGAY_VAO || '').trim();
  const rawTongChi =
    row.T_TONGCHI_BV !== null && row.T_TONGCHI_BV !== undefined
      ? row.T_TONGCHI_BV
      : (row.T_TONGCHI_BH ?? 0);
  const tongChi = roundBh01Money(rawTongChi);
  return `COMP:${hoTen}|${namSinh}|${ngayRa}|${loaiKcb}|${tongChi}`;
};

const toHeaderSlug = (s: string): string =>
  String(s ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const smartMapHeaders = (headers: string[]): Partial<ColumnMapping> => {
  const mapping: any = {};
  const synonyms: Record<string, string[]> = {
    STT: ['STT', 'SO_THU_TU'],
    MA_LK: ['MA_LK', 'MALK', 'Mã LK', 'Mã liên kết', 'MA_LIEN_KET'],
    HO_TEN: ['HO_TEN', 'HOTEN', 'PatientName', 'Họ tên', 'Họ và tên', 'HO_VA_TEN', 'TEN_BENH_NHAN'],
    NGAY_SINH: ['NGAY_SINH', 'NGAYSINH', 'Ngày sinh', 'BirthDay'],
    GIOI_TINH: ['GIOI_TINH', 'GIOITINH', 'Giới tính', 'Gender'],
    MA_THE_BHYT: ['MA_THE_BHYT', 'MA_THE', 'Mã thẻ', 'BHYTNumber', 'BHYT_NUMBER'],
    MA_BENH_CHINH: ['MA_BENH_CHINH', 'MA_BENH', 'Chẩn đoán', 'CHAN_DOAN', 'ICD10'],
    NGAY_VAO: ['NGAY_VAO', 'Ngày vào', 'IN_DATE', 'AdmissionDate', 'NGAYVAO'],
    NGAY_VAO_NOI_TRU: ['NGAY_VAO_NOI_TRU', 'NGAY_VAO_NT', 'Ngày vào nội trú', 'Ngày vào NT'],
    NGAY_RA: ['NGAY_RA', 'Ngày ra', 'OUT_DATE', 'DischargeDate', 'NGAYRA'],
    SO_NGAY_DTRI: ['SO_NGAY_DTRI', 'SONGAY_DT', 'SO_NGAY_DIEU_TRI', 'Số ngày ĐT', 'Số ngày ĐTrị', 'Số ngày điều trị', 'NGAY_DTRI', 'SONGAY_DTRI'],
    MA_LOAI_KCB: ['MA_LOAI_KCB', 'MALOAIKCB', 'LOAI_KCB', 'Loại KCB', 'Mã loại KCB', 'Loại khám chữa bệnh', 'Mã loại khám chữa bệnh', 'LOAIKCB', 'MA_LOAIKCB', 'ML_KCB'],
    T_TONGCHI_BV: ['T_TONGCHI_BV', 'TONG_CHI_BV', 'TotalCost', 'Tổng chi phí BV', 'Tổng chi', 'TONG_CHI', 'T_TONGCHI'],
    T_TONGCHI_BH: ['T_TONGCHI_BH', 'TONG_CHI_BH', 'Tổng cộng'],
    T_BHTT: ['T_BHTT', 'Bảo hiểm TT', 'BAO_HIEM_TT', 'BHYT_TRA', 'InsuranceAmount', 'TIEN_BHYT', 'BHYT thanh toán'],
    T_BNCCT: ['T_BNCCT', 'Bệnh nhân CCT', 'BN_CCT', 'BN_CUNG_CHI_TRA', 'CoPayment', 'CCT', 'Cùng chi trả', 'Người bệnh cùng chi trả'],
    T_BNTT: ['T_BNTT', 'Bệnh nhân TT', 'BN_TT', 'BN_TU_TRA', 'PatientPayment', 'BNTT', 'Tự trả', 'Người bệnh tự trả'],
    T_NGUONKHAC: ['T_NGUONKHAC', 'NGUON_KHAC', 'Nguồn khác'],
    MA_CSKCB: ['MA_CSKCB', 'MABV', 'MA_BV'],
    NAM_QT: ['NAM_QT', 'NAM'],
    THANG_QT: ['THANG_QT', 'THANG']
  };

  const normalizedHeaders = headers.map(h => {
    const normalized = h.trim().toUpperCase();
    const slug = toHeaderSlug(h);
    return {
      original: h,
      normalized,
      slug,
      compact: slug.replace(/_/g, ''),
    };
  });
  const mappedOriginals = new Set<string>();

  const buildAliases = (aliases: string[]) =>
    aliases.map(a => {
      const norm = a.trim().toUpperCase();
      const slug = toHeaderSlug(a);
      return { norm, slug, compact: slug.replace(/_/g, '') };
    });

  // Pass 1: Exact matches (bao gồm khớp theo slug/compact khi file dùng dấu cách thay cho "_")
  Object.entries(synonyms).forEach(([key, aliases]) => {
    if (mapping[key]) return;
    const prepared = buildAliases(aliases);
    const available = normalizedHeaders.filter(h => !mappedOriginals.has(h.original));
    const found = available.find(h =>
      prepared.some(
        a =>
          h.normalized === a.norm ||
          (h.slug !== '' && h.slug === a.slug) ||
          (h.compact !== '' && h.compact === a.compact)
      )
    );
    if (found) {
      mapping[key] = found.original;
      mappedOriginals.add(found.original);
    }
  });

  // Pass 2: Starts with / Ends with
  Object.entries(synonyms).forEach(([key, aliases]) => {
    if (mapping[key]) return;
    const prepared = buildAliases(aliases);
    const available = normalizedHeaders.filter(h => !mappedOriginals.has(h.original));
    const found = available.find(h =>
      prepared.some(
        a =>
          h.normalized.startsWith(a.norm) ||
          h.normalized.endsWith(a.norm) ||
          (h.slug !== '' && a.slug !== '' && (h.slug.startsWith(a.slug) || h.slug.endsWith(a.slug)))
      )
    );
    if (found) {
      mapping[key] = found.original;
      mappedOriginals.add(found.original);
    }
  });

  // Pass 3: Includes
  Object.entries(synonyms).forEach(([key, aliases]) => {
    if (mapping[key]) return;
    const prepared = buildAliases(aliases);
    const available = normalizedHeaders.filter(h => !mappedOriginals.has(h.original));
    const found = available.find(h =>
      prepared.some(
        a =>
          h.normalized.includes(a.norm) ||
          a.norm.includes(h.normalized) ||
          (h.slug !== '' && a.slug !== '' && (h.slug.includes(a.slug) || a.slug.includes(h.slug)))
      )
    );
    if (found) {
      mapping[key] = found.original;
      mappedOriginals.add(found.original);
    }
  });

  return mapping;
};

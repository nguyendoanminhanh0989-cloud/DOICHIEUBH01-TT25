import * as XLSX from 'xlsx';
import builtinMandatoryMachineCodes from '../data/dvktMandatoryMachine.json';
import builtinDurationRulesRaw from '../data/dvktDurationRules.json';
import type {
  Xml3176ParsedDoc,
  Xml3176Row,
  Xml3176TableId,
  Xml3176ValidationError,
} from './xml3176Service';

const BUILTIN_MANDATORY_MACHINE_SET = new Set<string>(
  (builtinMandatoryMachineCodes as string[]).map(c => String(c).trim().toUpperCase()).filter(Boolean)
);
export const BUILTIN_MANDATORY_MACHINE_COUNT = BUILTIN_MANDATORY_MACHINE_SET.size;

interface DurationRuleEntry {
  min?: number;
  max?: number;
  qtkt?: string;
}

const BUILTIN_DURATION_RULES_MAP = new Map<string, DurationRuleEntry>();
for (const [k, tuple] of Object.entries(
  builtinDurationRulesRaw as Record<string, [number | null, number | null, string?]>
)) {
  const minVal = typeof tuple[0] === 'number' && Number.isFinite(tuple[0]) ? tuple[0] : undefined;
  const maxVal = typeof tuple[1] === 'number' && Number.isFinite(tuple[1]) ? tuple[1] : undefined;
  if (minVal === undefined && maxVal === undefined) continue;
  BUILTIN_DURATION_RULES_MAP.set(k.trim().toUpperCase(), {
    min: minVal,
    max: maxVal,
    qtkt: tuple[2] || undefined,
  });
}
export const BUILTIN_DURATION_RULES_COUNT = BUILTIN_DURATION_RULES_MAP.size;

export type Xml3176ErrorCategory =
  | 'CAU_TRUC'
  | 'CHI_PHI'
  | 'LOGIC_TG'
  | 'TRUNG_YL'
  | 'TRUNG_TH'
  | 'TRUNG_KQ'
  | 'CHONG_NV'
  | 'TRUNG_MAY'
  | 'THIEU_MAY'
  | 'THOI_GIAN_DVKT'
  | 'CDHA_CHONG'
  | 'CHONG_BN'
  | 'NGOAI_GIO'
  | 'DANH_MUC';

export const XML3176_ERROR_CATEGORY_META: Record<
  Xml3176ErrorCategory,
  { label: string; shortLabel: string; colorClass: string }
> = {
  CAU_TRUC: {
    label: 'Cấu trúc / Thiếu trường',
    shortLabel: 'Cấu trúc',
    colorClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  CHI_PHI: {
    label: 'Lệch chi phí',
    shortLabel: 'Chi phí',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
  LOGIC_TG: {
    label: 'Sai logic / Định dạng ngày giờ',
    shortLabel: 'Logic TG',
    colorClass: 'bg-red-100 text-red-800 border-red-300',
  },
  TRUNG_YL: {
    label: 'Trùng giờ Y lệnh (BS)',
    shortLabel: 'Trùng YL',
    colorClass: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  TRUNG_TH: {
    label: 'Trùng giờ Thực hiện (NV)',
    shortLabel: 'Trùng TH',
    colorClass: 'bg-orange-100 text-orange-800 border-orange-300',
  },
  TRUNG_KQ: {
    label: 'Trùng giờ Kết quả (NV)',
    shortLabel: 'Trùng KQ',
    colorClass: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  CHONG_NV: {
    label: 'Chồng chéo ca làm (NV)',
    shortLabel: 'Chồng NV',
    colorClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  TRUNG_MAY: {
    label: 'Trùng / Chồng giờ Máy',
    shortLabel: 'Trùng máy',
    colorClass: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300',
  },
  THIEU_MAY: {
    label: 'Thiếu mã máy',
    shortLabel: 'Thiếu máy',
    colorClass: 'bg-purple-100 text-purple-800 border-purple-300',
  },
  THOI_GIAN_DVKT: {
    label: 'Thời gian TH DVKT (Min/Max)',
    shortLabel: 'TG DVKT',
    colorClass: 'bg-cyan-100 text-cyan-800 border-cyan-300',
  },
  CDHA_CHONG: {
    label: 'Chồng giờ CĐHA',
    shortLabel: 'CĐHA',
    colorClass: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  CHONG_BN: {
    label: 'Chồng chéo giờ BN',
    shortLabel: 'Chồng BN',
    colorClass: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  NGOAI_GIO: {
    label: 'Ngoài giờ hành chính',
    shortLabel: 'Ngoài giờ',
    colorClass: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  },
  DANH_MUC: {
    label: 'Đối chiếu danh mục (NV/Máy/DVKT)',
    shortLabel: 'Danh mục',
    colorClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  },
};

export const CHUC_DANH_NN_MAP: Record<string, string> = {
  '1': 'Bác sĩ',
  '2': 'Y sĩ',
  '3': 'Điều dưỡng',
  '4': 'Hộ sinh',
  '5': 'Kỹ thuật y',
  '6': 'Cử nhân tâm lý lâm sàng',
  '7': 'Lương y',
  '8': 'Dược sĩ',
  '9': 'Khác',
};

export interface Xml3176AuditStaffItem {
  cchn: string;
  name: string;
  chucDanhNN?: string;
  tenPhamViCM?: string;
}

export interface Xml3176AuditMachineItem {
  code: string;
  name: string;
  allowOverlap: boolean;
}

export interface Xml3176AuditServiceItem {
  code: string;
  name: string;
  allowStaffOverlap?: boolean;
  noMachineRequired?: boolean;
  totalTime?: number;
  operationTime?: number;
  minTime?: number;
  maxTime?: number;
  requiredJobTitle?: string;
  qtkt?: string;
}

export interface Xml3176AuditOperatingHours {
  morningStart: string;
  morningEnd: string;
  afternoonStart: string;
  afternoonEnd: string;
}

export interface Xml3176AuditConfig {
  checkTimeLogic: boolean;
  checkMissingMachine: boolean;
  checkExactTimeYL: boolean;
  checkExactTimeTH: boolean;
  checkExactTimeKQ: boolean;
  checkStaffOverlap: boolean;
  checkMachineOverlap: boolean;
  checkPatientOverlap: boolean;
  checkOperatingHours: boolean;
  checkServiceDuration: boolean;
  checkRequiredJobTitle: boolean;
  operatingHours: Xml3176AuditOperatingHours;
  staffCatalog: Xml3176AuditStaffItem[];
  machineCatalog: Xml3176AuditMachineItem[];
  serviceCatalog: Xml3176AuditServiceItem[];
  mandatoryMachineCodes: string[];
}

export const DEFAULT_XML3176_AUDIT_CONFIG: Xml3176AuditConfig = {
  checkTimeLogic: true,
  checkMissingMachine: true,
  checkExactTimeYL: true,
  checkExactTimeTH: true,
  checkExactTimeKQ: true,
  checkStaffOverlap: true,
  checkMachineOverlap: true,
  checkPatientOverlap: true,
  checkOperatingHours: true,
  checkServiceDuration: true,
  checkRequiredJobTitle: true,
  operatingHours: {
    morningStart: '07:00',
    morningEnd: '11:30',
    afternoonStart: '13:00',
    afternoonEnd: '17:00',
  },
  staffCatalog: [],
  machineCatalog: [],
  serviceCatalog: [],
  mandatoryMachineCodes: [],
};

const AUDIT_CONFIG_STORAGE_KEY = 'xml3176_audit_config_v1';

export function loadXml3176AuditConfig(): Xml3176AuditConfig {
  const emptyCatalogs = {
    staffCatalog: [],
    machineCatalog: [],
    serviceCatalog: [],
    mandatoryMachineCodes: [],
  };
  try {
    const raw = localStorage.getItem(AUDIT_CONFIG_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_XML3176_AUDIT_CONFIG,
        operatingHours: { ...DEFAULT_XML3176_AUDIT_CONFIG.operatingHours },
        ...emptyCatalogs,
      };
    }
    const parsed = JSON.parse(raw);
    const hadImportedCatalogs =
      (Array.isArray(parsed?.staffCatalog) && parsed.staffCatalog.length > 0) ||
      (Array.isArray(parsed?.machineCatalog) && parsed.machineCatalog.length > 0) ||
      (Array.isArray(parsed?.serviceCatalog) && parsed.serviceCatalog.length > 0) ||
      (Array.isArray(parsed?.mandatoryMachineCodes) && parsed.mandatoryMachineCodes.length > 0);
    const cleanCfg: Xml3176AuditConfig = {
      ...DEFAULT_XML3176_AUDIT_CONFIG,
      ...parsed,
      operatingHours: {
        ...DEFAULT_XML3176_AUDIT_CONFIG.operatingHours,
        ...(parsed?.operatingHours || {}),
      },
      // KHÔNG lưu/khôi phục các danh mục Excel import (nhân lực, máy, DVKT) từ trình duyệt
      ...emptyCatalogs,
    };
    if (hadImportedCatalogs) {
      localStorage.setItem(AUDIT_CONFIG_STORAGE_KEY, JSON.stringify(cleanCfg));
    }
    return cleanCfg;
  } catch {
    return {
      ...DEFAULT_XML3176_AUDIT_CONFIG,
      operatingHours: { ...DEFAULT_XML3176_AUDIT_CONFIG.operatingHours },
      ...emptyCatalogs,
    };
  }
}

export function saveXml3176AuditConfig(cfg: Xml3176AuditConfig): void {
  try {
    // Chỉ lưu các công tắc quy tắc & giờ làm việc; tuyệt đối KHÔNG lưu danh mục Excel import
    const stripped: Xml3176AuditConfig = {
      ...cfg,
      staffCatalog: [],
      machineCatalog: [],
      serviceCatalog: [],
      mandatoryMachineCodes: [],
    };
    localStorage.setItem(AUDIT_CONFIG_STORAGE_KEY, JSON.stringify(stripped));
  } catch {
    // ignore storage quota errors
  }
}

export interface ParsedXmlDateTime {
  epochMin: number;
  minuteOfDay: number;
  dateKey: string;
  timeStr: string;
  formatted: string;
}

export function parseXmlDateTime12Or14(raw?: string): ParsedXmlDateTime | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, '');
  if (digits.length !== 8 && digits.length !== 12 && digits.length !== 14) return null;

  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  const hour = digits.length >= 12 ? Number(digits.slice(8, 10)) : 0;
  const minute = digits.length >= 12 ? Number(digits.slice(10, 12)) : 0;

  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23) return null;
  if (minute < 0 || minute > 59) return null;

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mi = String(minute).padStart(2, '0');
  const minuteOfDay = hour * 60 + minute;
  const epochMin = Math.floor(checkDate.getTime() / 60000) + minuteOfDay;

  return {
    epochMin,
    minuteOfDay,
    dateKey: `${year}-${mm}-${dd}`,
    timeStr: `${hh}:${mi}`,
    formatted: digits.length >= 12 ? `${dd}/${mm}/${year} ${hh}:${mi}` : `${dd}/${mm}/${year}`,
  };
}

function normCode(code: string): string {
  return String(code ?? '').replace(/[.\-/\s]/g, '').toUpperCase();
}

function normGroupCode(maNhom: string): string {
  const s = String(maNhom ?? '').trim();
  if (!s) return '';
  if (/^\d+(?:\.0+)?$/.test(s)) return String(parseInt(s, 10));
  return s;
}

function isPlaceholderCode(raw: string): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  return !s || s === '0' || s === '-' || s === 'n/a' || s === 'null' || s === 'undefined';
}

function splitStaffCodes(raw?: string): string[] {
  const s = String(raw ?? '').trim();
  if (!s) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of s.split(/[;,|]+/)) {
    const clean = part.trim();
    if (isPlaceholderCode(clean)) continue;
    const key = clean.toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function isLabService(maDv: string, maNhom: string): boolean {
  if (normGroupCode(maNhom) === '1') return true;
  const norm = normCode(maDv);
  return /^([A-Z]*)(22|23|24)/.test(norm);
}

function isImagingService(maDv: string, maNhom: string): boolean {
  if (normGroupCode(maNhom) === '2') return true;
  const norm = normCode(maDv);
  return /^([A-Z]*)(18)/.test(norm);
}

function isExamService(maDv: string, maNhom: string): boolean {
  if (normGroupCode(maNhom) === '13') return true;
  const norm = normCode(maDv);
  return /^([A-Z]*)(0[1-9])/.test(norm);
}

function isBedService(maDv: string, maNhom: string, tenDv: string): boolean {
  const g = normGroupCode(maNhom);
  if (g === '14' || g === '15' || g === '16') return true;
  const t = `${tenDv || ''}`.toLowerCase();
  return t.includes('giường') || t.includes('giuong benh');
}

function isSupplyRow(fields: Record<string, string>): boolean {
  const g = normGroupCode(fields.MA_NHOM || '');
  if (g === '10' || g === '11') return true;
  return Boolean((fields.MA_VAT_TU || '').trim()) && !(fields.MA_DICH_VU || '').trim();
}

type ImagingGroup = 'SIEU_AM' | 'CHUP' | 'KHAC';
function getImagingGroup(tenDV: string): ImagingGroup {
  const t = (tenDV || '').toLowerCase();
  if (t.includes('siêu âm') || t.includes('sieu am') || t.includes('doppler')) {
    return 'SIEU_AM';
  }
  if (
    t.includes('chụp') ||
    t.includes('x-quang') ||
    t.includes('xquang') ||
    t.includes('x quang') ||
    t.includes('cắt lớp') ||
    t.includes('ct ') ||
    t.includes('ct-') ||
    t.includes('c.t') ||
    t.includes('mri') ||
    t.includes('cộng hưởng từ') ||
    t.includes('pet') ||
    t.includes('phim') ||
    t.includes('nghiêng') ||
    t.includes('thẳng')
  ) {
    return 'CHUP';
  }
  return 'KHAC';
}

function getImagingGroupLabel(group: ImagingGroup): string {
  if (group === 'SIEU_AM') return 'Siêu âm';
  if (group === 'CHUP') return 'Chụp (XQ/CT/MRI)';
  return 'CĐHA khác';
}

function normStaff(s: string): string {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[\u00A0\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

const TITLE_REGEX = /^(YS\.?\s*|BS\.?\s*|BSCKI+\.?\s*|CN\.?\s*|DD\.?\s*|ĐD\.?\s*|KTV\.?\s*|THS\.?\s*|PGS\.?\s*|GS\.?\s*|TS\.?\s*)/i;
function stripTitle(s: string): string {
  return s.replace(TITLE_REGEX, '').replace(/[:;.,]+$/g, '').trim();
}

function normStaffStrict(s: string): string {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, '')
    .toUpperCase();
}

function findStaffInCatalog(
  catalog: Xml3176AuditStaffItem[],
  value: string
): Xml3176AuditStaffItem | undefined {
  if (catalog.length === 0 || !value) return undefined;
  const v = normStaff(value);
  const vStrict = normStaffStrict(value);
  const vClean = normStaff(stripTitle(value));
  const vCleanStrict = normStaffStrict(stripTitle(value));

  const exact = catalog.find(s => normStaff(s.cchn) === v || normStaff(s.name) === v);
  if (exact) return exact;

  if (vClean.length >= 2) {
    const clean = catalog.find(
      s => normStaff(s.cchn) === vClean || normStaff(s.name) === vClean || normStaff(stripTitle(s.name)) === vClean
    );
    if (clean) return clean;
  }

  if (vStrict.length >= 3) {
    const strict = catalog.find(s => normStaffStrict(s.cchn) === vStrict || normStaffStrict(s.name) === vStrict);
    if (strict) return strict;
  }

  if (vCleanStrict.length >= 3) {
    const cleanStrict = catalog.find(
      s => normStaffStrict(s.name) === vCleanStrict || normStaffStrict(stripTitle(s.name)) === vCleanStrict
    );
    if (cleanStrict) return cleanStrict;
  }

  return undefined;
}

function parseClockMinutes(hhmm: string, fallback: number): number {
  const m = String(hhmm ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return fallback;
  return h * 60 + mi;
}

function formatPeerSummary(peers: string[], maxShown = 3, unit = 'lượt'): string {
  const unique = Array.from(new Set(peers));
  const shown = unique.slice(0, maxShown);
  const extra = unique.length > maxShown ? ` (+${unique.length - maxShown} ${unit} khác)` : '';
  return shown.join('; ') + extra;
}

function fmtPatientLabel(row: { hoTen: string; maLk: string }): string {
  if (row.hoTen) return `${row.hoTen} (${row.maLk})`;
  return row.maLk || '(không rõ BN)';
}

interface AuditRow {
  tableId: Xml3176TableId;
  rawRow: Xml3176Row;
  hosoIndex: number;
  rowId: string;
  maLk: string;
  hoTen: string;
  maNhom: string;
  maDichVu: string;
  tenDichVu: string;
  maMay: string;
  doctors: string[];
  executors: string[];
  ylRaw: string;
  thRaw: string;
  kqRaw: string;
  yl: ParsedXmlDateTime | null;
  th: ParsedXmlDateTime | null;
  kq: ParsedXmlDateTime | null;
  isSupply: boolean;
  isLab: boolean;
  isImaging: boolean;
  isExam: boolean;
  isBed: boolean;
  svc?: Xml3176AuditServiceItem;
}

/**
 * Chạy toàn bộ quy tắc đối chiếu thời gian / trùng giờ / chồng chéo nhân viên, máy, bệnh nhân,
 * thiếu mã máy, ngoài giờ HC & danh mục (chuyển thể từ CHECK-XML-2-3 & CHECK_TIME)
 * với thuật toán O(N) / Sweep-line O(N log N).
 */
export function runXml3176AuditRules(
  doc: Xml3176ParsedDoc,
  config: Xml3176AuditConfig,
  startErrSeq: number
): Xml3176ValidationError[] {
  const errors: Xml3176ValidationError[] = [];
  let seq = startErrSeq;

  const add = (
    severity: 'error' | 'warning',
    category: Xml3176ErrorCategory,
    row: AuditRow,
    field: string,
    message: string
  ) => {
    errors.push({
      id: `ERR-${seq++}`,
      severity,
      category,
      tableId: row.tableId,
      hosoIndex: row.hosoIndex,
      rowId: row.rowId,
      maLk: row.maLk,
      hoTen: row.hoTen,
      maDichVu: row.maDichVu,
      tenDichVu: row.tenDichVu,
      field,
      message,
    });
  };

  // Pre-index catalogs
  const serviceMap = new Map<string, Xml3176AuditServiceItem>();
  for (const s of config.serviceCatalog || []) {
    const k = normCode(s.code);
    if (k) serviceMap.set(k, s);
  }
  const machineMap = new Map<string, Xml3176AuditMachineItem>();
  for (const m of config.machineCatalog || []) {
    const k = String(m.code || '').trim().toUpperCase();
    if (k) machineMap.set(k, m);
  }
  const staffCache = new Map<string, Xml3176AuditStaffItem | null>();
  const lookupStaff = (code: string): Xml3176AuditStaffItem | undefined => {
    if (!config.staffCatalog || config.staffCatalog.length === 0) return undefined;
    const key = normStaff(code);
    if (staffCache.has(key)) return staffCache.get(key) || undefined;
    const found = findStaffInCatalog(config.staffCatalog, code);
    staffCache.set(key, found || null);
    return found;
  };
  const staffDisplayName = (code: string): string => {
    const st = lookupStaff(code);
    return st?.name ? `${st.name} (${code})` : code;
  };

  // Index XML1 admission/discharge per hosoIndex
  const xml1Bounds = new Map<number, { vao: ParsedXmlDateTime | null; ra: ParsedXmlDateTime | null }>();
  for (const r1 of doc.tables.XML1 || []) {
    xml1Bounds.set(r1.hosoIndex, {
      vao: parseXmlDateTime12Or14(r1.fields.NGAY_VAO),
      ra: parseXmlDateTime12Or14(r1.fields.NGAY_RA),
    });
  }

  const buildAuditRow = (rawRow: Xml3176Row, tableId: 'XML2' | 'XML3'): AuditRow => {
    const f = rawRow.fields;
    const maNhom = normGroupCode(f.MA_NHOM || '');
    const maDichVu =
      tableId === 'XML2'
        ? (f.MA_THUOC || '').trim()
        : (f.MA_DICH_VU || f.MA_VAT_TU || '').trim();
    const tenDichVu =
      tableId === 'XML2'
        ? (f.TEN_THUOC || '').trim()
        : (f.TEN_DICH_VU || f.TEN_VAT_TU || '').trim();
    const maMayRaw = (f.MA_MAY || '').trim();
    const maMay = isPlaceholderCode(maMayRaw) ? '' : maMayRaw;
    const ylRaw = (f.NGAY_YL || '').trim();
    const thRaw = (f.NGAY_TH_YL || '').trim();
    const kqRaw = (f.NGAY_KQ || '').trim();
    const isSupply = tableId === 'XML3' && isSupplyRow(f);
    const isLab = tableId === 'XML3' && isLabService(maDichVu, maNhom);
    const isImaging = tableId === 'XML3' && isImagingService(maDichVu, maNhom);
    const isExam = tableId === 'XML3' && isExamService(maDichVu, maNhom);
    const isBed = tableId === 'XML3' && isBedService(maDichVu, maNhom, tenDichVu);

    return {
      tableId,
      rawRow,
      hosoIndex: rawRow.hosoIndex,
      rowId: rawRow.rowId,
      maLk: rawRow.maLk || f.MA_LK || '',
      hoTen: rawRow.hoTen || '',
      maNhom,
      maDichVu,
      tenDichVu,
      maMay,
      doctors: splitStaffCodes(f.MA_BAC_SI),
      executors: tableId === 'XML3' ? splitStaffCodes(f.NGUOI_THUC_HIEN) : [],
      ylRaw,
      thRaw,
      kqRaw,
      yl: parseXmlDateTime12Or14(ylRaw),
      th: parseXmlDateTime12Or14(thRaw),
      kq: parseXmlDateTime12Or14(kqRaw),
      isSupply,
      isLab,
      isImaging,
      isExam,
      isBed,
      svc: tableId === 'XML3' ? serviceMap.get(normCode(maDichVu)) : undefined,
    };
  };

  const xml2Rows: AuditRow[] = (doc.tables.XML2 || []).map(r => buildAuditRow(r, 'XML2'));
  const xml3Rows: AuditRow[] = (doc.tables.XML3 || []).map(r => buildAuditRow(r, 'XML3'));
  const allClinicalRows: AuditRow[] = [...xml2Rows, ...xml3Rows];

  // Helper check overlap allowed for staff
  const isStaffOverlapAllowed = (r: AuditRow): boolean => {
    if (r.isLab || r.isExam || r.isBed || r.isSupply) return true;
    return r.svc?.allowStaffOverlap === true;
  };

  // ------------------------------------------------------------------
  // 1. Định dạng ngày giờ & Logic thời gian (YL <= TH <= KQ, trong VAO..RA)
  // ------------------------------------------------------------------
  if (config.checkTimeLogic) {
    for (const r of allClinicalRows) {
      if (r.ylRaw && !r.yl) {
        add('error', 'LOGIC_TG', r, 'NGAY_YL', `[SAI ĐỊNH DẠNG TG] NGAY_YL '${r.ylRaw}' không đúng chuẩn YYYYMMDDHHmm`);
      }
      if (r.thRaw && !r.th) {
        add('error', 'LOGIC_TG', r, 'NGAY_TH_YL', `[SAI ĐỊNH DẠNG TG] NGAY_TH_YL '${r.thRaw}' không đúng chuẩn YYYYMMDDHHmm`);
      }
      if (r.kqRaw && !r.kq) {
        add('error', 'LOGIC_TG', r, 'NGAY_KQ', `[SAI ĐỊNH DẠNG TG] NGAY_KQ '${r.kqRaw}' không đúng chuẩn YYYYMMDDHHmm`);
      }

      if (r.yl && r.th && r.yl.epochMin > r.th.epochMin) {
        add(
          'error',
          'LOGIC_TG',
          r,
          'NGAY_TH_YL',
          `[SAI LOGIC] Thời gian Y lệnh (${r.yl.formatted}) diễn ra sau thời gian Thực hiện (${r.th.formatted})`
        );
      }
      if (r.th && r.kq && r.th.epochMin > r.kq.epochMin) {
        add(
          'error',
          'LOGIC_TG',
          r,
          'NGAY_KQ',
          `[SAI LOGIC] Thời gian Thực hiện (${r.th.formatted}) diễn ra sau thời gian Kết quả (${r.kq.formatted})`
        );
      }
      if (r.yl && !r.th && r.kq && r.yl.epochMin > r.kq.epochMin) {
        add(
          'error',
          'LOGIC_TG',
          r,
          'NGAY_KQ',
          `[SAI LOGIC] Thời gian Y lệnh (${r.yl.formatted}) diễn ra sau thời gian Kết quả (${r.kq.formatted})`
        );
      }

      const bounds = xml1Bounds.get(r.hosoIndex);
      if (bounds?.vao && bounds?.ra && !r.isBed) {
        if (r.yl && r.yl.epochMin < bounds.vao.epochMin) {
          add(
            'warning',
            'LOGIC_TG',
            r,
            'NGAY_YL',
            `[NGOÀI ĐỢT KCB] Ngày Y lệnh (${r.yl.formatted}) sớm hơn Ngày vào viện (${bounds.vao.formatted})`
          );
        }
        if (r.yl && r.yl.epochMin > bounds.ra.epochMin) {
          add(
            'warning',
            'LOGIC_TG',
            r,
            'NGAY_YL',
            `[NGOÀI ĐỢT KCB] Ngày Y lệnh (${r.yl.formatted}) muộn hơn Ngày ra viện (${bounds.ra.formatted})`
          );
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 2. Thiếu mã máy thực hiện DVKT (theo Danh mục DVKT bắt buộc có mã máy)
  // ------------------------------------------------------------------
  if (config.checkMissingMachine) {
    const activeMandatoryMachineSet =
      config.mandatoryMachineCodes && config.mandatoryMachineCodes.length > 0
        ? new Set(config.mandatoryMachineCodes.map(normCode).filter(Boolean))
        : BUILTIN_MANDATORY_MACHINE_SET;

    for (const r of xml3Rows) {
      if (r.isSupply || r.maMay) continue;
      if (r.svc?.noMachineRequired === true) continue;
      const codeKey = normCode(r.maDichVu);
      const requiredByMandatoryList = codeKey !== '' && activeMandatoryMachineSet.has(codeKey);
      const requiredByCustomCatalog = Boolean(r.svc && r.svc.noMachineRequired !== true);
      if (requiredByMandatoryList || requiredByCustomCatalog) {
        add(
          'error',
          'THIEU_MAY',
          r,
          'MA_MAY',
          `[THIẾU MÁY] DVKT '${r.tenDichVu || r.maDichVu}' (${r.maDichVu}) thuộc Danh mục bắt buộc có mã máy nhưng chưa có MA_MAY`
        );
      }
    }
  }

  // ------------------------------------------------------------------
  // 3. Đối chiếu Danh mục (Nhân viên, Máy, Thời gian DVKT, Chức danh)
  // ------------------------------------------------------------------
  const checkedMissingStaff = new Set<string>();
  const checkedMissingMachine = new Set<string>();

  if (config.staffCatalog.length > 0) {
    for (const r of allClinicalRows) {
      for (const docCode of r.doctors) {
        if (!lookupStaff(docCode) && !checkedMissingStaff.has(`BS|${docCode.toUpperCase()}`)) {
          checkedMissingStaff.add(`BS|${docCode.toUpperCase()}`);
          add(
            'warning',
            'DANH_MUC',
            r,
            'MA_BAC_SI',
            `[THIẾU NV] BS Y lệnh '${docCode}' không có trong Danh mục nhân viên`
          );
        }
      }
      for (const exCode of r.executors) {
        if (!lookupStaff(exCode) && !checkedMissingStaff.has(`TH|${exCode.toUpperCase()}`)) {
          checkedMissingStaff.add(`TH|${exCode.toUpperCase()}`);
          add(
            'warning',
            'DANH_MUC',
            r,
            'NGUOI_THUC_HIEN',
            `[THIẾU NV] Người thực hiện '${exCode}' không có trong Danh mục nhân viên`
          );
        }
      }
    }
  }

  if (config.machineCatalog.length > 0) {
    for (const r of xml3Rows) {
      if (!r.maMay) continue;
      const mk = r.maMay.toUpperCase();
      if (!machineMap.has(mk) && !checkedMissingMachine.has(mk)) {
        checkedMissingMachine.add(mk);
        add(
          'warning',
          'DANH_MUC',
          r,
          'MA_MAY',
          `[THIẾU MÁY DM] Mã máy '${r.maMay}' không có trong Danh mục trang thiết bị`
        );
      }
    }
  }

  if (config.checkServiceDuration) {
    for (const r of xml3Rows) {
      if (r.isSupply || !r.maDichVu || !r.th || !r.kq) continue;
      const durMin = r.kq.epochMin - r.th.epochMin;
      if (durMin < 0) continue;

      const hasCustomDuration =
        r.svc !== undefined &&
        (r.svc.minTime !== undefined || r.svc.maxTime !== undefined || (r.svc.totalTime !== undefined && r.svc.totalTime > 0));
      const builtin = hasCustomDuration ? undefined : BUILTIN_DURATION_RULES_MAP.get(normCode(r.maDichVu));

      const minT = hasCustomDuration ? r.svc?.minTime : builtin?.min;
      const maxT = hasCustomDuration ? r.svc?.maxTime : builtin?.max;
      const totalT = hasCustomDuration ? r.svc?.totalTime : undefined;
      const qtkt = hasCustomDuration ? r.svc?.qtkt : builtin?.qtkt;

      if (minT === undefined && maxT === undefined && !(totalT && totalT > 0)) continue;

      let rangeDesc = '';
      if (minT !== undefined && maxT !== undefined) rangeDesc = `${minT}–${maxT} phút`;
      else if (minT !== undefined) rangeDesc = `≥ ${minT} phút`;
      else if (maxT !== undefined) rangeDesc = `≤ ${maxT} phút`;
      const qtktSuffix = qtkt ? `, QTKT: ${qtkt}` : '';

      if (minT !== undefined && durMin < minT) {
        add(
          'warning',
          'THOI_GIAN_DVKT',
          r,
          'NGAY_KQ',
          `[TG THỰC HIỆN NGẮN] DV '${r.tenDichVu || r.maDichVu}' (${r.maDichVu}): thực hiện ${durMin} phút < tối thiểu ${minT} phút (quy định ${rangeDesc}${qtktSuffix})`
        );
      } else if (maxT !== undefined && durMin > maxT) {
        add(
          'warning',
          'THOI_GIAN_DVKT',
          r,
          'NGAY_KQ',
          `[TG THỰC HIỆN DÀI] DV '${r.tenDichVu || r.maDichVu}' (${r.maDichVu}): thực hiện ${durMin} phút > tối đa ${maxT} phút (quy định ${rangeDesc}${qtktSuffix})`
        );
      } else if (totalT && totalT > 0 && durMin < totalT) {
        add(
          'warning',
          'THOI_GIAN_DVKT',
          r,
          'NGAY_KQ',
          `[TG THỰC HIỆN NGẮN] DV '${r.tenDichVu || r.maDichVu}' (${r.maDichVu}): thực hiện ${durMin} phút < tổng TG tối thiểu ${totalT} phút${qtktSuffix}`
        );
      }
    }
  }

  if (config.checkRequiredJobTitle && config.staffCatalog.length > 0 && serviceMap.size > 0) {
    for (const r of xml3Rows) {
      if (!r.svc?.requiredJobTitle || r.executors.length === 0) continue;
      const allowedTitles = r.svc.requiredJobTitle
        .split(/[;,|]+/)
        .map(x => x.trim())
        .filter(Boolean);
      if (allowedTitles.length === 0) continue;

      for (const exCode of r.executors) {
        const staff = lookupStaff(exCode);
        if (!staff) continue;
        const staffTitle = (staff.chucDanhNN || '').trim();
        if (!allowedTitles.includes(staffTitle)) {
          const allowedNames = allowedTitles.map(t => CHUC_DANH_NN_MAP[t] || t).join(', ');
          const curName = CHUC_DANH_NN_MAP[staffTitle] || staffTitle || 'Chưa phân loại';
          add(
            'error',
            'DANH_MUC',
            r,
            'NGUOI_THUC_HIEN',
            `[SAI CHỨC DANH] Người TH '${staff.name}' (C.Danh: ${curName}) không đúng yêu cầu DVKT (Yêu cầu: ${allowedNames})`
          );
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 4. Trùng đúng giờ Y lệnh (cùng Bác sĩ, khác BN) — O(N) hash bucket
  // ------------------------------------------------------------------
  if (config.checkExactTimeYL) {
    const ylBuckets = new Map<string, AuditRow[]>();
    for (const r of allClinicalRows) {
      if (!r.yl || r.doctors.length === 0 || !r.maLk) continue;
      for (const docCode of r.doctors) {
        const key = `${docCode.toUpperCase()}|${r.yl.epochMin}`;
        const arr = ylBuckets.get(key);
        if (arr) arr.push(r);
        else ylBuckets.set(key, [r]);
      }
    }
    for (const [key, list] of ylBuckets.entries()) {
      const distinctLk = new Set(list.map(x => x.maLk));
      if (distinctLk.size < 2) continue;
      const docCode = key.split('|')[0];
      const byRow = new Map<string, { row: AuditRow; peers: string[] }>();
      for (const r of list) {
        const peers = list
          .filter(o => o.maLk !== r.maLk)
          .map(o => `${fmtPatientLabel(o)} • ${o.tenDichVu || o.maDichVu}`);
        if (peers.length > 0) {
          byRow.set(r.rowId, { row: r, peers });
        }
      }
      for (const { row, peers } of byRow.values()) {
        add(
          'error',
          'TRUNG_YL',
          row,
          'NGAY_YL',
          `[TRÙNG Y LỆNH] BS '${staffDisplayName(docCode)}' trùng giờ Y lệnh lúc ${row.yl?.formatted} với: ${formatPeerSummary(peers, 3, 'BN')}`
        );
      }
    }
  }

  // ------------------------------------------------------------------
  // 5. Trùng đúng giờ Thực hiện & Kết quả (cùng NV, khác BN) — O(N)
  // ------------------------------------------------------------------
  const exactThPairKeys = new Set<string>();
  const exactKqPairKeys = new Set<string>();
  const staffRows = xml3Rows.filter(r => !isStaffOverlapAllowed(r) && r.executors.length > 0 && r.maLk);

  if (config.checkExactTimeTH) {
    const thBuckets = new Map<string, AuditRow[]>();
    for (const r of staffRows) {
      if (!r.th) continue;
      for (const ex of r.executors) {
        const k = `${ex.toUpperCase()}|${r.th.epochMin}`;
        const arr = thBuckets.get(k);
        if (arr) arr.push(r);
        else thBuckets.set(k, [r]);
      }
    }
    for (const [key, list] of thBuckets.entries()) {
      const distinctLk = new Set(list.map(x => x.maLk));
      if (distinctLk.size < 2) continue;
      const exCode = key.split('|')[0];
      for (const r of list) {
        const peers: string[] = [];
        for (const o of list) {
          if (o.maLk === r.maLk) continue;
          peers.push(`${fmtPatientLabel(o)} • ${o.tenDichVu || o.maDichVu}`);
          exactThPairKeys.add(`${exCode}|${r.rowId}|${o.rowId}`);
        }
        if (peers.length > 0) {
          add(
            'error',
            'TRUNG_TH',
            r,
            'NGAY_TH_YL',
            `[TRÙNG GIỜ TH] NV '${staffDisplayName(exCode)}' trùng giờ thực hiện lúc ${r.th?.formatted} với: ${formatPeerSummary(peers, 3, 'BN')}`
          );
        }
      }
    }
  }

  if (config.checkExactTimeKQ) {
    const kqBuckets = new Map<string, AuditRow[]>();
    for (const r of staffRows) {
      if (!r.kq) continue;
      for (const ex of r.executors) {
        const k = `${ex.toUpperCase()}|${r.kq.epochMin}`;
        const arr = kqBuckets.get(k);
        if (arr) arr.push(r);
        else kqBuckets.set(k, [r]);
      }
    }
    for (const [key, list] of kqBuckets.entries()) {
      const distinctLk = new Set(list.map(x => x.maLk));
      if (distinctLk.size < 2) continue;
      const exCode = key.split('|')[0];
      for (const r of list) {
        const peers: string[] = [];
        for (const o of list) {
          if (o.maLk === r.maLk) continue;
          peers.push(`${fmtPatientLabel(o)} • ${o.tenDichVu || o.maDichVu}`);
          exactKqPairKeys.add(`${exCode}|${r.rowId}|${o.rowId}`);
        }
        if (peers.length > 0) {
          add(
            'error',
            'TRUNG_KQ',
            r,
            'NGAY_KQ',
            `[TRÙNG GIỜ KQ] NV '${staffDisplayName(exCode)}' trùng giờ trả KQ lúc ${r.kq?.formatted} với: ${formatPeerSummary(peers, 3, 'BN')}`
          );
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 6. Chồng chéo ca làm nhân viên (TH-KQ / operationTime, khác BN) — Sweep-line
  // ------------------------------------------------------------------
  if (config.checkStaffOverlap) {
    const byStaff = new Map<string, AuditRow[]>();
    for (const r of staffRows) {
      if (!r.th || !r.kq || r.kq.epochMin <= r.th.epochMin) continue;
      for (const ex of r.executors) {
        const k = ex.toUpperCase();
        const arr = byStaff.get(k);
        if (arr) arr.push(r);
        else byStaff.set(k, [r]);
      }
    }

    for (const [exCode, list] of byStaff.entries()) {
      list.sort((a, b) => a.th!.epochMin - b.th!.epochMin || a.kq!.epochMin - b.kq!.epochMin);
      const overlapPeers: Array<{ op: string[]; full: string[] }> = list.map(() => ({ op: [], full: [] }));

      for (let i = 0; i < list.length; i++) {
        const r1 = list[i];
        const s1 = r1.th!.epochMin;
        const e1 = r1.kq!.epochMin;
        const op1End = r1.svc?.operationTime && r1.svc.operationTime > 0 ? s1 + r1.svc.operationTime : 0;

        for (let j = i + 1; j < list.length; j++) {
          const r2 = list[j];
          const s2 = r2.th!.epochMin;
          if (s2 >= e1) break;
          if (r1.maLk === r2.maLk) continue;
          if (
            exactThPairKeys.has(`${exCode}|${r1.rowId}|${r2.rowId}`) ||
            exactKqPairKeys.has(`${exCode}|${r1.rowId}|${r2.rowId}`)
          ) {
            continue;
          }
          const e2 = r2.kq!.epochMin;
          if (s1 >= e2) continue;

          const op2End = r2.svc?.operationTime && r2.svc.operationTime > 0 ? s2 + r2.svc.operationTime : 0;
          const r1OpHit = op1End > 0 && s2 < op1End && s1 < (op2End || e2);
          const r2OpHit = op2End > 0 && s1 < op2End && s2 < (op1End || e1);

          if (r1OpHit || r2OpHit) {
            const label1 = r1OpHit ? `thao tác ${r1.svc?.operationTime}p` : `thao tác ${r2.svc?.operationTime}p`;
            overlapPeers[i].op.push(`${fmtPatientLabel(r2)} • ${r2.tenDichVu} (${r2.th!.timeStr}–${r2.kq!.timeStr}, ${label1})`);
            overlapPeers[j].op.push(`${fmtPatientLabel(r1)} • ${r1.tenDichVu} (${r1.th!.timeStr}–${r1.kq!.timeStr}, ${label1})`);
          } else {
            overlapPeers[i].full.push(`${fmtPatientLabel(r2)} • ${r2.tenDichVu} (${r2.th!.timeStr}–${r2.kq!.timeStr})`);
            overlapPeers[j].full.push(`${fmtPatientLabel(r1)} • ${r1.tenDichVu} (${r1.th!.timeStr}–${r1.kq!.timeStr})`);
          }
        }
      }

      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (overlapPeers[i].op.length > 0) {
          add(
            'error',
            'CHONG_NV',
            r,
            'NGAY_TH_YL',
            `[VI PHẠM T.GIAN THAO TÁC] NV '${staffDisplayName(exCode)}' (${r.th!.timeStr}–${r.kq!.timeStr}) chồng với: ${formatPeerSummary(overlapPeers[i].op, 3)}`
          );
        } else if (overlapPeers[i].full.length > 0) {
          add(
            'error',
            'CHONG_NV',
            r,
            'NGAY_TH_YL',
            `[CHỒNG CHÉO CA] NV '${staffDisplayName(exCode)}' (${r.th!.timeStr}–${r.kq!.timeStr}) chồng giờ với: ${formatPeerSummary(overlapPeers[i].full, 3)}`
          );
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 7. Trùng / chồng chéo máy thực hiện (khác BN) — Sweep-line
  // ------------------------------------------------------------------
  if (config.checkMachineOverlap) {
    const byMachine = new Map<string, AuditRow[]>();
    for (const r of xml3Rows) {
      if (!r.maMay || r.isLab || !r.maLk || !r.th || !r.kq) continue;
      const mc = machineMap.get(r.maMay.toUpperCase());
      if (mc && mc.allowOverlap) continue;
      const mk = r.maMay.toUpperCase();
      const arr = byMachine.get(mk);
      if (arr) arr.push(r);
      else byMachine.set(mk, [r]);
    }

    for (const [mk, list] of byMachine.entries()) {
      const displayMachine = machineMap.get(mk)?.name || list[0].maMay;
      list.sort((a, b) => a.th!.epochMin - b.th!.epochMin || a.kq!.epochMin - b.kq!.epochMin);
      const peersPerRow: string[][] = list.map(() => []);

      for (let i = 0; i < list.length; i++) {
        const r1 = list[i];
        const s1 = r1.th!.epochMin;
        const e1 = r1.kq!.epochMin;
        for (let j = i + 1; j < list.length; j++) {
          const r2 = list[j];
          const s2 = r2.th!.epochMin;
          if (s2 > e1) break;
          if (r1.maLk === r2.maLk) continue;
          const e2 = r2.kq!.epochMin;
          const isEqual = s1 === s2 && e1 === e2;
          const bothHaveDur = e1 > s1 && e2 > s2;
          const isOverlap = isEqual || (bothHaveDur ? s2 < e1 : s2 <= e1);
          if (!isOverlap) continue;
          const tag = isEqual ? 'TRÙNG GIỜ' : 'CHỒNG GIỜ';
          peersPerRow[i].push(`${tag} với ${fmtPatientLabel(r2)} • ${r2.tenDichVu} (${r2.th!.timeStr}–${r2.kq!.timeStr})`);
          peersPerRow[j].push(`${tag} với ${fmtPatientLabel(r1)} • ${r1.tenDichVu} (${r1.th!.timeStr}–${r1.kq!.timeStr})`);
        }
      }

      for (let i = 0; i < list.length; i++) {
        if (peersPerRow[i].length === 0) continue;
        const r = list[i];
        add(
          'error',
          'TRUNG_MAY',
          r,
          'MA_MAY',
          `[TRÙNG MÁY] Máy '${displayMachine}' (${r.th!.timeStr}–${r.kq!.timeStr}) bị trùng/chồng với: ${formatPeerSummary(peersPerRow[i], 3)}`
        );
      }
    }
  }

  // ------------------------------------------------------------------
  // 8. Chồng chéo giờ trên cùng 1 bệnh nhân & CĐHA khác nhóm con
  // ------------------------------------------------------------------
  if (config.checkPatientOverlap) {
    const byPatient = new Map<string, AuditRow[]>();
    for (const r of xml3Rows) {
      if (!r.maLk || r.isSupply || r.isBed || !r.th || !r.kq || r.kq.epochMin <= r.th.epochMin) continue;
      const arr = byPatient.get(r.maLk);
      if (arr) arr.push(r);
      else byPatient.set(r.maLk, [r]);
    }

    for (const list of byPatient.values()) {
      list.sort((a, b) => a.th!.epochMin - b.th!.epochMin || a.kq!.epochMin - b.kq!.epochMin);
      const cdhaPeers: string[][] = list.map(() => []);
      const normalPeers: string[][] = list.map(() => []);

      for (let i = 0; i < list.length; i++) {
        const r1 = list[i];
        const s1 = r1.th!.epochMin;
        const e1 = r1.kq!.epochMin;
        for (let j = i + 1; j < list.length; j++) {
          const r2 = list[j];
          const s2 = r2.th!.epochMin;
          if (s2 >= e1) break;
          if (s1 >= r2.kq!.epochMin) continue;

          if (r1.isImaging || r2.isImaging) {
            if (r1.isImaging && r2.isImaging) {
              const g1 = getImagingGroup(r1.tenDichVu);
              const g2 = getImagingGroup(r2.tenDichVu);
              if (g1 === g2) continue;
              cdhaPeers[i].push(
                `[CĐHA ${getImagingGroupLabel(g1)} × ${getImagingGroupLabel(g2)}] ${r2.tenDichVu} (${r2.th!.timeStr}–${r2.kq!.timeStr})`
              );
              continue;
            }
            const imgRec = r1.isImaging ? r1 : r2;
            const otherRec = r1.isImaging ? r2 : r1;
            const imgIdx = r1.isImaging ? i : j;
            if (otherRec.isExam || otherRec.isLab) continue;
            cdhaPeers[imgIdx].push(
              `[CĐHA ${getImagingGroupLabel(getImagingGroup(imgRec.tenDichVu))} × Khác] ${otherRec.tenDichVu} (${otherRec.th!.timeStr}–${otherRec.kq!.timeStr})`
            );
            continue;
          }

          if (r1.isLab || r2.isLab) continue;
          const bothAllowed = r1.svc?.allowStaffOverlap === true && r2.svc?.allowStaffOverlap === true;
          if (bothAllowed) continue;

          normalPeers[i].push(`${r2.tenDichVu} (${r2.th!.timeStr}–${r2.kq!.timeStr})`);
          normalPeers[j].push(`${r1.tenDichVu} (${r1.th!.timeStr}–${r1.kq!.timeStr})`);
        }
      }

      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (cdhaPeers[i].length > 0) {
          add(
            'warning',
            'CDHA_CHONG',
            r,
            'NGAY_TH_YL',
            `[CĐHA CHỒNG GIỜ] BN ${fmtPatientLabel(r)} (${r.th!.timeStr}–${r.kq!.timeStr}) chồng với: ${formatPeerSummary(cdhaPeers[i], 3)}`
          );
        }
        if (normalPeers[i].length > 0) {
          add(
            'warning',
            'CHONG_BN',
            r,
            'NGAY_TH_YL',
            `[CHỒNG CHÉO BN] BN ${fmtPatientLabel(r)} (${r.th!.timeStr}–${r.kq!.timeStr}) làm đồng thời: ${formatPeerSummary(normalPeers[i], 3)}`
          );
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 9. Thực hiện ngoài giờ hành chính (theo khung giờ cấu hình)
  // ------------------------------------------------------------------
  if (config.checkOperatingHours) {
    const mS = parseClockMinutes(config.operatingHours.morningStart, 420);
    const mE = parseClockMinutes(config.operatingHours.morningEnd, 690);
    const aS = parseClockMinutes(config.operatingHours.afternoonStart, 780);
    const aE = parseClockMinutes(config.operatingHours.afternoonEnd, 1020);

    for (const r of xml3Rows) {
      if (r.isBed || r.isSupply) continue;
      const dt = r.th;
      if (!dt) continue;
      const inMorning = dt.minuteOfDay >= mS && dt.minuteOfDay <= mE;
      const inAfternoon = dt.minuteOfDay >= aS && dt.minuteOfDay <= aE;
      if (!inMorning && !inAfternoon) {
        add(
          'warning',
          'NGOAI_GIO',
          r,
          'NGAY_TH_YL',
          `[NGOÀI GIỜ] DV '${r.tenDichVu || r.maDichVu}' thực hiện lúc ${dt.formatted} (ngoài khung ${config.operatingHours.morningStart}–${config.operatingHours.morningEnd}, ${config.operatingHours.afternoonStart}–${config.operatingHours.afternoonEnd})`
        );
      }
    }
  }

  return errors;
}

function pickExcelCol(row: Record<string, any>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const lowAlias = alias.toLowerCase();
    const found = keys.find(k => k.trim().toLowerCase() === lowAlias);
    if (found && String(row[found] ?? '').trim() !== '') return String(row[found]).trim();
  }
  for (const alias of aliases) {
    const lowAlias = alias.toLowerCase();
    const found = keys.find(k => k.trim().toLowerCase().includes(lowAlias));
    if (found && String(row[found] ?? '').trim() !== '') return String(row[found]).trim();
  }
  return '';
}

function parseBoolFlag(val: string): boolean {
  const low = val.trim().toLowerCase();
  return low === '1' || low === 'true' || low === 'yes' || low === 'co' || low === 'có' || low === 'x';
}

function parseOptNum(val: string): number | undefined {
  const cleaned = val.trim().replace(',', '.');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function parseAuditStaffExcel(buf: ArrayBuffer): Xml3176AuditStaffItem[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const out: Xml3176AuditStaffItem[] = [];
  for (const r of rows) {
    const cchn = pickExcelCol(r, ['MACCHN', 'MA_CCHN', 'CCHN', 'CHUNG_CHI_HANH_NGHE', 'MA_NHAN_VIEN', 'MA_NV']);
    const name = pickExcelCol(r, ['HO_TEN', 'TEN_NHAN_VIEN', 'TEN_NV', 'TEN', 'NAME']);
    if (!cchn && !name) continue;
    const chucDanhNN = pickExcelCol(r, ['CHUCDANH_NN', 'CHUC_DANH_NN', 'MA_CHUC_DANH']);
    const tenPhamViCM = pickExcelCol(r, ['PHAMVI_CM', 'PHAM_VI_CM', 'TEN_PHAM_VI_CM']);
    out.push({
      cchn: cchn || name,
      name: name || cchn,
      chucDanhNN: chucDanhNN || undefined,
      tenPhamViCM: tenPhamViCM || undefined,
    });
  }
  return out;
}

export function parseAuditMachineExcel(buf: ArrayBuffer): Xml3176AuditMachineItem[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const out: Xml3176AuditMachineItem[] = [];
  for (const r of rows) {
    const code = pickExcelCol(r, ['MA_MAY', 'MA_THIET_BI', 'MA_TB', 'CODE']);
    if (!code) continue;
    const name = pickExcelCol(r, ['TEN_TB', 'TEN_MAY', 'TEN_THIET_BI', 'TEN', 'NAME']) || code;
    const overlapRaw = pickExcelCol(r, ['ALLOW_OVERLAP', 'CHO_PHEP_TRUNG', 'DUOC_TRUNG', 'TRUNG']);
    out.push({
      code,
      name,
      allowOverlap: parseBoolFlag(overlapRaw),
    });
  }
  return out;
}

export function parseAuditMandatoryMachineExcel(buf: ArrayBuffer): string[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    const hl = pickExcelCol(r, ['Hiệu lực', 'HIEU_LUC', 'ACTIVE']).toLowerCase();
    if (hl === 'không' || hl === 'khong' || hl === '0' || hl === 'false' || hl === 'no') continue;
    const rawCode = pickExcelCol(r, ['Mã', 'MA', 'MA_DICH_VU', 'MA_DVKT', 'ma_byt', 'MA_BYT', 'CODE']);
    const code = rawCode.trim();
    if (!code) continue;
    const key = normCode(code);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(code);
  }
  return out;
}

export function parseAuditServiceExcel(buf: ArrayBuffer): Xml3176AuditServiceItem[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const byKey = new Map<string, Xml3176AuditServiceItem>();
  for (const r of rows) {
    const code = pickExcelCol(r, ['ma_byt', 'MA_BYT', 'MA_DICH_VU', 'MA_DVKT', 'MA_DV', 'MA_TUONG_DUONG', 'Mã', 'CODE']);
    if (!code) continue;
    const name = pickExcelCol(r, ['ten_dvkt', 'TEN_DICH_VU', 'TEN_DVKT', 'TEN_DV', 'TEN', 'NAME']) || code;
    const allowStaffOverlap = parseBoolFlag(pickExcelCol(r, ['ALLOW_OVERLAP', 'CHO_PHEP_TRUNG', 'CHO_PHEP_CHONG']));
    const noMachineRequired = parseBoolFlag(pickExcelCol(r, ['NO_MACHINE', 'KHONG_CAN_MAY', 'NO_MACHINE_REQUIRED']));
    const totalTime = parseOptNum(pickExcelCol(r, ['TOTAL_TIME', 'TONG_THOI_GIAN', 'TONG_TG']));
    const operationTime = parseOptNum(pickExcelCol(r, ['OPERATION_TIME', 'TG_THAO_TAC', 'THOI_GIAN_THAO_TAC']));
    const minTime = parseOptNum(pickExcelCol(r, ['ketqua-thuchien_min', 'thuchien_min', 'MIN_TIME', 'TG_TOI_THIEU', 'TOI_THIEU']));
    const maxTime = parseOptNum(pickExcelCol(r, ['ketqua-thuchien_max', 'thuchien_max', 'MAX_TIME', 'TG_TOI_DA', 'TOI_DA']));
    const requiredJobTitle = pickExcelCol(r, ['REQUIRED_JOB_TITLE', 'CHUC_DANH_BAT_BUOC', 'CHUCDANH_NN']) || undefined;
    const qtkt = pickExcelCol(r, ['QTKT', 'QUY_TRINH']) || undefined;

    const hasRule =
      allowStaffOverlap ||
      noMachineRequired ||
      totalTime !== undefined ||
      operationTime !== undefined ||
      minTime !== undefined ||
      maxTime !== undefined ||
      requiredJobTitle !== undefined;
    if (!hasRule) continue;

    const key = normCode(code);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        code,
        name,
        allowStaffOverlap,
        noMachineRequired,
        totalTime,
        operationTime,
        minTime,
        maxTime,
        requiredJobTitle,
        qtkt,
      });
    } else {
      byKey.set(key, {
        ...prev,
        allowStaffOverlap: prev.allowStaffOverlap || allowStaffOverlap,
        noMachineRequired: prev.noMachineRequired || noMachineRequired,
        totalTime: prev.totalTime ?? totalTime,
        operationTime: prev.operationTime ?? operationTime,
        minTime:
          prev.minTime !== undefined && minTime !== undefined
            ? Math.min(prev.minTime, minTime)
            : (minTime ?? prev.minTime),
        maxTime:
          prev.maxTime !== undefined && maxTime !== undefined
            ? Math.max(prev.maxTime, maxTime)
            : (maxTime ?? prev.maxTime),
        requiredJobTitle: prev.requiredJobTitle || requiredJobTitle,
        qtkt: prev.qtkt || qtkt,
      });
    }
  }
  return Array.from(byKey.values());
}

export function buildXml3176ErrorsWorkbook(
  doc: Xml3176ParsedDoc,
  errors: Xml3176ValidationError[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const rowLookup = new Map<string, Xml3176Row>();
  for (const tId of ['XML1', 'XML2', 'XML3', 'XML7', 'XML11'] as Xml3176TableId[]) {
    for (const r of doc.tables[tId] || []) {
      rowLookup.set(`${tId}|${r.rowId}`, r);
    }
  }

  const mapRows = (list: Xml3176ValidationError[]) =>
    list.map((e, i) => {
      const src = e.rowId ? rowLookup.get(`${e.tableId}|${e.rowId}`) : undefined;
      const f = src?.fields || {};
      const catMeta = e.category ? XML3176_ERROR_CATEGORY_META[e.category] : undefined;
      return {
        STT: i + 1,
        'Mức độ': e.severity === 'error' ? 'Lỗi bắt buộc' : 'Cảnh báo',
        'Nhóm lỗi': catMeta?.label || 'Khác',
        'Bảng': e.tableId,
        'Mã LK': e.maLk,
        'Họ tên BN': e.hoTen,
        'Mã DV/Thuốc': e.maDichVu || f.MA_DICH_VU || f.MA_THUOC || '',
        'Tên DV/Thuốc': e.tenDichVu || f.TEN_DICH_VU || f.TEN_THUOC || '',
        'Trường XML': e.field,
        'NGAY_YL': f.NGAY_YL || '',
        'NGAY_TH_YL': f.NGAY_TH_YL || '',
        'NGAY_KQ': f.NGAY_KQ || '',
        'BS chỉ định': f.MA_BAC_SI || '',
        'Người TH': f.NGUOI_THUC_HIEN || '',
        'Mã máy': f.MA_MAY || '',
        'Nội dung kiểm tra / Cảnh báo': e.message,
      };
    });

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapRows(errors)), '1_TongHop_Loi');

  const sheetDefs: Array<{ name: string; cats: Xml3176ErrorCategory[] }> = [
    { name: '2_Trung_May', cats: ['TRUNG_MAY', 'THIEU_MAY'] },
    { name: '3_Trung_YLenh', cats: ['TRUNG_YL'] },
    { name: '4_ChongCheo_NV', cats: ['TRUNG_TH', 'CHONG_NV'] },
    { name: '5_Trung_KQ', cats: ['TRUNG_KQ'] },
    { name: '6_Loi_CDHA', cats: ['CDHA_CHONG'] },
    { name: '7_ChongCheo_BN', cats: ['CHONG_BN'] },
    { name: '8_Logic_NgoaiGio', cats: ['LOGIC_TG', 'NGOAI_GIO'] },
    { name: '9_ThoiGian_DVKT', cats: ['THOI_GIAN_DVKT'] },
    { name: '10_CauTruc_ChiPhi', cats: ['CAU_TRUC', 'CHI_PHI', 'DANH_MUC'] },
  ];

  for (const sd of sheetDefs) {
    const filtered = errors.filter(e => e.category && sd.cats.includes(e.category));
    if (filtered.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapRows(filtered)), sd.name);
    }
  }

  return wb;
}

export function exportXml3176ErrorsExcel(
  doc: Xml3176ParsedDoc,
  errors: Xml3176ValidationError[]
): void {
  const wb = buildXml3176ErrorsWorkbook(doc, errors);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  XLSX.writeFile(wb, `BangLoi_XML_${doc.detectedStandard}_${stamp}.xlsx`);
}

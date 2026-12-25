/**
 * SERVICE ĐIỀU CHỈNH & SẮP XẾP MÃ MÁY TỰ ĐỘNG CHO XML3 (CHUẨN 3176 / 3556 & MẪU 09/BH)
 * - Import danh mục mã máy theo chuẩn Excel bệnh viện (STT, TEN_TB, KY_HIEU, CONGTY_SX, NUOC_SX, NAM_SX, NAM_SD, MA_MAY, SO_LUU_HANH, HD_TU, HD_DEN, TU_NGAY, DEN_NGAY)
 * - Import Excel XML3 (hoặc lấy trực tiếp từ XML3 đang mở)
 * - Móc nối 1 DVKT <-> nhiều Mã máy (CHỈ giữ tạm trên RAM trong phiên, F5/đóng trang tự xóa — KHÔNG lưu trình duyệt)
 * - Tự động chia vòng lặp (round-robin) theo thứ tự thời gian [NGAY_TH_YL, NGAY_KQ] đảm bảo KHÔNG chồng chéo giờ trên cùng 1 máy
 * - DVKT không được móc máy sẽ giữ nguyên mã máy cũ (nhưng vẫn được tính lịch chiếm máy để tránh các DVKT khác đè vào)
 * - Xuất lại Excel XML3 theo 2 chuẩn: (1) Chuẩn 3176/3556 để Import sửa XML trực tiếp, (2) Mẫu XML3 bên 09/BH
 */

import * as XLSX from 'xlsx';
import {
  Xml3176ParsedDoc,
  XmlStandardVersion,
  getDisplayColumnsForStandard,
} from './xml3176Service';

export interface MachineCatalogItem {
  maMay: string;
  tenTb: string;
  kyHieu: string;
  congTySx?: string;
  nuocSx?: string;
  namSx?: string;
  namSd?: string;
  soLuuHanh?: string;
  tuNgay?: string;  // YYYYMMDD
  denNgay?: string; // YYYYMMDD
}

export interface Xml3MachineRow {
  index: number;
  rowId?: string;
  maLk: string;
  hoTen: string;
  stt: string;
  sttGocXml?: string;
  maDichVu: string;
  tenDichVu: string;
  dvktKey: string;
  ngayYl: string;
  ngayThYl: string;
  ngayKq: string;
  startMin: number | null;
  endMin: number | null;
  serviceDateYmd: string;
  originalMaMay: string;
  assignedMaMay: string;
  status: 'UNMAPPED' | 'UNCHANGED' | 'ASSIGNED' | 'CONFLICT';
  statusNote?: string;
  rawCells: Record<string, string>;
}

export interface Xml3ImportedSource {
  sourceName: string;
  headers: string[];
  rows: Xml3MachineRow[];
}

export interface DvktSummaryItem {
  dvktKey: string;
  maDichVu: string;
  tenDichVu: string;
  rowCount: number;
  missingMachineCount: number;
}

export interface MachineScheduleStats {
  totalRows: number;
  mappedRowsCount: number;
  unmappedRowsCount: number;
  changedCount: number;
  unchangedCount: number;
  conflictCount: number;
  beforeOverlapCount: number;
  afterOverlapCount: number;
  machineUsageCounts: Record<string, number>;
}

const STORAGE_KEY_CATALOG = 'xml3176_machine_catalog_v1';
const STORAGE_KEY_MAP = 'xml3176_dvkt_machine_map_v1';

/**
 * Dọn sạch toàn bộ dữ liệu Danh mục Mã máy & bảng Map DVKT ↔ Mã máy cũ (nếu từng lưu trong trình duyệt).
 */
export function clearPersistedMachineSchedulerStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY_CATALOG);
      localStorage.removeItem(STORAGE_KEY_MAP);
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEY_CATALOG);
      sessionStorage.removeItem(STORAGE_KEY_MAP);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadMachineCatalog(): MachineCatalogItem[] {
  clearPersistedMachineSchedulerStorage();
  return [];
}

export function saveMachineCatalog(_items: MachineCatalogItem[]): void {
  clearPersistedMachineSchedulerStorage();
}

export function loadDvktMachineMap(): Record<string, string[]> {
  clearPersistedMachineSchedulerStorage();
  return {};
}

export function saveDvktMachineMap(_map: Record<string, string[]>): void {
  clearPersistedMachineSchedulerStorage();
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .replace(/[\uFEFF\u00A0]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Number.isInteger(val) ? val.toFixed(0) : String(val);
  }
  return String(val).trim();
}

/**
 * Chuẩn hóa chuỗi ngày (YYYYMMDD, dd/MM/yyyy, yyyy-MM-dd hoặc số serial Excel) -> YYYYMMDD (8 số)
 */
export function normalizeYmd8(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Số dạng YYYYMMDD (VD: 20250301)
    if (raw >= 19000101 && raw <= 29991231 && Number.isInteger(raw)) {
      return String(raw);
    }
    // Excel date serial (VD: 45717)
    if (raw > 20000 && raw < 100000) {
      const utcDays = Math.floor(raw - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      if (!Number.isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${y}${m}${day}`;
      }
    }
  }
  const s = String(raw).trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 8 && /^(19|20)\d{6}/.test(digits)) {
    return digits.slice(0, 8);
  }
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    return `${dmy[3]}${dmy[2].padStart(2, '0')}${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

/**
 * Chuyển chuỗi thời gian XML (ưu tiên chuẩn YYYYMMDDHHmm / YYYYMMDDHHmmss; hỗ trợ thêm
 * YYYY-MM-DD HH:mm, dd/MM/yyyy HH:mm và số serial ngày giờ Excel) sang phút epoch để so sánh chồng chéo.
 * Tính theo ĐẦY ĐỦ cả ngày lẫn giờ (năm–tháng–ngày–giờ–phút) nên cùng giờ nhưng khác ngày KHÔNG bị tính là trùng.
 */
export function parseDateTimeToEpochMin(raw: string): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // 1) Hỗ trợ dd/MM/yyyy HH:mm (hoặc dd-MM-yyyy HH:mm[:ss]) nếu Excel tự đổi định dạng
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    const hh = Number(dmyMatch[4]);
    const mm = Number(dmyMatch[5]);
    if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31 && hh <= 23 && mm <= 59) {
      return Math.floor(Date.UTC(y, m - 1, d, hh, mm, 0, 0) / 60000);
    }
    return null;
  }

  // 2) Hỗ trợ số serial ngày giờ Excel (VD: "46357.2916667" ~ 2026-12-01 07:00)
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (Number.isFinite(serial) && serial > 20000 && serial < 100000) {
      return Math.round((serial - 25569) * 1440);
    }
  }

  // 3) Chuẩn XML YYYYMMDDHHmm / YYYYMMDDHHmmss / YYYY-MM-DD HH:mm
  const digits = s.replace(/\D/g, '');
  if (digits.length < 12) return null;
  const y = Number(digits.slice(0, 4));
  const m = Number(digits.slice(4, 6));
  const d = Number(digits.slice(6, 8));
  const hh = Number(digits.slice(8, 10));
  const mm = Number(digits.slice(10, 12));
  if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  const ms = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  return Math.floor(ms / 60000);
}

export function makeDvktKey(maDichVu: string, tenDichVu: string): string {
  const code = String(maDichVu || '').trim().toUpperCase();
  if (code) return code;
  return String(tenDichVu || '').trim().toUpperCase();
}

/**
 * Đọc file Excel Danh mục Mã máy theo chuẩn cột:
 * STT, TEN_TB, KY_HIEU, CONGTY_SX, NUOC_SX, NAM_SX, NAM_SD, MA_MAY, SO_LUU_HANH, HD_TU, HD_DEN, TU_NGAY, DEN_NGAY
 */
export function parseMachineCatalogExcel(buf: ArrayBuffer | Uint8Array): MachineCatalogItem[] {
  const input = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const wb = XLSX.read(input, { type: 'array', raw: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const ws = wb.Sheets[sheetName];
  if (!ws) return [];

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true });
  if (aoa.length < 2) return [];

  let headerRowIdx = 0;
  let normHeaders: string[] = (aoa[0] || []).map(h => normalizeHeaderKey(cellToString(h)));
  const scanLimit = Math.min(6, aoa.length);
  for (let hr = 0; hr < scanLimit; hr++) {
    const cand = (aoa[hr] || []).map(h => normalizeHeaderKey(cellToString(h)));
    if (cand.includes('MA_MAY') || cand.includes('MA_THIET_BI') || cand.includes('MA_TB')) {
      headerRowIdx = hr;
      normHeaders = cand;
      break;
    }
  }

  const findCol = (aliases: string[]): number => {
    for (const a of aliases) {
      const idx = normHeaders.indexOf(a);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const colMaMay = findCol(['MA_MAY', 'MA_THIET_BI', 'MA_TB', 'CODE']);
  if (colMaMay === -1) return [];

  const colTenTb = findCol(['TEN_TB', 'TEN_MAY', 'TEN_THIET_BI', 'TEN', 'NAME']);
  const colKyHieu = findCol(['KY_HIEU', 'MODEL', 'KI_HIEU']);
  const colCongTy = findCol(['CONGTY_SX', 'CONG_TY_SX', 'HANG_SX', 'NHA_SX']);
  const colNuoc = findCol(['NUOC_SX']);
  const colNamSx = findCol(['NAM_SX']);
  const colNamSd = findCol(['NAM_SD']);
  const colSoLuuHanh = findCol(['SO_LUU_HANH']);
  const colTuNgay = findCol(['TU_NGAY', 'NGAY_HIEU_LUC', 'HD_TU']);
  const colDenNgay = findCol(['DEN_NGAY', 'NGAY_HET_HAN', 'HD_DEN']);

  const seen = new Set<string>();
  const out: MachineCatalogItem[] = [];

  for (let r = headerRowIdx + 1; r < aoa.length; r++) {
    const row = aoa[r];
    if (!row || row.length === 0) continue;
    const maMay = cellToString(row[colMaMay]);
    if (!maMay) continue;
    const key = maMay.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({
      maMay,
      tenTb: colTenTb >= 0 ? cellToString(row[colTenTb]) || maMay : maMay,
      kyHieu: colKyHieu >= 0 ? cellToString(row[colKyHieu]) : '',
      congTySx: colCongTy >= 0 ? cellToString(row[colCongTy]) : undefined,
      nuocSx: colNuoc >= 0 ? cellToString(row[colNuoc]) : undefined,
      namSx: colNamSx >= 0 ? cellToString(row[colNamSx]) : undefined,
      namSd: colNamSd >= 0 ? cellToString(row[colNamSd]) : undefined,
      soLuuHanh: colSoLuuHanh >= 0 ? cellToString(row[colSoLuuHanh]) : undefined,
      tuNgay: colTuNgay >= 0 ? normalizeYmd8(row[colTuNgay]) || undefined : undefined,
      denNgay: colDenNgay >= 0 ? normalizeYmd8(row[colDenNgay]) || undefined : undefined,
    });
  }

  return out;
}

function buildMachineRowFromCells(index: number, rawCells: Record<string, string>): Xml3MachineRow {
  const maLk = (rawCells.MA_LK || '').trim();
  const hoTen = (rawCells.HO_TEN || '').trim();
  const stt = (rawCells.STT || '').trim();
  const sttGocXml = (rawCells.STT_GOC_XML || '').trim() || undefined;
  const rowId = (rawCells.ROW_ID || '').trim() || undefined;
  const maDichVu = (rawCells.MA_DICH_VU || rawCells.MA_VAT_TU || '').trim();
  const tenDichVu = (rawCells.TEN_DICH_VU || rawCells.TEN_VAT_TU || '').trim();
  const ngayYl = (rawCells.NGAY_YL || '').trim();
  const ngayThYl = (rawCells.NGAY_TH_YL || '').trim();
  const ngayKq = (rawCells.NGAY_KQ || '').trim();
  const originalMaMay = (rawCells.MA_MAY || '').trim();

  const startMin = parseDateTimeToEpochMin(ngayThYl || ngayYl);
  const rawEndMin = parseDateTimeToEpochMin(ngayKq || ngayThYl || ngayYl);
  const endMin =
    startMin !== null && rawEndMin !== null ? Math.max(startMin, rawEndMin) : startMin ?? rawEndMin;
  const serviceDateYmd = normalizeYmd8(ngayThYl || ngayYl);

  return {
    index,
    rowId,
    maLk,
    hoTen,
    stt,
    sttGocXml,
    maDichVu,
    tenDichVu,
    dvktKey: makeDvktKey(maDichVu, tenDichVu),
    ngayYl,
    ngayThYl,
    ngayKq,
    startMin,
    endMin,
    serviceDateYmd,
    originalMaMay,
    assignedMaMay: originalMaMay,
    status: 'UNMAPPED',
    rawCells,
  };
}

/**
 * Đọc file Excel XML3 để xem trước và sắp xếp mã máy tự động.
 * Bảo toàn 100% các cột gốc (headers + rawCells) để xuất ngược không mất dữ liệu.
 */
export function parseXml3ExcelForMachineSchedule(
  buf: ArrayBuffer | Uint8Array,
  fileName: string
): Xml3ImportedSource {
  const input = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const wb = XLSX.read(input, { type: 'array', raw: true });

  // Ưu tiên sheet tên XML3 / Bang3, nếu không có thì chọn sheet đầu tiên có cột MA_DICH_VU hoặc MA_MAY
  let chosenSheet: string | null = null;
  for (const sn of wb.SheetNames) {
    const low = sn.trim().toLowerCase();
    if (low === 'xml3' || low.startsWith('xml3_') || low.startsWith('xml3 ') || low.startsWith('bang3') || low.startsWith('bảng 3')) {
      chosenSheet = sn;
      break;
    }
  }
  if (!chosenSheet) {
    for (const sn of wb.SheetNames) {
      const low = sn.trim().toLowerCase();
      if (low === 'huong_dan' || low === 'huongdan' || low === 'bang_loi') continue;
      const ws = wb.Sheets[sn];
      if (!ws) continue;
      const preview = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true }).slice(0, 5);
      const hasXml3Sig = preview.some(row => {
        const norms = (row || []).map(c => normalizeHeaderKey(cellToString(c)));
        return norms.includes('MA_DICH_VU') || norms.includes('TEN_DICH_VU') || norms.includes('MA_MAY');
      });
      if (hasXml3Sig) {
        chosenSheet = sn;
        break;
      }
    }
  }
  if (!chosenSheet && wb.SheetNames.length > 0) {
    chosenSheet = wb.SheetNames[0];
  }
  if (!chosenSheet) {
    throw new Error('File Excel không có sheet dữ liệu nào.');
  }

  const ws = wb.Sheets[chosenSheet];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true });
  if (aoa.length < 2) {
    throw new Error(`Sheet "${chosenSheet}" không có dữ liệu XML3.`);
  }

  let headerRowIdx = 0;
  let headers: string[] = (aoa[0] || []).map(h => normalizeHeaderKey(cellToString(h)));
  const scanLimit = Math.min(6, aoa.length);
  for (let hr = 0; hr < scanLimit; hr++) {
    const cand = (aoa[hr] || []).map(h => normalizeHeaderKey(cellToString(h)));
    if (cand.includes('MA_LK') || cand.includes('MA_DICH_VU') || cand.includes('TEN_DICH_VU')) {
      headerRowIdx = hr;
      headers = cand;
      break;
    }
  }

  const cleanHeaders = headers.filter(Boolean);
  if (!cleanHeaders.includes('MA_MAY')) {
    cleanHeaders.push('MA_MAY');
  }

  const rows: Xml3MachineRow[] = [];
  for (let rIdx = headerRowIdx + 1; rIdx < aoa.length; rIdx++) {
    const row = aoa[rIdx];
    if (!row || row.length === 0) continue;
    const rawCells: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const val = c < row.length ? cellToString(row[c]) : '';
      rawCells[key] = val;
      if (val !== '') hasAnyValue = true;
    }
    if (!hasAnyValue) continue;
    if (!rawCells.MA_LK && !rawCells.MA_DICH_VU && !rawCells.TEN_DICH_VU) continue;
    rows.push(buildMachineRowFromCells(rows.length, rawCells));
  }

  return {
    sourceName: fileName,
    headers: cleanHeaders,
    rows,
  };
}

/**
 * Nạp trực tiếp dữ liệu XML3 từ hồ sơ XML 3176 / 3556 đang mở trên màn hình.
 */
export function buildXml3SourceFromParsedDoc(
  doc: Xml3176ParsedDoc,
  options?: {
    selectedHosoIndices?: number[];
    exportStandard?: XmlStandardVersion;
    normalizeSttPerPatient?: boolean;
  }
): Xml3ImportedSource {
  const std = options?.exportStandard || doc.detectedStandard || '3176';
  const allowedSet =
    options?.selectedHosoIndices && options.selectedHosoIndices.length > 0
      ? new Set(options.selectedHosoIndices)
      : null;
  const normalizeStt = options?.normalizeSttPerPatient !== false;

  const hoTenByHoso = new Map<number, string>();
  for (const r1 of doc.tables.XML1) {
    hoTenByHoso.set(r1.hosoIndex, r1.fields.HO_TEN || '');
  }

  const rawRows = doc.tables.XML3 || [];
  const filtered = allowedSet ? rawRows.filter(r => allowedSet.has(r.hosoIndex)) : rawRows;

  const stdCols = getDisplayColumnsForStandard(doc, 'XML3', std);
  const extraCols = new Set<string>();
  for (const r of filtered) {
    for (const k of Object.keys(r.fields)) {
      if (!stdCols.includes(k)) extraCols.add(k);
    }
  }
  const xmlCols = [...stdCols, ...Array.from(extraCols)];
  const headers = [
    'MA_LK',
    'HO_TEN',
    'STT',
    'STT_GOC_XML',
    ...xmlCols.filter(
      c => c !== 'MA_LK' && c !== 'STT' && c !== 'STT_GOC_XML' && c !== 'ROW_ID' && c !== 'HO_TEN'
    ),
    'ROW_ID',
  ];

  const perPatientSeq = new Map<string, number>();
  const rows: Xml3MachineRow[] = filtered.map((r, idx) => {
    const f = r.fields || {};
    const patientKey = (f.MA_LK || r.maLk || String(r.hosoIndex)).trim();
    const seq = (perPatientSeq.get(patientKey) || 0) + 1;
    perPatientSeq.set(patientKey, seq);

    const rawCells: Record<string, string> = {};
    for (const col of headers) {
      if (col === 'ROW_ID') rawCells[col] = r.rowId;
      else if (col === 'HO_TEN') rawCells[col] = String(r.hoTen || hoTenByHoso.get(r.hosoIndex) || '');
      else if (col === 'STT') rawCells[col] = normalizeStt ? String(seq) : String(r.rawStt || f.STT || seq);
      else if (col === 'STT_GOC_XML') rawCells[col] = String(r.rawStt || f.STT || '');
      else rawCells[col] = String(f[col] ?? '');
    }
    return buildMachineRowFromCells(idx, rawCells);
  });

  return {
    sourceName: `${doc.fileName} (XML3 đang mở)`,
    headers,
    rows,
  };
}

/**
 * Trích danh sách duy nhất các DVKT xuất hiện trong XML3 để người dùng móc nối với Mã máy.
 */
export function extractDistinctDvkts(rows: Xml3MachineRow[]): DvktSummaryItem[] {
  const map = new Map<string, DvktSummaryItem>();
  for (const r of rows) {
    if (!r.dvktKey) continue;
    const existing = map.get(r.dvktKey);
    if (existing) {
      existing.rowCount++;
      if (!r.originalMaMay) existing.missingMachineCount++;
      if (!existing.tenDichVu && r.tenDichVu) existing.tenDichVu = r.tenDichVu;
    } else {
      map.set(r.dvktKey, {
        dvktKey: r.dvktKey,
        maDichVu: r.maDichVu,
        tenDichVu: r.tenDichVu || r.maDichVu,
        rowCount: 1,
        missingMachineCount: r.originalMaMay ? 0 : 1,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.rowCount - a.rowCount || a.tenDichVu.localeCompare(b.tenDichVu, 'vi')
  );
}

/**
 * Nhóm DVKT Xét nghiệm (22.xxxx.xxxx, 23.xxxx.xxxx, 24.xxxx.xxxx):
 * Máy xét nghiệm chạy được nhiều bệnh nhân cùng lúc nên ĐƯỢC PHÉP trùng hoặc chồng chéo giờ.
 */
export function isLabAllowOverlapDvkt(maDichVu: string): boolean {
  const code = String(maDichVu || '').trim().toUpperCase();
  return /^(22|23|24)\./.test(code);
}

/**
 * Kiểm tra 2 khoảng thời gian [s1, e1] và [s2, e2] có trùng/chạm giờ nhau hay không.
 * Áp dụng khoảng đóng (s2 <= e1 && s1 <= e2): KHÔNG trùng phút bắt đầu, KHÔNG trùng phút kết quả
 * và KHÔNG chồng chéo bất kỳ phút nào trong suốt khoảng thời gian sử dụng máy.
 * VD: nếu ca trước dùng máy từ 07:00–07:20 (gồm cả phút 07:00 và 07:20) thì ca trước nữa phải
 * kết thúc chậm nhất 06:59 và ca sau phải bắt đầu sớm nhất từ 07:21.
 */
export function intervalsOverlap(s1: number, e1: number, s2: number, e2: number): boolean {
  return s2 <= e1 && s1 <= e2;
}

/**
 * Đếm số dòng đang bị trùng/chạm giờ trên cùng 1 mã máy (đồng nhất 100% với isMachineFree:
 * kiểm tra mọi dịch vụ trên cùng máy theo khoảng đóng [NGAY_TH_YL, NGAY_KQ], VD 07:00–07:20).
 * Bỏ qua nhóm DVKT Xét nghiệm 22.xxxx.xxxx, 23.xxxx.xxxx, 24.xxxx.xxxx vì được phép trùng/chồng giờ.
 */
export function countMachineOverlaps(rows: Xml3MachineRow[], useAssigned: boolean): number {
  const byMachine = new Map<string, Xml3MachineRow[]>();
  for (const r of rows) {
    if (isLabAllowOverlapDvkt(r.maDichVu)) continue;
    const m = (useAssigned ? r.assignedMaMay : r.originalMaMay).trim().toUpperCase();
    if (!m || r.startMin === null || r.endMin === null) continue;
    const arr = byMachine.get(m);
    if (arr) arr.push(r);
    else byMachine.set(m, [r]);
  }

  let overlappedCount = 0;
  for (const list of byMachine.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.startMin! - b.startMin! || a.endMin! - b.endMin!);
    const hasConflict = new Array<boolean>(list.length).fill(false);
    for (let i = 0; i < list.length; i++) {
      const r1 = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const r2 = list[j];
        if (r2.startMin! > r1.endMin!) break;
        if (intervalsOverlap(r1.startMin!, r1.endMin!, r2.startMin!, r2.endMin!)) {
          hasConflict[i] = true;
          hasConflict[j] = true;
        }
      }
    }
    for (const c of hasConflict) {
      if (c) overlappedCount++;
    }
  }
  return overlappedCount;
}

/**
 * Tự động sắp xếp Mã máy (round-robin theo thứ tự thời gian, không trùng/chạm giờ).
 * - Chỉ xử lý các DVKT đã được móc nối ít nhất 1 mã máy trong dvktMachineMap.
 * - Các DVKT chưa móc máy được GIỮ NGUYÊN mã máy cũ, đồng thời lịch sử dụng của chúng được giữ chỗ trước để không bị DVKT khác đè vào.
 * - KHÔNG kiểm tra hạn TU_NGAY–DEN_NGAY trong danh mục máy.
 * - Ràng buộc không trùng giờ dùng khoảng đóng (kết thúc dịch vụ này KHÔNG được trùng với phút bắt đầu dịch vụ khác).
 * - Khi preserveValidExisting = true (mặc định):
 *   + Bước 1 (Ưu tiên giữ nguyên): các dòng đã có mã máy hợp lệ (thuộc nhóm máy móc với DVKT) và KHÔNG trùng/chạm giờ với ai sẽ GIỮ NGUYÊN mã máy cũ (không tạo sửa đổi thừa).
 *   + Bước 2 (Chỉ điều chỉnh / bổ sung): chỉ gán vòng lặp lại cho các dòng thiếu mã máy, sai mã máy (không thuộc nhóm) hoặc bị trùng/chạm giờ máy.
 */
export function autoAssignMachinesNoOverlap(
  inputRows: Xml3MachineRow[],
  dvktMachineMap: Record<string, string[]>,
  _catalog: MachineCatalogItem[],
  options?: { preserveValidExisting?: boolean }
): { rows: Xml3MachineRow[]; stats: MachineScheduleStats } {
  const preserveValidExisting = options?.preserveValidExisting !== false;
  const beforeOverlapCount = countMachineOverlaps(inputRows, false);

  const outRows: Xml3MachineRow[] = inputRows.map(r => ({
    ...r,
    assignedMaMay: r.originalMaMay,
    status: 'UNMAPPED',
    statusNote: undefined,
  }));

  // Lịch chiếm dụng máy theo mã máy (upper)
  const occupancy = new Map<string, Array<{ start: number; end: number; maLk: string }>>();
  const addOccupancy = (maMay: string, start: number | null, end: number | null, maLk: string) => {
    if (start === null || end === null || !maMay) return;
    const mk = maMay.trim().toUpperCase();
    const arr = occupancy.get(mk);
    if (arr) arr.push({ start, end, maLk });
    else occupancy.set(mk, [{ start, end, maLk }]);
  };

  const isMachineFree = (maMay: string, start: number | null, end: number | null): boolean => {
    if (start === null || end === null) return true;
    const mk = maMay.trim().toUpperCase();
    const list = occupancy.get(mk);
    if (!list || list.length === 0) return true;
    for (const occ of list) {
      if (intervalsOverlap(start, end, occ.start, occ.end)) return false;
    }
    return true;
  };

  const mappedIndices: number[] = [];
  let unmappedRowsCount = 0;

  // Bước 0: Giữ nguyên các dòng thuộc DVKT chưa móc máy & đánh dấu chiếm dụng máy hiện tại của chúng
  // (Riêng nhóm Xét nghiệm 22./23./24. cho phép chạy nhiều BN cùng lúc nên KHÔNG khóa lịch máy)
  for (let i = 0; i < outRows.length; i++) {
    const r = outRows[i];
    const pool = (dvktMachineMap[r.dvktKey] || []).filter(Boolean);
    if (pool.length === 0) {
      r.assignedMaMay = r.originalMaMay;
      r.status = 'UNMAPPED';
      r.statusNote = 'DVKT chưa móc máy → giữ nguyên';
      unmappedRowsCount++;
      if (r.originalMaMay && !isLabAllowOverlapDvkt(r.maDichVu)) {
        addOccupancy(r.originalMaMay, r.startMin, r.endMin, r.maLk);
      }
    } else {
      mappedIndices.push(i);
    }
  }

  // Sắp xếp các dòng thuộc DVKT đã móc máy theo thứ tự thời gian tăng dần
  mappedIndices.sort((ia, ib) => {
    const a = outRows[ia];
    const b = outRows[ib];
    const sa = a.startMin ?? Number.MAX_SAFE_INTEGER;
    const sb = b.startMin ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    const ea = a.endMin ?? Number.MAX_SAFE_INTEGER;
    const eb = b.endMin ?? Number.MAX_SAFE_INTEGER;
    if (ea !== eb) return ea - eb;
    return a.index - b.index;
  });

  const machineUsageCounts: Record<string, number> = {};
  let changedCount = 0;
  let unchangedCount = 0;
  let conflictCount = 0;

  // Bước 1: Nếu bật preserveValidExisting -> giữ nguyên các dòng đã có đúng mã máy (thuộc nhóm) và KHÔNG trùng/chạm giờ
  const needsReassign: Array<{ idx: number; reason: 'MISSING' | 'WRONG_MACHINE' | 'OVERLAP' | 'REBALANCE' }> = [];

  for (const idx of mappedIndices) {
    const r = outRows[idx];
    const pool = (dvktMachineMap[r.dvktKey] || []).filter(Boolean);
    const origTrim = r.originalMaMay.trim();
    const allowOverlap = isLabAllowOverlapDvkt(r.maDichVu);
    const matchedPoolCode = origTrim
      ? pool.find(m => m.trim().toUpperCase() === origTrim.toUpperCase())
      : undefined;

    if (preserveValidExisting) {
      if (!origTrim) {
        needsReassign.push({ idx, reason: 'MISSING' });
        continue;
      }
      if (!matchedPoolCode) {
        needsReassign.push({ idx, reason: 'WRONG_MACHINE' });
        continue;
      }
      if (!allowOverlap && !isMachineFree(matchedPoolCode, r.startMin, r.endMin)) {
        needsReassign.push({ idx, reason: 'OVERLAP' });
        continue;
      }

      // Đã gán đúng máy (và không trùng/chạm giờ nếu không phải nhóm XN 22/23/24) -> GIỮ NGUYÊN
      r.assignedMaMay = origTrim;
      if (!allowOverlap) {
        addOccupancy(origTrim, r.startMin, r.endMin, r.maLk);
      }
      machineUsageCounts[matchedPoolCode] = (machineUsageCounts[matchedPoolCode] || 0) + 1;
      r.status = 'UNCHANGED';
      r.statusNote = allowOverlap
        ? `Giữ nguyên ${origTrim} (nhóm XN 22/23/24 — cho phép trùng giờ)`
        : `Giữ nguyên ${origTrim} (đúng máy, không trùng)`;
      unchangedCount++;
    } else {
      needsReassign.push({ idx, reason: 'REBALANCE' });
    }
  }

  // Bước 2: Chỉ điều chỉnh / bổ sung mã máy vòng lặp cho các dòng thiếu, sai hoặc bị trùng/chạm giờ
  const rrCursor = new Map<string, number>();

  for (const { idx, reason } of needsReassign) {
    const r = outRows[idx];
    const pool = (dvktMachineMap[r.dvktKey] || []).filter(Boolean);
    const allowOverlap = isLabAllowOverlapDvkt(r.maDichVu);
    const startOffset = rrCursor.get(r.dvktKey) || 0;

    let chosen: string | null = null;
    let chosenPos = -1;

    if (allowOverlap) {
      // Nhóm Xét nghiệm 22./23./24.: chia đều vòng lặp trong nhóm máy đã map, không chặn trùng/chồng giờ
      chosenPos = startOffset % pool.length;
      chosen = pool[chosenPos];
    } else {
      for (let k = 0; k < pool.length; k++) {
        const pos = (startOffset + k) % pool.length;
        const cand = pool[pos];
        if (isMachineFree(cand, r.startMin, r.endMin)) {
          chosen = cand;
          chosenPos = pos;
          break;
        }
      }
    }

    if (chosen) {
      r.assignedMaMay = chosen;
      if (!allowOverlap) {
        addOccupancy(chosen, r.startMin, r.endMin, r.maLk);
      }
      rrCursor.set(r.dvktKey, (chosenPos + 1) % pool.length);
      machineUsageCounts[chosen] = (machineUsageCounts[chosen] || 0) + 1;

      const labSuffix = allowOverlap ? ' (nhóm XN cho phép trùng giờ)' : '';
      if (chosen.trim().toUpperCase() !== r.originalMaMay.trim().toUpperCase()) {
        r.status = 'ASSIGNED';
        if (reason === 'MISSING') {
          r.statusNote = `Thiếu mã máy → bổ sung ${chosen}${labSuffix}`;
        } else if (reason === 'WRONG_MACHINE') {
          r.statusNote = `Sai mã máy (${r.originalMaMay}) → đổi sang ${chosen}${labSuffix}`;
        } else if (reason === 'OVERLAP') {
          r.statusNote = `Trùng giờ máy (${r.originalMaMay}) → đổi sang ${chosen}`;
        } else {
          r.statusNote = r.originalMaMay
            ? `Đổi từ ${r.originalMaMay} → ${chosen}${labSuffix}`
            : `Gán mới: ${chosen}${labSuffix}`;
        }
        changedCount++;
      } else {
        r.status = 'UNCHANGED';
        r.statusNote = allowOverlap
          ? `Giữ nguyên ${chosen} (nhóm XN 22/23/24 — cho phép trùng giờ)`
          : `Giữ nguyên ${chosen} (hợp lệ, không trùng)`;
        unchangedCount++;
      }
    } else {
      r.assignedMaMay = r.originalMaMay;
      r.status = 'CONFLICT';
      r.statusNote = `Cả ${pool.length} máy trong nhóm đều đang bận (trùng/chạm giờ) trong khung giờ này`;
      conflictCount++;
    }
  }

  const afterOverlapCount = countMachineOverlaps(outRows, true);

  return {
    rows: outRows,
    stats: {
      totalRows: outRows.length,
      mappedRowsCount: mappedIndices.length,
      unmappedRowsCount,
      changedCount,
      unchangedCount,
      conflictCount,
      beforeOverlapCount,
      afterOverlapCount,
      machineUsageCounts,
    },
  };
}

function forceAllCellsText(ws: XLSX.WorkSheet): void {
  const ref = ws['!ref'];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (cell) {
        cell.t = 's';
        cell.v = String(cell.v ?? '');
        cell.z = '@';
      }
    }
  }
}

function colWidthForXml3(col: string): number {
  if (col === 'TEN_DICH_VU' || col === 'TEN_VAT_TU') return 36;
  if (col === 'LYDO_DIEUCHINH') return 26;
  if (col === 'HO_TEN' || col === 'MA_MAY' || col === 'ROW_ID') return 24;
  if (col === 'MA_LK' || col === 'MA_DICH_VU' || col === 'NGAY_YL' || col === 'NGAY_TH_YL' || col === 'NGAY_KQ') return 18;
  if (col === 'STT' || col === 'STT_GOC_XML' || col === 'MA_NHOM' || col === 'TRANGTHAI_09' || col === 'TUCHOI') return 12;
  return 15;
}

const MAU09_ONLY_COLS = new Set(['LYDO_DIEUCHINH', 'LYDO_TUCHOI', 'TRANGTHAI_09', 'ID_CP', 'TUCHOI']);

/**
 * Xuất Excel XML3 chuẩn 3176 / 3556 (dùng để bấm "Import Excel → Sửa XML 3176/3556")
 */
export function buildScheduledXml3WorkbookFor3176(
  source: Xml3ImportedSource,
  rows: Xml3MachineRow[],
  exportStandard: XmlStandardVersion = '3176'
): { wb: XLSX.WorkBook; fileName: string } {
  const headers = source.headers.filter(h => !MAU09_ONLY_COLS.has(h));
  if (!headers.includes('MA_MAY')) headers.push('MA_MAY');

  const aoa: string[][] = [headers];
  for (const r of rows) {
    const line = headers.map(col => {
      if (col === 'MA_MAY') return r.assignedMaMay;
      return String(r.rawCells[col] ?? '');
    });
    aoa.push(line);
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  forceAllCellsText(ws);
  ws['!cols'] = headers.map(c => ({ wch: colWidthForXml3(c) }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  XLSX.utils.book_append_sheet(wb, ws, 'XML3');

  const wsGuide = XLSX.utils.aoa_to_sheet([
    [`FILE XML3 ĐÃ SẮP XẾP MÃ MÁY — CHUẨN NHẬP SỬA XML ${exportStandard}`],
    ['Cách dùng', `Quay lại màn hình XML 3176/3556, bấm nút "Import Excel → Sửa XML ${exportStandard}" và chọn file này để cập nhật mã máy trực tiếp vào XML3.`],
  ]);
  wsGuide['!cols'] = [{ wch: 16 }, { wch: 100 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan');

  return {
    wb,
    fileName: `XML3_DaSapMay_${exportStandard}_${rows.length}dong.xlsx`,
  };
}

export function exportScheduledXml3For3176(
  source: Xml3ImportedSource,
  rows: Xml3MachineRow[],
  exportStandard: XmlStandardVersion = '3176'
): { fileName: string } {
  const { wb, fileName } = buildScheduledXml3WorkbookFor3176(source, rows, exportStandard);
  XLSX.writeFile(wb, fileName);
  return { fileName };
}

/**
 * Xuất Excel XML3 theo đúng mẫu XML3 bên Hồ sơ 09/BH (dùng để bấm "Import Excel → Tạo 09/BH")
 */
export function buildScheduledXml3WorkbookForMau09(
  source: Xml3ImportedSource,
  rows: Xml3MachineRow[],
  options?: { defaultReason?: string; onlyChanged?: boolean }
): { wb: XLSX.WorkBook; fileName: string; exportedRowCount: number } {
  const defaultReason = (options?.defaultReason || 'Cập nhật mã máy').trim();
  const targetRows = options?.onlyChanged
    ? rows.filter(r => r.assignedMaMay !== r.originalMaMay)
    : rows;

  const fixedPrefix = [
    'MA_LK',
    'HO_TEN',
    'STT',
    'STT_GOC_XML',
    'NGAY_YL',
    'LYDO_DIEUCHINH',
    'TRANGTHAI_09',
    'ID_CP',
    'TUCHOI',
  ];
  const fixedSet = new Set([...fixedPrefix, 'ROW_ID']);
  const restCols = source.headers.filter(h => !fixedSet.has(h));
  if (!restCols.includes('MA_MAY')) restCols.push('MA_MAY');
  const headers = [...fixedPrefix, ...restCols];

  const aoa: string[][] = [headers];
  for (const r of targetRows) {
    const isChanged = r.assignedMaMay !== r.originalMaMay;
    const line = headers.map(col => {
      if (col === 'MA_MAY') return r.assignedMaMay;
      if (col === 'LYDO_DIEUCHINH') {
        return isChanged ? r.rawCells.LYDO_DIEUCHINH || defaultReason : String(r.rawCells.LYDO_DIEUCHINH ?? '');
      }
      if (col === 'TRANGTHAI_09') {
        return isChanged ? r.rawCells.TRANGTHAI_09 || '2' : String(r.rawCells.TRANGTHAI_09 ?? '');
      }
      if (col === 'ID_CP') return String(r.rawCells.ID_CP ?? '');
      if (col === 'TUCHOI') return String(r.rawCells.TUCHOI ?? '');
      return String(r.rawCells[col] ?? '');
    });
    aoa.push(line);
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  forceAllCellsText(ws);
  ws['!cols'] = headers.map(c => ({ wch: colWidthForXml3(c) }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  XLSX.utils.book_append_sheet(wb, ws, 'XML3');

  const wsGuide = XLSX.utils.aoa_to_sheet([
    ['FILE XML3 ĐÃ SẮP XẾP MÃ MÁY — CHUẨN MẪU HỒ SƠ 09/BH'],
    ['Cách dùng', 'Chuyển sang tab "Hồ sơ 09/BH (Điều chỉnh)", bấm "Import Excel → Tạo 09/BH" và chọn file này để phần mềm tự động lập bảng kê điều chỉnh Mã máy Mẫu 09/BH.'],
  ]);
  wsGuide['!cols'] = [{ wch: 16 }, { wch: 100 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan');

  return {
    wb,
    fileName: `XML3_DaSapMay_Mau09BH_${targetRows.length}dong.xlsx`,
    exportedRowCount: targetRows.length,
  };
}

export function exportScheduledXml3ForMau09(
  source: Xml3ImportedSource,
  rows: Xml3MachineRow[],
  options?: { defaultReason?: string; onlyChanged?: boolean }
): { fileName: string; exportedRowCount: number } {
  const { wb, fileName, exportedRowCount } = buildScheduledXml3WorkbookForMau09(source, rows, options);
  XLSX.writeFile(wb, fileName);
  return { fileName, exportedRowCount };
}

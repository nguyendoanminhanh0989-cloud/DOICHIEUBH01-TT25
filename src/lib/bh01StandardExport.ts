import ExcelJS from 'exceljs';
import { ComparisonResult, TemplateRow } from '../types';
import { normalizeBh01RawMoneyNullable, normalizeLoaiKcb, roundBh01Money } from './data-utils';
import { format01BhDateValue } from './tt12Service';

export const BH01_STANDARD_20_COLUMNS = [
  'STT',
  'HO_TEN',
  'NGAY_SINH',
  'GIOI_TINH',
  'MA_THE_BHYT',
  'MA_BENH_CHINH',
  'NGAY_VAO',
  'NGAY_VAO_NOI_TRU',
  'NGAY_RA',
  'SO_NGAY_DTRI',
  'MA_LOAI_KCB',
  'T_TONGCHI_BV',
  'T_TONGCHI_BH',
  'T_BHTT',
  'T_BNCCT',
  'T_BNTT',
  'T_NGUONKHAC',
  'MA_CSKCB',
  'NAM_QT',
  'THANG_QT',
] as const;

export type Bh01StandardCol = (typeof BH01_STANDARD_20_COLUMNS)[number];

const NUMERIC_COLS = new Set<Bh01StandardCol>([
  'T_TONGCHI_BV',
  'T_TONGCHI_BH',
  'T_BHTT',
  'T_BNCCT',
  'T_BNTT',
  'T_NGUONKHAC',
]);

const REQUIRED_COLS: Bh01StandardCol[] = [
  'HO_TEN',
  'NGAY_SINH',
  'GIOI_TINH',
  'MA_THE_BHYT',
  'MA_BENH_CHINH',
  'NGAY_VAO',
  'NGAY_RA',
  'MA_LOAI_KCB',
  'MA_CSKCB',
  'NAM_QT',
  'THANG_QT',
];

export type Bh01AuditStatus =
  | 'MATCH'
  | 'ADJUSTED_FROM_BHXH'
  | 'MISSING_BHXH_EXCLUDED'
  | 'MISSING_BHXH_KEEP_HIS'
  | 'MISSING_HIS_ONLY';

export interface Bh01AuditLogItem {
  stt: number;
  hoTen: string;
  maTheBhyt: string;
  ngayVao: string;
  status: Bh01AuditStatus;
  adjustedFields: string[];
  missingRequiredFields: string[];
}

export interface Bh01StandardDataset {
  rows: Record<Bh01StandardCol, string | number>[];
  logs: Bh01AuditLogItem[];
  excludedHisLogs: Bh01AuditLogItem[];
  stats: {
    totalOutputRows: number;
    matchCount: number;
    adjustedCount: number;
    missingBhxhCount: number;
    missingHisCount: number;
    incompleteRowCount: number;
  };
}

const DATE_12_COLS = new Set<Bh01StandardCol>([
  'NGAY_SINH',
  'NGAY_VAO',
  'NGAY_VAO_NOI_TRU',
  'NGAY_RA',
]);

function normalizeGenderVal(val: string): string {
  const v = String(val ?? '').trim().toUpperCase();
  if (v === '1' || v === 'NAM' || v === 'M') return '1';
  if (v === '2' || v === 'NỮ' || v === 'NU' || v === 'F') return '2';
  return String(val ?? '').trim();
}

function pickMergedRow(
  hisItem: TemplateRow | undefined,
  bhxhItem: TemplateRow | undefined,
  stt: number
): { row: Record<Bh01StandardCol, string | number>; adjustedFields: string[] } {
  const row = {} as Record<Bh01StandardCol, string | number>;
  const adjustedFields: string[] = [];

  for (const col of BH01_STANDARD_20_COLUMNS) {
    if (col === 'STT') {
      row.STT = stt;
      continue;
    }

    if (NUMERIC_COLS.has(col)) {
      const hisVal = hisItem?.[col] as number | null | undefined;
      const bhxhVal = bhxhItem?.[col] as number | null | undefined;
      const rawHis = normalizeBh01RawMoneyNullable(hisVal);
      const rawBhxh = normalizeBh01RawMoneyNullable(bhxhVal);
      const rHis = rawHis !== null ? roundBh01Money(rawHis) : null;
      const rBhxh = rawBhxh !== null ? roundBh01Money(rawBhxh) : null;

      if (bhxhItem && rawBhxh !== null) {
        row[col] = rawBhxh;
        if (hisItem && rawHis !== null && rHis !== rBhxh && Math.abs(rawHis - rawBhxh) >= 0.01) {
          adjustedFields.push(
            `${col}: HIS(${rHis!.toLocaleString('vi-VN', { maximumFractionDigits: 0 })}) → BHXH(${rBhxh!.toLocaleString('vi-VN', { maximumFractionDigits: 0 })})`
          );
        } else if (hisItem && rawHis === null) {
          adjustedFields.push(
            `${col}: HIS(trống) → BHXH(${rBhxh!.toLocaleString('vi-VN', { maximumFractionDigits: 0 })})`
          );
        }
      } else {
        row[col] = rawHis ?? 0;
      }
      continue;
    }

    const rawHis = hisItem ? String((hisItem as any)[col] ?? '').trim() : '';
    const rawBhxh = bhxhItem ? String((bhxhItem as any)[col] ?? '').trim() : '';
    const normVal = (v: string) =>
      col === 'GIOI_TINH'
        ? normalizeGenderVal(v)
        : col === 'MA_LOAI_KCB'
          ? normalizeLoaiKcb(v)
          : DATE_12_COLS.has(col)
            ? (v ? format01BhDateValue(v) : '')
            : v;

    if (bhxhItem && rawBhxh !== '') {
      const finalVal = normVal(rawBhxh);
      row[col] = finalVal;
      if (hisItem) {
        const cmpHis =
          col === 'GIOI_TINH' || col === 'MA_LOAI_KCB' || DATE_12_COLS.has(col)
            ? normVal(rawHis)
            : rawHis.toUpperCase();
        const cmpBhxh =
          col === 'GIOI_TINH' || col === 'MA_LOAI_KCB' || DATE_12_COLS.has(col)
            ? finalVal
            : rawBhxh.toUpperCase();
        if (cmpHis !== cmpBhxh) {
          adjustedFields.push(`${col}: HIS(${rawHis || 'trống'}) → BHXH(${finalVal})`);
        }
      }
    } else {
      row[col] = rawHis ? normVal(rawHis) : rawHis;
    }
  }

  return { row, adjustedFields };
}

function findMissingRequiredFields(row: Record<Bh01StandardCol, string | number>): string[] {
  const missing: string[] = [];
  for (const col of REQUIRED_COLS) {
    const val = String(row[col] ?? '').trim();
    if (!val) missing.push(col);
  }
  return missing;
}

/**
 * Xây dựng bộ dữ liệu Chuẩn BH01 (20 cột) từ kết quả đối chiếu:
 * - Lấy BHXH làm gốc (đủ số lượng hồ sơ bên BHXH, bao gồm cả hồ sơ chỉ có trên BHXH).
 * - Khi có sai lệch giữa HIS và BHXH: lấy giá trị bên BHXH làm gốc; trường nào bên BHXH trống thì lấy bên HIS bù qua.
 * - Hồ sơ dư bên HIS (BHXH không có): tự động loại bỏ khỏi file xuất chuẩn để tránh dư khi đẩy cổng (có tùy chọn gộp thêm).
 */
export function buildStandardBh01Dataset(
  results: ComparisonResult[],
  includeMissingBhxh = false
): Bh01StandardDataset {
  const rows: Record<Bh01StandardCol, string | number>[] = [];
  const logs: Bh01AuditLogItem[] = [];
  const excludedHisLogs: Bh01AuditLogItem[] = [];

  let matchCount = 0;
  let adjustedCount = 0;
  let missingBhxhCount = 0;
  let missingHisCount = 0;
  let incompleteRowCount = 0;

  for (const res of results) {
    if (res.type === 'MISSING_BHXH') {
      missingBhxhCount++;
      const hisOnly = res.hisItem;
      if (hisOnly) {
        const nextStt = rows.length + 1;
        const { row } = pickMergedRow(hisOnly, undefined, nextStt);
        const missingReq = findMissingRequiredFields(row);
        if (!includeMissingBhxh) {
          excludedHisLogs.push({
            stt: missingBhxhCount,
            hoTen: String(row.HO_TEN || ''),
            maTheBhyt: String(row.MA_THE_BHYT || ''),
            ngayVao: String(row.NGAY_VAO || ''),
            status: 'MISSING_BHXH_EXCLUDED',
            adjustedFields: ['Hồ sơ dư bên HIS (BHXH không có) — đã loại bỏ khỏi file chuẩn'],
            missingRequiredFields: missingReq,
          });
        } else {
          if (missingReq.length > 0) incompleteRowCount++;
          rows.push(row);
          logs.push({
            stt: nextStt,
            hoTen: String(row.HO_TEN || ''),
            maTheBhyt: String(row.MA_THE_BHYT || ''),
            ngayVao: String(row.NGAY_VAO || ''),
            status: 'MISSING_BHXH_KEEP_HIS',
            adjustedFields: ['Hồ sơ dư bên HIS — đã chọn gộp thêm vào file chuẩn'],
            missingRequiredFields: missingReq,
          });
        }
      }
      continue;
    }

    if (res.type === 'MISSING_HIS') {
      missingHisCount++;
      const bhxhOnly = res.bhxhItem;
      if (bhxhOnly) {
        const stt = rows.length + 1;
        const { row } = pickMergedRow(undefined, bhxhOnly, stt);
        const missingReq = findMissingRequiredFields(row);
        if (missingReq.length > 0) incompleteRowCount++;
        rows.push(row);
        logs.push({
          stt,
          hoTen: String(row.HO_TEN || ''),
          maTheBhyt: String(row.MA_THE_BHYT || ''),
          ngayVao: String(row.NGAY_VAO || ''),
          status: 'MISSING_HIS_ONLY',
          adjustedFields: ['Chỉ có trên BHXH (thiếu bên HIS) — giữ theo gốc BHXH'],
          missingRequiredFields: missingReq,
        });
      }
      continue;
    }

    const stt = rows.length + 1;
    const { row, adjustedFields } = pickMergedRow(res.hisItem, res.bhxhItem, stt);
    const missingReq = findMissingRequiredFields(row);
    if (missingReq.length > 0) incompleteRowCount++;

    let status: Bh01AuditStatus = 'MATCH';
    if (res.type === 'DISCREPANCY' || adjustedFields.length > 0) {
      status = 'ADJUSTED_FROM_BHXH';
      adjustedCount++;
    } else {
      matchCount++;
    }

    rows.push(row);
    logs.push({
      stt,
      hoTen: String(row.HO_TEN || ''),
      maTheBhyt: String(row.MA_THE_BHYT || ''),
      ngayVao: String(row.NGAY_VAO || ''),
      status,
      adjustedFields,
      missingRequiredFields: missingReq,
    });
  }

  return {
    rows,
    logs,
    excludedHisLogs,
    stats: {
      totalOutputRows: rows.length,
      matchCount,
      adjustedCount,
      missingBhxhCount,
      missingHisCount,
      incompleteRowCount,
    },
  };
}

export async function exportStandardBh01Workbook(dataset: Bh01StandardDataset, fileNamePrefix = 'Chuan_BH01') {
  const workbook = new ExcelJS.Workbook();

  // Sheet 1: Đúng 20 cột chuẩn Mẫu 01/BH (C79) để nạp thẳng vào Chứng từ TT12 / Đẩy Cổng
  const sheetData = workbook.addWorksheet('MAU_01BH');
  sheetData.columns = BH01_STANDARD_20_COLUMNS.map(col => ({
    header: col,
    key: col,
    width: col === 'HO_TEN' ? 24 : col === 'MA_THE_BHYT' ? 18 : col === 'STT' ? 8 : 14,
    ...(NUMERIC_COLS.has(col) ? { style: { numFmt: '#,##0' } } : {}),
  }));

  dataset.rows.forEach(r => {
    sheetData.addRow(r);
  });

  // Format header hàng 1
  const headerRow = sheetData.getRow(1);
  headerRow.font = { bold: true };

  // Sheet 2: Nhật ký cảnh báo & điều chỉnh theo BHXH
  const sheetAudit = workbook.addWorksheet('Canh_Bao_Dieu_Chinh');
  sheetAudit.columns = [
    { header: 'STT', key: 'STT', width: 8 },
    { header: 'HO_TEN', key: 'HO_TEN', width: 24 },
    { header: 'MA_THE_BHYT', key: 'MA_THE_BHYT', width: 18 },
    { header: 'NGAY_VAO', key: 'NGAY_VAO', width: 15 },
    { header: 'TRANG_THAI_XU_LY', key: 'TRANG_THAI', width: 28 },
    { header: 'CHI_TIET_DIEU_CHINH_THEO_BHXH', key: 'DIEU_CHINH', width: 55 },
    { header: 'CANH_BAO_THIEU_COT', key: 'THIEU_COT', width: 32 },
  ];
  sheetAudit.getRow(1).font = { bold: true };

  const statusLabel: Record<Bh01AuditStatus, string> = {
    MATCH: 'Khớp dữ liệu',
    ADJUSTED_FROM_BHXH: 'Đã sửa sai lệch theo BHXH',
    MISSING_BHXH_EXCLUDED: 'Đã loại bỏ (HIS dư / BHXH không có)',
    MISSING_BHXH_KEEP_HIS: 'HIS dư (đã chọn gộp thêm)',
    MISSING_HIS_ONLY: 'Chỉ có trên BHXH (giữ theo gốc BHXH)',
  };

  const allAuditItems = [
    ...dataset.logs.filter(l => l.status !== 'MATCH' || l.missingRequiredFields.length > 0),
    ...dataset.excludedHisLogs,
  ];

  allAuditItems.forEach(item => {
    sheetAudit.addRow({
      STT: item.stt,
      HO_TEN: item.hoTen,
      MA_THE_BHYT: item.maTheBhyt,
      NGAY_VAO: item.ngayVao,
      TRANG_THAI: statusLabel[item.status],
      DIEU_CHINH: item.adjustedFields.join(' | '),
      THIEU_COT: item.missingRequiredFields.length > 0 ? `Thiếu: ${item.missingRequiredFields.join(', ')}` : '',
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  a.download = `${fileNamePrefix}_${ts}.xlsx`;
  a.click();
  setTimeout(() => window.URL.revokeObjectURL(url), 5000);
}

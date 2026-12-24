/**
 * SERVICE XUẤT / NHẬP EXCEL ĐỂ SỬA TRỰC TIẾP XML 3176 / 3556 (XML1, XML2, XML3)
 * Quy trình:
 *  1. Mở file XML 3176 / 3556 trên màn hình.
 *  2. Xuất Excel XML1 / XML2 / XML3 / gộp XML1+2+3 (giữ nguyên định dạng Text '@' để không mất số 0 đầu).
 *  3. Sửa trực tiếp giá trị cần thay đổi trong Excel (có thể xóa bớt dòng/cột không sửa).
 *  4. Import lại Excel -> Cập nhật trực tiếp vào dữ liệu XML1/XML2/XML3 đang mở (không qua Mẫu 09/BH),
 *     tự động kiểm tra lại Bảng lỗi, tùy chọn tự tính lại tiền XML2,3 -> XML1.
 *  5. Ký số / Xuất K.Ký / Xuất Đã Ký / Xuất Rõ theo chuẩn 3176 hoặc 3556.
 */

import * as XLSX from 'xlsx';
import {
  Xml3176ParsedDoc,
  Xml3176Row,
  Xml3176TableId,
  XmlStandardVersion,
  getDefaultFieldsForStandard,
  getDisplayColumnsForStandard,
  recalculateXml3176HosoCosts,
  validateXml3176Doc,
} from './xml3176Service';
import type { Xml3176AuditConfig } from './xml3176AuditRules';
import { normalizeTo12DigitDateTime } from './mau09BhService';

export type Xml3176EditableTableId = 'XML1' | 'XML2' | 'XML3';

export interface Xml3176ExcelExportOptions {
  tables: Xml3176EditableTableId[];
  selectedHosoIndices?: number[];
  exportStandard?: XmlStandardVersion;
  normalizeSttPerPatient?: boolean;
}

export interface Xml3176ExcelImportOptions {
  exportStandard?: XmlStandardVersion;
  auditConfig?: Xml3176AuditConfig;
  autoRecalculateCosts?: boolean;
}

export interface Xml3176ExcelImportStats {
  filesProcessed: number;
  sheetsProcessed: string[];
  scannedRows: number;
  matchedRows: number;
  unmatchedRows: number;
  updatedRowCount: number;
  updatedFieldCount: number;
  updatedHosoCount: number;
  xml1UpdatedRows: number;
  xml1UpdatedFields: number;
  xml2UpdatedRows: number;
  xml2UpdatedFields: number;
  xml3UpdatedRows: number;
  xml3UpdatedFields: number;
  recalculatedHosoCount: number;
  warnings: string[];
}

export interface Xml3176ExcelImportResult {
  nextDoc: Xml3176ParsedDoc;
  stats: Xml3176ExcelImportStats;
}

const IGNORED_META_COLS = new Set([
  'ROW_ID',
  'STT_GOC_XML',
  'STT_DONG',
  'HOSO_INDEX',
  'TRANG_THAI_KY_SO',
  'LYDO_DIEUCHINH',
  'LYDO_TUCHOI',
  'TRANGTHAI_09',
  'XML1_ID',
  'ID_CP',
  'TUCHOI',
]);

const IGNORED_SHEET_NAMES = new Set([
  'huong_dan',
  'huongdan',
  'hdsd',
  'guide',
  'readme',
  'bang_loi',
  'bangloi',
]);

const NUMERIC_FIELDS = new Set([
  'SO_LUONG',
  'DON_GIA',
  'DON_GIA_BV',
  'DON_GIA_BH',
  'THANH_TIEN_BV',
  'THANH_TIEN_BH',
  'T_TRANTT',
  'T_NGUONKHAC_NSNN',
  'T_NGUONKHAC_VTNN',
  'T_NGUONKHAC_VTTN',
  'T_NGUONKHAC_CL',
  'T_NGUONKHAC',
  'T_BHTT',
  'T_BHTT_GDV',
  'T_BNCCT',
  'T_BNCCT_LK',
  'T_BNTT',
  'T_THUOC',
  'T_VTYT',
  'T_TONGCHI_BV',
  'T_TONGCHI_BH',
  'T_NGOAIDS',
  'MUC_HUONG',
  'TYLE_TT_THUOC',
  'TYLE_TT_DV',
  'TYLE_TT_BH',
  'CAN_NANG',
  'CAN_NANG_CON',
  'SO_NGAY_DTRI',
  'SO_NGAY',
  'MUC_LUONG',
]);

const KNOWN_FIELDS_BY_TABLE: Record<Xml3176EditableTableId, Set<string>> = {
  XML1: new Set([
    ...getDefaultFieldsForStandard('XML1', '3176'),
    ...getDefaultFieldsForStandard('XML1', '3556'),
  ]),
  XML2: new Set([
    ...getDefaultFieldsForStandard('XML2', '3176'),
    ...getDefaultFieldsForStandard('XML2', '3556'),
  ]),
  XML3: new Set([
    ...getDefaultFieldsForStandard('XML3', '3176'),
    ...getDefaultFieldsForStandard('XML3', '3556'),
  ]),
};

const HEADER_ALIAS_MAP: Record<string, string> = {
  MA_LK: 'MA_LK',
  MALK: 'MA_LK',
  MA_LIEN_KET: 'MA_LK',
  MA_LIEN_KET_MA_LK: 'MA_LK',
  STT: 'STT',
  STT_XML: 'STT',
  STT_TRONG_BANG_XML: 'STT',
  STT_GOC_XML: 'STT_GOC_XML',
  ROW_ID: 'ROW_ID',
  ROWID: 'ROW_ID',
  HO_TEN: 'HO_TEN',
  HO_VA_TEN: 'HO_TEN',
  TEN_BENH_NHAN: 'HO_TEN',
  TEN_BN: 'HO_TEN',
  TRANG_THAI_KY_SO: 'TRANG_THAI_KY_SO',
  LYDO_DIEUCHINH: 'LYDO_DIEUCHINH',
  LY_DO_DIEU_CHINH: 'LYDO_DIEUCHINH',
  LYDODIEUCHINH: 'LYDO_DIEUCHINH',
  LYDO_TUCHOI: 'LYDO_TUCHOI',
  LY_DO_TU_CHOI: 'LYDO_TUCHOI',
  TRANGTHAI_09: 'TRANGTHAI_09',
  TRANG_THAI_09: 'TRANGTHAI_09',
  XML1_ID: 'XML1_ID',
  ID_CP: 'ID_CP',
  TUCHOI: 'TUCHOI',
  TU_CHOI: 'TUCHOI',
};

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

function resolveCanonicalHeader(rawHeader: string): string {
  const raw = String(rawHeader || '').replace(/[\uFEFF\u00A0]/g, ' ').trim();
  if (!raw) return '';
  const parenMatch = raw.match(/\(([A-Za-z0-9_]+)\)/);
  if (parenMatch) {
    const code = normalizeHeaderKey(parenMatch[1]);
    if (HEADER_ALIAS_MAP[code]) return HEADER_ALIAS_MAP[code];
  }
  const norm = normalizeHeaderKey(raw);
  return HEADER_ALIAS_MAP[norm] || norm;
}

function cellToXmlString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Number.isInteger(val) ? val.toFixed(0) : String(val);
  }
  return String(val).trim();
}

function parseMoneyVal(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = String(val).trim().replace(/,/g, '.');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function formatMoneyVal(n: number): string {
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

function valuesDiffer(field: string, origRaw: string, editedRaw: string): boolean {
  const orig = String(origRaw ?? '').trim();
  const edited = String(editedRaw ?? '').trim();
  if (orig === edited) return false;

  if (NUMERIC_FIELDS.has(field) && orig !== '' && edited !== '') {
    const nOrig = Number(orig.replace(/,/g, '.'));
    const nEdited = Number(edited.replace(/,/g, '.'));
    if (Number.isFinite(nOrig) && Number.isFinite(nEdited) && Math.abs(nOrig - nEdited) < 1e-9) {
      return false;
    }
  }
  return true;
}

function detectTableIdFromSheet(
  sheetName: string,
  headers: string[]
): Xml3176EditableTableId | null {
  const sn = sheetName.trim().toLowerCase();
  if (IGNORED_SHEET_NAMES.has(sn)) return null;
  if (
    sn === 'xml1' ||
    sn.startsWith('xml1_') ||
    sn.startsWith('xml1 ') ||
    sn.startsWith('bang1') ||
    sn.startsWith('bảng 1') ||
    sn.startsWith('bang 1')
  ) {
    return 'XML1';
  }
  if (
    sn === 'xml2' ||
    sn.startsWith('xml2_') ||
    sn.startsWith('xml2 ') ||
    sn.startsWith('bang2') ||
    sn.startsWith('bảng 2') ||
    sn.startsWith('bang 2')
  ) {
    return 'XML2';
  }
  if (
    sn === 'xml3' ||
    sn.startsWith('xml3_') ||
    sn.startsWith('xml3 ') ||
    sn.startsWith('bang3') ||
    sn.startsWith('bảng 3') ||
    sn.startsWith('bang 3')
  ) {
    return 'XML3';
  }

  const hSet = new Set(headers.map(h => h.trim().toUpperCase()));
  if (hSet.has('MA_THUOC') || hSet.has('TEN_THUOC')) return 'XML2';
  if (hSet.has('MA_DICH_VU') || hSet.has('MA_VAT_TU') || hSet.has('MA_MAY')) return 'XML3';
  if (hSet.has('MA_BENH_CHINH') || hSet.has('NGAY_VAO') || hSet.has('MA_LOAI_KCB')) return 'XML1';
  return null;
}

function getColumnWidth(col: string): number {
  if (col === 'TEN_DICH_VU' || col === 'TEN_THUOC' || col === 'TEN_VAT_TU' || col === 'DIA_CHI') return 36;
  if (col === 'CHAN_DOAN_RV' || col === 'CHAN_DOAN_VAO' || col === 'PP_DIEU_TRI' || col === 'GHI_CHU') return 28;
  if (col === 'HO_TEN' || col === 'MA_MAY' || col === 'MA_THE_BHYT' || col === 'ROW_ID') return 24;
  if (
    col === 'MA_LK' ||
    col === 'MA_DICH_VU' ||
    col === 'MA_THUOC' ||
    col === 'NGAY_YL' ||
    col === 'NGAY_TH_YL' ||
    col === 'NGAY_KQ' ||
    col === 'NGAY_VAO' ||
    col === 'NGAY_RA'
  ) {
    return 18;
  }
  if (
    col === 'STT' ||
    col === 'STT_GOC_XML' ||
    col === 'MA_NHOM' ||
    col === 'GIOI_TINH' ||
    col === 'PHAM_VI'
  ) {
    return 12;
  }
  return 15;
}

function ensureKeyInFieldOrder(fieldOrder: string[], key: string): string[] {
  if (fieldOrder.includes(key)) return fieldOrder;
  const next = [...fieldOrder];
  const duPhongIdx = next.indexOf('DU_PHONG');
  if (duPhongIdx !== -1) {
    next.splice(duPhongIdx, 0, key);
  } else {
    next.push(key);
  }
  return next;
}

/**
 * Xây dựng Workbook Excel để sửa trực tiếp XML1 / XML2 / XML3.
 * Mọi ô dữ liệu được ép kiểu Text ('s', z: '@') để Excel giữ nguyên số 0 đầu, ngày giờ 12 ký tự và số thập phân.
 */
export function buildXml3176EditableExcelWorkbook(
  doc: Xml3176ParsedDoc,
  options: Xml3176ExcelExportOptions
): { wb: XLSX.WorkBook; fileName: string; rowCounts: Record<string, number>; hosoCount: number } {
  const exportStandard: XmlStandardVersion =
    options.exportStandard || doc.detectedStandard || '3176';
  const tables: Xml3176EditableTableId[] =
    options.tables && options.tables.length > 0 ? options.tables : ['XML1', 'XML2', 'XML3'];
  const allowedSet =
    options.selectedHosoIndices && options.selectedHosoIndices.length > 0
      ? new Set(options.selectedHosoIndices)
      : null;
  const normalizeSttPerPatient = options.normalizeSttPerPatient !== false;

  const hoTenByHosoIndex = new Map<number, string>();
  const hosoIndicesSeen = new Set<number>();
  for (const r of doc.tables.XML1) {
    hoTenByHosoIndex.set(r.hosoIndex, r.fields.HO_TEN || '');
    if (!allowedSet || allowedSet.has(r.hosoIndex)) {
      hosoIndicesSeen.add(r.hosoIndex);
    }
  }

  // Tiền tính tổng thuốc / VTYT theo hồ sơ để hiển thị fallback khi xuất XML1 chuẩn 3176
  const sumThuocByHoso = new Map<number, number>();
  const sumVtytByHoso = new Map<number, number>();
  if (exportStandard === '3176' && tables.includes('XML1')) {
    for (const r2 of doc.tables.XML2) {
      sumThuocByHoso.set(
        r2.hosoIndex,
        (sumThuocByHoso.get(r2.hosoIndex) || 0) + parseMoneyVal(r2.fields.THANH_TIEN_BV)
      );
    }
    for (const r3 of doc.tables.XML3) {
      const maNhom = (r3.fields.MA_NHOM || '').trim();
      const maVt = (r3.fields.MA_VAT_TU || '').trim();
      if (maNhom === '10' || maNhom === '11' || maVt !== '') {
        sumVtytByHoso.set(
          r3.hosoIndex,
          (sumVtytByHoso.get(r3.hosoIndex) || 0) + parseMoneyVal(r3.fields.THANH_TIEN_BV)
        );
      }
    }
  }

  const wb = XLSX.utils.book_new();
  const rowCounts: Record<string, number> = {};

  for (const tableId of tables) {
    const rawRows = doc.tables[tableId] || [];
    const rows = allowedSet ? rawRows.filter(r => allowedSet.has(r.hosoIndex)) : rawRows;
    rowCounts[tableId] = rows.length;

    const stdCols = getDisplayColumnsForStandard(doc, tableId, exportStandard);
    const extraCols = new Set<string>();
    for (const r of rows) {
      for (const k of Object.keys(r.fields)) {
        if (!stdCols.includes(k) && !IGNORED_META_COLS.has(k)) extraCols.add(k);
      }
    }
    const xmlCols = [...stdCols, ...Array.from(extraCols)];

    const headers: string[] =
      tableId === 'XML1'
        ? [
            'MA_LK',
            'HO_TEN',
            ...xmlCols.filter(c => c !== 'MA_LK' && c !== 'HO_TEN' && c !== 'ROW_ID'),
            'ROW_ID',
          ]
        : [
            'MA_LK',
            'HO_TEN',
            'STT',
            'STT_GOC_XML',
            ...xmlCols.filter(
              c =>
                c !== 'MA_LK' &&
                c !== 'STT' &&
                c !== 'STT_GOC_XML' &&
                c !== 'ROW_ID' &&
                c !== 'HO_TEN'
            ),
            'ROW_ID',
          ];

    const aoa: string[][] = [headers];
    const perPatientSeq = new Map<string, number>();

    for (const r of rows) {
      const f = r.fields || {};
      const patientKey = (f.MA_LK || r.maLk || String(r.hosoIndex)).trim();
      const seq = (perPatientSeq.get(patientKey) || 0) + 1;
      perPatientSeq.set(patientKey, seq);

      const line: string[] = new Array(headers.length);
      for (let c = 0; c < headers.length; c++) {
        const col = headers[c];
        if (col === 'ROW_ID') {
          line[c] = r.rowId;
        } else if (col === 'HO_TEN' && tableId !== 'XML1') {
          line[c] = String(r.hoTen || hoTenByHosoIndex.get(r.hosoIndex) || '');
        } else if (col === 'STT' && tableId !== 'XML1') {
          line[c] = normalizeSttPerPatient
            ? String(seq)
            : String(r.rawStt || f.STT || '').trim() || String(seq);
        } else if (col === 'STT_GOC_XML' && tableId !== 'XML1') {
          line[c] = String(r.rawStt || f.STT || '');
        } else if (tableId === 'XML1' && !r.editedFields?.includes(col)) {
          if (
            exportStandard === '3556' &&
            (col === 'T_THUOC' || col === 'T_VTYT' || col === 'MAHUYEN_CU_TRU')
          ) {
            line[c] = '';
          } else if (exportStandard === '3176' && String(f[col] ?? '').trim() === '') {
            if (col === 'T_THUOC') {
              line[c] = formatMoneyVal(sumThuocByHoso.get(r.hosoIndex) || 0);
            } else if (col === 'T_VTYT') {
              line[c] = formatMoneyVal(sumVtytByHoso.get(r.hosoIndex) || 0);
            } else {
              line[c] = '';
            }
          } else {
            line[c] = String(f[col] ?? '');
          }
        } else {
          line[c] = String(f[col] ?? '');
        }
      }
      aoa.push(line);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const ref = ws['!ref'];
    if (ref) {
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

    ws['!cols'] = headers.map(col => ({ wch: getColumnWidth(col) }));
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    XLSX.utils.book_append_sheet(wb, ws, tableId);
  }

  const guideRows: string[][] = [
    [`HƯỚNG DẪN SỬA TRỰC TIẾP XML ${exportStandard} BẰNG EXCEL (XML1 / XML2 / XML3)`],
    [''],
    ['Bước 1', 'Sửa trực tiếp giá trị cần thay đổi trên các sheet XML1, XML2, XML3 (VD: MA_MAY, NGAY_TH_YL, MA_BAC_SI, DON_GIA_BH, MA_BENH_CHINH, GHI_CHU...).'],
    ['Khóa đối chiếu', 'GIỮ NGUYÊN cột ROW_ID (nằm cuối bảng) để phần mềm khớp chính xác 100% từng dòng (kể cả khi bạn muốn sửa cột STT hoặc MA_LK). Nếu không có ROW_ID, phần mềm tự khớp dự phòng theo MA_LK + STT (hoặc MA_LK + NGAY_YL + mã dịch vụ/thuốc).'],
    ['Cột tham khảo', 'Trên sheet XML2 và XML3, cột HO_TEN và STT_GOC_XML chỉ để bạn dễ nhìn/đối chiếu, KHÔNG được ghi ngược vào thẻ XML. Các cột ghi chú riêng của bạn cũng sẽ được bỏ qua.'],
    ['Mẹo làm nhanh', 'Bạn có thể xóa bớt các dòng hoặc cột không cần sửa trước khi Import — phần mềm chỉ so sánh và cập nhật những dòng/cột có mặt trong file Excel.'],
    ['Bước 2', `Lưu file .xlsx (nên giữ định dạng Text '@' để không mất số 0 đầu). Quay lại phần mềm bấm "Import Excel → Sửa XML ${exportStandard}" để cập nhật trực tiếp dữ liệu XML đang mở.`],
    ['Bước 3', `Sau khi cập nhật xong, kiểm tra tab Bảng lỗi, rồi bấm "Xuất K.Ký", "Ký số", "Xuất Đã Ký" hoặc "Xuất Rõ" để xuất file XML chuẩn ${exportStandard} theo thông tin mới.`],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 18 }, { wch: 112 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan');

  const hosoCount = allowedSet ? allowedSet.size : hosoIndicesSeen.size;
  const label = tables.length === 1 ? tables[0] : tables.join('_');
  const fileName = `SuaXML_${exportStandard}_${label}_${hosoCount}HS.xlsx`;

  return { wb, fileName, rowCounts, hosoCount };
}

/**
 * Tải trực tiếp file Excel sửa XML1 / XML2 / XML3 về máy người dùng.
 */
export function exportXml3176EditableExcel(
  doc: Xml3176ParsedDoc,
  options: Xml3176ExcelExportOptions
): { fileName: string; rowCounts: Record<string, number>; hosoCount: number } {
  const { wb, fileName, rowCounts, hosoCount } = buildXml3176EditableExcelWorkbook(doc, options);
  XLSX.writeFile(wb, fileName);
  return { fileName, rowCounts, hosoCount };
}

/**
 * Import 1 hoặc nhiều file Excel đã chỉnh sửa (XML1 / XML2 / XML3) và cập nhật trực tiếp vào Xml3176ParsedDoc.
 */
export function applyEditedExcelToXml3176Doc(
  doc: Xml3176ParsedDoc,
  files: Array<{ name: string; data: ArrayBuffer | Uint8Array }>,
  options: Xml3176ExcelImportOptions = {}
): Xml3176ExcelImportResult {
  const std: XmlStandardVersion = options.exportStandard || doc.detectedStandard || '3176';
  const stats: Xml3176ExcelImportStats = {
    filesProcessed: 0,
    sheetsProcessed: [],
    scannedRows: 0,
    matchedRows: 0,
    unmatchedRows: 0,
    updatedRowCount: 0,
    updatedFieldCount: 0,
    updatedHosoCount: 0,
    xml1UpdatedRows: 0,
    xml1UpdatedFields: 0,
    xml2UpdatedRows: 0,
    xml2UpdatedFields: 0,
    xml3UpdatedRows: 0,
    xml3UpdatedFields: 0,
    recalculatedHosoCount: 0,
    warnings: [],
  };

  // Clone mảng cho XML1, XML2, XML3 (chỉ clone từng row khi thực sự có sửa đổi)
  const mutableRows: Record<Xml3176EditableTableId, Xml3176Row[]> = {
    XML1: [...doc.tables.XML1],
    XML2: [...doc.tables.XML2],
    XML3: [...doc.tables.XML3],
  };
  const clonedRowFlags: Record<Xml3176EditableTableId, Set<number>> = {
    XML1: new Set(),
    XML2: new Set(),
    XML3: new Set(),
  };

  const ensureCloned = (tableId: Xml3176EditableTableId, rowIdx: number): Xml3176Row => {
    if (!clonedRowFlags[tableId].has(rowIdx)) {
      const orig = mutableRows[tableId][rowIdx];
      mutableRows[tableId][rowIdx] = {
        ...orig,
        fields: { ...orig.fields },
        fieldOrder: [...orig.fieldOrder],
        editedFields: orig.editedFields ? [...orig.editedFields] : [],
        originalFields: orig.originalFields ? { ...orig.originalFields } : {},
      };
      clonedRowFlags[tableId].add(rowIdx);
    }
    return mutableRows[tableId][rowIdx];
  };

  // Xây dựng index O(N) trước khi sửa đổi
  const xml1ByRowId = new Map<string, number>();
  const xml1ByMaLk = new Map<string, number>();
  const xml1MaLkByHoso = new Map<number, string>();
  const sumThuocByHoso = new Map<number, number>();
  const sumVtytByHoso = new Map<number, number>();
  for (let i = 0; i < doc.tables.XML1.length; i++) {
    const r = doc.tables.XML1[i];
    xml1ByRowId.set(r.rowId, i);
    const maLk = (r.fields.MA_LK || r.maLk || '').trim();
    if (maLk && !xml1ByMaLk.has(maLk)) {
      xml1ByMaLk.set(maLk, i);
    }
    if (maLk) xml1MaLkByHoso.set(r.hosoIndex, maLk);
  }
  if (std === '3176') {
    for (const r2 of doc.tables.XML2) {
      sumThuocByHoso.set(
        r2.hosoIndex,
        (sumThuocByHoso.get(r2.hosoIndex) || 0) + parseMoneyVal(r2.fields.THANH_TIEN_BV)
      );
    }
    for (const r3 of doc.tables.XML3) {
      const maNhom = (r3.fields.MA_NHOM || '').trim();
      const maVt = (r3.fields.MA_VAT_TU || '').trim();
      if (maNhom === '10' || maNhom === '11' || maVt !== '') {
        sumVtytByHoso.set(
          r3.hosoIndex,
          (sumVtytByHoso.get(r3.hosoIndex) || 0) + parseMoneyVal(r3.fields.THANH_TIEN_BV)
        );
      }
    }
  }

  const buildCostIndex = (tableId: 'XML2' | 'XML3') => {
    const byRowId = new Map<string, number>();
    const byMaLkStt = new Map<string, number>();
    const byMaLkRawStt = new Map<string, number>();
    const byFallback = new Map<string, number[]>();
    const rows = doc.tables[tableId];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const f = r.fields || {};
      byRowId.set(r.rowId, i);
      const maLk = (f.MA_LK || r.maLk || xml1MaLkByHoso.get(r.hosoIndex) || '').trim();
      const currStt = String(f.STT ?? '').trim();
      const rawStt = String(r.rawStt ?? '').trim();
      if (maLk && currStt && !byMaLkStt.has(`${maLk}|${currStt}`)) {
        byMaLkStt.set(`${maLk}|${currStt}`, i);
      }
      if (maLk && rawStt && !byMaLkRawStt.has(`${maLk}|${rawStt}`)) {
        byMaLkRawStt.set(`${maLk}|${rawStt}`, i);
      }
      const code =
        tableId === 'XML2'
          ? (f.MA_THUOC || '').trim()
          : (f.MA_DICH_VU || f.MA_VAT_TU || '').trim();
      const ngayYl12 = normalizeTo12DigitDateTime(f.NGAY_YL || f.NGAY_TH_YL || '');
      if (maLk && code) {
        const fbKey = `${maLk}|${ngayYl12}|${code}`;
        const arr = byFallback.get(fbKey);
        if (arr) arr.push(i);
        else byFallback.set(fbKey, [i]);
      }
    }
    return { byRowId, byMaLkStt, byMaLkRawStt, byFallback };
  };

  const costIndices = {
    XML2: buildCostIndex('XML2'),
    XML3: buildCostIndex('XML3'),
  };

  const nextTableColumns: Record<Xml3176TableId, string[]> = {
    ...doc.tableColumns,
    XML1: [...(doc.tableColumns.XML1 || [])],
    XML2: [...(doc.tableColumns.XML2 || [])],
    XML3: [...(doc.tableColumns.XML3 || [])],
  };

  const modifiedFileNodeKeys = new Set<string>(); // `${hosoIndex}:${fileHosoIndex}:${tableId}`
  const modifiedHosoSet = new Set<number>();
  const modifiedCostHosoSet = new Set<number>();
  const updatedRowIds: Record<Xml3176EditableTableId, Set<string>> = {
    XML1: new Set(),
    XML2: new Set(),
    XML3: new Set(),
  };
  const xml1IdentityChanges = new Map<
    number,
    { newMaLk?: string; newHoTen?: string; maLkChanged: boolean }
  >();
  const fallbackConsume = new Map<string, number>();

  for (const file of files) {
    let wb: XLSX.WorkBook;
    try {
      const input = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
      wb = XLSX.read(input, { type: 'array', raw: true });
    } catch (err: any) {
      stats.warnings.push(`Không đọc được file "${file.name}": ${err?.message || err}`);
      continue;
    }
    stats.filesProcessed++;

    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;

      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: '',
        raw: true,
      });
      if (aoa.length < 2) continue;

      // Tìm dòng tiêu đề trong 5 dòng đầu
      let headerRowIdx = 0;
      let rawHeaders: string[] = (aoa[0] || []).map(h => resolveCanonicalHeader(cellToXmlString(h)));
      const scanLimit = Math.min(5, aoa.length);
      for (let hr = 0; hr < scanLimit; hr++) {
        const candidate = (aoa[hr] || []).map(h => resolveCanonicalHeader(cellToXmlString(h)));
        if (candidate.includes('ROW_ID') || candidate.includes('MA_LK')) {
          headerRowIdx = hr;
          rawHeaders = candidate;
          break;
        }
      }

      const tableId = detectTableIdFromSheet(sheetName, rawHeaders);
      if (!tableId) {
        if (!IGNORED_SHEET_NAMES.has(sheetName.trim().toLowerCase())) {
          stats.warnings.push(
            `Bỏ qua sheet "${sheetName}" trong "${file.name}" (không nhận diện được XML1/XML2/XML3).`
          );
        }
        continue;
      }

      const headerIndicesByKey = new Map<string, number[]>();
      rawHeaders.forEach((h, i) => {
        if (!h) return;
        const arr = headerIndicesByKey.get(h);
        if (arr) arr.push(i);
        else headerIndicesByKey.set(h, [i]);
      });

      const hasRowIdCol = headerIndicesByKey.has('ROW_ID');
      const hasMaLkCol = headerIndicesByKey.has('MA_LK');
      if (!hasRowIdCol && !hasMaLkCol) {
        stats.warnings.push(
          `Sheet "${sheetName}" (${tableId}) trong "${file.name}" thiếu cả ROW_ID và MA_LK — đã bỏ qua.`
        );
        continue;
      }

      stats.sheetsProcessed.push(`${file.name} › ${sheetName} (${tableId})`);
      const knownFields = KNOWN_FIELDS_BY_TABLE[tableId];

      const getVal = (row: unknown[], col: string): string => {
        const idxs = headerIndicesByKey.get(col);
        if (!idxs) return '';
        for (const idx of idxs) {
          if (idx >= row.length) continue;
          const v = cellToXmlString(row[idx]);
          if (v !== '') return v;
        }
        return '';
      };

      const editableCols: Array<{ col: string; idx: number }> = [];
      const seenCol = new Set<string>();
      for (let i = 0; i < rawHeaders.length; i++) {
        const col = rawHeaders[i];
        if (!col || seenCol.has(col)) continue;
        seenCol.add(col);
        if (IGNORED_META_COLS.has(col)) continue;
        if (tableId !== 'XML1' && col === 'HO_TEN') continue;
        editableCols.push({ col, idx: i });
      }

      for (let rIdx = headerRowIdx + 1; rIdx < aoa.length; rIdx++) {
        const row = aoa[rIdx];
        if (!row || row.length === 0) continue;
        const rowIdVal = getVal(row, 'ROW_ID');
        const maLkVal = getVal(row, 'MA_LK');
        if (!rowIdVal && !maLkVal) continue;
        stats.scannedRows++;

        let targetIdx: number | undefined;
        let matchedByRowId = false;

        if (tableId === 'XML1') {
          if (rowIdVal && xml1ByRowId.has(rowIdVal)) {
            targetIdx = xml1ByRowId.get(rowIdVal);
            matchedByRowId = true;
          } else if (maLkVal && xml1ByMaLk.has(maLkVal)) {
            targetIdx = xml1ByMaLk.get(maLkVal);
          }
        } else {
          const idxBundle = costIndices[tableId];
          if (rowIdVal && idxBundle.byRowId.has(rowIdVal)) {
            targetIdx = idxBundle.byRowId.get(rowIdVal);
            matchedByRowId = true;
          } else if (maLkVal) {
            const sttVal = getVal(row, 'STT');
            if (sttVal) {
              targetIdx =
                idxBundle.byMaLkStt.get(`${maLkVal}|${sttVal}`) ??
                idxBundle.byMaLkRawStt.get(`${maLkVal}|${sttVal}`);
            }
            if (targetIdx === undefined) {
              const code =
                tableId === 'XML2'
                  ? getVal(row, 'MA_THUOC')
                  : getVal(row, 'MA_DICH_VU') || getVal(row, 'MA_VAT_TU');
              const ngayYl12 = normalizeTo12DigitDateTime(
                getVal(row, 'NGAY_YL') || getVal(row, 'NGAY_TH_YL')
              );
              if (code) {
                const fbKey = `${maLkVal}|${ngayYl12}|${code}`;
                const cands = idxBundle.byFallback.get(fbKey);
                if (cands && cands.length > 0) {
                  const used = fallbackConsume.get(fbKey) || 0;
                  targetIdx = cands[Math.min(used, cands.length - 1)];
                  fallbackConsume.set(fbKey, used + 1);
                }
              }
            }
          }
        }

        if (targetIdx === undefined) {
          stats.unmatchedRows++;
          continue;
        }
        stats.matchedRows++;

        const origRow = mutableRows[tableId][targetIdx];
        let rowChangedCount = 0;
        let rowMaLkChanged = false;
        let rowHoTenChanged = false;
        let nextMaLkVal = origRow.maLk;
        let nextHoTenVal = origRow.hoTen;

        for (const { col, idx } of editableCols) {
          if (col === 'STT' && !matchedByRowId) continue;
          const hasField = Object.prototype.hasOwnProperty.call(origRow.fields, col);
          if (!hasField && !knownFields.has(col)) continue;

          const origVal = String(origRow.fields[col] ?? '').trim();
          const excelVal = idx < row.length ? cellToXmlString(row[idx]) : '';

          // Không báo lệch giả khi xuất chuẩn 3556 để trống T_THUOC / T_VTYT / MAHUYEN_CU_TRU
          if (
            tableId === 'XML1' &&
            std === '3556' &&
            (col === 'T_THUOC' || col === 'T_VTYT' || col === 'MAHUYEN_CU_TRU') &&
            excelVal === '' &&
            !origRow.editedFields?.includes(col)
          ) {
            continue;
          }

          // Không báo lệch giả khi nguồn 3556 để trống T_THUOC / T_VTYT nhưng xuất Excel chuẩn 3176 tự cộng dồn từ XML2 / XML3
          if (
            tableId === 'XML1' &&
            std === '3176' &&
            (col === 'T_THUOC' || col === 'T_VTYT') &&
            origVal === '' &&
            !origRow.editedFields?.includes(col)
          ) {
            const fallbackStr = formatMoneyVal(
              col === 'T_THUOC'
                ? sumThuocByHoso.get(origRow.hosoIndex) || 0
                : sumVtytByHoso.get(origRow.hosoIndex) || 0
            );
            if (!valuesDiffer(col, fallbackStr, excelVal)) {
              continue;
            }
          }

          if (!valuesDiffer(col, origVal, excelVal)) continue;

          const cloned = ensureCloned(tableId, targetIdx);
          if (cloned.originalFields && !(col in cloned.originalFields)) {
            cloned.originalFields[col] = origRow.fields[col] ?? '';
          }
          cloned.fields[col] = excelVal;
          cloned.fieldOrder = ensureKeyInFieldOrder(cloned.fieldOrder, col);
          if (!nextTableColumns[tableId].includes(col)) {
            nextTableColumns[tableId].push(col);
          }
          if (cloned.editedFields && !cloned.editedFields.includes(col)) {
            cloned.editedFields.push(col);
          }

          rowChangedCount++;
          stats.updatedFieldCount++;
          if (tableId === 'XML1') stats.xml1UpdatedFields++;
          else if (tableId === 'XML2') stats.xml2UpdatedFields++;
          else stats.xml3UpdatedFields++;

          if (col === 'MA_LK') {
            rowMaLkChanged = true;
            nextMaLkVal = excelVal;
          }
          if (tableId === 'XML1' && col === 'HO_TEN') {
            rowHoTenChanged = true;
            nextHoTenVal = excelVal;
          }
        }

        if (rowChangedCount > 0) {
          const cloned = ensureCloned(tableId, targetIdx);
          if (rowMaLkChanged) cloned.maLk = nextMaLkVal;
          if (rowHoTenChanged) cloned.hoTen = nextHoTenVal;

          updatedRowIds[tableId].add(cloned.rowId);
          modifiedFileNodeKeys.add(`${cloned.hosoIndex}:${cloned.fileHosoIndex}:${tableId}`);
          modifiedHosoSet.add(cloned.hosoIndex);
          if (tableId === 'XML2' || tableId === 'XML3') {
            modifiedCostHosoSet.add(cloned.hosoIndex);
          }

          if (tableId === 'XML1' && (rowMaLkChanged || rowHoTenChanged)) {
            const prevId = xml1IdentityChanges.get(cloned.hosoIndex) || { maLkChanged: false };
            xml1IdentityChanges.set(cloned.hosoIndex, {
              newMaLk: rowMaLkChanged ? nextMaLkVal : prevId.newMaLk,
              newHoTen: rowHoTenChanged ? nextHoTenVal : prevId.newHoTen,
              maLkChanged: prevId.maLkChanged || rowMaLkChanged,
            });
          }
        }
      }
    }
  }

  stats.xml1UpdatedRows = updatedRowIds.XML1.size;
  stats.xml2UpdatedRows = updatedRowIds.XML2.size;
  stats.xml3UpdatedRows = updatedRowIds.XML3.size;
  stats.updatedRowCount = stats.xml1UpdatedRows + stats.xml2UpdatedRows + stats.xml3UpdatedRows;
  stats.updatedHosoCount = modifiedHosoSet.size;

  if (stats.updatedFieldCount === 0) {
    return { nextDoc: doc, stats };
  }

  const nextTables: Record<Xml3176TableId, Xml3176Row[]> = {
    ...doc.tables,
    XML1: mutableRows.XML1,
    XML2: mutableRows.XML2,
    XML3: mutableRows.XML3,
  };

  // Đồng bộ MA_LK / HO_TEN sang các bảng con nếu XML1 thay đổi (giống saveEditRowModal)
  if (xml1IdentityChanges.size > 0) {
    for (const tId of Object.keys(nextTables) as Xml3176TableId[]) {
      if (tId === 'XML1') continue;
      let arrCopied = tId === 'XML2' || tId === 'XML3';
      const arr = arrCopied ? nextTables[tId] : nextTables[tId];
      for (let i = 0; i < arr.length; i++) {
        const r = arr[i];
        const idChange = xml1IdentityChanges.get(r.hosoIndex);
        if (!idChange) continue;

        const shouldUpdateMaLk =
          idChange.maLkChanged &&
          idChange.newMaLk !== undefined &&
          'MA_LK' in r.fields &&
          !r.editedFields?.includes('MA_LK');
        const shouldUpdateHoTen =
          idChange.newHoTen !== undefined && r.hoTen !== idChange.newHoTen;
        const shouldUpdateMaLkProp =
          idChange.maLkChanged && idChange.newMaLk !== undefined && r.maLk !== idChange.newMaLk;

        if (!shouldUpdateMaLk && !shouldUpdateHoTen && !shouldUpdateMaLkProp) continue;

        if (!arrCopied) {
          nextTables[tId] = [...nextTables[tId]];
          arrCopied = true;
        }
        const origSnap = shouldUpdateMaLk
          ? { ...(r.originalFields || {}), MA_LK: r.originalFields?.MA_LK ?? r.fields.MA_LK ?? '' }
          : r.originalFields;
        nextTables[tId][i] = {
          ...r,
          maLk: shouldUpdateMaLkProp ? idChange.newMaLk! : r.maLk,
          hoTen: shouldUpdateHoTen ? idChange.newHoTen! : r.hoTen,
          fields: shouldUpdateMaLk ? { ...r.fields, MA_LK: idChange.newMaLk! } : r.fields,
          editedFields: shouldUpdateMaLk
            ? Array.from(new Set([...(r.editedFields || []), 'MA_LK']))
            : r.editedFields,
          originalFields: origSnap,
        };
        if (shouldUpdateMaLk) {
          modifiedFileNodeKeys.add(`${r.hosoIndex}:${r.fileHosoIndex}:${tId}`);
        }
      }
    }
  }

  const nextHosoFiles = doc.hosoFiles.map((files, hIdx) => {
    if (!modifiedHosoSet.has(hIdx)) return files;
    return files.map(f =>
      modifiedFileNodeKeys.has(`${f.hosoIndex}:${f.fileHosoIndex}:${f.loaiHoso}`)
        ? { ...f, isModified: true }
        : f
    );
  });

  const nextHosoSignStates = { ...doc.hosoSignStates };
  for (const hIdx of modifiedHosoSet) {
    nextHosoSignStates[hIdx] = {
      ...(nextHosoSignStates[hIdx] || { hosoIndex: hIdx }),
      isSigned: false,
      isModified: true,
      signedXmlContent: undefined,
      rawChuKyDonViXml: undefined,
    };
  }

  let nextDoc: Xml3176ParsedDoc = {
    ...doc,
    tables: nextTables,
    tableColumns: nextTableColumns,
    hosoFiles: nextHosoFiles,
    hosoSignStates: nextHosoSignStates,
    signature: {
      ...doc.signature,
      isSigned: false,
    },
  };

  if (options.autoRecalculateCosts && modifiedCostHosoSet.size > 0) {
    const recalc = recalculateXml3176HosoCosts(
      nextDoc,
      Array.from(modifiedCostHosoSet),
      std,
      options.auditConfig
    );
    nextDoc = recalc.nextDoc;
    stats.recalculatedHosoCount = recalc.updatedHosoCount;
  } else {
    nextDoc.errors = validateXml3176Doc(nextDoc, std, options.auditConfig);
  }

  return { nextDoc, stats };
}

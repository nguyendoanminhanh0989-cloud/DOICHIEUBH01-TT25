/**
 * SERVICE XUẤT / NHẬP EXCEL HÀNG LOẠT ĐỂ SỬA DỮ LIỆU XML1, XML2, XML3 -> TỰ ĐỘNG TẠO MẪU 09/BH
 * Thiết kế tối ưu cho 2.000+ hồ sơ:
 *  - Xuất Excel giữ nguyên định dạng Text ('@') để không mất số 0 đầu (MA_NHOM="01", MA_DICH_VU="14.30"),
 *    ngày giờ 12 ký tự (202612011618) và số thập phân (332000.000).
 *  - Import Excel đối chiếu O(N) qua Map, bỏ qua các dòng không đổi (kể cả so sánh số học cho cột tiền/số lượng).
 *  - Tạo bản ghi Mau09BhRecord siêu nhẹ (đổ thẳng dsXml1Dc / dscpDc, để trống xml1FieldsDraft / costRowsDraft),
 *    chỉ hydrate đầy đủ khi người dùng bấm "Sửa 09/BH" trên từng hồ sơ.
 *  - Đặt tên file XML tách lẻ theo đúng yêu cầu: "<Tên bệnh nhân>_<dd-MM-yyyy>_bh09.xml" (tránh trùng bằng MA_LK).
 */

import * as XLSX from 'xlsx';
import {
  XML3176_TABLES,
  Xml3176ParsedDoc,
  Xml3176Row,
  XmlStandardVersion,
  getDisplayColumnsForStandard,
} from './xml3176Service';
import {
  Mau09BhRecord,
  Mau09ChiPhiItem,
  Mau09Xml1DcItem,
  createMau09DraftFromHoso,
  getTodayYyyyMmDd,
  normalizeTo12DigitDateTime,
  resolvePerPatientSttXml,
} from './mau09BhService';

export type Mau09EditableTableId = 'XML1' | 'XML2' | 'XML3';

export interface Mau09BulkExportOptions {
  tables: Mau09EditableTableId[];
  selectedHosoIndices?: number[];
  exportStandard?: XmlStandardVersion;
  normalizeSttPerPatient?: boolean;
}

export interface Mau09BulkImportOptions {
  maCskcb?: string;
  nguoiLapBieu?: string;
  thuTruongDv?: string;
  defaultReason?: string;
  normalizeSttPerPatient?: boolean;
  existingRecords?: Mau09BhRecord[];
}

export interface Mau09BulkImportStats {
  filesProcessed: number;
  sheetsProcessed: string[];
  scannedRows: number;
  matchedRows: number;
  unmatchedRows: number;
  adjustedHosoCount: number;
  xml1Changes: number;
  xml2Changes: number;
  xml3Changes: number;
  withdrawCount: number;
  normalizedSttCount: number;
  reasonRowsFromExcel: number;
  warnings: string[];
}

export interface Mau09BulkImportResult {
  records: Mau09BhRecord[];
  touchedRecordIds: string[];
  stats: Mau09BulkImportStats;
}

const COMMON_META_COLS = new Set([
  'MA_LK',
  'LYDO_DIEUCHINH',
  'LYDO_TUCHOI',
  'TRANGTHAI_09',
  'TRANG_THAI_KY_SO',
  'XML1_ID',
  'ID_CP',
  'TUCHOI',
  'HOSO_INDEX',
  'STT_DONG',
  'STT_GOC_XML',
]);

/**
 * Chuẩn hóa tiêu đề cột Excel (bỏ BOM/NBSP/dấu tiếng Việt, đổi ký tự đặc biệt thành '_')
 * VD: "Lý do điều chỉnh" -> "LY_DO_DIEU_CHINH", "Từ chối" -> "TU_CHOI"
 */
function normalizeExcelHeaderKey(raw: string): string {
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

const HEADER_ALIAS_MAP: Record<string, string> = {
  // Lý do điều chỉnh
  LYDO_DIEUCHINH: 'LYDO_DIEUCHINH',
  LY_DO_DIEU_CHINH: 'LYDO_DIEUCHINH',
  LYDODIEUCHINH: 'LYDO_DIEUCHINH',
  LYDO_DC: 'LYDO_DIEUCHINH',
  LY_DO_DC: 'LYDO_DIEUCHINH',
  LYDODC: 'LYDO_DIEUCHINH',
  LYDO: 'LYDO_DIEUCHINH',
  LY_DO: 'LYDO_DIEUCHINH',
  LY_DO_SUA: 'LYDO_DIEUCHINH',
  LYDO_SUA: 'LYDO_DIEUCHINH',
  LY_DO_CHINH_SUA: 'LYDO_DIEUCHINH',
  GHI_CHU_DIEU_CHINH: 'LYDO_DIEUCHINH',
  // Lý do từ chối
  LYDO_TUCHOI: 'LYDO_TUCHOI',
  LY_DO_TU_CHOI: 'LYDO_TUCHOI',
  LYDOTUCHOI: 'LYDO_TUCHOI',
  // Trạng thái 09/BH
  TRANGTHAI_09: 'TRANGTHAI_09',
  TRANG_THAI_09: 'TRANGTHAI_09',
  TRANGTHAI09: 'TRANGTHAI_09',
  TRANG_THAI: 'TRANGTHAI_09',
  TRANGTHAI: 'TRANGTHAI_09',
  LOAI_YEU_CAU: 'TRANGTHAI_09',
  // Khóa & định danh
  MA_LK: 'MA_LK',
  MALK: 'MA_LK',
  MA_LIEN_KET: 'MA_LK',
  MA_LIEN_KET_MA_LK: 'MA_LK',
  STT: 'STT',
  STT_XML: 'STT',
  STT_TRONG_BANG_XML: 'STT',
  HO_TEN: 'HO_TEN',
  HO_VA_TEN: 'HO_TEN',
  TEN_BENH_NHAN: 'HO_TEN',
  TEN_BN: 'HO_TEN',
  XML1_ID: 'XML1_ID',
  XML1ID: 'XML1_ID',
  ID_CP: 'ID_CP',
  IDCP: 'ID_CP',
  ID_CHI_PHI: 'ID_CP',
  ID_CHIPHI: 'ID_CP',
  TUCHOI: 'TUCHOI',
  TU_CHOI: 'TUCHOI',
  TRANG_THAI_KY_SO: 'TRANG_THAI_KY_SO',
};

function resolveCanonicalHeader(rawHeader: string): string {
  const raw = String(rawHeader || '').replace(/[\uFEFF\u00A0]/g, ' ').trim();
  if (!raw) return '';
  const parenMatch = raw.match(/\(([A-Za-z0-9_]+)\)/);
  if (parenMatch) {
    const code = normalizeExcelHeaderKey(parenMatch[1]);
    if (HEADER_ALIAS_MAP[code]) return HEADER_ALIAS_MAP[code];
  }
  const norm = normalizeExcelHeaderKey(raw);
  return HEADER_ALIAS_MAP[norm] || norm;
}

const NUMERIC_DIFF_FIELDS = new Set([
  'SO_LUONG',
  'DON_GIA',
  'DON_GIA_BV',
  'DON_GIA_BH',
  'THANH_TIEN_BV',
  'THANH_TIEN_BH',
  'T_NGUONKHAC_NSNN',
  'T_NGUONKHAC_VTNN',
  'T_NGUONKHAC_VTTN',
  'T_NGUONKHAC_CL',
  'T_NGUONKHAC',
  'T_BHTT',
  'T_BNCCT',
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

const COUPLED_MONEY_PRIORITY = [
  'DON_GIA',
  'DON_GIA_BV',
  'DON_GIA_BH',
  'THANH_TIEN_BV',
  'THANH_TIEN_BH',
  'T_BHTT',
  'T_BNCCT',
  'T_BNTT',
];

const COUPLED_MONEY_SET = new Set(COUPLED_MONEY_PRIORITY);

const KNOWN_FIELDS_BY_TABLE: Record<Mau09EditableTableId, Set<string>> = {
  XML1: new Set(XML3176_TABLES.find(t => t.id === 'XML1')?.defaultFields || []),
  XML2: new Set(XML3176_TABLES.find(t => t.id === 'XML2')?.defaultFields || []),
  XML3: new Set(XML3176_TABLES.find(t => t.id === 'XML3')?.defaultFields || []),
};

const IGNORED_SHEET_NAMES = new Set(['huong_dan', 'huongdan', 'hdsd', 'guide', 'readme']);

/**
 * Định dạng ngày ra viện (yyyyMMddHHmm -> dd-MM-yyyy) để gắn vào tên file XML.
 */
function formatNgayRaForFileName(raw: string): string {
  const norm = normalizeTo12DigitDateTime(raw);
  if (norm.length < 8) return '';
  const yyyy = norm.slice(0, 4);
  const mm = norm.slice(4, 6);
  const dd = norm.slice(6, 8);
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Chuẩn hóa tên file tách lẻ theo đúng yêu cầu: "<Tên bệnh nhân>_<ngày ra viện>_bh09.<ext>"
 * Ví dụ: "Bùi Thị Thu Dung_01-12-2026_bh09.xml" hoặc ".pdf".
 * Giữ nguyên tiếng Việt có dấu, loại bỏ ký tự cấm trên Windows; nếu vẫn trùng thì gắn thêm "(MA_LK)".
 */
function formatMau09PatientBaseName(
  rec: Mau09BhRecord,
  ext: 'xml' | 'pdf',
  usedNames?: Set<string>
): string {
  const rawName = (rec.ttXml1.HO_TEN || rec.ttXml1.MA_LK || 'BenhNhan')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const baseName = rawName || 'BenhNhan';
  const ngayRaStr = formatNgayRaForFileName(rec.ttXml1.NGAY_RA || '');
  const stem = ngayRaStr ? `${baseName}_${ngayRaStr}` : baseName;

  let candidate = `${stem}_bh09.${ext}`;
  if (!usedNames) return candidate;

  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  const safeMaLk = (rec.ttXml1.MA_LK || String(rec.hosoIndex + 1))
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .trim();
  candidate = `${stem} (${safeMaLk})_bh09.${ext}`;
  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  let seq = 2;
  while (usedNames.has(`${stem} (${safeMaLk})_${seq}_bh09.${ext}`.toLowerCase())) {
    seq++;
  }
  candidate = `${stem} (${safeMaLk})_${seq}_bh09.${ext}`;
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export function formatMau09PatientFileName(
  rec: Mau09BhRecord,
  usedNames?: Set<string>
): string {
  return formatMau09PatientBaseName(rec, 'xml', usedNames);
}

export function formatMau09PatientPdfFileName(
  rec: Mau09BhRecord,
  usedNames?: Set<string>
): string {
  return formatMau09PatientBaseName(rec, 'pdf', usedNames);
}

function getColumnWidth(col: string): number {
  if (col === 'TEN_DICH_VU' || col === 'TEN_THUOC' || col === 'TEN_VAT_TU' || col === 'DIA_CHI') return 36;
  if (col === 'LYDO_DIEUCHINH' || col === 'CHAN_DOAN_RV' || col === 'CHAN_DOAN_VAO') return 28;
  if (col === 'HO_TEN' || col === 'MA_MAY' || col === 'MA_THE_BHYT') return 22;
  if (col === 'MA_LK' || col === 'MA_DICH_VU' || col === 'MA_THUOC' || col === 'NGAY_YL' || col === 'NGAY_TH_YL' || col === 'NGAY_KQ' || col === 'NGAY_VAO' || col === 'NGAY_RA') return 17;
  if (col === 'STT' || col === 'MA_NHOM' || col === 'TUCHOI' || col === 'TRANGTHAI_09' || col === 'GIOI_TINH' || col === 'PHAM_VI') return 10;
  return 14;
}

/**
 * Xây dựng Workbook Excel để sửa hàng loạt XML1 / XML2 / XML3 rồi import lại tạo Mẫu 09/BH.
 * Mọi ô dữ liệu được ép kiểu Text ('s', z: '@') để bảo toàn số 0 đầu, ngày giờ 12 ký tự và số thập phân.
 */
export function buildMau09EditExcelWorkbook(
  doc: Xml3176ParsedDoc,
  options: Mau09BulkExportOptions
): { wb: XLSX.WorkBook; fileName: string; rowCounts: Record<string, number>; hosoCount: number } {
  const std = options.exportStandard || doc.detectedStandard || '3176';
  const tables: Mau09EditableTableId[] =
    options.tables && options.tables.length > 0 ? options.tables : ['XML3'];
  const allowedSet =
    options.selectedHosoIndices && options.selectedHosoIndices.length > 0
      ? new Set(options.selectedHosoIndices)
      : null;

  const hoTenByHosoIndex = new Map<number, string>();
  const hosoIndicesSeen = new Set<number>();
  for (const r of doc.tables.XML1) {
    hoTenByHosoIndex.set(r.hosoIndex, r.fields.HO_TEN || '');
    if (!allowedSet || allowedSet.has(r.hosoIndex)) {
      hosoIndicesSeen.add(r.hosoIndex);
    }
  }

  const wb = XLSX.utils.book_new();
  const rowCounts: Record<string, number> = {};
  const normalizeSttPerPatient = options.normalizeSttPerPatient !== false;

  for (const tableId of tables) {
    const rawRows = doc.tables[tableId] || [];
    const rows = allowedSet ? rawRows.filter(r => allowedSet.has(r.hosoIndex)) : rawRows;
    rowCounts[tableId] = rows.length;

    const stdCols = getDisplayColumnsForStandard(doc, tableId, std);
    const extraCols = new Set<string>();
    for (const r of rows) {
      for (const k of Object.keys(r.fields)) {
        if (!stdCols.includes(k)) extraCols.add(k);
      }
    }
    const xmlCols = [...stdCols, ...Array.from(extraCols)];

    const headers: string[] =
      tableId === 'XML1'
        ? [
            'MA_LK',
            'HO_TEN',
            'LYDO_DIEUCHINH',
            'TRANGTHAI_09',
            'XML1_ID',
            ...xmlCols.filter(c => c !== 'MA_LK' && c !== 'HO_TEN'),
          ]
        : [
            'MA_LK',
            'HO_TEN',
            'STT',
            'STT_GOC_XML',
            'NGAY_YL',
            'LYDO_DIEUCHINH',
            'TRANGTHAI_09',
            'ID_CP',
            'TUCHOI',
            ...xmlCols.filter(
              c => c !== 'MA_LK' && c !== 'STT' && c !== 'STT_GOC_XML' && c !== 'NGAY_YL'
            ),
          ];

    const aoa: string[][] = [headers];
    const perPatientSeq = new Map<string, number>();

    for (const r of rows) {
      const f = r.fields || {};
      const patientKey = (f.MA_LK || String(r.hosoIndex)).trim();
      const seq = (perPatientSeq.get(patientKey) || 0) + 1;
      perPatientSeq.set(patientKey, seq);

      const line: string[] = new Array(headers.length);
      for (let c = 0; c < headers.length; c++) {
        const col = headers[c];
        if (col === 'MA_LK') {
          line[c] = String(f.MA_LK ?? '');
        } else if (col === 'HO_TEN') {
          line[c] =
            tableId === 'XML1'
              ? String(f.HO_TEN ?? '')
              : String(r.hoTen || hoTenByHosoIndex.get(r.hosoIndex) || '');
        } else if (col === 'STT' && tableId !== 'XML1') {
          // Mặc định đánh STT riêng 1..N cho từng bệnh nhân (MA_LK) để khớp XML từng hồ sơ trên Cổng BHXH
          // (VD: sửa dòng 3, 7, 10 trong 50 DVKT của 1 BN -> xuất đúng STT_XML = 3, 7, 10)
          line[c] = normalizeSttPerPatient
            ? String(seq)
            : String(r.rawStt || f.STT || '').trim() || String(seq);
        } else if (col === 'STT_GOC_XML' && tableId !== 'XML1') {
          // Cột tham khảo chỉ đọc: hiển thị STT gốc trong file XML lô HIS để dễ đối chiếu
          line[c] = String(r.rawStt || f.STT || '');
        } else if (col === 'LYDO_DIEUCHINH' || col === 'TRANGTHAI_09' || col === 'TUCHOI') {
          line[c] = '';
        } else if (col === 'XML1_ID') {
          line[c] = String(f.XML1_ID ?? '');
        } else if (col === 'ID_CP') {
          line[c] = String(f.ID_CP || f.ID_CHIPHI || '');
        } else {
          line[c] = String(f[col] ?? '');
        }
      }
      aoa.push(line);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Ép toàn bộ ô thành Text ('s', z='@') để Excel không cắt số 0 đầu hoặc đổi dạng số/ngày giờ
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

  // Sheet hướng dẫn sử dụng ngắn gọn
  const guideRows: string[][] = [
    ['HƯỚNG DẪN SỬA HÀNG LOẠT XML1 / XML2 / XML3 VÀ IMPORT NGƯỢC TẠO MẪU 09/BH'],
    [''],
    ['Bước 1', 'Sửa trực tiếp giá trị sai vào các cột dữ liệu XML (VD: MA_MAY, NGAY_TH_YL, MA_BAC_SI, DON_GIA_BV, MA_BENH_CHINH...).'],
    ['Lưu ý khóa', 'KHÔNG sửa cột MA_LK và STT (đây là khóa đối chiếu với hồ sơ XML gốc). Cột STT đã được đánh lại 1..N riêng cho từng hồ sơ bệnh nhân để khớp đúng XML từng HS trên Cổng BHXH (VD: BN có 50 DVKT, sửa dòng 3, 7, 10 thì XML 09/BH xuất đúng STT_XML = 3, 7, 10). Cột STT_GOC_XML chỉ để tham khảo STT gốc trong file XML lô HIS. Với XML2/XML3, cột HO_TEN chỉ để tham khảo, không đối chiếu.'],
    ['Bước 2', 'Điền cột LYDO_DIEUCHINH cho các dòng bạn sửa (VD: "Cập nhật mã máy"). Nếu để trống, phần mềm sẽ tự lấy "Lý do ĐC mặc định" bạn nhập khi Import.'],
    ['Bước 3', 'Cột TRANGTHAI_09: để trống hoặc "2" = Điều chỉnh thông tin dữ liệu gốc; điền "1" = Thu hồi dòng chi phí (hoặc thu hồi toàn bộ HS nếu ở sheet XML1); điền "4" = Xin ý kiến thẩm quyền.'],
    ['Bước 4', 'Cột XML1_ID (sheet XML1) và ID_CP / TUCHOI (sheet XML2, XML3): nếu có mã từ Cổng BHXH thì dán vào, không có thì để trống.'],
    ['Bước 5', 'Lưu file .xlsx (nên giữ nguyên định dạng Text của cột). Quay lại tab "Hồ sơ 09/BH (Điều chỉnh)" bấm "Import Excel → Tạo 09/BH" — phần mềm tự so sánh và chỉ lập Mẫu 09/BH cho hồ sơ có thay đổi.'],
    ['Bước 6', 'Sau khi Import xong, có thể Ký số 09/BH rồi bấm "Xuất tất cả XML 09/BH" để tải file .zip chứa từng file riêng: <Tên bệnh nhân>_<dd-MM-yyyy>_bh09.xml.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 16 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan');

  const hosoCount = allowedSet ? allowedSet.size : hosoIndicesSeen.size;
  const label = tables.length === 1 ? tables[0] : tables.join('_');
  const fileName = `Sua09BH_${label}_${hosoCount}HS.xlsx`;

  return { wb, fileName, rowCounts, hosoCount };
}

/**
 * Tải trực tiếp file Excel chỉnh sửa XML1 / XML2 / XML3 về máy người dùng.
 */
export function exportXmlTablesForMau09Edit(
  doc: Xml3176ParsedDoc,
  options: Mau09BulkExportOptions
): { fileName: string; rowCounts: Record<string, number>; hosoCount: number } {
  const { wb, fileName, rowCounts, hosoCount } = buildMau09EditExcelWorkbook(doc, options);
  XLSX.writeFile(wb, fileName);
  return { fileName, rowCounts, hosoCount };
}

function cellToXmlString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Number.isInteger(val) ? val.toFixed(0) : String(val);
  }
  return String(val).trim();
}

function detectTableIdFromSheet(
  sheetName: string,
  headers: string[]
): Mau09EditableTableId | null {
  const sn = sheetName.trim().toLowerCase();
  if (IGNORED_SHEET_NAMES.has(sn)) return null;
  if (sn === 'xml1' || sn.startsWith('xml1_') || sn.startsWith('xml1 ') || sn.startsWith('bang1') || sn.startsWith('bảng 1')) {
    return 'XML1';
  }
  if (sn === 'xml2' || sn.startsWith('xml2_') || sn.startsWith('xml2 ') || sn.startsWith('bang2') || sn.startsWith('bảng 2')) {
    return 'XML2';
  }
  if (sn === 'xml3' || sn.startsWith('xml3_') || sn.startsWith('xml3 ') || sn.startsWith('bang3') || sn.startsWith('bảng 3')) {
    return 'XML3';
  }

  const hSet = new Set(headers.map(h => h.trim().toUpperCase()));
  if (hSet.has('MA_THUOC') || hSet.has('TEN_THUOC')) return 'XML2';
  if (hSet.has('MA_DICH_VU') || hSet.has('MA_VAT_TU') || hSet.has('MA_MAY')) return 'XML3';
  if (hSet.has('MA_BENH_CHINH') || hSet.has('NGAY_VAO') || hSet.has('MA_LOAI_KCB')) return 'XML1';
  return null;
}

/**
 * So sánh giá trị gốc vs giá trị đọc từ Excel.
 * Chống báo lệch giả (false diff) cho các cột số/tiền (vd "332000.000" == "332000", "1.000" == "1").
 */
export function valuesDifferForMau09(
  field: string,
  origRaw: string,
  editedRaw: string
): boolean {
  const orig = String(origRaw ?? '').trim();
  const edited = String(editedRaw ?? '').trim();
  if (orig === edited) return false;

  if (NUMERIC_DIFF_FIELDS.has(field) && orig !== '' && edited !== '') {
    const nOrig = Number(orig.replace(/,/g, '.'));
    const nEdited = Number(edited.replace(/,/g, '.'));
    if (Number.isFinite(nOrig) && Number.isFinite(nEdited) && Math.abs(nOrig - nEdited) < 1e-9) {
      return false;
    }
  }
  return true;
}

function makeLightMau09Id(hosoIndex: number, maLk: string): string {
  const safeLk = (maLk || String(hosoIndex)).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `mau09_${hosoIndex}_${safeLk}`;
}

/**
 * Import 1 hoặc nhiều file Excel đã chỉnh sửa (XML1 / XML2 / XML3), tự so sánh với dữ liệu XML gốc đang mở
 * và sinh các bản ghi Mau09BhRecord siêu nhẹ (hiệu năng cao cho 2.000+ hồ sơ).
 */
export function importEditedExcelBuffersToMau09Records(
  doc: Xml3176ParsedDoc,
  files: Array<{ name: string; data: ArrayBuffer | Uint8Array }>,
  options: Mau09BulkImportOptions = {}
): Mau09BulkImportResult {
  const stats: Mau09BulkImportStats = {
    filesProcessed: 0,
    sheetsProcessed: [],
    scannedRows: 0,
    matchedRows: 0,
    unmatchedRows: 0,
    adjustedHosoCount: 0,
    xml1Changes: 0,
    xml2Changes: 0,
    xml3Changes: 0,
    withdrawCount: 0,
    normalizedSttCount: 0,
    reasonRowsFromExcel: 0,
    warnings: [],
  };

  const normalizeSttPerPatient = options.normalizeSttPerPatient !== false;

  // Đánh chỉ mục O(N) cho XML1, XML2, XML3
  const xml1ByMaLk = new Map<string, Xml3176Row>();
  const xml1ByHosoIndex = new Map<number, Xml3176Row>();
  for (const r of doc.tables.XML1) {
    xml1ByHosoIndex.set(r.hosoIndex, r);
    const maLk = (r.fields.MA_LK || '').trim();
    if (maLk && !xml1ByMaLk.has(maLk)) {
      xml1ByMaLk.set(maLk, r);
    }
  }

  const buildCostIndex = (tableId: 'XML2' | 'XML3') => {
    const primary = new Map<string, Xml3176Row>();
    const primaryBySeq = new Map<string, Xml3176Row>();
    const fallback = new Map<string, Xml3176Row[]>();
    const rowMetaByRowId = new Map<
      string,
      { sttXml: string; rawSttXml: string; seqSttXml: string; wasNormalized: boolean }
    >();

    // Gom theo từng MA_LK (dự phòng hosoIndex nếu thiếu MA_LK) để luôn đánh STT_XML 1..N riêng từng hồ sơ
    const groupedByPatient = new Map<string, Xml3176Row[]>();
    for (const r of doc.tables[tableId] || []) {
      const f = r.fields || {};
      const patientKey = (
        f.MA_LK ||
        xml1ByHosoIndex.get(r.hosoIndex)?.fields.MA_LK ||
        String(r.hosoIndex)
      ).trim();
      const list = groupedByPatient.get(patientKey);
      if (list) list.push(r);
      else groupedByPatient.set(patientKey, [r]);
    }

    for (const [patientKey, rowsInPatient] of groupedByPatient.entries()) {
      for (let i = 0; i < rowsInPatient.length; i++) {
        const r = rowsInPatient[i];
        const f = r.fields || {};
        const meta = resolvePerPatientSttXml(rowsInPatient, i, normalizeSttPerPatient);
        rowMetaByRowId.set(r.rowId, meta);

        const maLk = (f.MA_LK || xml1ByHosoIndex.get(r.hosoIndex)?.fields.MA_LK || patientKey).trim();
        if (maLk) {
          primary.set(`${maLk}|${meta.rawSttXml}`, r);
          primaryBySeq.set(`${maLk}|${meta.seqSttXml}`, r);
        }

        const code =
          tableId === 'XML2'
            ? (f.MA_THUOC || '').trim()
            : (f.MA_DICH_VU || f.MA_VAT_TU || '').trim();
        const ngayYlNorm = normalizeTo12DigitDateTime(f.NGAY_YL || f.NGAY_TH_YL || '');
        if (maLk && code) {
          const fbKey = `${maLk}|${ngayYlNorm}|${code}`;
          const arr = fallback.get(fbKey);
          if (arr) arr.push(r);
          else fallback.set(fbKey, [r]);
        }
      }
    }
    return { primary, primaryBySeq, fallback, rowMetaByRowId };
  };

  const costIndices = {
    XML2: buildCostIndex('XML2'),
    XML3: buildCostIndex('XML3'),
  };

  const importedTables = new Set<Mau09EditableTableId>();
  const xml1DcByHoso = new Map<number, Mau09Xml1DcItem[]>();
  const dscpByHoso = new Map<number, Mau09ChiPhiItem[]>();
  const withdrawHosoSet = new Set<number>();
  const xinYKienHosoSet = new Set<number>();
  const xml1IdOverrideByHoso = new Map<number, string>();
  const touchedHosoSet = new Set<number>();

  const defaultReason = (options.defaultReason || '').trim();
  const seenFallbackConsume = new Map<string, number>();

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

      // Tự tìm dòng tiêu đề trong 5 dòng đầu (phòng trường hợp người dùng có dòng tiêu đề phụ phía trên)
      let headerRowIdx = 0;
      let rawHeaders: string[] = (aoa[0] || []).map(h => resolveCanonicalHeader(cellToXmlString(h)));
      const scanLimit = Math.min(5, aoa.length);
      for (let hr = 0; hr < scanLimit; hr++) {
        const candidateHeaders = (aoa[hr] || []).map(h =>
          resolveCanonicalHeader(cellToXmlString(h))
        );
        if (candidateHeaders.includes('MA_LK')) {
          headerRowIdx = hr;
          rawHeaders = candidateHeaders;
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

      const maLkCols = headerIndicesByKey.get('MA_LK');
      if (!maLkCols || maLkCols.length === 0) {
        stats.warnings.push(
          `Sheet "${sheetName}" (${tableId}) trong "${file.name}" thiếu cột khóa MA_LK — đã bỏ qua.`
        );
        continue;
      }
      const maLkCol = maLkCols[0];

      importedTables.add(tableId);
      stats.sheetsProcessed.push(`${file.name} › ${sheetName} (${tableId})`);
      const knownFields = KNOWN_FIELDS_BY_TABLE[tableId];

      // Trả về giá trị không rỗng đầu tiên nếu sheet có nhiều cột trùng alias (VD: cả LYDO_DIEUCHINH và "Lý do điều chỉnh")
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

      const diffableCols: Array<{ col: string; idx: number }> = [];
      for (let i = 0; i < rawHeaders.length; i++) {
        const col = rawHeaders[i];
        if (!col) continue;
        if (COMMON_META_COLS.has(col)) continue;
        if (col === 'STT') continue;
        if (tableId !== 'XML1' && col === 'HO_TEN') continue;
        diffableCols.push({ col, idx: i });
      }

      for (let rIdx = headerRowIdx + 1; rIdx < aoa.length; rIdx++) {
        const row = aoa[rIdx];
        if (!row || row.length === 0) continue;
        const maLk = cellToXmlString(row[maLkCol]);
        if (!maLk) continue;
        stats.scannedRows++;

        const rowReason = getVal(row, 'LYDO_DIEUCHINH') || getVal(row, 'LYDO_TUCHOI');
        const rowTrangThai = getVal(row, 'TRANGTHAI_09');

        if (tableId === 'XML1') {
          const origRow = xml1ByMaLk.get(maLk);
          if (!origRow) {
            stats.unmatchedRows++;
            continue;
          }
          stats.matchedRows++;
          const hIdx = origRow.hosoIndex;
          const rowXml1Id = getVal(row, 'XML1_ID');
          if (rowXml1Id) {
            xml1IdOverrideByHoso.set(hIdx, rowXml1Id);
          }

          if (rowTrangThai === '1') {
            withdrawHosoSet.add(hIdx);
            touchedHosoSet.add(hIdx);
            stats.withdrawCount++;
            continue;
          }
          if (rowTrangThai === '4') {
            xinYKienHosoSet.add(hIdx);
          }

          let list = xml1DcByHoso.get(hIdx);
          let xml1RowHadChange = false;
          for (const { col, idx } of diffableCols) {
            const hasField = Object.prototype.hasOwnProperty.call(origRow.fields, col);
            if (!hasField && !knownFields.has(col)) continue;
            const origVal = String(origRow.fields[col] ?? '').trim();
            const excelVal = idx < row.length ? cellToXmlString(row[idx]) : '';
            if (!valuesDifferForMau09(col, origVal, excelVal)) continue;

            if (!list) {
              list = [];
              xml1DcByHoso.set(hIdx, list);
            }
            list.push({
              STT: list.length + 1,
              TRUONG_TT_GOC: col,
              TT_GOC: origVal,
              TRUONG_TT_DIEUCHINH: col,
              TT_DIEUCHINH: excelVal,
              LYDO_DIEUCHINH: rowReason || defaultReason || `Điều chỉnh chỉ tiêu ${col}`,
            });
            xml1RowHadChange = true;
            touchedHosoSet.add(hIdx);
            stats.xml1Changes++;
          }
          if (xml1RowHadChange && rowReason) stats.reasonRowsFromExcel++;
          continue;
        }

        // XML2 / XML3
        const stt = getVal(row, 'STT');
        const idxBundle = costIndices[tableId];
        // Ưu tiên khớp theo chế độ STT đang chọn (mặc định 1..N riêng từng bệnh nhân, dự phòng STT gốc file XML lô)
        let origRow = stt
          ? normalizeSttPerPatient
            ? idxBundle.primaryBySeq.get(`${maLk}|${stt}`) || idxBundle.primary.get(`${maLk}|${stt}`)
            : idxBundle.primary.get(`${maLk}|${stt}`) || idxBundle.primaryBySeq.get(`${maLk}|${stt}`)
          : undefined;
        if (!origRow) {
          const code =
            tableId === 'XML2'
              ? getVal(row, 'MA_THUOC')
              : getVal(row, 'MA_DICH_VU') || getVal(row, 'MA_VAT_TU');
          const ngayYlNorm = normalizeTo12DigitDateTime(
            getVal(row, 'NGAY_YL') || getVal(row, 'NGAY_TH_YL')
          );
          if (code) {
            const fbKey = `${maLk}|${ngayYlNorm}|${code}`;
            const candidates = idxBundle.fallback.get(fbKey);
            if (candidates && candidates.length > 0) {
              const usedCount = seenFallbackConsume.get(fbKey) || 0;
              origRow = candidates[Math.min(usedCount, candidates.length - 1)];
              seenFallbackConsume.set(fbKey, usedCount + 1);
            }
          }
        }
        if (!origRow) {
          stats.unmatchedRows++;
          continue;
        }
        stats.matchedRows++;

        const hIdx = origRow.hosoIndex;
        const soBangXml = tableId === 'XML2' ? '2' : '3';
        const origFields = origRow.fields || {};
        const rowIdCp = getVal(row, 'ID_CP') || (origFields.ID_CP || origFields.ID_CHIPHI || '').trim();
        const rawTuChoi = getVal(row, 'TUCHOI');
        const cleanTuChoi = rawTuChoi === '0' ? '' : rawTuChoi;
        const origNgayYl =
          normalizeTo12DigitDateTime(
            origFields.NGAY_YL ||
              origFields.NGAY_TH_YL ||
              xml1ByHosoIndex.get(hIdx)?.fields.NGAY_VAO ||
              ''
          ) || (origFields.NGAY_YL || '').trim();
        const sttMeta = idxBundle.rowMetaByRowId.get(origRow.rowId) || {
          sttXml: (origFields.STT || stt || '1').trim(),
          rawSttXml: (origFields.STT || stt || '1').trim(),
          seqSttXml: (stt || '1').trim(),
          wasNormalized: false,
        };
        const sttXml = sttMeta.sttXml;

        if (rowTrangThai === '1') {
          const keyField = tableId === 'XML2' ? 'TEN_THUOC' : 'TEN_DICH_VU';
          const effectiveReason =
            rowReason || defaultReason || 'Thu hồi chi phí đề nghị thanh toán';
          let list = dscpByHoso.get(hIdx);
          if (!list) {
            list = [];
            dscpByHoso.set(hIdx, list);
          }
          list.push({
            STT: list.length + 1,
            SOBANG_XML: soBangXml,
            ID_CP: rowIdCp,
            STT_XML: sttXml,
            rawSttXml: sttMeta.rawSttXml,
            seqSttXml: sttMeta.seqSttXml,
            NGAY_YL: origNgayYl,
            TRANGTHAI: '1',
            TRUONG_TT_GOC: keyField,
            TT_GOC: String(origFields[keyField] ?? origFields.THANH_TIEN_BV ?? '').trim(),
            LYDO: effectiveReason,
            TUCHOI: cleanTuChoi,
            TRUONG_TT_DIEUCHINH: keyField,
            TT_DIEUCHINH: '0',
            LYDO_DIEUCHINH: effectiveReason,
          });
          if (sttMeta.wasNormalized) stats.normalizedSttCount++;
          if (rowReason) stats.reasonRowsFromExcel++;
          touchedHosoSet.add(hIdx);
          stats.withdrawCount++;
          continue;
        }

        const changedFields: Array<{ col: string; origVal: string; excelVal: string }> = [];
        for (const { col, idx } of diffableCols) {
          const hasField = Object.prototype.hasOwnProperty.call(origFields, col);
          if (!hasField && !knownFields.has(col)) continue;
          const origVal = String(origFields[col] ?? '').trim();
          const excelVal = idx < row.length ? cellToXmlString(row[idx]) : '';
          if (!valuesDifferForMau09(col, origVal, excelVal)) continue;
          changedFields.push({ col, origVal, excelVal });
        }

        if (changedFields.length === 0) continue;

        // Gom các trường đơn giá / thành tiền liên đới trên cùng 1 dòng chi phí giống compileMau09Adjustments
        const nonMoneyChanges = changedFields.filter(c => !COUPLED_MONEY_SET.has(c.col));
        const moneyChanges = changedFields.filter(c => COUPLED_MONEY_SET.has(c.col));
        const finalChanges = [...nonMoneyChanges];
        if (moneyChanges.length === 1) {
          finalChanges.push(moneyChanges[0]);
        } else if (moneyChanges.length > 1) {
          const picked =
            COUPLED_MONEY_PRIORITY.map(p => moneyChanges.find(m => m.col === p)).find(Boolean) ||
            moneyChanges[0];
          if (picked) finalChanges.push(picked);
        }

        let list = dscpByHoso.get(hIdx);
        if (!list) {
          list = [];
          dscpByHoso.set(hIdx, list);
        }
        const cpTrangThai = rowTrangThai === '4' ? '4' : '2';

        for (const ch of finalChanges) {
          const effectiveReason =
            rowReason || defaultReason || `Điều chỉnh chỉ tiêu ${ch.col}`;
          list.push({
            STT: list.length + 1,
            SOBANG_XML: soBangXml,
            ID_CP: rowIdCp,
            STT_XML: sttXml,
            rawSttXml: sttMeta.rawSttXml,
            seqSttXml: sttMeta.seqSttXml,
            NGAY_YL: origNgayYl,
            TRANGTHAI: cpTrangThai,
            TRUONG_TT_GOC: ch.col,
            TT_GOC: ch.origVal,
            LYDO: effectiveReason,
            TUCHOI: cleanTuChoi,
            TRUONG_TT_DIEUCHINH: ch.col,
            TT_DIEUCHINH: ch.excelVal,
            LYDO_DIEUCHINH: effectiveReason,
          });
          if (sttMeta.wasNormalized) stats.normalizedSttCount++;
          if (tableId === 'XML2') stats.xml2Changes++;
          else stats.xml3Changes++;
        }
        if (rowReason) stats.reasonRowsFromExcel++;
        touchedHosoSet.add(hIdx);
      }
    }
  }

  // Merge với các hồ sơ Mẫu 09/BH hiện có
  const existingByHoso = new Map<number, Mau09BhRecord>();
  const existingByMaLk = new Map<string, Mau09BhRecord>();
  const mergedList: Mau09BhRecord[] = [];
  for (const r of options.existingRecords || []) {
    mergedList.push(r);
    existingByHoso.set(r.hosoIndex, r);
    if (r.ttXml1.MA_LK) existingByMaLk.set(r.ttXml1.MA_LK.trim(), r);
  }

  const importedSoBangSet = new Set<string>();
  if (importedTables.has('XML2')) importedSoBangSet.add('2');
  if (importedTables.has('XML3')) importedSoBangSet.add('3');

  const touchedRecordIds: string[] = [];
  const today = getTodayYyyyMmDd();
  const nowIso = new Date().toISOString();
  const sortedTouched = Array.from(touchedHosoSet).sort((a, b) => a - b);

  for (const hIdx of sortedTouched) {
    const xml1Row = xml1ByHosoIndex.get(hIdx);
    const f1 = xml1Row?.fields || {};
    const maLk = (f1.MA_LK || '').trim();
    const existing = existingByHoso.get(hIdx) || (maLk ? existingByMaLk.get(maLk) : undefined);

    const newXml1Dc = xml1DcByHoso.get(hIdx) || [];
    const newDscpDc = dscpByHoso.get(hIdx) || [];

    const mergedXml1Dc: Mau09Xml1DcItem[] = (
      importedTables.has('XML1')
        ? newXml1Dc
        : existing?.dsXml1Dc || []
    ).map((item, i) => ({ ...item, STT: i + 1 }));

    const keptExistingDscp = (existing?.dscpDc || []).filter(
      cp => !importedSoBangSet.has(cp.SOBANG_XML)
    );
    const mergedDscpDc: Mau09ChiPhiItem[] = [...keptExistingDscp, ...newDscpDc].map(
      (item, i) => ({ ...item, STT: i + 1 })
    );

    const namQt = (f1.NAM_QT || '').trim();
    const thangQt = (f1.THANG_QT || '').trim();
    const ngayRaNorm = normalizeTo12DigitDateTime(f1.NGAY_RA || '');
    const kyQt =
      namQt && thangQt
        ? `${namQt}${thangQt.padStart(2, '0')}`
        : ngayRaNorm.length >= 6
        ? ngayRaNorm.slice(0, 6)
        : today.slice(0, 6);

    const trangThai = withdrawHosoSet.has(hIdx)
      ? '1'
      : xinYKienHosoSet.has(hIdx)
      ? '4'
      : existing?.ttXml1.TRANGTHAI === '4'
      ? '4'
      : '2';

    const nextRec: Mau09BhRecord = {
      id: existing?.id || makeLightMau09Id(hIdx, maLk),
      hosoIndex: hIdx,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      ttMau: {
        MAU_SO: '09/BH',
        MA_CSKCB: (
          existing?.ttMau.MA_CSKCB ||
          options.maCskcb ||
          f1.MA_CSKCB ||
          doc.maCskcb ||
          '48225'
        ).trim(),
        NGUOILAPBIEU: (
          options.nguoiLapBieu ||
          existing?.ttMau.NGUOILAPBIEU ||
          'NGƯỜI LẬP BIỂU'
        ).trim(),
        THUTRUONG_DV: (
          options.thuTruongDv ||
          existing?.ttMau.THUTRUONG_DV ||
          'THỦ TRƯỞNG ĐƠN VỊ'
        ).trim(),
        NGAYTHANGNAM: today,
      },
      ttXml1: {
        XML1_ID: (
          xml1IdOverrideByHoso.get(hIdx) ||
          existing?.ttXml1.XML1_ID ||
          f1.XML1_ID ||
          ''
        ).trim(),
        MA_LK: maLk,
        MA_BN: (f1.MA_BN || existing?.ttXml1.MA_BN || '').trim(),
        HO_TEN: (f1.HO_TEN || existing?.ttXml1.HO_TEN || '').trim(),
        MA_THE: (f1.MA_THE_BHYT || f1.MA_THE || existing?.ttXml1.MA_THE || '').trim(),
        NGAY_VAO: normalizeTo12DigitDateTime(f1.NGAY_VAO || existing?.ttXml1.NGAY_VAO || ''),
        NGAY_RA: normalizeTo12DigitDateTime(f1.NGAY_RA || existing?.ttXml1.NGAY_RA || ''),
        KY_QT: kyQt,
        TRANGTHAI: trangThai,
      },
      // Giữ mảng draft rỗng để tối ưu bộ nhớ & tốc độ khi import 2.000+ hồ sơ;
      // chỉ hydrate đầy đủ khi người dùng bấm "Sửa 09/BH" trên 1 hồ sơ cụ thể.
      xml1FieldsDraft: [],
      costRowsDraft: [],
      dsXml1Dc: mergedXml1Dc,
      dscpDc: mergedDscpDc,
      isSigned: false,
      signedXml: undefined,
      signerSubject: undefined,
      signingTime: undefined,
      submitStatus: 'PENDING',
    };

    if (existing) {
      const pos = mergedList.findIndex(x => x.id === existing.id);
      if (pos >= 0) mergedList[pos] = nextRec;
      else mergedList.push(nextRec);
    } else {
      mergedList.push(nextRec);
    }
    touchedRecordIds.push(nextRec.id);
  }

  stats.adjustedHosoCount = touchedRecordIds.length;
  return { records: mergedList, touchedRecordIds, stats };
}

/**
 * Hydrate đầy đủ xml1FieldsDraft / costRowsDraft cho 1 bản ghi Mau09BhRecord siêu nhẹ
 * (tạo bởi Import Excel hàng loạt) khi người dùng bấm "Sửa 09/BH" để chỉnh tay trong Modal.
 */
export function hydrateMau09RecordForEdit(
  doc: Xml3176ParsedDoc,
  rec: Mau09BhRecord,
  normalizeSttPerPatient = true
): Mau09BhRecord {
  if (rec.xml1FieldsDraft.length > 0 || rec.costRowsDraft.length > 0) {
    return JSON.parse(JSON.stringify(rec));
  }

  const hydrated = createMau09DraftFromHoso(doc, rec.hosoIndex, {
    maCskcb: rec.ttMau.MA_CSKCB,
    nguoiLapBieu: rec.ttMau.NGUOILAPBIEU,
    thuTruongDv: rec.ttMau.THUTRUONG_DV,
    trangThai: rec.ttXml1.TRANGTHAI,
    normalizeSttPerPatient,
  });

  hydrated.id = rec.id;
  hydrated.createdAt = rec.createdAt;
  hydrated.updatedAt = rec.updatedAt;
  hydrated.ttMau = { ...rec.ttMau };
  hydrated.ttXml1 = { ...rec.ttXml1 };
  hydrated.dsXml1Dc = rec.dsXml1Dc.map(x => ({ ...x }));
  hydrated.dscpDc = rec.dscpDc.map(x => ({ ...x }));
  hydrated.isSigned = rec.isSigned;
  hydrated.signedXml = rec.signedXml;
  hydrated.signerSubject = rec.signerSubject;
  hydrated.signingTime = rec.signingTime;
  hydrated.submitStatus = rec.submitStatus;
  hydrated.maGiaoDich = rec.maGiaoDich;
  hydrated.submitTime = rec.submitTime;
  hydrated.submitMessage = rec.submitMessage;

  // Áp các thay đổi XML1 vào xml1FieldsDraft
  for (const dc of rec.dsXml1Dc) {
    const fieldName = dc.TRUONG_TT_DIEUCHINH || dc.TRUONG_TT_GOC;
    const f = hydrated.xml1FieldsDraft.find(
      item => item.field === fieldName || item.field === dc.TRUONG_TT_GOC
    );
    if (f) {
      f.ttGoc = dc.TT_GOC;
      f.ttDieuChinh = dc.TT_DIEUCHINH;
      f.lyDoDieuChinh = dc.LYDO_DIEUCHINH;
    }
  }

  // Áp các thay đổi chi phí XML2/XML3/... vào costRowsDraft
  for (const cp of rec.dscpDc) {
    const cpNgayNorm = normalizeTo12DigitDateTime(cp.NGAY_YL || '');
    let row = hydrated.costRowsDraft.find(
      r =>
        r.soBangXml === cp.SOBANG_XML &&
        (r.sttXml.trim() === cp.STT_XML.trim() ||
          (cp.seqSttXml && r.sttXml.trim() === cp.seqSttXml.trim()) ||
          (cp.rawSttXml && r.sttXml.trim() === cp.rawSttXml.trim()))
    );
    if (!row && cpNgayNorm) {
      row = hydrated.costRowsDraft.find(
        r =>
          r.soBangXml === cp.SOBANG_XML &&
          normalizeTo12DigitDateTime(r.ngayYl) === cpNgayNorm
      );
    }
    if (!row) continue;

    if (cp.STT_XML.trim()) row.sttXml = cp.STT_XML.trim();
    if (cp.rawSttXml) row.rawSttXml = cp.rawSttXml;
    if (cp.seqSttXml) row.seqSttXml = cp.seqSttXml;
    if (cp.ID_CP) row.idCp = cp.ID_CP;
    if (cp.TUCHOI) row.tuChoi = cp.TUCHOI;
    if (cp.LYDO) row.lyDoTuChoi = cp.LYDO;
    if (cp.TRANGTHAI) row.trangThai = cp.TRANGTHAI;

    if (cp.TRANGTHAI === '1') {
      row.withdrawEntireRow = true;
      row.withdrawReason = cp.LYDO_DIEUCHINH || cp.LYDO;
    } else {
      const fieldName = cp.TRUONG_TT_DIEUCHINH || cp.TRUONG_TT_GOC;
      const fd = row.fieldDrafts.find(
        item => item.field === fieldName || item.field === cp.TRUONG_TT_GOC
      );
      if (fd) {
        fd.ttGoc = cp.TT_GOC;
        fd.ttDieuChinh = cp.TT_DIEUCHINH;
        fd.lyDoDieuChinh = cp.LYDO_DIEUCHINH;
      }
    }
  }

  return hydrated;
}

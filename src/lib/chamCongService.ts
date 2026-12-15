import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { decodeBase64Utf8, parseXml3176, XmlStandardVersion } from './xml3176Service';

export type ChamCongRole = 'BS_CHI_DINH' | 'NV_THUC_HIEN';
export type ChamCongRoleFilter = 'ALL' | 'BS_CHI_DINH' | 'NV_THUC_HIEN';
export type PatientPaymentType = 'BHYT' | 'VIEN_PHI';
export type PatientPaymentFilter = 'ALL' | 'BHYT' | 'VIEN_PHI';
export type DayShiftMode = 'OFF_DAY' | 'MORNING_ONLY' | 'AFTERNOON_ONLY' | 'FULL_WORKDAY';
export type SaturdayMode = DayShiftMode;

export interface OfficeHoursConfig {
  morningStart: string;     // HH:mm (24h), VD: "07:00"
  morningEnd: string;       // HH:mm (24h), VD: "11:30"
  afternoonStart: string;   // HH:mm (24h), VD: "13:30"
  afternoonEnd: string;     // HH:mm (24h), VD: "17:00"
  lunchIsOvertime: boolean; // false = 07:00-17:00 trong ngày HC không báo ngoài giờ trưa; true = tính riêng khung nghỉ trưa là ngoài giờ
  saturdayMode: SaturdayMode;
  sundayMode?: DayShiftMode;
  sundayIsOvertime: boolean;
  workDays?: number[];      // Các ngày làm giờ hành chính trong tuần (0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7)
}

export const DEFAULT_OFFICE_HOURS: OfficeHoursConfig = {
  morningStart: '07:00',
  morningEnd: '11:30',
  afternoonStart: '13:30',
  afternoonEnd: '17:00',
  lunchIsOvertime: false,
  saturdayMode: 'MORNING_ONLY',
  sundayMode: 'OFF_DAY',
  sundayIsOvertime: true,
  workDays: [1, 2, 3, 4, 5, 6],
};

export interface StaffDirectoryItem {
  maNv: string;
  tenNhanVien: string;
  cmt: string;
  trinhDo: string;
  chucDanh: string;
  chucVu: string;
  cchn: string;       // Chứng chỉ hành nghề (chuẩn hóa bỏ xuống dòng/khoảng trắng thừa)
  isDoctor: boolean;  // Nhận diện Bác sĩ từ Chức danh / Trình độ
}

export interface RawAttendanceEvent {
  staffCode: string;
  role: ChamCongRole;
  eventType: 'YL' | 'TH_YL' | 'KQ';
  sourceKind?: 'XML3' | 'XML2';
  dateKey: string;       // YYYY-MM-DD
  monthKey: string;      // YYYY-MM
  dayOfMonth: number;    // 1..31
  minuteOfDay: number;   // 0..1439
  timeStr: string;       // HH:mm
  maLk: string;
  maKhoa: string;
  tenDichVu: string;
  doiTuong?: PatientPaymentType;
  sourceFile: string;
}

export const PRIMARY_DVKT_GROUPS: Array<{ code: string; name: string }> = [
  { code: '1', name: 'Xét nghiệm' },
  { code: '2', name: 'Chẩn đoán hình ảnh' },
  { code: '3', name: 'Thăm dò chức năng' },
  { code: '13', name: 'Công khám' },
  { code: '18', name: 'Thủ thuật' },
  { code: '8', name: 'Phẫu thuật' },
];

const EXTRA_DVKT_GROUP_NAMES: Record<string, string> = {
  '4': 'Thuốc trong danh mục BHYT',
  '5': 'Thuốc điều trị ung thư, chống thải ghép ngoài DM',
  '6': 'Thuốc thanh toán theo tỷ lệ',
  '7': 'Máu và chế phẩm máu',
  '9': 'DVKT thanh toán theo tỷ lệ',
  '10': 'Vật tư y tế trong danh mục BHYT',
  '11': 'VTYT thanh toán theo tỷ lệ',
  '12': 'Vận chuyển người bệnh',
  '14': 'Ngày giường bệnh điều trị ban ngày',
  '15': 'Ngày giường bệnh nội trú',
  '16': 'Ngày giường lưu',
  '17': 'Gói dịch vụ y tế',
};

export function normalizeDvktGroupCode(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d+(?:\.0+)?$/.test(s)) {
    return String(parseInt(s, 10));
  }
  return s;
}

export function getDvktGroupName(maNhom: string): string {
  const code = normalizeDvktGroupCode(maNhom);
  if (!code) return 'Chưa phân nhóm';
  const primary = PRIMARY_DVKT_GROUPS.find(g => g.code === code);
  if (primary) return primary.name;
  if (EXTRA_DVKT_GROUP_NAMES[code]) return EXTRA_DVKT_GROUP_NAMES[code];
  return `Nhóm ${code}`;
}

export interface RawDvktRecord {
  staffCode: string;
  role: ChamCongRole;
  monthKey: string;      // YYYY-MM
  dateKey: string;       // YYYY-MM-DD
  maLk: string;
  maKhoa: string;
  maNhom: string;
  tenNhom: string;
  maDichVu: string;
  tenDichVu: string;
  soLuong: number;
  donGiaBv: number;
  donGiaBh: number;
  thanhTienBv: number;
  thanhTienBh: number;
  tienBhtt: number;      // Tiền BHXH thanh toán (T_BHTT)
  tienBncct: number;
  tienBntt: number;
  doiTuong?: PatientPaymentType;
  sourceFile: string;
}

export interface DvktServiceItem {
  maDichVu: string;
  tenDichVu: string;
  maNhom: string;
  tenNhom: string;
  soLanThucHien: number; // Số dòng XML3 phát sinh
  tongSoLuong: number;   // Tổng cột SO_LUONG
  donGiaBv: number;
  donGiaBh: number;
  tongTienBv: number;
  tongTienBh: number;
  tongTienBhtt: number;
  tongTienBncct: number;
  tongTienBntt: number;
}

export interface PatientXml1Info {
  maLk: string;
  maBn: string;
  hoTen: string;
  ngaySinh: string;
  gioiTinh: string;
  diaChi: string;
  maTheBhyt: string;
  maDkbd?: string;
  ngayVao: string;
  ngayRa: string;
  maKhoa: string;
  maBenhChinh: string;
  chanDoanVao: string;
  chanDoanRv: string;
  tienNgoaiDs?: number;
  doiTuong?: PatientPaymentType;
  maLoaiKcb?: string;
  tTongChiBv?: number;
  tTongChiBh?: number;
  tThuoc?: number;
  tVtyt?: number;
  tBhtt?: number;
  tBntt?: number;
  tBncct?: number;
  caseMonthKey?: string; // YYYY-MM (NAM_QT/THANG_QT -> NGAY_RA -> NGAY_TTOAN -> NGAY_VAO)
  sourceFile: string;
}

export interface Xml4ClsRecord {
  maLk: string;
  maDichVu: string;
  maChiSo: string;
  tenChiSo: string;
  giaTri: string;
  donViDo: string;
  moTa: string;
  ketLuan: string;
  ngayKq: string;
  maBsDocKq: string;
  sourceFile: string;
}

export interface PatientDetailRevenueRow {
  maLk: string;
  maBn: string;
  hoTen: string;
  ngaySinh?: string;
  gioiTinh?: string;
  diaChi: string;
  maTheBhyt: string;
  maDkbd?: string;
  ngayVao: string;
  ngayRa: string;
  maBenhChinh?: string;
  chanDoanVao?: string;
  chanDoanRv?: string;
  ngayYl: string;         // YYYY-MM-DD
  ngayYlRaw?: string;     // Chuỗi NGAY_YL gốc từ XML3/XML2
  ngayThYlRaw?: string;   // Chuỗi NGAY_TH_YL gốc từ XML3
  ngayKqRaw?: string;     // Chuỗi NGAY_KQ gốc từ XML3
  ppVoCam?: string;       // PP_VO_CAM (nhóm 8, 18)
  maPttt?: string;        // MA_PTTT (loại phẫu thuật/thủ thuật)
  maPtttQt?: string;      // MA_PTTT_QT
  maMay?: string;         // MA_MAY (mã thiết bị / máy thực hiện DVKT trong XML3)
  monthKey: string;       // YYYY-MM
  loai: 'DVKT' | 'THUOC'; // XML3 hoặc XML2
  maNhom: string;
  tenNhom: string;
  maHang: string;         // MA_DICH_VU / MA_VAT_TU / MA_THUOC
  tenHang: string;        // TEN_DICH_VU / TEN_VAT_TU / TEN_THUOC
  donViTinh: string;      // DON_VI_TINH (mặc định 'Lần' cho DVKT nếu trống)
  soLuong: number;
  donGiaBv: number;
  donGiaBh: number;
  thanhTienBv: number;    // Tổng tiền BV
  thanhTienBh: number;    // Tổng tiền BH
  tienBhtt: number;       // Tiền BH thanh toán (T_BHTT)
  tienBntt: number;       // Tiền BN thanh toán (T_BNTT)
  tienBncct: number;      // Tiền BN cùng chi trả (T_BNCCT)
  tienNgoaiDs?: number;   // Chi phí ngoài quỹ định suất (T_NGOAIDS)
  maBacSi: string;
  nguoiThucHien: string;
  maKhoa: string;
  doiTuong?: PatientPaymentType;
  sourceFile: string;
}

export interface DvktGroupSummary {
  maNhom: string;
  tenNhom: string;
  soLoaiDvkt: number;
  soLan: number;
  tongSoLuong: number;
  tongTienBv: number;
  tongTienBh: number;
  tongTienBhtt: number;
  tongTienBntt: number;
  tongTienBncct: number;
}

export interface StaffDvktReport {
  staffCode: string;
  maNv: string;
  staffName: string;
  chucDanh: string;
  chucVu: string;
  isDoctor: boolean;
  inDirectory: boolean;
  role: ChamCongRole;
  departments: string[];
  tongSoLoaiDvkt: number;
  tongSoLan: number;
  tongSoLuong: number;
  tongTienBv: number;
  tongTienBh: number;
  tongTienBhtt: number;
  tongTienBncct: number;
  tongTienBntt: number;
  groupSummaries: DvktGroupSummary[];
  services: DvktServiceItem[];
}

export interface DvktReportResult {
  staffReports: StaffDvktReport[];
  groupSummaries: DvktGroupSummary[];
  availableGroups: Array<{ code: string; name: string; count: number }>;
  grandTotals: {
    totalStaff: number;
    totalServiceTypes: number;
    totalExecutions: number;
    totalQuantity: number;
    totalTienBv: number;
    totalTienBh: number;
    totalTienBhtt: number;
    totalTienBntt: number;
    totalTienBncct: number;
  };
}

export interface StaffRevenueRow {
  staffCode: string;
  maNv: string;
  staffName: string;
  chucDanh: string;
  role: ChamCongRole;
  xetNghiem: number;       // Nhóm 1
  cdha: number;            // Nhóm 2, 3 (Chẩn đoán hình ảnh & Thăm dò chức năng)
  congKham: number;        // Nhóm 13
  dvkt: number;            // Nhóm 18, 8 & các DVKT khác
  tienThuoc: number;       // Tiền thuốc (XML2) — chỉ cộng ở nhóm Bác sĩ chỉ định
  tongTienBv: number;      // Tổng tiền BV (XML3 + XML2)
  tongTien: number;        // Tổng tiền BH = xetNghiem + cdha + congKham + dvkt + tienThuoc
  tienBhThanhToan: number; // Tiền BH thanh toán (T_BHTT XML3 + XML2)
  tienBntt: number;        // Tiền BN thanh toán (T_BNTT XML3 + XML2)
  tienBncct: number;       // Tiền BN cùng chi trả (T_BNCCT XML3 + XML2)
}

export interface StaffRevenueTotals {
  xetNghiem: number;
  cdha: number;
  congKham: number;
  dvkt: number;
  tienThuoc: number;
  tongTienBv: number;
  tongTien: number;
  tienBhThanhToan: number;
  tienBntt: number;
  tienBncct: number;
}

export interface StaffRevenueSection {
  rows: StaffRevenueRow[];
  totals: StaffRevenueTotals;
}

export interface StaffRevenueReport {
  thucHien: StaffRevenueSection;
  chiDinh: StaffRevenueSection;
  hasDrugRevenue: boolean;
}

export interface RawDrugRecord {
  staffCode: string;
  monthKey: string;      // YYYY-MM
  dateKey: string;       // YYYY-MM-DD
  timeStr: string;       // HH:mm (Giờ YL)
  maLk: string;
  maKhoa: string;
  maNhom: string;
  tenNhom: string;
  maThuoc: string;
  tenThuoc: string;
  donViTinh: string;
  hamLuong: string;
  dangBaoChe: string;
  soLuong: number;
  donGia: number;
  thanhTienBv: number;
  thanhTienBh: number;
  tienBhtt: number;
  tienBncct: number;
  tienBntt: number;
  doiTuong?: PatientPaymentType;
  sourceFile: string;
}

export interface DrugItemSummary {
  maThuoc: string;
  tenThuoc: string;
  donViTinh: string;
  hamLuong: string;
  maNhom: string;
  tenNhom: string;
  soLanKe: number;
  soHoSo: number;
  tongSoLuong: number;
  donGia: number;
  tongTienBv: number;
  tongTienBh: number;
  tongTienBhtt: number;
  tongTienBncct: number;
  tongTienBntt: number;
}

export interface DoctorDrugReport {
  staffCode: string;
  maNv: string;
  staffName: string;
  chucDanh: string;
  chucVu: string;
  inDirectory: boolean;
  departments: string[];
  soHoSo: number;
  tongSoLoaiThuoc: number;
  tongSoLanKe: number;
  tongSoLuong: number;
  tongTienBv: number;
  tongTienBh: number;
  tongTienBhtt: number;
  tongTienBncct: number;
  tongTienBntt: number;
  drugs: DrugItemSummary[];
}

export interface DrugReportResult {
  doctorReports: DoctorDrugReport[];
  filteredRecords: RawDrugRecord[];
  availableMonths: string[];
  availableGroups: Array<{ code: string; name: string; count: number }>;
  grandTotals: {
    totalDoctors: number;
    totalCases: number;
    totalDrugTypes: number;
    totalPrescriptions: number;
    totalQuantity: number;
    totalTienBv: number;
    totalTienBh: number;
    totalTienBhtt: number;
    totalTienBntt: number;
    totalTienBncct: number;
  };
}

export interface DailyStaffRecord {
  key: string;             // `${staffCode}|${dateKey}`
  staffCode: string;       // Chứng chỉ hành nghề
  maNv: string;
  staffName: string;       // Tên nhân viên
  chucDanh: string;        // Chức danh (VD: Bác Sĩ, Cử nhân xét nghiệm...)
  trinhDo: string;
  chucVu: string;
  isDoctor: boolean;
  inDirectory: boolean;
  roles: ChamCongRole[];
  roleLabel: string;       // "BS chỉ định" | "NV thực hiện" | "BS chỉ định & NV thực hiện"
  departments: string[];
  dateKey: string;         // YYYY-MM-DD
  monthKey: string;        // YYYY-MM
  dayOfMonth: number;
  dayOfWeek: number;       // 0=CN, 1=T2..6=T7
  dayOfWeekLabel: string;  // "T2".."T7","CN"
  isWeekend: boolean;
  isSaturday: boolean;
  isSunday: boolean;
  firstMinute: number;
  lastMinute: number;
  firstTime: string;       // HH:mm
  lastTime: string;        // HH:mm
  morningRange: string;    // "07:16 - 11:20" hoặc ""
  afternoonRange: string;  // "13:35 - 16:50" hoặc ""
  totalMinutes: number;
  inOfficeMinutes: number;
  overtimeMinutes: number;
  ylCount: number;
  thCount: number;
  kqCount: number;
  hoSoCount: number;
  hasOvertime: boolean;
  statusType: 'IN_OFFICE' | 'HAS_OVERTIME' | 'WEEKEND_OVERTIME';
  statusLabel: string;
  overtimeRanges: string[];  // VD: ["06:40–07:00", "17:00–17:45"]
  overtimeNotes: string[];   // VD: ["03/12 (T5): 17:00–17:45 (Sau 17:00)"]
  eventsCount: number;
}

export interface StaffMonthlySummary {
  staffCode: string;       // Chứng chỉ hành nghề
  maNv: string;
  staffName: string;       // Tên nhân viên
  chucDanh: string;        // Chức danh / Bác sĩ
  trinhDo: string;
  chucVu: string;
  isDoctor: boolean;
  inDirectory: boolean;
  roles: ChamCongRole[];
  roleLabel: string;
  departments: string[];
  totalWorkDays: number;
  inOfficeOnlyDays: number;
  overtimeDays: number;
  weekendDays: number;
  workDatesList: string[];       // ["01/12", "03/12", ...]
  overtimeDetailsList: string[]; // ["07/12 (T7): 13:30–15:38", ...]
  earliestTime: string;
  latestTime: string;
  totalMinutes: number;
  inOfficeMinutes: number;
  overtimeMinutes: number;
  ylCount: number;
  thCount: number;
  kqCount: number;
  hoSoCount: number;
  dailyMap: Record<number, DailyStaffRecord>; // dayOfMonth -> DailyStaffRecord
  dailyByDate: Record<string, DailyStaffRecord>; // dateKey (YYYY-MM-DD) -> DailyStaffRecord
}

export interface AttendanceMatrixDay {
  dateKey: string; // YYYY-MM-DD
  year: number;
  month: number;   // 1..12
  day: number;     // 1..31
  dow: number;     // 0=CN..6=T7
  dowLabel: string;
  ddMm: string;    // dd/MM
  isWeekend: boolean;
  isSatSun: boolean;
}

export function normalizeCchnKey(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, '')
    .replace(/\s+/g, '')
    .trim()
    .toUpperCase();
}

export function parseHHMMToMinutes(hhmm: string, fallback: number): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function minutesToHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinutesAsHours(mins: number): string {
  if (!mins || mins <= 0) return '0g';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h}g`;
  return `${h}g${String(m).padStart(2, '0')}p`;
}

export function roundHours(mins: number): number {
  return Math.round((mins / 60) * 100) / 100;
}

export function formatRealDateTime(d = new Date()): {
  fullDateTime: string;
  dateOnly: string;
  fileStamp: string;
  vnSignDate: string;
} {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dd = pad(d.getDate());
  const mm = pad(d.getMonth() + 1);
  const yyyy = d.getFullYear();
  const hh = pad(d.getHours());
  const min = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return {
    fullDateTime: `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`,
    dateOnly: `${dd}/${mm}/${yyyy}`,
    fileStamp: `${dd}${mm}${yyyy}_${hh}${min}`,
    vnSignDate: `Ngày ${dd} tháng ${mm} năm ${yyyy}`,
  };
}

function stripDiacriticsUpper(str: string): string {
  return String(str || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

const BHXH_CHUC_DANH_NN_MAP: Record<string, string> = {
  '1': 'Bác sĩ',
  '2': 'Y sĩ',
  '3': 'Điều dưỡng',
  '4': 'Hộ sinh',
  '5': 'Kỹ thuật y',
  '6': 'Dinh dưỡng lâm sàng',
  '7': 'Cấp cứu viên ngoại viện',
  '8': 'Tâm lý lâm sàng',
  '9': 'Lương y',
  '10': 'Người có bài thuốc gia truyền',
  '11': 'Dược sĩ',
};

function mapBhxhChucDanhCode(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d+(?:\.0+)?$/.test(s)) {
    const code = String(parseInt(s, 10));
    return BHXH_CHUC_DANH_NN_MAP[code] || s;
  }
  return s;
}

/**
 * Đọc danh sách nhân viên từ mảng hàng Excel. Hỗ trợ cả:
 * - Mẫu chuẩn 7 cột: MÃ NV | Tên nhân viên | CMT Nhân viên | Trình độ | Chức danh | Chức vụ | Chứng chỉ hành nghề
 * - Mẫu xuất từ Cổng BHXH: HO_TEN | SO_DINH_DANH | CHUCDANH_NN | VI_TRI | MACCHN ... (chỉ trích xuất các cột chuẩn như cũ)
 * Không lưu vào localStorage (chỉ dùng trong phiên).
 */
export function extractStaffDirectoryFromSheetRows(rawRows: any[][]): StaffDirectoryItem[] {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return [];

  // Tìm dòng tiêu đề trong 10 dòng đầu
  let headerIdx = -1;
  let colMap = {
    maNv: -1,
    tenNhanVien: -1,
    cmt: -1,
    trinhDo: -1,
    chucDanh: -1,
    chucVu: -1,
    cchn: -1,
  };

  for (let i = 0; i < Math.min(10, rawRows.length); i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const norm = row.map(c => stripDiacriticsUpper(String(c || '')));

    const findCol = (preds: Array<(s: string) => boolean>) => {
      for (const pred of preds) {
        const idx = norm.findIndex(pred);
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const cCchn = findCol([
      s => s === 'MACCHN' || s === 'MA CCHN' || s === 'SO CCHN' || s === 'CCHN' || s === 'CHUNG CHI HANH NGHE',
      s => s.includes('CHUNG CHI HANH NGHE') || s.includes('GIAY PHEP HANH NGHE'),
      s => (s.includes('CCHN') || s.includes('GPHN')) && !s.includes('NGAY') && !s.includes('NOI'),
    ]);
    const cTen = findCol([
      s => s.includes('TEN NHAN VIEN') || s === 'HO TEN' || s.includes('HO TEN') || s.includes('HO VA TEN') || s === 'TEN',
    ]);

    if (cCchn >= 0 || cTen >= 0) {
      headerIdx = i;
      colMap = {
        maNv: findCol([s => s === 'MA NV' || s.includes('MA NHAN VIEN') || s === 'MANV']),
        tenNhanVien: cTen,
        cmt: findCol([s => s.includes('CMT') || s.includes('CCCD') || s.includes('CMND') || s.includes('SO DINH DANH') || s.includes('DINH DANH')]),
        trinhDo: findCol([s => s.includes('TRINH DO')]),
        chucDanh: findCol([s => s.includes('CHUC DANH') || s.includes('CHUCDANH')]),
        chucVu: findCol([s => s.includes('CHUC VU') || s === 'VI TRI' || s.includes('VI TRI')]),
        cchn: cCchn,
      };
      break;
    }
  }

  // Fallback nếu file đơn giản không có header chuẩn (2 cột: CCHN | Họ tên, hoặc 7 cột cố định)
  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  if (headerIdx < 0) {
    const first = rawRows[0] || [];
    if (first.length >= 7) {
      colMap = { maNv: 0, tenNhanVien: 1, cmt: 2, trinhDo: 3, chucDanh: 4, chucVu: 5, cchn: 6 };
    } else {
      colMap = { maNv: -1, tenNhanVien: 1, cmt: -1, trinhDo: -1, chucDanh: -1, chucVu: -1, cchn: 0 };
    }
  }

  const cleanText = (v: any) =>
    String(v ?? '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const cleanCchn = (v: any) =>
    String(v ?? '')
      .replace(/[\r\n\t]+/g, '')
      .replace(/\s+/g, '')
      .trim();

  const items: StaffDirectoryItem[] = [];
  const itemIdxByCchn = new Map<string, number>();

  for (let i = startRow; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!Array.isArray(r)) continue;
    const maNv = colMap.maNv >= 0 ? cleanText(r[colMap.maNv]) : '';
    const tenNhanVien = colMap.tenNhanVien >= 0 ? cleanText(r[colMap.tenNhanVien]) : '';
    const cmt = colMap.cmt >= 0 ? cleanText(r[colMap.cmt]) : '';
    const trinhDo = colMap.trinhDo >= 0 ? cleanText(r[colMap.trinhDo]) : '';
    const rawChucDanh = colMap.chucDanh >= 0 ? cleanText(r[colMap.chucDanh]) : '';
    const chucDanh = mapBhxhChucDanhCode(rawChucDanh);
    const chucVu = colMap.chucVu >= 0 ? cleanText(r[colMap.chucVu]) : '';
    const cchn = colMap.cchn >= 0 ? cleanCchn(r[colMap.cchn]) : '';

    if (!maNv && !tenNhanVien && !cchn) continue;

    const combinedRoleText = stripDiacriticsUpper(`${chucDanh} ${trinhDo}`);
    const isDoctor = combinedRoleText.includes('BAC SI') || combinedRoleText.includes('BAC SY') || /\bBS\b/.test(combinedRoleText);

    const normKey = cchn ? normalizeCchnKey(cchn) : '';
    if (normKey && itemIdxByCchn.has(normKey)) {
      const prevIdx = itemIdxByCchn.get(normKey)!;
      const prev = items[prevIdx];
      items[prevIdx] = {
        maNv: prev.maNv || maNv,
        tenNhanVien: prev.tenNhanVien || tenNhanVien,
        cmt: prev.cmt || cmt,
        trinhDo: prev.trinhDo || trinhDo,
        chucDanh: prev.chucDanh || chucDanh,
        chucVu: prev.chucVu || chucVu,
        cchn: prev.cchn || cchn,
        isDoctor: prev.isDoctor || isDoctor,
      };
      continue;
    }

    if (normKey) {
      itemIdxByCchn.set(normKey, items.length);
    }

    items.push({
      maNv,
      tenNhanVien,
      cmt,
      trinhDo,
      chucDanh,
      chucVu,
      cchn,
      isDoctor,
    });
  }

  return items;
}

export async function parseStaffDirectoryExcel(file: File): Promise<StaffDirectoryItem[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: false, defval: '' });
  return extractStaffDirectoryFromSheetRows(rawRows);
}

/**
 * Chuẩn hóa chuỗi ngày giờ XML3 (yyyyMMddHHmm, yyyyMMddHHmmss, dd/MM/yyyy HH:mm, yyyy-MM-dd HH:mm, Excel serial)
 */
export function parseXml3DateTime(raw: unknown): {
  dateKey: string;
  monthKey: string;
  dayOfMonth: number;
  minuteOfDay: number;
  timeStr: string;
} | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 100000) {
    const utcDays = Math.floor(raw - 25569);
    const frac = raw - Math.floor(raw);
    const d = new Date(utcDays * 86400 * 1000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const totalMins = Math.round(frac * 1440);
    const hh = Math.floor(totalMins / 60) % 24;
    const mm = totalMins % 60;
    return buildParsedDate(year, month, day, hh, mm);
  }

  const s = String(raw).trim();
  if (!s) return null;

  const digits = s.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 14) && (digits.startsWith('19') || digits.startsWith('20'))) {
    const year = Number(digits.slice(0, 4));
    const month = Number(digits.slice(4, 6));
    const day = Number(digits.slice(6, 8));
    const hh = Number(digits.slice(8, 10));
    const mm = Number(digits.slice(10, 12));
    return buildParsedDate(year, month, day, hh, mm);
  }

  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})/);
  if (dmy) {
    return buildParsedDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]), Number(dmy[4]), Number(dmy[5]));
  }

  const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[T\s]+(\d{1,2}):(\d{2})/);
  if (ymd) {
    return buildParsedDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]), Number(ymd[4]), Number(ymd[5]));
  }

  if (digits.length === 8 && (digits.startsWith('19') || digits.startsWith('20'))) {
    const year = Number(digits.slice(0, 4));
    const month = Number(digits.slice(4, 6));
    const day = Number(digits.slice(6, 8));
    return buildParsedDate(year, month, day, 0, 0);
  }

  const dmyDateOnly = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyDateOnly) {
    return buildParsedDate(Number(dmyDateOnly[3]), Number(dmyDateOnly[2]), Number(dmyDateOnly[1]), 0, 0);
  }

  const ymdDateOnly = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymdDateOnly) {
    return buildParsedDate(Number(ymdDateOnly[1]), Number(ymdDateOnly[2]), Number(ymdDateOnly[3]), 0, 0);
  }

  return null;
}

function buildParsedDate(year: number, month: number, day: number, hh: number, mm: number) {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const mmStr = String(month).padStart(2, '0');
  const ddStr = String(day).padStart(2, '0');
  const hhStr = String(hh).padStart(2, '0');
  const minStr = String(mm).padStart(2, '0');
  return {
    dateKey: `${year}-${mmStr}-${ddStr}`,
    monthKey: `${year}-${mmStr}`,
    dayOfMonth: day,
    minuteOfDay: hh * 60 + mm,
    timeStr: `${hhStr}:${minStr}`,
  };
}

function extractDateKeyFromRaw(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = parseXml3DateTime(s);
  return parsed?.dateKey || '';
}

function formatYmdToVnDate(ymd: string): string {
  const parts = String(ymd || '').split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Trả về chuỗi khoảng ngày từ ngày vào viện sớm nhất đến ngày ra viện muộn nhất
 * của tập hồ sơ (VD: " (Vào viện 20/10/2026 – Ra viện 30/11/2026)"), hoặc fallback
 * theo dateKey nếu dữ liệu nguồn không có XML1.
 */
export function formatAdmissionDischargeRangeLabel(params: {
  patients?: PatientXml1Info[];
  patientDetails?: PatientDetailRevenueRow[];
  events?: RawAttendanceEvent[];
  dvktRecords?: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  allowedMaLk?: Set<string>;
}): string {
  const {
    patients = [],
    patientDetails = [],
    events = [],
    dvktRecords = [],
    drugRecords = [],
    allowedMaLk,
  } = params;

  const collectVaoRa = (filterSet?: Set<string>) => {
    let minVao = '';
    let maxRa = '';
    const useFilter = Boolean(filterSet && filterSet.size > 0);
    const updateBounds = (vaoRaw?: string, raRaw?: string) => {
      const vao = extractDateKeyFromRaw(vaoRaw);
      const ra = extractDateKeyFromRaw(raRaw);
      if (vao && (!minVao || vao < minVao)) minVao = vao;
      if (ra && (!maxRa || ra > maxRa)) maxRa = ra;
    };

    for (const p of patients) {
      if (useFilter && (!p.maLk || !filterSet!.has(p.maLk))) continue;
      updateBounds(p.ngayVao, p.ngayRa);
    }
    for (const d of patientDetails) {
      if (useFilter && (!d.maLk || !filterSet!.has(d.maLk))) continue;
      updateBounds(d.ngayVao, d.ngayRa);
    }
    return { minVao, maxRa };
  };

  let { minVao, maxRa } = collectVaoRa(allowedMaLk);
  if (!minVao && !maxRa && allowedMaLk && allowedMaLk.size > 0) {
    ({ minVao, maxRa } = collectVaoRa(undefined));
  }

  if (minVao || maxRa) {
    const effectiveVao = minVao || maxRa;
    const effectiveRa = maxRa || minVao;
    return ` (Vào viện ${formatYmdToVnDate(effectiveVao)} – Ra viện ${formatYmdToVnDate(effectiveRa)})`;
  }

  let minDate = '';
  let maxDate = '';
  const pushDate = (dk?: string) => {
    const d = extractDateKeyFromRaw(dk);
    if (!d) return;
    if (!minDate || d < minDate) minDate = d;
    if (!maxDate || d > maxDate) maxDate = d;
  };
  for (const e of events) pushDate(e.dateKey);
  for (const r of dvktRecords) pushDate(r.dateKey);
  for (const r of drugRecords) pushDate(r.dateKey);
  for (const d of patientDetails) pushDate(d.ngayYl);

  if (minDate || maxDate) {
    const s = minDate || maxDate;
    const e = maxDate || minDate;
    return ` (Từ ${formatYmdToVnDate(s)} – Đến ${formatYmdToVnDate(e)})`;
  }
  return '';
}

/**
 * Lập bản đồ MA_LK -> Tháng quyết toán/ra viện của hồ sơ (YYYY-MM).
 * Ưu tiên: caseMonthKey (NAM_QT/THANG_QT / NGAY_RA / NGAY_TTOAN / NGAY_VAO từ XML1) -> NGAY_RA/NGAY_VAO từ chi tiết -> tháng muộn nhất trong các dòng thuộc MA_LK đó.
 * Đảm bảo khi lọc theo tháng hoặc xem toàn bộ, MỌI dòng thuộc hồ sơ đó (kể cả ngày vào viện ở tháng trước) đều đi theo trọn vẹn số hồ sơ.
 */
export function buildCaseMonthMap(params: {
  patients?: PatientXml1Info[];
  patientDetails?: PatientDetailRevenueRow[];
  events?: RawAttendanceEvent[];
  dvktRecords?: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
}): Map<string, string> {
  const {
    patients = [],
    patientDetails = [],
    events = [],
    dvktRecords = [],
    drugRecords = [],
  } = params;
  const map = new Map<string, string>();
  const ym = (raw?: string): string => {
    const d = extractDateKeyFromRaw(raw);
    return d && /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : '';
  };

  for (const p of patients) {
    if (!p.maLk) continue;
    const mk = p.caseMonthKey || ym(p.ngayRa) || ym(p.ngayVao);
    if (mk) map.set(p.maLk, mk);
  }

  for (const d of patientDetails) {
    if (!d.maLk || map.has(d.maLk)) continue;
    const mk = ym(d.ngayRa) || ym(d.ngayVao);
    if (mk) map.set(d.maLk, mk);
  }

  const fallbackMax = new Map<string, string>();
  const pushFallback = (maLk?: string, mk?: string) => {
    if (!maLk || map.has(maLk) || !mk || !/^\d{4}-\d{2}$/.test(mk)) return;
    const prev = fallbackMax.get(maLk);
    if (!prev || mk > prev) fallbackMax.set(maLk, mk);
  };
  for (const d of patientDetails) pushFallback(d.maLk, d.monthKey);
  for (const ev of events) pushFallback(ev.maLk, ev.monthKey);
  for (const r of dvktRecords) pushFallback(r.maLk, r.monthKey);
  for (const r of drugRecords) pushFallback(r.maLk, r.monthKey);

  for (const [k, v] of fallbackMax.entries()) {
    if (!map.has(k)) map.set(k, v);
  }
  return map;
}

/**
 * Lọc danh sách bản ghi theo tháng hồ sơ (MA_LK). Nếu không truyền tháng hoặc là 'ALL' thì trả về nguyên vẹn 100%.
 */
export function filterByCaseMonth<T extends { maLk?: string; monthKey?: string }>(
  items: T[],
  monthFilter?: string,
  caseMonthMap?: Map<string, string>
): T[] {
  if (!monthFilter || monthFilter === 'ALL') return items;
  return items.filter(r => {
    if (r.maLk && caseMonthMap?.has(r.maLk)) {
      return caseMonthMap.get(r.maLk) === monthFilter;
    }
    return r.monthKey === monthFilter;
  });
}

/**
 * Thu thập danh sách các tháng hồ sơ (YYYY-MM) duy nhất từ dữ liệu đã nạp.
 */
export function collectAvailableCaseMonths(params: {
  patients?: PatientXml1Info[];
  patientDetails?: PatientDetailRevenueRow[];
  events?: RawAttendanceEvent[];
  dvktRecords?: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
}): string[] {
  const {
    patients = [],
    patientDetails = [],
    events = [],
    dvktRecords = [],
    drugRecords = [],
  } = params;
  const caseMonthMap = buildCaseMonthMap(params);
  const set = new Set<string>();
  for (const v of caseMonthMap.values()) {
    if (v && /^\d{4}-\d{2}$/.test(v)) set.add(v);
  }
  const addUnmapped = (maLk?: string, mk?: string) => {
    if (maLk && caseMonthMap.has(maLk)) return;
    if (mk && /^\d{4}-\d{2}$/.test(mk)) set.add(mk);
  };
  for (const ev of events) addUnmapped(ev.maLk, ev.monthKey);
  for (const r of dvktRecords) addUnmapped(r.maLk, r.monthKey);
  for (const r of drugRecords) addUnmapped(r.maLk, r.monthKey);
  for (const d of patientDetails) addUnmapped(d.maLk, d.monthKey);
  for (const p of patients) {
    if (p.maLk && !caseMonthMap.has(p.maLk) && p.caseMonthKey && /^\d{4}-\d{2}$/.test(p.caseMonthKey)) {
      set.add(p.caseMonthKey);
    }
  }
  return Array.from(set).sort();
}

export function splitStaffCodes(raw: unknown): string[] {
  if (raw === null || raw === undefined) return [];
  return Array.from(
    new Set(
      String(raw)
        .split(/[;,]+/)
        .map(s => s.replace(/[\r\n\t]+/g, '').trim())
        .filter(Boolean)
    )
  );
}

function normalizeHeaderKey(k: string): string {
  return String(k || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
}

function pickCol(row: Record<string, any>, aliases: string[]): any {
  for (const a of aliases) {
    if (row[a] !== undefined && row[a] !== null && String(row[a]).trim() !== '') {
      return row[a];
    }
  }
  return '';
}

function parseMoneyNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? '').trim();
  if (!s) return 0;
  // Hỗ trợ cả định dạng 36500, -36500.5, 36,500.5 hoặc 36.500,5 (và bỏ ký hiệu tiền tệ nếu có)
  let cleaned = s.replace(/\s+/g, '').replace(/[đ₫]/gi, '').replace(/vn[dđ]/gi, '');
  if (!cleaned || cleaned === '-') return 0;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else {
    cleaned = cleaned.replace(',', '.');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function roundMoney2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Chia đều một giá trị (tiền hoặc số lượng) cho `count` nhân viên sao cho tổng các phần chia
 * KHỚP 100% giá trị gốc (phần dư làm tròn cộng vào người đầu tiên), tuyệt đối không cộng đúp.
 */
function splitValueEvenly(total: number, count: number): number[] {
  const cleanTotal = roundMoney2(total);
  if (count <= 1) return [cleanTotal];
  const base = roundMoney2(Math.trunc((cleanTotal / count) * 100) / 100);
  const first = roundMoney2(cleanTotal - base * (count - 1));
  const out = new Array<number>(count).fill(base);
  out[0] = first;
  return out;
}

/**
 * Phân loại đối tượng thanh toán: có mã thẻ BHYT hoặc có phát sinh tiền BH / BHTT / BNCCT => BHYT; ngược lại => Viện phí (Không BH).
 */
export function classifyPatientPaymentType(params: {
  maTheBhyt?: string;
  thanhTienBh?: number;
  tienBhtt?: number;
  tienBncct?: number;
}): PatientPaymentType {
  if (
    (params.maTheBhyt || '').trim().length > 0 ||
    (params.thanhTienBh || 0) > 0 ||
    (params.tienBhtt || 0) > 0 ||
    (params.tienBncct || 0) > 0
  ) {
    return 'BHYT';
  }
  return 'VIEN_PHI';
}

/**
 * Phân bổ tỷ lệ một khoản tiền tổng theo trọng số sao cho tổng các phần chia khớp 100% (chênh lệch làm tròn dồn về phần tử đầu).
 */
function allocateProportionalMoney(total: number, weights: number[]): number[] {
  const cleanTotal = roundMoney2(total);
  if (weights.length === 0) return [];
  if (weights.length === 1) return [cleanTotal];
  const totalWeight = weights.reduce((s, w) => s + (w > 0 ? w : 0), 0);
  if (totalWeight <= 0) {
    const out = new Array<number>(weights.length).fill(0);
    out[0] = cleanTotal;
    return out;
  }
  const out = weights.map(w => roundMoney2(cleanTotal * ((w > 0 ? w : 0) / totalWeight)));
  const allocatedSum = out.reduce((s, v) => roundMoney2(s + v), 0);
  out[0] = roundMoney2(out[0] + roundMoney2(cleanTotal - allocatedSum));
  return out;
}

export function enrichPatientDetails(
  details: PatientDetailRevenueRow[],
  patients: PatientXml1Info[]
): PatientDetailRevenueRow[] {
  if (patients.length === 0) return details;
  const byMaLk = new Map<string, PatientXml1Info>();
  for (const p of patients) {
    const key = String(p.maLk || '').trim();
    if (key && !byMaLk.has(key)) byMaLk.set(key, p);
  }
  return details.map(d => {
    const p = byMaLk.get(String(d.maLk || '').trim());
    if (!p) return d;
    return {
      ...d,
      maBn: d.maBn || p.maBn,
      hoTen: d.hoTen || p.hoTen,
      ngaySinh: d.ngaySinh || p.ngaySinh,
      gioiTinh: d.gioiTinh || p.gioiTinh,
      diaChi: d.diaChi || p.diaChi,
      maTheBhyt: d.maTheBhyt || p.maTheBhyt,
      maDkbd: d.maDkbd || p.maDkbd,
      ngayVao: d.ngayVao || p.ngayVao,
      ngayRa: d.ngayRa || p.ngayRa,
      maBenhChinh: d.maBenhChinh || p.maBenhChinh,
      chanDoanVao: d.chanDoanVao || p.chanDoanVao,
      chanDoanRv: d.chanDoanRv || p.chanDoanRv,
    };
  });
}

export function extractAttendanceEventsFromRows(
  rows: Array<Record<string, any>>,
  sourceFile: string,
  patientByMaLk?: Map<string, PatientXml1Info>
): {
  events: RawAttendanceEvent[];
  dvktRecords: RawDvktRecord[];
  drugRecords: RawDrugRecord[];
  patientDetails: PatientDetailRevenueRow[];
  totalRows: number;
  skippedRows: number;
} {
  const events: RawAttendanceEvent[] = [];
  const dvktRecords: RawDvktRecord[] = [];
  const drugRecords: RawDrugRecord[] = [];
  const patientDetails: PatientDetailRevenueRow[] = [];
  let skippedRows = 0;

  for (const origRow of rows) {
    if (!origRow || typeof origRow !== 'object') {
      skippedRows++;
      continue;
    }
    const row: Record<string, any> = {};
    for (const [k, v] of Object.entries(origRow)) {
      row[normalizeHeaderKey(k)] = v;
    }

    const maLk = String(pickCol(row, ['MA_LK']) || '').trim();
    const maKhoa = String(pickCol(row, ['MA_KHOA']) || '').trim();
    const maNhom = normalizeDvktGroupCode(String(pickCol(row, ['MA_NHOM']) || ''));
    const tenNhom = getDvktGroupName(maNhom);
    const maDichVu = String(pickCol(row, ['MA_DICH_VU', 'MA_VAT_TU']) || '').trim();
    const tenDichVu = String(pickCol(row, ['TEN_DICH_VU', 'TEN_VAT_TU']) || '').trim();
    const maThuoc = String(pickCol(row, ['MA_THUOC']) || '').trim();
    const tenThuoc = String(pickCol(row, ['TEN_THUOC']) || '').trim();

    // Bỏ qua các dòng Tổng cộng cuối sheet Excel (nếu không có MA_LK và nhãn là Tổng/Total)
    if (!maLk) {
      const labelCheck = `${maDichVu} ${tenDichVu} ${maThuoc} ${tenThuoc}`.trim();
      if (/^(TỔNG(\s+CỘNG)?|CỘNG|TOTAL)\b/i.test(labelCheck)) {
        skippedRows++;
        continue;
      }
    }

    const isDrugRow = Boolean((maThuoc || tenThuoc) && !tenDichVu);

    // Lấy TRỰC TIẾP đúng số liệu từ các cột Excel / XML (tuyệt đối KHÔNG tự nhân soLuong * donGia hay tự bịa số liệu khi cột trống)
    const soLuong = parseMoneyNumber(pickCol(row, ['SO_LUONG']));
    const donGiaBv = parseMoneyNumber(pickCol(row, ['DON_GIA_BV', 'DON_GIA']));
    const donGiaBh = parseMoneyNumber(pickCol(row, ['DON_GIA_BH', 'DON_GIA']));
    const thanhTienBv = parseMoneyNumber(pickCol(row, ['THANH_TIEN_BV', 'THANH_TIEN']));
    const thanhTienBh = parseMoneyNumber(pickCol(row, ['THANH_TIEN_BH', 'THANH_TIEN']));
    const tienBhtt = parseMoneyNumber(pickCol(row, ['T_BHTT']));
    const tienBncct = parseMoneyNumber(pickCol(row, ['T_BNCCT']));
    const tienBntt = parseMoneyNumber(pickCol(row, ['T_BNTT']));
    const tienNgoaiDs = parseMoneyNumber(pickCol(row, ['T_NGOAIDS']));
    const rowMaDkbd = String(pickCol(row, ['MA_DKBD']) || '').trim();
    const rowMaTheForType = String(pickCol(row, ['MA_THE_BHYT', 'MA_THE']) || '').trim();
    const patForType = maLk && patientByMaLk ? patientByMaLk.get(maLk) : undefined;
    const rowDoiTuong: PatientPaymentType =
      patForType?.doiTuong ||
      classifyPatientPaymentType({
        maTheBhyt: rowMaTheForType,
        thanhTienBh,
        tienBhtt,
        tienBncct,
      });

    const doctors = splitStaffCodes(pickCol(row, ['MA_BAC_SI', 'BAC_SI', 'BS_CHI_DINH', 'MA_BS']));
    const performers = splitStaffCodes(
      pickCol(row, ['NGUOI_THUC_HIEN', 'MA_NV_THUC_HIEN', 'NV_THUC_HIEN', 'MA_NGUOI_THUC_HIEN'])
    );

    const ylTime = parseXml3DateTime(pickCol(row, ['NGAY_YL', 'NGAYGIO_YL', 'THOI_GIAN_YL']));
    const thTime = parseXml3DateTime(pickCol(row, ['NGAY_TH_YL', 'NGAYGIO_TH_YL', 'THOI_GIAN_TH']));
    const kqTime = parseXml3DateTime(pickCol(row, ['NGAY_KQ', 'NGAYGIO_KQ', 'THOI_GIAN_KQ']));

    const refTimeForDoc = ylTime || thTime || kqTime;
    const refTimeForPerf = thTime || kqTime || ylTime;

    let rowProduced = 0;
    const eventServiceLabel = isDrugRow ? tenThuoc || maThuoc : tenDichVu;
    const sourceKind: 'XML2' | 'XML3' = isDrugRow ? 'XML2' : 'XML3';
    const docEventTime = refTimeForDoc;

    if (docEventTime && doctors.length > 0) {
      for (const code of doctors) {
        events.push({
          staffCode: code,
          role: 'BS_CHI_DINH',
          eventType: 'YL',
          sourceKind,
          ...docEventTime,
          maLk,
          maKhoa,
          tenDichVu: eventServiceLabel,
          doiTuong: rowDoiTuong,
          sourceFile,
        });
        rowProduced++;
      }
    }

    if (thTime && performers.length > 0) {
      for (const code of performers) {
        events.push({
          staffCode: code,
          role: 'NV_THUC_HIEN',
          eventType: 'TH_YL',
          sourceKind,
          ...thTime,
          maLk,
          maKhoa,
          tenDichVu: eventServiceLabel,
          doiTuong: rowDoiTuong,
          sourceFile,
        });
        rowProduced++;
      }
    }

    if (!isDrugRow && kqTime && performers.length > 0) {
      for (const code of performers) {
        events.push({
          staffCode: code,
          role: 'NV_THUC_HIEN',
          eventType: 'KQ',
          sourceKind: 'XML3',
          ...kqTime,
          maLk,
          maKhoa,
          tenDichVu,
          doiTuong: rowDoiTuong,
          sourceFile,
        });
        rowProduced++;
      }
    }

    if (!thTime && !kqTime && ylTime && performers.length > 0) {
      for (const code of performers) {
        events.push({
          staffCode: code,
          role: 'NV_THUC_HIEN',
          eventType: 'TH_YL',
          sourceKind,
          ...ylTime,
          maLk,
          maKhoa,
          tenDichVu: eventServiceLabel,
          doiTuong: rowDoiTuong,
          sourceFile,
        });
        rowProduced++;
      }
    }

    if (isDrugRow) {
      const donViTinh = String(pickCol(row, ['DON_VI_TINH', 'DVT']) || '').trim();
      const hamLuong = String(pickCol(row, ['HAM_LUONG']) || '').trim();
      const dangBaoChe = String(pickCol(row, ['DANG_BAO_CHE']) || '').trim();
      const pat = maLk && patientByMaLk ? patientByMaLk.get(maLk) : undefined;
      const rowHoTen = String(pickCol(row, ['HO_TEN', 'TEN_BN', 'TEN_KHACH_HANG']) || '').trim();
      const rowDiaChi = String(pickCol(row, ['DIA_CHI']) || '').trim();
      const rowMaBn = String(pickCol(row, ['MA_BN']) || '').trim();
      const rowMaThe = String(pickCol(row, ['MA_THE_BHYT', 'MA_THE']) || '').trim();
      const rowNgaySinh = String(pickCol(row, ['NGAY_SINH']) || '').trim();
      const rowGioiTinh = String(pickCol(row, ['GIOI_TINH']) || '').trim();
      const rowMaBenh = String(pickCol(row, ['MA_BENH_CHINH', 'MA_BENH']) || '').trim();
      const rowCdVao = String(pickCol(row, ['CHAN_DOAN_VAO']) || '').trim();
      const rowCdRv = String(pickCol(row, ['CHAN_DOAN_RV']) || '').trim();
      patientDetails.push({
        maLk,
        maBn: pat?.maBn || rowMaBn,
        hoTen: pat?.hoTen || rowHoTen,
        ngaySinh: pat?.ngaySinh || rowNgaySinh,
        gioiTinh: pat?.gioiTinh || rowGioiTinh,
        diaChi: pat?.diaChi || rowDiaChi,
        maTheBhyt: pat?.maTheBhyt || rowMaThe,
        maDkbd: pat?.maDkbd || rowMaDkbd,
        ngayVao: pat?.ngayVao || '',
        ngayRa: pat?.ngayRa || '',
        maBenhChinh: pat?.maBenhChinh || rowMaBenh,
        chanDoanVao: pat?.chanDoanVao || rowCdVao,
        chanDoanRv: pat?.chanDoanRv || rowCdRv,
        ngayYl: refTimeForDoc?.dateKey || '',
        ngayYlRaw: String(pickCol(row, ['NGAY_YL', 'NGAYGIO_YL', 'THOI_GIAN_YL']) || '').trim(),
        ngayThYlRaw: String(pickCol(row, ['NGAY_TH_YL', 'NGAYGIO_TH_YL', 'THOI_GIAN_TH']) || '').trim(),
        ngayKqRaw: String(pickCol(row, ['NGAY_KQ', 'NGAYGIO_KQ', 'THOI_GIAN_KQ']) || '').trim(),
        monthKey: refTimeForDoc?.monthKey || '',
        loai: 'THUOC',
        maNhom,
        tenNhom,
        maHang: maThuoc || '(Không mã)',
        tenHang: tenThuoc || maThuoc || '(Không tên)',
        donViTinh: donViTinh || 'Viên',
        soLuong,
        donGiaBv,
        donGiaBh,
        thanhTienBv,
        thanhTienBh,
        tienBhtt,
        tienBntt,
        tienBncct,
        tienNgoaiDs,
        maBacSi: doctors.join(';'),
        nguoiThucHien: performers.join(';'),
        maKhoa,
        doiTuong: rowDoiTuong,
        sourceFile,
      });
      // Luôn ghi nhận đủ 100% số lượng & tiền vào drugRecords (kể cả dòng thiếu MA_BAC_SI hoặc thiếu ngày),
      // và chia đều nếu 1 dòng có nhiều BS để tuyệt đối không cộng đúp tổng tiền.
      const drugDoctors = doctors.length > 0 ? doctors : ['(Chưa có BS chỉ định)'];
      const drugTime = refTimeForDoc || refTimeForPerf;
      const dSlShares = splitValueEvenly(soLuong, drugDoctors.length);
      const dBvShares = splitValueEvenly(thanhTienBv, drugDoctors.length);
      const dBhShares = splitValueEvenly(thanhTienBh, drugDoctors.length);
      const dBhttShares = splitValueEvenly(tienBhtt, drugDoctors.length);
      const dBncctShares = splitValueEvenly(tienBncct, drugDoctors.length);
      const dBnttShares = splitValueEvenly(tienBntt, drugDoctors.length);
      for (let di = 0; di < drugDoctors.length; di++) {
        drugRecords.push({
          staffCode: drugDoctors[di],
          monthKey: drugTime?.monthKey || '',
          dateKey: drugTime?.dateKey || '',
          timeStr: drugTime?.timeStr || '',
          maLk,
          maKhoa,
          maNhom,
          tenNhom,
          maThuoc: maThuoc || '(Không mã)',
          tenThuoc: tenThuoc || maThuoc || '(Không tên)',
          donViTinh,
          hamLuong,
          dangBaoChe,
          soLuong: dSlShares[di],
          donGia: donGiaBh || donGiaBv,
          thanhTienBv: dBvShares[di],
          thanhTienBh: dBhShares[di],
          tienBhtt: dBhttShares[di],
          tienBncct: dBncctShares[di],
          tienBntt: dBnttShares[di],
          doiTuong: rowDoiTuong,
          sourceFile,
        });
      }
    } else if (maDichVu || tenDichVu) {
      const donViTinhDv = String(pickCol(row, ['DON_VI_TINH', 'DVT']) || '').trim() || 'Lần';
      const pat = maLk && patientByMaLk ? patientByMaLk.get(maLk) : undefined;
      const rowHoTen = String(pickCol(row, ['HO_TEN', 'TEN_BN', 'TEN_KHACH_HANG']) || '').trim();
      const rowDiaChi = String(pickCol(row, ['DIA_CHI']) || '').trim();
      const rowMaBn = String(pickCol(row, ['MA_BN']) || '').trim();
      const rowMaThe = String(pickCol(row, ['MA_THE_BHYT', 'MA_THE']) || '').trim();
      const rowNgaySinh = String(pickCol(row, ['NGAY_SINH']) || '').trim();
      const rowGioiTinh = String(pickCol(row, ['GIOI_TINH']) || '').trim();
      const rowMaBenh = String(pickCol(row, ['MA_BENH_CHINH', 'MA_BENH']) || '').trim();
      const rowCdVao = String(pickCol(row, ['CHAN_DOAN_VAO']) || '').trim();
      const rowCdRv = String(pickCol(row, ['CHAN_DOAN_RV']) || '').trim();
      const refTimeAny = refTimeForDoc || refTimeForPerf;
      const rawMaMay = String(pickCol(row, ['MA_MAY', 'MA_MAY_3176', 'MA_THIET_BI']) || '').trim();
      const maMay =
        rawMaMay && !/^(0|-|n\/a|null|undefined)$/i.test(rawMaMay) ? rawMaMay : '';
      patientDetails.push({
        maLk,
        maBn: pat?.maBn || rowMaBn,
        hoTen: pat?.hoTen || rowHoTen,
        ngaySinh: pat?.ngaySinh || rowNgaySinh,
        gioiTinh: pat?.gioiTinh || rowGioiTinh,
        diaChi: pat?.diaChi || rowDiaChi,
        maTheBhyt: pat?.maTheBhyt || rowMaThe,
        maDkbd: pat?.maDkbd || rowMaDkbd,
        ngayVao: pat?.ngayVao || '',
        ngayRa: pat?.ngayRa || '',
        maBenhChinh: pat?.maBenhChinh || rowMaBenh,
        chanDoanVao: pat?.chanDoanVao || rowCdVao,
        chanDoanRv: pat?.chanDoanRv || rowCdRv,
        ngayYl: refTimeAny?.dateKey || '',
        ngayYlRaw: String(pickCol(row, ['NGAY_YL', 'NGAYGIO_YL', 'THOI_GIAN_YL']) || '').trim(),
        ngayThYlRaw: String(pickCol(row, ['NGAY_TH_YL', 'NGAYGIO_TH_YL', 'THOI_GIAN_TH']) || '').trim(),
        ngayKqRaw: String(pickCol(row, ['NGAY_KQ', 'NGAYGIO_KQ', 'THOI_GIAN_KQ']) || '').trim(),
        ppVoCam: String(pickCol(row, ['PP_VO_CAM']) || '').trim(),
        maPttt: String(pickCol(row, ['MA_PTTT']) || '').trim(),
        maPtttQt: String(pickCol(row, ['MA_PTTT_QT']) || '').trim(),
        maMay,
        monthKey: refTimeAny?.monthKey || '',
        loai: 'DVKT',
        maNhom,
        tenNhom,
        maHang: maDichVu || '(Không mã)',
        tenHang: tenDichVu || maDichVu || '(Không tên)',
        donViTinh: donViTinhDv,
        soLuong,
        donGiaBv,
        donGiaBh,
        thanhTienBv,
        thanhTienBh,
        tienBhtt,
        tienBntt,
        tienBncct,
        tienNgoaiDs,
        maBacSi: doctors.join(';'),
        nguoiThucHien: performers.join(';'),
        maKhoa,
        doiTuong: rowDoiTuong,
        sourceFile,
      });
      // Luôn ghi nhận đủ 100% số lượng & tiền cho cả 2 vai trò BS chỉ định và NV thực hiện:
      // - Nếu dòng thiếu mã BS hoặc thiếu NV thực hiện -> gán '(Chưa có BS chỉ định)' / '(Chưa có NV thực hiện)' để không bị hụt tiền
      // - Nếu 1 dòng có nhiều BS hoặc nhiều NV (VD: A;B) -> chia đều tiền & số lượng sao cho tổng = 100% giá trị gốc (không cộng đúp)
      const docList = doctors.length > 0 ? doctors : ['(Chưa có BS chỉ định)'];
      const docTime = refTimeForDoc || refTimeForPerf;
      const docSlShares = splitValueEvenly(soLuong, docList.length);
      const docBvShares = splitValueEvenly(thanhTienBv, docList.length);
      const docBhShares = splitValueEvenly(thanhTienBh, docList.length);
      const docBhttShares = splitValueEvenly(tienBhtt, docList.length);
      const docBncctShares = splitValueEvenly(tienBncct, docList.length);
      const docBnttShares = splitValueEvenly(tienBntt, docList.length);
      for (let di = 0; di < docList.length; di++) {
        dvktRecords.push({
          staffCode: docList[di],
          role: 'BS_CHI_DINH',
          monthKey: docTime?.monthKey || '',
          dateKey: docTime?.dateKey || '',
          maLk,
          maKhoa,
          maNhom,
          tenNhom,
          maDichVu: maDichVu || '(Không mã)',
          tenDichVu: tenDichVu || maDichVu || '(Không tên)',
          soLuong: docSlShares[di],
          donGiaBv,
          donGiaBh,
          thanhTienBv: docBvShares[di],
          thanhTienBh: docBhShares[di],
          tienBhtt: docBhttShares[di],
          tienBncct: docBncctShares[di],
          tienBntt: docBnttShares[di],
          doiTuong: rowDoiTuong,
          sourceFile,
        });
      }

      const perfList = performers.length > 0 ? performers : ['(Chưa có NV thực hiện)'];
      const perfTime = refTimeForPerf || refTimeForDoc;
      const perfSlShares = splitValueEvenly(soLuong, perfList.length);
      const perfBvShares = splitValueEvenly(thanhTienBv, perfList.length);
      const perfBhShares = splitValueEvenly(thanhTienBh, perfList.length);
      const perfBhttShares = splitValueEvenly(tienBhtt, perfList.length);
      const perfBncctShares = splitValueEvenly(tienBncct, perfList.length);
      const perfBnttShares = splitValueEvenly(tienBntt, perfList.length);
      for (let pi = 0; pi < perfList.length; pi++) {
        dvktRecords.push({
          staffCode: perfList[pi],
          role: 'NV_THUC_HIEN',
          monthKey: perfTime?.monthKey || '',
          dateKey: perfTime?.dateKey || '',
          maLk,
          maKhoa,
          maNhom,
          tenNhom,
          maDichVu: maDichVu || '(Không mã)',
          tenDichVu: tenDichVu || maDichVu || '(Không tên)',
          soLuong: perfSlShares[pi],
          donGiaBv,
          donGiaBh,
          thanhTienBv: perfBvShares[pi],
          thanhTienBh: perfBhShares[pi],
          tienBhtt: perfBhttShares[pi],
          tienBncct: perfBncctShares[pi],
          tienBntt: perfBnttShares[pi],
          doiTuong: rowDoiTuong,
          sourceFile,
        });
      }
    }

    if (rowProduced === 0) skippedRows++;
  }

  return { events, dvktRecords, drugRecords, patientDetails, totalRows: rows.length, skippedRows };
}

function extractXml1PatientsFromRows(
  rows: Array<Record<string, any>>,
  sourceFile: string
): PatientXml1Info[] {
  const patients: PatientXml1Info[] = [];
  const seen = new Set<string>();
  for (const origRow of rows) {
    if (!origRow || typeof origRow !== 'object') continue;
    const row: Record<string, any> = {};
    for (const [k, v] of Object.entries(origRow)) {
      row[normalizeHeaderKey(k)] = v;
    }
    const maLk = String(pickCol(row, ['MA_LK']) || '').trim();
    const hoTen = String(pickCol(row, ['HO_TEN', 'TEN_BN', 'TEN_KHACH_HANG']) || '').trim();
    const hasItemCols = Boolean(pickCol(row, ['TEN_DICH_VU', 'MA_DICH_VU', 'TEN_THUOC', 'MA_THUOC']));
    if (!maLk || !hoTen || hasItemCols || seen.has(maLk)) continue;
    seen.add(maLk);
    const maTheBhyt = String(pickCol(row, ['MA_THE_BHYT', 'MA_THE']) || '').trim();
    const tTongChiBv = parseMoneyNumber(pickCol(row, ['T_TONGCHI_BV']));
    const tTongChiBh = parseMoneyNumber(pickCol(row, ['T_TONGCHI_BH']));
    const tThuoc = parseMoneyNumber(pickCol(row, ['T_THUOC']));
    const tVtyt = parseMoneyNumber(pickCol(row, ['T_VTYT']));
    const tBhtt = parseMoneyNumber(pickCol(row, ['T_BHTT']));
    const tBntt = parseMoneyNumber(pickCol(row, ['T_BNTT']));
    const tBncct = parseMoneyNumber(pickCol(row, ['T_BNCCT']));
    patients.push({
      maLk,
      maBn: String(pickCol(row, ['MA_BN']) || '').trim(),
      hoTen,
      ngaySinh: String(pickCol(row, ['NGAY_SINH']) || '').trim(),
      gioiTinh: String(pickCol(row, ['GIOI_TINH']) || '').trim(),
      diaChi: String(pickCol(row, ['DIA_CHI']) || '').trim(),
      maTheBhyt,
      maDkbd: String(pickCol(row, ['MA_DKBD']) || '').trim(),
      ngayVao: String(pickCol(row, ['NGAY_VAO']) || '').trim(),
      ngayRa: String(pickCol(row, ['NGAY_RA']) || '').trim(),
      maKhoa: String(pickCol(row, ['MA_KHOA']) || '').trim(),
      maBenhChinh: String(pickCol(row, ['MA_BENH_CHINH', 'MA_BENH']) || '').trim(),
      chanDoanVao: String(pickCol(row, ['CHAN_DOAN_VAO']) || '').trim(),
      chanDoanRv: String(pickCol(row, ['CHAN_DOAN_RV']) || '').trim(),
      tienNgoaiDs: parseMoneyNumber(pickCol(row, ['T_NGOAIDS'])),
      doiTuong: classifyPatientPaymentType({
        maTheBhyt,
        thanhTienBh: tTongChiBh,
        tienBhtt: tBhtt,
        tienBncct: tBncct,
      }),
      maLoaiKcb: String(pickCol(row, ['MA_LOAI_KCB']) || '').trim(),
      tTongChiBv,
      tTongChiBh,
      tThuoc,
      tVtyt,
      tBhtt,
      tBntt,
      tBncct,
      sourceFile,
    });
  }
  return patients;
}

function extractXml4FromRows(
  rows: Array<Record<string, any>>,
  sourceFile: string
): Xml4ClsRecord[] {
  const out: Xml4ClsRecord[] = [];
  for (const origRow of rows) {
    if (!origRow || typeof origRow !== 'object') continue;
    const row: Record<string, any> = {};
    for (const [k, v] of Object.entries(origRow)) {
      row[normalizeHeaderKey(k)] = v;
    }
    const maLk = String(pickCol(row, ['MA_LK']) || '').trim();
    const maDichVu = String(pickCol(row, ['MA_DICH_VU']) || '').trim();
    const maChiSo = String(pickCol(row, ['MA_CHI_SO']) || '').trim();
    const tenChiSo = String(pickCol(row, ['TEN_CHI_SO']) || '').trim();
    const giaTri = String(pickCol(row, ['GIA_TRI']) || '').trim();
    const donViDo = String(pickCol(row, ['DON_VI_DO']) || '').trim();
    const moTa = String(pickCol(row, ['MO_TA']) || '').trim();
    const ketLuan = String(pickCol(row, ['KET_LUAN']) || '').trim();
    const maBsDocKq = String(pickCol(row, ['MA_BS_DOC_KQ', 'MA_BS_DOC']) || '').trim();
    const ngayKq = String(pickCol(row, ['NGAY_KQ']) || '').trim();
    const hasXml4Signature = Boolean(maChiSo || tenChiSo || ketLuan || maBsDocKq || (moTa && !pickCol(row, ['TEN_DICH_VU'])));
    if (!maLk || !hasXml4Signature) continue;
    out.push({
      maLk,
      maDichVu,
      maChiSo,
      tenChiSo,
      giaTri,
      donViDo,
      moTa,
      ketLuan,
      ngayKq,
      maBsDocKq,
      sourceFile,
    });
  }
  return out;
}

export function parseAttendanceXmlText(
  xmlText: string,
  sourceFile: string
): {
  events: RawAttendanceEvent[];
  dvktRecords: RawDvktRecord[];
  drugRecords: RawDrugRecord[];
  patients: PatientXml1Info[];
  patientDetails: PatientDetailRevenueRow[];
  xml4Records: Xml4ClsRecord[];
  xmlStandard?: XmlStandardVersion;
  totalRows: number;
  skippedRows: number;
} {
  const cleanedInput = (xmlText || '').replace(/^\uFEFF/, '').trim();
  const normalizedXml =
    cleanedInput && !cleanedInput.startsWith('<')
      ? decodeBase64Utf8(cleanedInput)
      : cleanedInput;

  const parsedDoc = parseXml3176(normalizedXml, sourceFile);
  const xml1Rows = parsedDoc.tables.XML1 || [];
  const xml2Rows = parsedDoc.tables.XML2 || [];
  const xml3Rows = parsedDoc.tables.XML3 || [];
  const xml4Rows = parsedDoc.tables.XML4 || [];

  const xml4Records: Xml4ClsRecord[] = xml4Rows.map(r => {
    const f = r.fields || {};
    return {
      maLk: String(f.MA_LK || r.maLk || '').trim(),
      maDichVu: String(f.MA_DICH_VU || '').trim(),
      maChiSo: String(f.MA_CHI_SO || '').trim(),
      tenChiSo: String(f.TEN_CHI_SO || '').trim(),
      giaTri: String(f.GIA_TRI || '').trim(),
      donViDo: String(f.DON_VI_DO || '').trim(),
      moTa: String(f.MO_TA || '').trim(),
      ketLuan: String(f.KET_LUAN || '').trim(),
      ngayKq: String(f.NGAY_KQ || '').trim(),
      maBsDocKq: String(f.MA_BS_DOC_KQ || '').trim(),
      sourceFile,
    };
  });

  const fallbackRows =
    xml2Rows.length === 0 && xml3Rows.length === 0
      ? parseXml3FromXmlText(normalizedXml)
      : [];

  if (
    xml1Rows.length > 0 ||
    xml2Rows.length > 0 ||
    xml3Rows.length > 0 ||
    xml4Rows.length > 0 ||
    fallbackRows.length > 0
  ) {
    const patients: PatientXml1Info[] = [];
    const patientByMaLk = new Map<string, PatientXml1Info>();
    for (const r of xml1Rows) {
      const f = r.fields || {};
      const maLk = String(f.MA_LK || r.maLk || '').trim();
      if (!maLk || patientByMaLk.has(maLk)) continue;
      const maTheBhyt = String(f.MA_THE_BHYT || f.MA_THE || '').trim();
      const tTongChiBv = parseMoneyNumber(f.T_TONGCHI_BV);
      const tTongChiBh = parseMoneyNumber(f.T_TONGCHI_BH);
      const tThuoc = parseMoneyNumber(f.T_THUOC);
      const tVtyt = parseMoneyNumber(f.T_VTYT);
      const tBhtt = parseMoneyNumber(f.T_BHTT);
      const tBntt = parseMoneyNumber(f.T_BNTT);
      const tBncct = parseMoneyNumber(f.T_BNCCT);
      const namQt = String(f.NAM_QT || '').trim();
      const thangQtNum = Number(String(f.THANG_QT || '').trim());
      const qtMonthKey =
        /^\d{4}$/.test(namQt) && thangQtNum >= 1 && thangQtNum <= 12
          ? `${namQt}-${String(thangQtNum).padStart(2, '0')}`
          : '';
      const caseMonthKey =
        qtMonthKey ||
        parseXml3DateTime(f.NGAY_RA)?.monthKey ||
        parseXml3DateTime(f.NGAY_TTOAN)?.monthKey ||
        parseXml3DateTime(f.NGAY_VAO)?.monthKey ||
        '';
      const p: PatientXml1Info = {
        maLk,
        maBn: String(f.MA_BN || '').trim(),
        hoTen: String(f.HO_TEN || r.hoTen || '').trim(),
        ngaySinh: String(f.NGAY_SINH || '').trim(),
        gioiTinh: String(f.GIOI_TINH || '').trim(),
        diaChi: String(f.DIA_CHI || '').trim(),
        maTheBhyt,
        maDkbd: String(f.MA_DKBD || '').trim(),
        ngayVao: String(f.NGAY_VAO || '').trim(),
        ngayRa: String(f.NGAY_RA || '').trim(),
        maKhoa: String(f.MA_KHOA || '').trim(),
        maBenhChinh: String(f.MA_BENH_CHINH || f.MA_BENH || '').trim(),
        chanDoanVao: String(f.CHAN_DOAN_VAO || '').trim(),
        chanDoanRv: String(f.CHAN_DOAN_RV || '').trim(),
        tienNgoaiDs: parseMoneyNumber(f.T_NGOAIDS),
        doiTuong: classifyPatientPaymentType({
          maTheBhyt,
          thanhTienBh: tTongChiBh,
          tienBhtt: tBhtt,
          tienBncct: tBncct,
        }),
        maLoaiKcb: String(f.MA_LOAI_KCB || '').trim(),
        tTongChiBv,
        tTongChiBh,
        tThuoc,
        tVtyt,
        tBhtt,
        tBntt,
        tBncct,
        caseMonthKey,
        sourceFile,
      };
      patients.push(p);
      patientByMaLk.set(maLk, p);
    }

    const combinedRows: Array<Record<string, any>> = [
      ...xml3Rows.map(r => ({ ...r.fields, MA_LK: r.fields.MA_LK || r.maLk })),
      ...xml2Rows.map(r => ({ ...r.fields, MA_LK: r.fields.MA_LK || r.maLk })),
      ...fallbackRows,
    ];
    const extracted = extractAttendanceEventsFromRows(combinedRows, sourceFile, patientByMaLk);

    // Tổng hợp từ XML1 cho các hồ sơ chỉ có XML1 (VD: XML Viện phí / Không bảo hiểm không kèm XML2, XML3)
    const coveredMaLk = new Set<string>();
    for (const d of extracted.patientDetails) if (d.maLk) coveredMaLk.add(d.maLk);
    for (const d of extracted.dvktRecords) if (d.maLk) coveredMaLk.add(d.maLk);
    for (const d of extracted.drugRecords) if (d.maLk) coveredMaLk.add(d.maLk);

    let synthesizedRowCount = 0;
    for (const r of xml1Rows) {
      const f = r.fields || {};
      const maLk = String(f.MA_LK || r.maLk || '').trim();
      if (!maLk || coveredMaLk.has(maLk)) continue;
      const pat = patientByMaLk.get(maLk);
      if (!pat) continue;
      coveredMaLk.add(maLk);

      const tTongChiBv = parseMoneyNumber(f.T_TONGCHI_BV);
      const tTongChiBh = parseMoneyNumber(f.T_TONGCHI_BH);
      const tThuoc = parseMoneyNumber(f.T_THUOC);
      const tVtyt = parseMoneyNumber(f.T_VTYT);
      const tBhtt = parseMoneyNumber(f.T_BHTT);
      const tBntt = parseMoneyNumber(f.T_BNTT);
      const tBncct = parseMoneyNumber(f.T_BNCCT);
      const tNgoaiDs = parseMoneyNumber(f.T_NGOAIDS);

      const parsedDt = parseXml3DateTime(f.NGAY_VAO || f.NGAY_TTOAN || f.NGAY_RA);
      let dateKey = parsedDt?.dateKey || '';
      let monthKey = parsedDt?.monthKey || '';
      const timeStr = parsedDt?.timeStr || '00:00';
      if (!monthKey) {
        const namQt = String(f.NAM_QT || '').trim();
        const thangNum = Number(String(f.THANG_QT || '').trim());
        if (/^\d{4}$/.test(namQt) && thangNum >= 1 && thangNum <= 12) {
          const mm = String(thangNum).padStart(2, '0');
          monthKey = `${namQt}-${mm}`;
          dateKey = `${namQt}-${mm}-01`;
        }
      }

      const ngayYlRaw = String(f.NGAY_VAO || f.NGAY_TTOAN || f.NGAY_RA || '').trim();
      const maKhoa = String(f.MA_KHOA || pat.maKhoa || '').trim();
      const doiTuong: PatientPaymentType = pat.doiTuong || 'VIEN_PHI';
      const suffixLabel = doiTuong === 'VIEN_PHI' ? ' - Viện phí' : '';

      const tOtherKcb = roundMoney2(Math.max(0, tTongChiBv - tThuoc - tVtyt));
      const parts: Array<{ kind: 'KCB' | 'THUOC' | 'VTYT'; bv: number }> = [];
      if (tOtherKcb > 0 || (tThuoc === 0 && tVtyt === 0)) {
        parts.push({ kind: 'KCB', bv: tOtherKcb });
      }
      if (tThuoc > 0) parts.push({ kind: 'THUOC', bv: tThuoc });
      if (tVtyt > 0) parts.push({ kind: 'VTYT', bv: tVtyt });

      const weights = parts.map(pt => pt.bv);
      const bhAlloc = allocateProportionalMoney(tTongChiBh, weights);
      const bhttAlloc = allocateProportionalMoney(tBhtt, weights);
      const bnttAlloc = allocateProportionalMoney(tBntt, weights);
      const bncctAlloc = allocateProportionalMoney(tBncct, weights);
      const ngoaiDsAlloc = allocateProportionalMoney(tNgoaiDs, weights);

      const maLoaiKcb = String(f.MA_LOAI_KCB || pat.maLoaiKcb || '').trim();
      const kcbCode =
        maLoaiKcb === '02' ? 'XML1_DTNT' : maLoaiKcb === '03' ? 'XML1_NOITRU' : 'XML1_KCB';
      const kcbName =
        maLoaiKcb === '02'
          ? `Điều trị ngoại trú (Tổng hợp XML1${suffixLabel})`
          : maLoaiKcb === '03'
            ? `Điều trị nội trú (Tổng hợp XML1${suffixLabel})`
            : `Khám bệnh & DVKT (Tổng hợp XML1${suffixLabel})`;

      for (let pi = 0; pi < parts.length; pi++) {
        const pt = parts[pi];
        const partBv = pt.bv;
        const partBh = bhAlloc[pi];
        const partBhtt = bhttAlloc[pi];
        const partBntt = bnttAlloc[pi];
        const partBncct = bncctAlloc[pi];
        const partNgoaiDs = ngoaiDsAlloc[pi];
        synthesizedRowCount++;

        if (pt.kind === 'THUOC') {
          const maNhom = '4';
          const tenNhom = getDvktGroupName(maNhom);
          const tenThuoc = `Thuốc (Tổng hợp XML1${suffixLabel})`;
          extracted.drugRecords.push({
            staffCode: '(Chưa có BS chỉ định)',
            monthKey,
            dateKey,
            timeStr,
            maLk,
            maKhoa,
            maNhom,
            tenNhom,
            maThuoc: 'XML1_THUOC',
            tenThuoc,
            donViTinh: 'Đợt',
            hamLuong: '',
            dangBaoChe: '',
            soLuong: 1,
            donGia: partBv,
            thanhTienBv: partBv,
            thanhTienBh: partBh,
            tienBhtt: partBhtt,
            tienBncct: partBncct,
            tienBntt: partBntt,
            doiTuong,
            sourceFile,
          });
          extracted.patientDetails.push({
            maLk,
            maBn: pat.maBn,
            hoTen: pat.hoTen,
            ngaySinh: pat.ngaySinh,
            gioiTinh: pat.gioiTinh,
            diaChi: pat.diaChi,
            maTheBhyt: pat.maTheBhyt,
            maDkbd: pat.maDkbd,
            ngayVao: pat.ngayVao,
            ngayRa: pat.ngayRa,
            maBenhChinh: pat.maBenhChinh,
            chanDoanVao: pat.chanDoanVao,
            chanDoanRv: pat.chanDoanRv,
            ngayYl: dateKey,
            ngayYlRaw,
            monthKey,
            loai: 'THUOC',
            maNhom,
            tenNhom,
            maHang: 'XML1_THUOC',
            tenHang: tenThuoc,
            donViTinh: 'Đợt',
            soLuong: 1,
            donGiaBv: partBv,
            donGiaBh: partBh,
            thanhTienBv: partBv,
            thanhTienBh: partBh,
            tienBhtt: partBhtt,
            tienBntt: partBntt,
            tienBncct: partBncct,
            tienNgoaiDs: partNgoaiDs,
            maBacSi: '',
            nguoiThucHien: '',
            maKhoa,
            doiTuong,
            sourceFile,
          });
        } else {
          const isVtyt = pt.kind === 'VTYT';
          const maNhom = isVtyt ? '10' : '13';
          const tenNhom = getDvktGroupName(maNhom);
          const maDichVu = isVtyt ? 'XML1_VTYT' : kcbCode;
          const tenDichVu = isVtyt ? `Vật tư y tế (Tổng hợp XML1${suffixLabel})` : kcbName;

          for (const role of ['BS_CHI_DINH', 'NV_THUC_HIEN'] as ChamCongRole[]) {
            extracted.dvktRecords.push({
              staffCode: role === 'BS_CHI_DINH' ? '(Chưa có BS chỉ định)' : '(Chưa có NV thực hiện)',
              role,
              monthKey,
              dateKey,
              maLk,
              maKhoa,
              maNhom,
              tenNhom,
              maDichVu,
              tenDichVu,
              soLuong: 1,
              donGiaBv: partBv,
              donGiaBh: partBh,
              thanhTienBv: partBv,
              thanhTienBh: partBh,
              tienBhtt: partBhtt,
              tienBncct: partBncct,
              tienBntt: partBntt,
              doiTuong,
              sourceFile,
            });
          }

          extracted.patientDetails.push({
            maLk,
            maBn: pat.maBn,
            hoTen: pat.hoTen,
            ngaySinh: pat.ngaySinh,
            gioiTinh: pat.gioiTinh,
            diaChi: pat.diaChi,
            maTheBhyt: pat.maTheBhyt,
            maDkbd: pat.maDkbd,
            ngayVao: pat.ngayVao,
            ngayRa: pat.ngayRa,
            maBenhChinh: pat.maBenhChinh,
            chanDoanVao: pat.chanDoanVao,
            chanDoanRv: pat.chanDoanRv,
            ngayYl: dateKey,
            ngayYlRaw,
            monthKey,
            loai: 'DVKT',
            maNhom,
            tenNhom,
            maHang: maDichVu,
            tenHang: tenDichVu,
            donViTinh: 'Lượt',
            soLuong: 1,
            donGiaBv: partBv,
            donGiaBh: partBh,
            thanhTienBv: partBv,
            thanhTienBh: partBh,
            tienBhtt: partBhtt,
            tienBntt: partBntt,
            tienBncct: partBncct,
            tienNgoaiDs: partNgoaiDs,
            maBacSi: '',
            nguoiThucHien: '',
            maKhoa,
            doiTuong,
            sourceFile,
          });
        }
      }
    }

    return {
      ...extracted,
      totalRows: Math.max(extracted.totalRows, synthesizedRowCount),
      patients,
      xml4Records,
      xmlStandard: parsedDoc.detectedStandard,
    };
  }

  const extracted = extractAttendanceEventsFromRows([], sourceFile);
  return {
    ...extracted,
    patients: [],
    xml4Records: [],
  };
}

export async function parseAttendanceFile(
  file: File
): Promise<{
  events: RawAttendanceEvent[];
  dvktRecords: RawDvktRecord[];
  drugRecords: RawDrugRecord[];
  patients: PatientXml1Info[];
  patientDetails: PatientDetailRevenueRow[];
  xml4Records: Xml4ClsRecord[];
  xmlStandard?: XmlStandardVersion;
  totalRows: number;
  skippedRows: number;
}> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.xml')) {
    const xmlBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(xmlBuf);
    let text = '';
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      text = new TextDecoder('utf-16le').decode(bytes);
    } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      text = new TextDecoder('utf-16be').decode(bytes);
    } else {
      text = new TextDecoder('utf-8').decode(bytes);
    }
    return parseAttendanceXmlText(text, file.name);
  }

  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const allRows: Array<Record<string, any>> = [];
  const patients: PatientXml1Info[] = [];
  const xml4Records: Xml4ClsRecord[] = [];

  const EXACT_NUMERIC_COLS = new Set([
    'SO_LUONG',
    'DON_GIA',
    'DON_GIA_BV',
    'DON_GIA_BH',
    'THANH_TIEN',
    'THANH_TIEN_BV',
    'THANH_TIEN_BH',
    'T_BHTT',
    'T_BNCCT',
    'T_BNTT',
    'T_TRANTT',
    'MUC_HUONG',
    'TYLE_TT',
    'TYLE_TT_DV',
    'TYLE_TT_BH',
    'T_NGUONKHAC',
    'T_NGUONKHAC_NSNN',
    'T_NGUONKHAC_VTNN',
    'T_NGUONKHAC_VTTN',
    'T_NGUONKHAC_CL',
    'T_NGOAIDS',
  ]);

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { raw: false, defval: '' });
    if (jsonRows.length > 0) {
      // Ghép giá trị số gốc (raw: true) cho các cột tiền/số lượng để tránh bị làm tròn/cắt thập phân theo format hiển thị Excel
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { raw: true, defval: '' });
      for (let i = 0; i < jsonRows.length; i++) {
        const rawRow = rawRows[i];
        if (!rawRow) continue;
        const fmtRow = jsonRows[i];
        for (const [k, v] of Object.entries(rawRow)) {
          if (typeof v === 'number' && Number.isFinite(v) && EXACT_NUMERIC_COLS.has(normalizeHeaderKey(k))) {
            fmtRow[k] = v;
          }
        }
      }
      const sheetPatients = extractXml1PatientsFromRows(jsonRows, file.name);
      if (sheetPatients.length > 0) {
        patients.push(...sheetPatients);
      }
      const sheetXml4 = extractXml4FromRows(jsonRows, file.name);
      if (sheetXml4.length > 0) {
        xml4Records.push(...sheetXml4);
      }
      allRows.push(...jsonRows);
    }
  }

  const patientByMaLk = new Map<string, PatientXml1Info>();
  for (const p of patients) {
    if (p.maLk && !patientByMaLk.has(p.maLk)) patientByMaLk.set(p.maLk, p);
  }

  const extracted = extractAttendanceEventsFromRows(allRows, file.name, patientByMaLk);
  return {
    ...extracted,
    patients,
    xml4Records,
  };
}

function extractTagBlocksRegex(xml: string, tagName: string): Array<Record<string, string>> {
  const out: Array<Record<string, string>> = [];
  const blockRe = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${tagName}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_-]+:)?${tagName}>`, 'gi');
  const fieldRe = /<(?:[A-Za-z0-9_-]+:)?([A-Za-z0-9_]+)(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?\1>/g;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(xml)) !== null) {
    const inner = m[1];
    const obj: Record<string, string> = {};
    let fm: RegExpExecArray | null;
    fieldRe.lastIndex = 0;
    while ((fm = fieldRe.exec(inner)) !== null) {
      const val = fm[2].replace(/^[\s]*<!\[CDATA\[([\s\S]*?)\]\]>[\s]*$/i, '$1').trim();
      obj[fm[1].toUpperCase()] = val;
    }
    if (Object.keys(obj).length > 0) out.push(obj);
  }
  return out;
}

function parseXml3FromXmlText(xmlText: string): Array<Record<string, any>> {
  const rows: Array<Record<string, any>> = [];
  const cleanText = (xmlText || '').replace(/^\uFEFF/, '');

  // 1. Direct XML2 / XML3 blocks (case-insensitive, resilient to minor XML syntax quirks)
  const directDvkt = extractTagBlocksRegex(cleanText, 'CHI_TIET_DVKT');
  const directThuoc = extractTagBlocksRegex(cleanText, 'CHI_TIET_THUOC');
  if (directDvkt.length > 0 || directThuoc.length > 0) {
    rows.push(...directDvkt, ...directThuoc);
    return rows;
  }

  // 2. FILEHOSO blocks (supports CDATA, double-base64, entity-escaped XML, namespaces, case-insensitive)
  const fileRe = /<(?:[A-Za-z0-9_-]+:)?FILEHOSO(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?FILEHOSO>/gi;
  let fm: RegExpExecArray | null;
  while ((fm = fileRe.exec(cleanText)) !== null) {
    const inner = fm[1];
    const loaiM = inner.match(/<(?:[A-Za-z0-9_-]+:)?LOAIHOSO(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?LOAIHOSO>/i);
    const ndM = inner.match(/<(?:[A-Za-z0-9_-]+:)?NOIDUNGFILE(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?NOIDUNGFILE>/i);
    if (!ndM) continue;
    const loai = (loaiM ? loaiM[1] : '')
      .replace(/^[\s]*<!\[CDATA\[([\s\S]*?)\]\]>[\s]*$/i, '$1')
      .trim()
      .toUpperCase();
    if (loai && loai !== 'XML3' && loai !== 'XML2') continue;
    const decoded = decodeBase64Utf8(ndM[1]);
    if (!decoded) continue;
    if (!loai || loai === 'XML3') {
      rows.push(...extractTagBlocksRegex(decoded, 'CHI_TIET_DVKT'));
    }
    if (!loai || loai === 'XML2') {
      rows.push(...extractTagBlocksRegex(decoded, 'CHI_TIET_THUOC'));
    }
  }

  return rows;
}

const DOW_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DOW_FULL_LABELS = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/**
 * Lấy tập các thứ (0=CN..6=T7) được cấu hình là ngày làm việc hành chính.
 * Tương thích ngược nếu `workDays` chưa được thiết lập.
 */
export function getEffectiveWorkDays(cfg: OfficeHoursConfig): Set<number> {
  if (Array.isArray(cfg.workDays)) {
    return new Set(cfg.workDays);
  }
  const set = new Set<number>([1, 2, 3, 4, 5]);
  if (cfg.saturdayMode !== 'OFF_DAY') set.add(6);
  const effectiveSunMode = cfg.sundayMode ?? (cfg.sundayIsOvertime ? 'OFF_DAY' : 'FULL_WORKDAY');
  if (effectiveSunMode !== 'OFF_DAY') set.add(0);
  return set;
}

/**
 * Xác định chính xác chế độ ca làm việc hành chính của từng thứ (0=CN..6=T7),
 * đảm bảo đồng bộ chặt chẽ giữa tích chọn 7 ngày và chế độ Sáng / Chiều / Sáng + Chiều của T7 & CN.
 */
export function getEffectiveDayShiftMode(dayOfWeek: number, cfg: OfficeHoursConfig): DayShiftMode {
  const workDays = getEffectiveWorkDays(cfg);
  if (!workDays.has(dayOfWeek)) {
    return 'OFF_DAY';
  }
  if (dayOfWeek === 6) {
    return cfg.saturdayMode === 'OFF_DAY' ? 'FULL_WORKDAY' : cfg.saturdayMode;
  }
  if (dayOfWeek === 0) {
    const sunMode = cfg.sundayMode ?? (cfg.sundayIsOvertime ? 'OFF_DAY' : 'FULL_WORKDAY');
    return sunMode === 'OFF_DAY' ? 'FULL_WORKDAY' : sunMode;
  }
  return 'FULL_WORKDAY';
}

function getDayOfWeek(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

function getOfficeIntervalsForDay(
  dayOfWeek: number,
  cfg: OfficeHoursConfig
): Array<[number, number]> {
  const dayMode = getEffectiveDayShiftMode(dayOfWeek, cfg);
  if (dayMode === 'OFF_DAY') {
    return [];
  }

  const mStart = parseHHMMToMinutes(cfg.morningStart, 420);
  const mEnd = parseHHMMToMinutes(cfg.morningEnd, 690);
  const aStart = parseHHMMToMinutes(cfg.afternoonStart, 810);
  const aEnd = parseHHMMToMinutes(cfg.afternoonEnd, 1020);

  if (dayMode === 'MORNING_ONLY') {
    return mEnd > mStart ? [[mStart, mEnd]] : [];
  }
  if (dayMode === 'AFTERNOON_ONLY') {
    return aEnd > aStart ? [[aStart, aEnd]] : [];
  }

  if (cfg.lunchIsOvertime) {
    const out: Array<[number, number]> = [];
    if (mEnd > mStart) out.push([mStart, mEnd]);
    if (aEnd > aStart) out.push([aStart, aEnd]);
    return out;
  }
  return aEnd > mStart ? [[mStart, aEnd]] : [];
}

function overlapMinutes(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const start = Math.max(aStart, bStart);
  const end = Math.min(aEnd, bEnd);
  return end > start ? end - start : 0;
}

function isMinuteInOffice(minute: number, intervals: Array<[number, number]>): boolean {
  return intervals.some(([s, e]) => minute >= s && minute <= e);
}

/**
 * Trả về các đoạn ngoài giờ thực tế [ovS, ovE] (ovE > ovS) bằng cách lấy
 * hiệu tập hợp giữa các phân đoạn làm việc và các khung giờ hành chính.
 */
function subtractIntervals(
  segments: Array<[number, number]>,
  officeIntervals: Array<[number, number]>
): Array<[number, number]> {
  const sortedOffice = [...officeIntervals]
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);

  const out: Array<[number, number]> = [];
  for (const [segS, segE] of segments) {
    if (segE <= segS) continue;
    let cursor = segS;
    for (const [oS, oE] of sortedOffice) {
      if (oE <= cursor) continue;
      if (oS >= segE) break;
      if (oS > cursor) {
        out.push([cursor, Math.min(oS, segE)]);
      }
      cursor = Math.max(cursor, Math.min(oE, segE));
    }
    if (cursor < segE) {
      out.push([cursor, segE]);
    }
  }
  return out;
}

/**
 * Xây dựng danh sách cột ngày cho ma trận chấm công (hỗ trợ 1 tháng cụ thể hoặc đầy đủ nhiều tháng từ ngày đầu tiên đến ngày cuối cùng trong hồ sơ).
 */
export function buildAttendanceMatrixDays(params: {
  monthKey?: string;
  events?: RawAttendanceEvent[];
  dailyRecords?: DailyStaffRecord[];
  officeCfg?: OfficeHoursConfig;
}): {
  days: AttendanceMatrixDay[];
  isMultiMonth: boolean;
  singleMonthKey: string;
} {
  const { monthKey, events = [], dailyRecords = [], officeCfg } = params;
  const workDays = officeCfg ? getEffectiveWorkDays(officeCfg) : new Set([1, 2, 3, 4, 5]);

  const makeDay = (year: number, month: number, day: number): AttendanceMatrixDay => {
    const dow = new Date(year, month - 1, day).getDay();
    const mmStr = String(month).padStart(2, '0');
    const ddStr = String(day).padStart(2, '0');
    return {
      dateKey: `${year}-${mmStr}-${ddStr}`,
      year,
      month,
      day,
      dow,
      dowLabel: DOW_LABELS[dow],
      ddMm: `${ddStr}/${mmStr}`,
      isWeekend: !workDays.has(dow),
      isSatSun: dow === 0 || dow === 6,
    };
  };

  const buildWholeMonth = (y: number, m: number) => {
    const count = new Date(y, m, 0).getDate();
    const days: AttendanceMatrixDay[] = [];
    for (let d = 1; d <= count; d++) {
      days.push(makeDay(y, m, d));
    }
    return days;
  };

  if (monthKey && monthKey !== 'ALL' && /^\d{4}-\d{2}$/.test(monthKey)) {
    const [y, m] = monthKey.split('-').map(Number);
    const count = new Date(y, m, 0).getDate();
    const mmPad = String(m).padStart(2, '0');
    const baseMin = `${monthKey}-01`;
    const baseMax = `${monthKey}-${String(count).padStart(2, '0')}`;

    const actualDateSet = new Set<string>();
    for (const rec of dailyRecords) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(rec.dateKey)) actualDateSet.add(rec.dateKey);
    }
    for (const ev of events) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)) actualDateSet.add(ev.dateKey);
    }
    const sortedActual = Array.from(actualDateSet).sort();
    const minKey =
      sortedActual.length > 0 && sortedActual[0] < baseMin ? sortedActual[0] : baseMin;
    const maxKey =
      sortedActual.length > 0 && sortedActual[sortedActual.length - 1] > baseMax
        ? sortedActual[sortedActual.length - 1]
        : baseMax;

    if (minKey === baseMin && maxKey === baseMax) {
      return {
        days: buildWholeMonth(y, m),
        isMultiMonth: false,
        singleMonthKey: monthKey,
      };
    }

    const [y1, m1, d1] = minKey.split('-').map(Number);
    const [y2, m2, d2] = maxKey.split('-').map(Number);
    const minUtc = Date.UTC(y1, m1 - 1, d1);
    const maxUtc = Date.UTC(y2, m2 - 1, d2);
    const spanDays = Math.round((maxUtc - minUtc) / 86400000) + 1;

    const days: AttendanceMatrixDay[] = [];
    if (spanDays <= 120) {
      for (let t = minUtc; t <= maxUtc; t += 86400000) {
        const dt = new Date(t);
        days.push(makeDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()));
      }
    } else {
      const unionSet = new Set<string>(sortedActual);
      for (let d = 1; d <= count; d++) {
        unionSet.add(`${y}-${mmPad}-${String(d).padStart(2, '0')}`);
      }
      for (const dk of Array.from(unionSet).sort()) {
        const [yy, mm, dd] = dk.split('-').map(Number);
        days.push(makeDay(yy, mm, dd));
      }
    }

    return {
      days,
      isMultiMonth: true,
      singleMonthKey: '',
    };
  }

  const dateKeySet = new Set<string>();
  for (const rec of dailyRecords) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rec.dateKey)) dateKeySet.add(rec.dateKey);
  }
  for (const ev of events) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)) dateKeySet.add(ev.dateKey);
  }

  const sorted = Array.from(dateKeySet).sort();
  if (sorted.length === 0) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const singleKey = `${y}-${String(m).padStart(2, '0')}`;
    return {
      days: buildWholeMonth(y, m),
      isMultiMonth: false,
      singleMonthKey: singleKey,
    };
  }

  const minKey = sorted[0];
  const maxKey = sorted[sorted.length - 1];
  const minMonth = minKey.slice(0, 7);
  const maxMonth = maxKey.slice(0, 7);

  if (minMonth === maxMonth) {
    const [y, m] = minMonth.split('-').map(Number);
    return {
      days: buildWholeMonth(y, m),
      isMultiMonth: false,
      singleMonthKey: minMonth,
    };
  }

  const [y1, m1, d1] = minKey.split('-').map(Number);
  const [y2, m2, d2] = maxKey.split('-').map(Number);
  const minUtc = Date.UTC(y1, m1 - 1, d1);
  const maxUtc = Date.UTC(y2, m2 - 1, d2);
  const spanDays = Math.round((maxUtc - minUtc) / 86400000) + 1;

  const days: AttendanceMatrixDay[] = [];
  if (spanDays <= 120) {
    for (let t = minUtc; t <= maxUtc; t += 86400000) {
      const dt = new Date(t);
      days.push(makeDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()));
    }
  } else {
    for (const dk of sorted) {
      const [yy, mm, dd] = dk.split('-').map(Number);
      days.push(makeDay(yy, mm, dd));
    }
  }

  return {
    days,
    isMultiMonth: true,
    singleMonthKey: '',
  };
}

/**
 * Tổng hợp dữ liệu chấm công 100% dựa trên cấu hình thời gian setup & danh sách nhân viên đã import.
 */
export function computeAttendanceReport(
  events: RawAttendanceEvent[],
  officeCfg: OfficeHoursConfig,
  staffDirectory: StaffDirectoryItem[],
  roleFilter: ChamCongRoleFilter = 'ALL',
  monthFilter?: string,
  includeDirectoryStaffWithZeroWork = false,
  patients?: PatientXml1Info[]
): {
  dailyRecords: DailyStaffRecord[];
  staffSummaries: StaffMonthlySummary[];
  availableMonths: string[];
} {
  // Lập bảng tra cứu nhân sự theo Chứng chỉ hành nghề chuẩn hóa
  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) {
      dirByCchn.set(key, item);
    }
  }

  const caseMonthMap = buildCaseMonthMap({ patients, events });
  const availableMonths = collectAvailableCaseMonths({ patients, events });

  const effectiveMonthFilter = monthFilter && monthFilter !== 'ALL' ? monthFilter : '';
  const roleScoped = events.filter(ev => roleFilter === 'ALL' || ev.role === roleFilter);
  const filtered = filterByCaseMonth(roleScoped, effectiveMonthFilter, caseMonthMap);

  const mStart = parseHHMMToMinutes(officeCfg.morningStart, 420);
  const mEnd = parseHHMMToMinutes(officeCfg.morningEnd, 690);
  const aStart = parseHHMMToMinutes(officeCfg.afternoonStart, 810);
  const aEnd = parseHHMMToMinutes(officeCfg.afternoonEnd, 1020);
  const lunchMid = Math.floor((mEnd + aStart) / 2);

  const dailyBuckets = new Map<string, RawAttendanceEvent[]>();
  for (const ev of filtered) {
    const normCode = normalizeCchnKey(ev.staffCode);
    const key = `${normCode}|${ev.dateKey}`;
    const arr = dailyBuckets.get(key);
    if (arr) arr.push(ev);
    else dailyBuckets.set(key, [ev]);
  }

  const dailyRecords: DailyStaffRecord[] = [];

  for (const [key, list] of dailyBuckets.entries()) {
    list.sort((a, b) => a.minuteOfDay - b.minuteOfDay);
    const firstEv = list[0];
    const normKey = normalizeCchnKey(firstEv.staffCode);
    const dirInfo = dirByCchn.get(normKey);
    const staffCode = dirInfo?.cchn || firstEv.staffCode;
    const dateKey = firstEv.dateKey;
    const dow = getDayOfWeek(dateKey);
    const isSunday = dow === 0;
    const isSaturday = dow === 6;
    const isWeekend = isSunday || isSaturday;
    const officeIntervals = getOfficeIntervalsForDay(dow, officeCfg);

    const roleSet = new Set<ChamCongRole>();
    const deptSet = new Set<string>();
    const hoSoSet = new Set<string>();
    let ylCount = 0;
    let thCount = 0;
    let kqCount = 0;

    const morningMins: number[] = [];
    const afternoonMins: number[] = [];
    const lunchMins: number[] = [];
    const overtimeMinsList: number[] = [];

    for (const ev of list) {
      roleSet.add(ev.role);
      if (ev.maKhoa) deptSet.add(ev.maKhoa);
      if (ev.maLk) hoSoSet.add(ev.maLk);
      if (ev.eventType === 'YL') ylCount++;
      else if (ev.eventType === 'TH_YL') thCount++;
      else if (ev.eventType === 'KQ') kqCount++;

      if (ev.minuteOfDay < lunchMid) morningMins.push(ev.minuteOfDay);
      else afternoonMins.push(ev.minuteOfDay);

      if (ev.minuteOfDay > mEnd && ev.minuteOfDay < aStart) {
        lunchMins.push(ev.minuteOfDay);
      }
      if (!isMinuteInOffice(ev.minuteOfDay, officeIntervals)) {
        overtimeMinsList.push(ev.minuteOfDay);
      }
    }

    const firstMinute = list[0].minuteOfDay;
    const lastMinute = list[list.length - 1].minuteOfDay;

    // Chia các mốc hoạt động trong ngày thành các phân đoạn liên tục hợp lý dựa trên lunchMid:
    // - Nếu chỉ có sáng hoặc chiều: 1 đoạn [first, last]
    // - Nếu có cả sáng và chiều và khoảng trống qua lunchMid <= 30p (làm xuyên trưa): nối thành 1 đoạn
    // - Nếu khoảng trống qua lunchMid > 30p: giữ 2 đoạn Sáng & Chiều tách biệt (không cộng nhầm giờ nghỉ trưa)
    const segments: Array<[number, number]> = [];
    const morningGroup = list.filter(ev => ev.minuteOfDay < lunchMid).map(ev => ev.minuteOfDay);
    const afternoonGroup = list.filter(ev => ev.minuteOfDay >= lunchMid).map(ev => ev.minuteOfDay);

    if (morningGroup.length > 0 && afternoonGroup.length > 0) {
      const mFirst = morningGroup[0];
      const mLast = morningGroup[morningGroup.length - 1];
      const aFirst = afternoonGroup[0];
      const aLast = afternoonGroup[afternoonGroup.length - 1];
      if (aFirst - mLast <= 30) {
        segments.push([mFirst, aLast]);
      } else {
        segments.push([mFirst, mLast]);
        segments.push([aFirst, aLast]);
      }
    } else if (morningGroup.length > 0) {
      segments.push([morningGroup[0], morningGroup[morningGroup.length - 1]]);
    } else if (afternoonGroup.length > 0) {
      segments.push([afternoonGroup[0], afternoonGroup[afternoonGroup.length - 1]]);
    } else {
      segments.push([firstMinute, lastMinute]);
    }

    let totalMinutes = 0;
    let inOfficeMinutes = 0;
    for (const [segS, segE] of segments) {
      const segLen = Math.max(0, segE - segS);
      totalMinutes += segLen;
      for (const [oS, oE] of officeIntervals) {
        inOfficeMinutes += overlapMinutes(segS, segE, oS, oE);
      }
    }

    // Trích xuất chính xác các khung ngoài giờ hành chính bằng hiệu tập hợp (segments \ officeIntervals)
    const ovIntervals = subtractIntervals(segments, officeIntervals);
    const overtimeMinutes = ovIntervals.reduce((sum, [s, e]) => sum + (e - s), 0);

    const [, mmStr, ddStr] = dateKey.split('-');
    const dateShort = `${ddStr}/${mmStr} (${DOW_LABELS[dow]})`;
    const overtimeRanges: string[] = [];
    const overtimeNotes: string[] = [];

    const dayMode = getEffectiveDayShiftMode(dow, officeCfg);

    const classifyOvertimeReason = (ovS: number, ovE: number): string => {
      if (dayMode === 'OFF_DAY' || officeIntervals.length === 0) {
        return DOW_FULL_LABELS[dow] || 'Ngày nghỉ';
      }
      if (dayMode === 'MORNING_ONLY') {
        if (ovE <= mStart) return `Sớm trước ${officeCfg.morningStart}`;
        if (ovS >= mEnd) return `Chiều ${DOW_LABELS[dow]} sau ${officeCfg.morningEnd}`;
        return 'Ngoài giờ HC';
      }
      if (dayMode === 'AFTERNOON_ONLY') {
        if (ovE <= aStart) return `Sáng ${DOW_LABELS[dow]} trước ${officeCfg.afternoonStart}`;
        if (ovS >= aEnd) return `Sau ${officeCfg.afternoonEnd}`;
        return 'Ngoài giờ HC';
      }
      if (ovE <= mStart) return `Sớm trước ${officeCfg.morningStart}`;
      if (ovS >= mEnd && ovE <= aStart) return 'Nghỉ trưa';
      if (ovS >= aEnd) return `Sau ${officeCfg.afternoonEnd}`;
      return 'Ngoài giờ HC';
    };

    const getEventServiceLabel = (ev: RawAttendanceEvent): string =>
      ev.sourceKind === 'XML2' ? 'Kê đơn thuốc' : (ev.tenDichVu || '').trim() || 'DVKT (không rõ tên)';

    // Theo dõi toàn bộ khoảng thời gian (min..max) của từng DVKT trong cùng 1 hồ sơ (maLk) + vai trò
    // để trường hợp bắt đầu trong giờ HC nhưng kết thúc ngoài giờ (VD: TH 16:45 -> KQ 17:36) vẫn hiện rõ 17:00–17:36.
    const visitServiceSpans = new Map<string, { label: string; min: number; max: number }>();
    for (const ev of list) {
      const label = getEventServiceLabel(ev);
      const spanKey = `${ev.maLk || ''}|${ev.role}|${label}`;
      const existing = visitServiceSpans.get(spanKey);
      if (existing) {
        if (ev.minuteOfDay < existing.min) existing.min = ev.minuteOfDay;
        if (ev.minuteOfDay > existing.max) existing.max = ev.minuteOfDay;
      } else {
        visitServiceSpans.set(spanKey, { label, min: ev.minuteOfDay, max: ev.minuteOfDay });
      }
    }

    const describeOvertimeServices = (ovS: number, ovE: number): string[] => {
      const svcRanges = new Map<string, { min: number; max: number }>();
      const addRange = (label: string, sMin: number, eMin: number) => {
        const cur = svcRanges.get(label);
        if (cur) {
          if (sMin < cur.min) cur.min = sMin;
          if (eMin > cur.max) cur.max = eMin;
        } else {
          svcRanges.set(label, { min: sMin, max: eMin });
        }
      };

      for (const ev of list) {
        if (ev.minuteOfDay >= ovS && ev.minuteOfDay <= ovE) {
          addRange(getEventServiceLabel(ev), ev.minuteOfDay, ev.minuteOfDay);
        }
      }
      for (const sp of visitServiceSpans.values()) {
        if (sp.max > sp.min && sp.max >= ovS && sp.min <= ovE) {
          const clippedS = Math.max(ovS, sp.min);
          const clippedE = Math.min(ovE, sp.max);
          if (clippedE >= clippedS) {
            addRange(sp.label, clippedS, clippedE);
          }
        }
      }

      if (svcRanges.size === 0) return [];
      return Array.from(svcRanges.entries())
        .sort((a, b) => a[1].min - b[1].min || a[1].max - b[1].max || a[0].localeCompare(b[0]))
        .map(([label, r]) =>
          r.min < r.max
            ? `${label} (${minutesToHHMM(r.min)}–${minutesToHHMM(r.max)})`
            : `${label} (${minutesToHHMM(r.min)})`
        );
    };

    for (const [ovS, ovE] of ovIntervals) {
      const rangeStr = `${minutesToHHMM(ovS)}–${minutesToHHMM(ovE)}`;
      const svcItems = describeOvertimeServices(ovS, ovE);
      overtimeRanges.push(rangeStr);
      overtimeNotes.push(
        svcItems.length > 0
          ? `${dateShort}: ${rangeStr} (${classifyOvertimeReason(ovS, ovE)})\n${svcItems.map(s => `  - ${s}`).join('\n')}`
          : `${dateShort}: ${rangeStr} (${classifyOvertimeReason(ovS, ovE)})`
      );
    }

    // Xử lý mốc đơn lẻ nằm ngoài giờ HC nhưng đoạn có độ dài 0p (chưa thuộc bất kỳ ovInterval nào)
    for (const m of overtimeMinsList) {
      const covered = ovIntervals.some(([s, e]) => m >= s && m <= e);
      if (!covered) {
        const tStr = minutesToHHMM(m);
        if (!overtimeRanges.includes(tStr)) {
          const svcItems = describeOvertimeServices(m, m);
          overtimeRanges.push(tStr);
          overtimeNotes.push(
            svcItems.length > 0
              ? `${dateShort}: ${tStr} (${classifyOvertimeReason(m, m)}, 1 mốc đơn lẻ)\n${svcItems.map(s => `  - ${s}`).join('\n')}`
              : `${dateShort}: ${tStr} (${classifyOvertimeReason(m, m)}, 1 mốc đơn lẻ)`
          );
        }
      }
    }

    const hasOvertime = overtimeMinutes > 0 || overtimeRanges.length > 0;
    let statusType: DailyStaffRecord['statusType'] = 'IN_OFFICE';
    let statusLabel = 'Trong giờ HC';
    if (officeIntervals.length === 0) {
      statusType = 'WEEKEND_OVERTIME';
      statusLabel = `${DOW_FULL_LABELS[dow] || 'Ngày nghỉ'} (Ngoài giờ)`;
    } else if (hasOvertime) {
      statusType = 'HAS_OVERTIME';
      statusLabel = 'Có ngoài giờ HC';
    }

    const roles = Array.from(roleSet);
    const roleLabel =
      roles.length === 2
        ? 'BS chỉ định & NV thực hiện'
        : roles[0] === 'BS_CHI_DINH'
        ? 'BS chỉ định'
        : 'NV thực hiện';

    const isDoctor = dirInfo ? dirInfo.isDoctor : roles.includes('BS_CHI_DINH');

    dailyRecords.push({
      key,
      staffCode,
      maNv: dirInfo?.maNv || '',
      staffName: dirInfo?.tenNhanVien || '',
      chucDanh: dirInfo?.chucDanh || (isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
      trinhDo: dirInfo?.trinhDo || '',
      chucVu: dirInfo?.chucVu || '',
      isDoctor,
      inDirectory: Boolean(dirInfo),
      roles,
      roleLabel,
      departments: Array.from(deptSet).sort(),
      dateKey,
      monthKey: firstEv.monthKey,
      dayOfMonth: firstEv.dayOfMonth,
      dayOfWeek: dow,
      dayOfWeekLabel: DOW_LABELS[dow],
      isWeekend,
      isSaturday,
      isSunday,
      firstMinute,
      lastMinute,
      firstTime: minutesToHHMM(firstMinute),
      lastTime: minutesToHHMM(lastMinute),
      morningRange:
        morningMins.length > 0
          ? `${minutesToHHMM(morningMins[0])} - ${minutesToHHMM(morningMins[morningMins.length - 1])}`
          : '',
      afternoonRange:
        afternoonMins.length > 0
          ? `${minutesToHHMM(afternoonMins[0])} - ${minutesToHHMM(afternoonMins[afternoonMins.length - 1])}`
          : '',
      totalMinutes,
      inOfficeMinutes,
      overtimeMinutes,
      ylCount,
      thCount,
      kqCount,
      hoSoCount: hoSoSet.size,
      hasOvertime,
      statusType,
      statusLabel,
      overtimeRanges,
      overtimeNotes,
      eventsCount: list.length,
    });
  }

  dailyRecords.sort((a, b) => {
    if (a.isDoctor !== b.isDoctor) return a.isDoctor ? -1 : 1;
    if (a.staffCode !== b.staffCode) return a.staffCode.localeCompare(b.staffCode);
    return a.dateKey.localeCompare(b.dateKey);
  });

  // Tổng hợp theo từng nhân sự
  const staffMap = new Map<string, DailyStaffRecord[]>();
  for (const rec of dailyRecords) {
    const normKey = normalizeCchnKey(rec.staffCode);
    const arr = staffMap.get(normKey);
    if (arr) arr.push(rec);
    else staffMap.set(normKey, [rec]);
  }

  const staffSummaries: StaffMonthlySummary[] = [];
  const includedNormKeys = new Set<string>();

  for (const [normKey, recs] of staffMap.entries()) {
    includedNormKeys.add(normKey);
    const dirInfo = dirByCchn.get(normKey);
    const firstRec = recs[0];
    const roleSet = new Set<ChamCongRole>();
    const deptSet = new Set<string>();
    const dailyMap: Record<number, DailyStaffRecord> = {};
    const dailyByDate: Record<string, DailyStaffRecord> = {};
    let earliestMin = 1440;
    let latestMin = 0;
    let totalMinutes = 0;
    let inOfficeMinutes = 0;
    let overtimeMinutes = 0;
    let inOfficeOnlyDays = 0;
    let overtimeDays = 0;
    let weekendDays = 0;
    let ylCount = 0;
    let thCount = 0;
    let kqCount = 0;
    let hoSoCount = 0;

    for (const r of recs) {
      r.roles.forEach(rl => roleSet.add(rl));
      r.departments.forEach(dp => deptSet.add(dp));
      dailyMap[r.dayOfMonth] = r;
      dailyByDate[r.dateKey] = r;
      if (r.firstMinute < earliestMin) earliestMin = r.firstMinute;
      if (r.lastMinute > latestMin) latestMin = r.lastMinute;
      totalMinutes += r.totalMinutes;
      inOfficeMinutes += r.inOfficeMinutes;
      overtimeMinutes += r.overtimeMinutes;
      if (r.hasOvertime) overtimeDays++;
      else inOfficeOnlyDays++;
      if (r.isWeekend) weekendDays++;
      ylCount += r.ylCount;
      thCount += r.thCount;
      kqCount += r.kqCount;
      hoSoCount += r.hoSoCount;
    }

    const roles = Array.from(roleSet);
    const roleLabel =
      roles.length === 2
        ? 'BS chỉ định & NV thực hiện'
        : roles[0] === 'BS_CHI_DINH'
        ? 'BS chỉ định'
        : 'NV thực hiện';
    const isDoctor = dirInfo ? dirInfo.isDoctor : roles.includes('BS_CHI_DINH');

    const workDatesList = recs.map(r => {
      const [, m, d] = r.dateKey.split('-');
      return `${d}/${m}`;
    });
    const overtimeDetailsList = recs
      .filter(r => r.hasOvertime && r.overtimeNotes.length > 0)
      .flatMap(r => r.overtimeNotes);

    staffSummaries.push({
      staffCode: dirInfo?.cchn || firstRec.staffCode,
      maNv: dirInfo?.maNv || '',
      staffName: dirInfo?.tenNhanVien || '',
      chucDanh: dirInfo?.chucDanh || (isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
      trinhDo: dirInfo?.trinhDo || '',
      chucVu: dirInfo?.chucVu || '',
      isDoctor,
      inDirectory: Boolean(dirInfo),
      roles,
      roleLabel,
      departments: Array.from(deptSet).sort(),
      totalWorkDays: recs.length,
      inOfficeOnlyDays,
      overtimeDays,
      weekendDays,
      workDatesList,
      overtimeDetailsList,
      earliestTime: earliestMin < 1440 ? minutesToHHMM(earliestMin) : '',
      latestTime: latestMin > 0 ? minutesToHHMM(latestMin) : '',
      totalMinutes,
      inOfficeMinutes,
      overtimeMinutes,
      ylCount,
      thCount,
      kqCount,
      hoSoCount,
      dailyMap,
      dailyByDate,
    });
  }

  // Nếu bật tùy chọn hiển thị cả nhân sự có CCHN trong danh sách NV nhưng chưa có dữ liệu XML3
  if (includeDirectoryStaffWithZeroWork && staffDirectory.length > 0) {
    for (const item of staffDirectory) {
      const normKey = normalizeCchnKey(item.cchn);
      if (!normKey || includedNormKeys.has(normKey)) continue;
      if (roleFilter === 'BS_CHI_DINH' && !item.isDoctor) continue;
      includedNormKeys.add(normKey);
      staffSummaries.push({
        staffCode: item.cchn,
        maNv: item.maNv,
        staffName: item.tenNhanVien,
        chucDanh: item.chucDanh || (item.isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
        trinhDo: item.trinhDo,
        chucVu: item.chucVu,
        isDoctor: item.isDoctor,
        inDirectory: true,
        roles: [],
        roleLabel: 'Chưa có lượt XML3',
        departments: [],
        totalWorkDays: 0,
        inOfficeOnlyDays: 0,
        overtimeDays: 0,
        weekendDays: 0,
        workDatesList: [],
        overtimeDetailsList: [],
        earliestTime: '',
        latestTime: '',
        totalMinutes: 0,
        inOfficeMinutes: 0,
        overtimeMinutes: 0,
        ylCount: 0,
        thCount: 0,
        kqCount: 0,
        hoSoCount: 0,
        dailyMap: {},
        dailyByDate: {},
      });
    }
  }

  staffSummaries.sort((a, b) => {
    // Ưu tiên người có ngày làm việc -> Bác sĩ -> Mã CCHN
    if ((a.totalWorkDays > 0 ? 0 : 1) !== (b.totalWorkDays > 0 ? 0 : 1)) {
      return a.totalWorkDays > 0 ? -1 : 1;
    }
    if (a.isDoctor !== b.isDoctor) return a.isDoctor ? -1 : 1;
    return a.staffCode.localeCompare(b.staffCode);
  });

  return { dailyRecords, staffSummaries, availableMonths };
}

function buildGroupSummariesFromServices(services: DvktServiceItem[]): DvktGroupSummary[] {
  const gMap = new Map<string, DvktGroupSummary & { svcKeys: Set<string> }>();
  for (const svc of services) {
    const code = normalizeDvktGroupCode(svc.maNhom);
    const name = svc.tenNhom || getDvktGroupName(code);
    let g = gMap.get(code);
    if (!g) {
      g = {
        maNhom: code,
        tenNhom: name,
        soLoaiDvkt: 0,
        soLan: 0,
        tongSoLuong: 0,
        tongTienBv: 0,
        tongTienBh: 0,
        tongTienBhtt: 0,
        tongTienBntt: 0,
        tongTienBncct: 0,
        svcKeys: new Set<string>(),
      };
      gMap.set(code, g);
    }
    g.svcKeys.add(`${svc.maDichVu}|${svc.tenDichVu}`);
    g.soLoaiDvkt = g.svcKeys.size;
    g.soLan += svc.soLanThucHien;
    g.tongSoLuong = roundMoney2(g.tongSoLuong + svc.tongSoLuong);
    g.tongTienBv = roundMoney2(g.tongTienBv + svc.tongTienBv);
    g.tongTienBh = roundMoney2(g.tongTienBh + svc.tongTienBh);
    g.tongTienBhtt = roundMoney2(g.tongTienBhtt + svc.tongTienBhtt);
    g.tongTienBntt = roundMoney2(g.tongTienBntt + svc.tongTienBntt);
    g.tongTienBncct = roundMoney2(g.tongTienBncct + svc.tongTienBncct);
  }
  return Array.from(gMap.values())
    .map(({ svcKeys: _s, ...rest }) => rest)
    .sort((a, b) => {
      if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
      return b.soLan - a.soLan;
    });
}

/**
 * Thống kê số lượng DVKT & tổng tiền theo từng nhân viên (hỗ trợ lọc theo nhóm DVKT, nhân sự, từ khóa)
 */
export function computeDvktReport(
  dvktRecords: RawDvktRecord[],
  staffDirectory: StaffDirectoryItem[],
  role: ChamCongRole = 'NV_THUC_HIEN',
  monthFilter?: string,
  options?: {
    groupCodes?: string[];
    staffCode?: string;
    searchQuery?: string;
    patients?: PatientXml1Info[];
    patientDetails?: PatientDetailRevenueRow[];
  }
): DvktReportResult {
  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) dirByCchn.set(key, item);
  }

  const useMonth = monthFilter && monthFilter !== 'ALL' ? monthFilter : '';
  const caseMonthMap = buildCaseMonthMap({
    patients: options?.patients,
    patientDetails: options?.patientDetails,
    dvktRecords,
  });
  const baseForRoleAndMonth = filterByCaseMonth(
    dvktRecords.filter(r => r.role === role),
    useMonth,
    caseMonthMap
  );

  const availGroupCounts = new Map<string, number>();
  for (const rec of baseForRoleAndMonth) {
    const normCode = normalizeDvktGroupCode(rec.maNhom);
    availGroupCounts.set(normCode, (availGroupCounts.get(normCode) || 0) + 1);
  }

  const primaryOrder = PRIMARY_DVKT_GROUPS.map(g => g.code);
  const availableGroups = Array.from(availGroupCounts.entries())
    .map(([code, count]) => ({
      code,
      name: getDvktGroupName(code),
      count,
    }))
    .sort((a, b) => {
      const ia = primaryOrder.indexOf(a.code);
      const ib = primaryOrder.indexOf(b.code);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.code.localeCompare(b.code, undefined, { numeric: true });
    });

  const normalizedGroupFilter =
    options?.groupCodes && options.groupCodes.length > 0
      ? new Set(options.groupCodes.map(c => normalizeDvktGroupCode(c)))
      : null;
  const normalizedStaffFilter = options?.staffCode ? normalizeCchnKey(options.staffCode) : '';
  const searchQ = (options?.searchQuery || '').trim().toLowerCase();

  const filtered = baseForRoleAndMonth.filter(r => {
    if (normalizedGroupFilter) {
      const code = normalizeDvktGroupCode(r.maNhom);
      if (!normalizedGroupFilter.has(code)) return false;
    }
    if (normalizedStaffFilter) {
      if (normalizeCchnKey(r.staffCode) !== normalizedStaffFilter) return false;
    }
    return true;
  });

  const staffBuckets = new Map<string, RawDvktRecord[]>();
  for (const rec of filtered) {
    const normKey = normalizeCchnKey(rec.staffCode);
    const arr = staffBuckets.get(normKey);
    if (arr) arr.push(rec);
    else staffBuckets.set(normKey, [rec]);
  }

  const staffReports: StaffDvktReport[] = [];
  const allServiceTypeKeys = new Set<string>();
  const allMatchedServices: DvktServiceItem[] = [];
  let totalExecutions = 0;
  let totalQuantity = 0;
  let totalTienBv = 0;
  let totalTienBh = 0;
  let totalTienBhtt = 0;
  let totalTienBntt = 0;
  let totalTienBncct = 0;

  for (const [normKey, recs] of staffBuckets.entries()) {
    const dirInfo = dirByCchn.get(normKey);
    const deptSet = new Set<string>();
    const svcMap = new Map<string, DvktServiceItem>();

    for (const r of recs) {
      if (r.maKhoa) deptSet.add(r.maKhoa);
      const normNhom = normalizeDvktGroupCode(r.maNhom);
      const tenNhom = r.tenNhom || getDvktGroupName(normNhom);
      const svcKey = `${r.maDichVu}|${r.tenDichVu}|${normNhom}|${r.donGiaBh}`;

      let item = svcMap.get(svcKey);
      if (!item) {
        item = {
          maDichVu: r.maDichVu,
          tenDichVu: r.tenDichVu,
          maNhom: normNhom,
          tenNhom,
          soLanThucHien: 0,
          tongSoLuong: 0,
          donGiaBv: r.donGiaBv,
          donGiaBh: r.donGiaBh,
          tongTienBv: 0,
          tongTienBh: 0,
          tongTienBhtt: 0,
          tongTienBncct: 0,
          tongTienBntt: 0,
        };
        svcMap.set(svcKey, item);
      }

      item.soLanThucHien += 1;
      item.tongSoLuong = roundMoney2(item.tongSoLuong + r.soLuong);
      item.tongTienBv = roundMoney2(item.tongTienBv + r.thanhTienBv);
      item.tongTienBh = roundMoney2(item.tongTienBh + r.thanhTienBh);
      item.tongTienBhtt = roundMoney2(item.tongTienBhtt + r.tienBhtt);
      item.tongTienBncct = roundMoney2(item.tongTienBncct + r.tienBncct);
      item.tongTienBntt = roundMoney2(item.tongTienBntt + r.tienBntt);
    }

    const staffCode = dirInfo?.cchn || recs[0].staffCode;
    const maNv = dirInfo?.maNv || '';
    const staffName = dirInfo?.tenNhanVien || '';
    const isDoctor = dirInfo ? dirInfo.isDoctor : role === 'BS_CHI_DINH';
    const chucDanh = dirInfo?.chucDanh || (isDoctor ? 'Bác Sĩ' : 'Nhân viên');

    let services = Array.from(svcMap.values()).sort((a, b) => {
      if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
      return b.soLanThucHien - a.soLanThucHien;
    });

    if (searchQ) {
      const staffMatch =
        staffCode.toLowerCase().includes(searchQ) ||
        staffName.toLowerCase().includes(searchQ) ||
        maNv.toLowerCase().includes(searchQ) ||
        chucDanh.toLowerCase().includes(searchQ);
      if (!staffMatch) {
        services = services.filter(
          s =>
            s.maDichVu.toLowerCase().includes(searchQ) ||
            s.tenDichVu.toLowerCase().includes(searchQ) ||
            s.maNhom.toLowerCase().includes(searchQ) ||
            s.tenNhom.toLowerCase().includes(searchQ)
        );
        if (services.length === 0) continue;
      }
    }

    let stLan = 0;
    let stSl = 0;
    let stBv = 0;
    let stBh = 0;
    let stBhtt = 0;
    let stBncct = 0;
    let stBntt = 0;
    for (const s of services) {
      allServiceTypeKeys.add(`${s.maDichVu}|${s.tenDichVu}`);
      allMatchedServices.push(s);
      stLan += s.soLanThucHien;
      stSl = roundMoney2(stSl + s.tongSoLuong);
      stBv = roundMoney2(stBv + s.tongTienBv);
      stBh = roundMoney2(stBh + s.tongTienBh);
      stBhtt = roundMoney2(stBhtt + s.tongTienBhtt);
      stBncct = roundMoney2(stBncct + s.tongTienBncct);
      stBntt = roundMoney2(stBntt + s.tongTienBntt);
    }

    const groupSummaries = buildGroupSummariesFromServices(services);

    staffReports.push({
      staffCode,
      maNv,
      staffName,
      chucDanh,
      chucVu: dirInfo?.chucVu || '',
      isDoctor,
      inDirectory: Boolean(dirInfo),
      role,
      departments: Array.from(deptSet).sort(),
      tongSoLoaiDvkt: services.length,
      tongSoLan: stLan,
      tongSoLuong: stSl,
      tongTienBv: stBv,
      tongTienBh: stBh,
      tongTienBhtt: stBhtt,
      tongTienBncct: stBncct,
      tongTienBntt: stBntt,
      groupSummaries,
      services,
    });

    totalExecutions += stLan;
    totalQuantity = roundMoney2(totalQuantity + stSl);
    totalTienBv = roundMoney2(totalTienBv + stBv);
    totalTienBh = roundMoney2(totalTienBh + stBh);
    totalTienBhtt = roundMoney2(totalTienBhtt + stBhtt);
    totalTienBntt = roundMoney2(totalTienBntt + stBntt);
    totalTienBncct = roundMoney2(totalTienBncct + stBncct);
  }

  staffReports.sort((a, b) => {
    if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
    return a.staffCode.localeCompare(b.staffCode);
  });

  const overallGroupSummaries = buildGroupSummariesFromServices(allMatchedServices);

  return {
    staffReports,
    groupSummaries: overallGroupSummaries,
    availableGroups,
    grandTotals: {
      totalStaff: staffReports.length,
      totalServiceTypes: allServiceTypeKeys.size,
      totalExecutions,
      totalQuantity,
      totalTienBv,
      totalTienBh,
      totalTienBhtt,
      totalTienBntt,
      totalTienBncct,
    },
  };
}

/**
 * Helper tạo sheet ExcelJS bảng chi tiết DVKT & thành tiền (dạng bảng phẳng chuẩn Excel, bật AutoFilter & SUBTOTAL tự cộng lại khi lọc theo BS hoặc Nhóm)
 */
function addDvktReportSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  report: DvktReportResult,
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên nhân viên',
    'Chức danh / Bác sĩ',
    'Mã DVKT',
    'Tên dịch vụ kỹ thuật',
    'Mã nhóm',
    'Tên nhóm DVKT',
    'Số lần',
    'Tổng SL',
    'Đơn giá BV',
    'Đơn giá BH',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 24;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let rowIdx = 4;
  let stt = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  report.staffReports.forEach((st, staffIdx) => {
    const rowBgHex = staffIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    for (const svc of st.services) {
      stt++;
      const row = ws.getRow(rowIdx++);
      row.height = Math.max(20, 10 + Math.ceil((svc.tenDichVu.length || 1) / 38) * 13);
      const vals = [
        stt,
        st.staffCode,
        st.maNv || '',
        st.staffName || '',
        st.chucDanh || '',
        svc.maDichVu,
        svc.tenDichVu,
        svc.maNhom || '',
        svc.tenNhom || getDvktGroupName(svc.maNhom),
        svc.soLanThucHien,
        svc.tongSoLuong,
        svc.donGiaBv,
        svc.donGiaBh,
        svc.tongTienBv,
        svc.tongTienBh,
        svc.tongTienBhtt,
        svc.tongTienBntt,
        svc.tongTienBncct,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 3 || i === 8 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBgHex } };
        c.border = thinBorder;
        if ([1, 3, 4, 6, 8].includes(i)) {
          c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 6 };
        } else if (i >= 11) {
          c.alignment = { horizontal: 'right', vertical: 'middle' };
          c.numFmt = moneyFmt(Number(v));
        } else {
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      });
    }
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  // Dòng TỔNG CỘNG dùng SUBTOTAL(9, ...) để khi Filter theo BS/Nhóm trong Excel tự động cộng chính xác
  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 9);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (tự động tính lại khi Filter • ${report.grandTotals.totalStaff} nhân sự • ${report.grandTotals.totalServiceTypes} loại DVKT)`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    subCell('J', report.grandTotals.totalExecutions),
    subCell('K', report.grandTotals.totalQuantity),
    '',
    '',
    subCell('N', report.grandTotals.totalTienBv),
    subCell('O', report.grandTotals.totalTienBh),
    subCell('P', report.grandTotals.totalTienBhtt),
    subCell('Q', report.grandTotals.totalTienBntt),
    subCell('R', report.grandTotals.totalTienBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 9) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) c.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (i >= 13) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = {
        13: report.grandTotals.totalTienBv,
        14: report.grandTotals.totalTienBh,
        15: report.grandTotals.totalTienBhtt,
        16: report.grandTotals.totalTienBntt,
        17: report.grandTotals.totalTienBncct,
      };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    } else {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  });

  // Dòng ngày tháng xuất thực tế
  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
  ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

  [5, 20, 12, 24, 20, 16, 40, 9, 22, 9, 9, 14, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

/**
 * Helper tạo sheet ExcelJS tổng hợp tiền & số lượt theo TỪNG NHÂN SỰ x TỪNG NHÓM DVKT (bật AutoFilter & SUBTOTAL)
 */
function addDvktGroupSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  report: DvktReportResult,
  roleLabel: string,
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên nhân viên',
    'Chức danh / Bác sĩ',
    'Vai trò (XML3)',
    'Mã nhóm',
    'Tên nhóm DVKT',
    'Số loại DVKT',
    'Số lần',
    'Tổng SL',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 24;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let rowIdx = 4;
  let stt = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  report.staffReports.forEach((st, staffIdx) => {
    const rowBgHex = staffIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    for (const grp of st.groupSummaries) {
      stt++;
      const row = ws.getRow(rowIdx++);
      row.height = 21;
      const vals = [
        stt,
        st.staffCode,
        st.maNv || '',
        st.staffName || '',
        st.chucDanh || '',
        roleLabel,
        grp.maNhom || '',
        grp.tenNhom,
        grp.soLoaiDvkt,
        grp.soLan,
        grp.tongSoLuong,
        grp.tongTienBv,
        grp.tongTienBh,
        grp.tongTienBhtt,
        grp.tongTienBntt,
        grp.tongTienBncct,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 3 || i === 7 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBgHex } };
        c.border = thinBorder;
        if ([1, 3, 4, 5, 7].includes(i)) {
          c.alignment = { horizontal: 'left', vertical: 'middle' };
        } else if (i >= 11) {
          c.alignment = { horizontal: 'right', vertical: 'middle' };
          c.numFmt = moneyFmt(Number(v));
        } else {
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      });
    }
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 8);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG THEO NHÓM (tự động tính lại khi Filter • ${report.grandTotals.totalStaff} nhân sự)`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    subCell('J', report.grandTotals.totalExecutions),
    subCell('K', report.grandTotals.totalQuantity),
    subCell('L', report.grandTotals.totalTienBv),
    subCell('M', report.grandTotals.totalTienBh),
    subCell('N', report.grandTotals.totalTienBhtt),
    subCell('O', report.grandTotals.totalTienBntt),
    subCell('P', report.grandTotals.totalTienBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 9) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) c.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (i >= 11) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = {
        11: report.grandTotals.totalTienBv,
        12: report.grandTotals.totalTienBh,
        13: report.grandTotals.totalTienBhtt,
        14: report.grandTotals.totalTienBntt,
        15: report.grandTotals.totalTienBncct,
      };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    } else {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
  ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

  [5, 20, 12, 24, 20, 18, 9, 24, 12, 10, 10, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function buildStaffRevenueSectionFromDvktReport(
  dvktRep: DvktReportResult,
  role: ChamCongRole
): StaffRevenueSection {
  const totals: StaffRevenueTotals = {
    xetNghiem: 0,
    cdha: 0,
    congKham: 0,
    dvkt: 0,
    tienThuoc: 0,
    tongTienBv: 0,
    tongTien: 0,
    tienBhThanhToan: 0,
    tienBntt: 0,
    tienBncct: 0,
  };

  const rows: StaffRevenueRow[] = dvktRep.staffReports.map(st => {
    let xetNghiem = 0;
    let cdha = 0;
    let congKham = 0;
    let dvkt = 0;

    for (const svc of st.services) {
      const code = normalizeDvktGroupCode(svc.maNhom);
      const svcAmt = svc.tongTienBh > 0 ? svc.tongTienBh : svc.tongTienBv;
      if (code === '1') {
        xetNghiem = roundMoney2(xetNghiem + svcAmt);
      } else if (code === '2' || code === '3') {
        cdha = roundMoney2(cdha + svcAmt);
      } else if (code === '13') {
        congKham = roundMoney2(congKham + svcAmt);
      } else {
        dvkt = roundMoney2(dvkt + svcAmt);
      }
    }

    const tienThuoc = 0;
    const tongTienBv = roundMoney2(st.tongTienBv);
    const tongTien = roundMoney2(st.tongTienBh);
    const tienBhThanhToan = roundMoney2(st.tongTienBhtt);
    const tienBntt = roundMoney2(st.tongTienBntt);
    const tienBncct = roundMoney2(st.tongTienBncct);

    totals.xetNghiem = roundMoney2(totals.xetNghiem + xetNghiem);
    totals.cdha = roundMoney2(totals.cdha + cdha);
    totals.congKham = roundMoney2(totals.congKham + congKham);
    totals.dvkt = roundMoney2(totals.dvkt + dvkt);
    totals.tongTienBv = roundMoney2(totals.tongTienBv + tongTienBv);
    totals.tongTien = roundMoney2(totals.tongTien + tongTien);
    totals.tienBhThanhToan = roundMoney2(totals.tienBhThanhToan + tienBhThanhToan);
    totals.tienBntt = roundMoney2(totals.tienBntt + tienBntt);
    totals.tienBncct = roundMoney2(totals.tienBncct + tienBncct);

    return {
      staffCode: st.staffCode,
      maNv: st.maNv,
      staffName: st.staffName,
      chucDanh: st.chucDanh,
      role,
      xetNghiem,
      cdha,
      congKham,
      dvkt,
      tienThuoc,
      tongTienBv,
      tongTien,
      tienBhThanhToan,
      tienBntt,
      tienBncct,
    };
  });

  rows.sort((a, b) => {
    if (b.tongTien !== a.tongTien) return b.tongTien - a.tongTien;
    if (b.tongTienBv !== a.tongTienBv) return b.tongTienBv - a.tongTienBv;
    return a.staffCode.localeCompare(b.staffCode);
  });

  return { rows, totals };
}

/**
 * Nếu dữ liệu Thuốc (XML2) trùng tháng đang chọn thì lọc theo tháng đó;
 * ngược lại (VD XML3 tháng 12 và file Thuốc tháng 10-11) giữ toàn bộ dữ liệu Thuốc đang nạp để không bị trống khi ghép 2 file khác tháng.
 */
export function resolveEffectiveDrugMonth(
  drugRecords: RawDrugRecord[],
  monthFilter?: string,
  caseMonthMap?: Map<string, string>
): string | undefined {
  if (!monthFilter || monthFilter === 'ALL') return undefined;
  return filterByCaseMonth(drugRecords, monthFilter, caseMonthMap).length > 0 ? monthFilter : undefined;
}

/**
 * Báo cáo tổng hợp doanh thu từng nhân viên (mỗi NV 1 hàng, tách riêng nhóm Thực hiện & nhóm Chỉ định, chỉ tính tiền; tự động gộp Tiền thuốc XML2 vào Bác sĩ chỉ định nếu có)
 */
export function computeStaffRevenueReport(
  dvktRecords: RawDvktRecord[],
  staffDirectory: StaffDirectoryItem[],
  monthFilter?: string,
  options?: {
    groupCodes?: string[];
    staffCode?: string;
    searchQuery?: string;
    drugRecords?: RawDrugRecord[];
    patients?: PatientXml1Info[];
    patientDetails?: PatientDetailRevenueRow[];
  }
): StaffRevenueReport {
  const drugRecords = options?.drugRecords || [];
  const caseMonthMap = buildCaseMonthMap({
    patients: options?.patients,
    patientDetails: options?.patientDetails,
    dvktRecords,
    drugRecords,
  });
  const thucHienDvkt = computeDvktReport(
    dvktRecords,
    staffDirectory,
    'NV_THUC_HIEN',
    monthFilter,
    options
  );
  const chiDinhDvkt = computeDvktReport(
    dvktRecords,
    staffDirectory,
    'BS_CHI_DINH',
    monthFilter,
    options
  );

  const thucHien = buildStaffRevenueSectionFromDvktReport(thucHienDvkt, 'NV_THUC_HIEN');
  const chiDinh = buildStaffRevenueSectionFromDvktReport(chiDinhDvkt, 'BS_CHI_DINH');

  let hasDrugRevenue = false;

  if (drugRecords.length > 0) {
    const effectiveDrugMonth = resolveEffectiveDrugMonth(drugRecords, monthFilter, caseMonthMap);
    const drugRep = computeDrugReport(drugRecords, staffDirectory, effectiveDrugMonth, {
      groupCodes: options?.groupCodes,
      staffCode: options?.staffCode,
      searchQuery: options?.searchQuery,
      patients: options?.patients,
      patientDetails: options?.patientDetails,
    });

    if (drugRep.doctorReports.length > 0) {
      hasDrugRevenue = true;
      const rowByCchn = new Map<string, StaffRevenueRow>();
      for (const row of chiDinh.rows) {
        rowByCchn.set(normalizeCchnKey(row.staffCode), row);
      }

      for (const doc of drugRep.doctorReports) {
        const key = normalizeCchnKey(doc.staffCode);
        const docDrugAmt = doc.tongTienBh > 0 ? doc.tongTienBh : doc.tongTienBv;
        const existing = rowByCchn.get(key);
        if (existing) {
          existing.tienThuoc = roundMoney2(existing.tienThuoc + docDrugAmt);
          existing.tongTienBv = roundMoney2(existing.tongTienBv + doc.tongTienBv);
          existing.tongTien = roundMoney2(existing.tongTien + doc.tongTienBh);
          existing.tienBhThanhToan = roundMoney2(existing.tienBhThanhToan + doc.tongTienBhtt);
          existing.tienBntt = roundMoney2(existing.tienBntt + doc.tongTienBntt);
          existing.tienBncct = roundMoney2(existing.tienBncct + doc.tongTienBncct);
          if (!existing.staffName && doc.staffName) existing.staffName = doc.staffName;
          if (!existing.chucDanh && doc.chucDanh) existing.chucDanh = doc.chucDanh;
          if (!existing.maNv && doc.maNv) existing.maNv = doc.maNv;
        } else {
          const newRow: StaffRevenueRow = {
            staffCode: doc.staffCode,
            maNv: doc.maNv,
            staffName: doc.staffName,
            chucDanh: doc.chucDanh,
            role: 'BS_CHI_DINH',
            xetNghiem: 0,
            cdha: 0,
            congKham: 0,
            dvkt: 0,
            tienThuoc: roundMoney2(docDrugAmt),
            tongTienBv: roundMoney2(doc.tongTienBv),
            tongTien: roundMoney2(doc.tongTienBh),
            tienBhThanhToan: roundMoney2(doc.tongTienBhtt),
            tienBntt: roundMoney2(doc.tongTienBntt),
            tienBncct: roundMoney2(doc.tongTienBncct),
          };
          chiDinh.rows.push(newRow);
          rowByCchn.set(key, newRow);
        }
      }

      const recomputedTotals: StaffRevenueTotals = {
        xetNghiem: 0,
        cdha: 0,
        congKham: 0,
        dvkt: 0,
        tienThuoc: 0,
        tongTienBv: 0,
        tongTien: 0,
        tienBhThanhToan: 0,
        tienBntt: 0,
        tienBncct: 0,
      };
      for (const r of chiDinh.rows) {
        recomputedTotals.xetNghiem = roundMoney2(recomputedTotals.xetNghiem + r.xetNghiem);
        recomputedTotals.cdha = roundMoney2(recomputedTotals.cdha + r.cdha);
        recomputedTotals.congKham = roundMoney2(recomputedTotals.congKham + r.congKham);
        recomputedTotals.dvkt = roundMoney2(recomputedTotals.dvkt + r.dvkt);
        recomputedTotals.tienThuoc = roundMoney2(recomputedTotals.tienThuoc + r.tienThuoc);
        recomputedTotals.tongTienBv = roundMoney2(recomputedTotals.tongTienBv + r.tongTienBv);
        recomputedTotals.tongTien = roundMoney2(recomputedTotals.tongTien + r.tongTien);
        recomputedTotals.tienBhThanhToan = roundMoney2(recomputedTotals.tienBhThanhToan + r.tienBhThanhToan);
        recomputedTotals.tienBntt = roundMoney2(recomputedTotals.tienBntt + r.tienBntt);
        recomputedTotals.tienBncct = roundMoney2(recomputedTotals.tienBncct + r.tienBncct);
      }
      chiDinh.totals = recomputedTotals;
      chiDinh.rows.sort((a, b) => {
        if (b.tongTien !== a.tongTien) return b.tongTien - a.tongTien;
        if (b.tongTienBv !== a.tongTienBv) return b.tongTienBv - a.tongTienBv;
        return a.staffCode.localeCompare(b.staffCode);
      });
    }
  }

  return {
    thucHien,
    chiDinh,
    hasDrugRevenue,
  };
}

/**
 * Tạo 1 sheet Excel Tổng hợp doanh thu theo từng nhân viên (mỗi NV đúng 1 hàng, tách 2 nhóm Thực hiện & Chỉ định, chỉ báo cáo tiền)
 */
function addStaffRevenueSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  revenueReport: StaffRevenueReport,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>,
  mode: 'ALL' | ChamCongRole = 'ALL'
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  const showDrugCol = revenueReport.hasDrugRevenue;
  const colCount = showDrugCol ? 14 : 13;
  const bvColIdx = showDrugCol ? 9 : 8;       // J=9 hoặc I=8
  const totalColIdx = showDrugCol ? 10 : 9;   // K=10 hoặc J=9
  const bhttColIdx = showDrugCol ? 11 : 10;   // L=11 hoặc K=10
  const bnttColIdx = showDrugCol ? 12 : 11;   // M=12 hoặc L=11
  const bncctColIdx = showDrugCol ? 13 : 12;  // N=13 hoặc M=12
  const sumEndLetter = showDrugCol ? 'I' : 'H';
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  ws.mergeCells(1, 1, 1, colCount);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '0F766E' } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;
  ws.getRow(2).height = 8;

  let rowIdx = 3;

  const renderSection = (
    sectionBanner: string,
    staffHeaderLabel: string,
    section: StaffRevenueSection,
    headerColorHex: string,
    subtotalBgHex: string,
    subtotalLabel: string
  ) => {
    // Banner phân nhóm
    ws.mergeCells(rowIdx, 1, rowIdx, colCount);
    const bCell = ws.getCell(rowIdx, 1);
    bCell.value = sectionBanner;
    bCell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: headerColorHex } };
    bCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: subtotalBgHex } };
    bCell.alignment = { horizontal: 'left', vertical: 'middle' };
    for (let c = 1; c <= colCount; c++) {
      ws.getCell(rowIdx, c).border = thinBorder;
    }
    ws.getRow(rowIdx).height = 23;
    rowIdx++;

    // Header bảng
    const headers = [
      'STT',
      'Chứng chỉ hành nghề',
      staffHeaderLabel,
      'Chức danh',
      'Xét nghiệm',
      'Chẩn đoán hình ảnh (Nhóm 2, 3)',
      'Công khám',
      'Dịch vụ kỹ thuật',
      ...(showDrugCol ? ['Tiền thuốc (XML2)'] : []),
      'Tổng tiền BV',
      'Tổng tiền BH',
      'Tiền BH thanh toán (T_BHTT)',
      'Tiền BN thanh toán (T_BNTT)',
      'Tiền BN cùng chi trả (T_BNCCT)',
    ];
    const hRow = ws.getRow(rowIdx++);
    hRow.height = 26;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = thinBorder;
    });

    const dataStartRow = rowIdx;
    section.rows.forEach((st, idx) => {
      const r = ws.getRow(rowIdx++);
      r.height = 21;
      const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
      const displayName = st.staffName || st.staffCode;
      const vals: Array<ExcelJS.CellValue> = [
        idx + 1,
        st.staffCode,
        displayName,
        st.chucDanh || '',
        st.xetNghiem,
        st.cdha,
        st.congKham,
        st.dvkt,
        ...(showDrugCol ? [st.tienThuoc] : []),
        st.tongTienBv,
        { formula: `SUM(E${r.number}:${sumEndLetter}${r.number})`, result: st.tongTien },
        st.tienBhThanhToan,
        st.tienBntt,
        st.tienBncct,
      ];
      vals.forEach((v, i) => {
        const c = r.getCell(i + 1);
        c.value = v;
        c.font = {
          name: 'Times New Roman',
          size: 10,
          bold: i === 2 || i === bvColIdx || i === totalColIdx || i === bhttColIdx || i === bnttColIdx || i === bncctColIdx,
          color:
            i === bhttColIdx
              ? { argb: '065F46' }
              : i === totalColIdx
                ? { argb: '1D4ED8' }
                : i === bvColIdx
                  ? { argb: '334155' }
                  : i === bnttColIdx
                    ? { argb: '9F1239' }
                    : i === bncctColIdx
                      ? { argb: '9A3412' }
                      : showDrugCol && i === 8 && st.tienThuoc > 0
                        ? { argb: 'B45309' }
                        : undefined,
        };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
        c.border = thinBorder;
        if (i === 0) {
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        } else if (i >= 1 && i <= 3) {
          c.alignment = { horizontal: 'left', vertical: 'middle' };
        } else {
          c.alignment = { horizontal: 'right', vertical: 'middle' };
          const numVal = i === totalColIdx ? st.tongTien : Number(v);
          c.numFmt = moneyFmt(numVal);
        }
      });
    });

    const dataEndRow = rowIdx - 1;
    const hasRows = dataEndRow >= dataStartRow;

    // Dòng Cộng nhóm
    const subRow = ws.getRow(rowIdx++);
    subRow.height = 24;
    ws.mergeCells(subRow.number, 1, subRow.number, 4);

    const sumCell = (colLetter: string, fallback: number): ExcelJS.CellValue =>
      hasRows ? { formula: `SUM(${colLetter}${dataStartRow}:${colLetter}${dataEndRow})`, result: fallback } : fallback;

    const subVals: Array<ExcelJS.CellValue> = [
      `${subtotalLabel} (${section.rows.length} nhân sự)`,
      '',
      '',
      '',
      sumCell('E', section.totals.xetNghiem),
      sumCell('F', section.totals.cdha),
      sumCell('G', section.totals.congKham),
      sumCell('H', section.totals.dvkt),
      ...(showDrugCol
        ? [
            sumCell('I', section.totals.tienThuoc),
            sumCell('J', section.totals.tongTienBv),
            sumCell('K', section.totals.tongTien),
            sumCell('L', section.totals.tienBhThanhToan),
            sumCell('M', section.totals.tienBntt),
            sumCell('N', section.totals.tienBncct),
          ]
        : [
            sumCell('I', section.totals.tongTienBv),
            sumCell('J', section.totals.tongTien),
            sumCell('K', section.totals.tienBhThanhToan),
            sumCell('L', section.totals.tienBntt),
            sumCell('M', section.totals.tienBncct),
          ]),
    ];

    subVals.forEach((v, i) => {
      const c = subRow.getCell(i + 1);
      if (i === 0 || i >= 4) c.value = v;
      c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
      c.border = thinBorder;
      if (i === 0) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 4) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        const previews = showDrugCol
          ? [
              section.totals.xetNghiem,
              section.totals.cdha,
              section.totals.congKham,
              section.totals.dvkt,
              section.totals.tienThuoc,
              section.totals.tongTienBv,
              section.totals.tongTien,
              section.totals.tienBhThanhToan,
              section.totals.tienBntt,
              section.totals.tienBncct,
            ]
          : [
              section.totals.xetNghiem,
              section.totals.cdha,
              section.totals.congKham,
              section.totals.dvkt,
              section.totals.tongTienBv,
              section.totals.tongTien,
              section.totals.tienBhThanhToan,
              section.totals.tienBntt,
              section.totals.tienBncct,
            ];
        c.numFmt = moneyFmt(previews[i - 4]);
      }
    });
  };

  const renderThucHien =
    mode === 'NV_THUC_HIEN' ||
    (mode === 'ALL' && (revenueReport.thucHien.rows.length > 0 || revenueReport.chiDinh.rows.length === 0));
  const renderChiDinh = mode === 'ALL' || mode === 'BS_CHI_DINH';

  if (renderThucHien) {
    renderSection(
      'I. NHÓM NHÂN VIÊN THỰC HIỆN (NGUOI_THUC_HIEN) — Mỗi nhân viên 1 hàng',
      'Tên bác sĩ / NV thực hiện',
      revenueReport.thucHien,
      '6D28D9',
      'F3E8FF',
      'CỘNG NHÓM THỰC HIỆN'
    );
  }

  if (renderThucHien && renderChiDinh) {
    rowIdx += 1;
  }

  if (renderChiDinh) {
    renderSection(
      renderThucHien
        ? 'II. NHÓM BÁC SĨ CHỈ ĐỊNH (MA_BAC_SI) — Mỗi bác sĩ 1 hàng'
        : 'NHÓM BÁC SĨ CHỈ ĐỊNH (MA_BAC_SI) — Mỗi bác sĩ 1 hàng',
      'Tên bác sĩ chỉ định',
      revenueReport.chiDinh,
      '1E40AF',
      'DBEAFE',
      'CỘNG NHÓM CHỈ ĐỊNH'
    );
  }

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, colCount - 3, fRow, colCount);
  ws.getCell(fRow, colCount - 3).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, colCount - 3).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, colCount - 3).alignment = { horizontal: 'center' };

  (showDrugCol
    ? [6, 20, 26, 20, 16, 20, 15, 17, 17, 17, 17, 18, 17, 18]
    : [6, 20, 26, 20, 16, 20, 16, 18, 17, 17, 18, 17, 18]
  ).forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

/**
 * Tạo Workbook Excel Chấm Công đầy đủ TOÀN BỘ các mẫu trên web (tối đa 7 sheet):
 * 1. 1_ChamCong_TatCa         — Ma trận chấm công tháng (Tất cả)
 * 2. 2_BS_ChiDinh_TheoThang   — Ma trận chấm công tháng (Riêng BS chỉ định - Y lệnh)
 * 3. 3_NV_ThucHien_TheoThang  — Ma trận chấm công tháng (Riêng NV thực hiện - TH/KQ)
 * 4. 4_NgoaiGio_HanhChinh     — Danh sách chi tiết Ngoài giờ hành chính (Ngày & Từ giờ–Đến giờ)
 * 5. 5_ChiTiet_TheoNgay       — Chi tiết giờ làm việc theo từng nhân sự & ngày (Tất cả)
 * 6. 6_TongHop_NhanSu         — Tổng hợp theo từng nhân sự (Tất cả)
 * 7. 7_DanhSach_NhanVien      — Danh sách nhân viên đã import (nếu có)
 */
export function buildChamCongWorkbook(params: {
  events: RawAttendanceEvent[];
  dvktRecords?: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  xml4Records?: Xml4ClsRecord[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string; // YYYY-MM (cho các sheet Chấm công)
  revenueMonthKey?: string; // 'ALL' hoặc YYYY-MM (cho các sheet DVKT, Thuốc, Doanh thu, Sổ nhóm)
  officeCfg: OfficeHoursConfig;
  includeZeroWorkStaff?: boolean;
  exportMode?: 'ALL' | 'ATTENDANCE_ONLY';
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const {
    events,
    dvktRecords = [],
    drugRecords = [],
    patientDetails = [],
    patients = [],
    xml4Records = [],
    staffDirectory,
    monthKey,
    revenueMonthKey,
    officeCfg,
    includeZeroWorkStaff = false,
    exportMode = 'ALL',
  } = params;
  const caseMonthMap = buildCaseMonthMap({
    patients,
    patientDetails,
    events,
    dvktRecords,
    drugRecords,
  });
  const effectiveRevMonth = revenueMonthKey !== undefined ? revenueMonthKey : monthKey;
  const isRevAllMonths = !effectiveRevMonth || effectiveRevMonth === 'ALL';
  const [revYearNum, revMonthNum] = !isRevAllMonths
    ? effectiveRevMonth.split('-').map(Number)
    : [new Date().getFullYear(), new Date().getMonth() + 1];
  const revScopedDetails = isRevAllMonths
    ? patientDetails
    : filterByCaseMonth(patientDetails, effectiveRevMonth, caseMonthMap);
  const revScopedDvkt = isRevAllMonths
    ? dvktRecords
    : filterByCaseMonth(dvktRecords, effectiveRevMonth, caseMonthMap);
  const revScopedDrugs = isRevAllMonths
    ? drugRecords
    : filterByCaseMonth(drugRecords, effectiveRevMonth, caseMonthMap);
  const revAllowedMaLk = new Set<string>();
  if (!isRevAllMonths) {
    for (const r of revScopedDvkt) if (r.maLk) revAllowedMaLk.add(r.maLk);
    for (const r of revScopedDrugs) if (r.maLk) revAllowedMaLk.add(r.maLk);
    for (const d of revScopedDetails) if (d.maLk) revAllowedMaLk.add(d.maLk);
    for (const [lk, cm] of caseMonthMap.entries()) {
      if (cm === effectiveRevMonth) revAllowedMaLk.add(lk);
    }
  }
  const revRangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: revScopedDetails,
    dvktRecords: revScopedDvkt,
    drugRecords: revScopedDrugs,
    allowedMaLk: !isRevAllMonths && revAllowedMaLk.size > 0 ? revAllowedMaLk : undefined,
  });
  const revPeriodLabel = `${
    isRevAllMonths
      ? 'TOÀN BỘ HỒ SƠ'
      : `THÁNG ${String(revMonthNum).padStart(2, '0')}/${revYearNum}`
  }${revRangeSuffix}`;
  const now = new Date();
  const realTime = formatRealDateTime(now);

  const isAttAllMonths = !monthKey || monthKey === 'ALL';
  const attMonthFilter = isAttAllMonths ? undefined : monthKey;

  const repAll = computeAttendanceReport(
    events,
    officeCfg,
    staffDirectory,
    'ALL',
    attMonthFilter,
    includeZeroWorkStaff,
    patients
  );
  const repBs = computeAttendanceReport(
    events,
    officeCfg,
    staffDirectory,
    'BS_CHI_DINH',
    attMonthFilter,
    includeZeroWorkStaff,
    patients
  );
  const repNv = computeAttendanceReport(
    events,
    officeCfg,
    staffDirectory,
    'NV_THUC_HIEN',
    attMonthFilter,
    false,
    patients
  );
  const overtimeDaily = repAll.dailyRecords.filter(r => r.hasOvertime);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Check Cham Cong XML3';
  wb.created = now;

  const attEvents = isAttAllMonths ? events : filterByCaseMonth(events, monthKey, caseMonthMap);
  const attMaLk = new Set(attEvents.map(e => e.maLk).filter(Boolean));
  if (!isAttAllMonths) {
    for (const [lk, cm] of caseMonthMap.entries()) {
      if (cm === monthKey) attMaLk.add(lk);
    }
  }
  const attRangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails,
    events: attEvents,
    allowedMaLk: !isAttAllMonths && attMaLk.size > 0 ? attMaLk : undefined,
  });
  const matrixMeta = buildAttendanceMatrixDays({
    monthKey: isAttAllMonths ? 'ALL' : monthKey,
    events: attEvents,
    dailyRecords: repAll.dailyRecords,
    officeCfg,
  });
  const matrixDays = matrixMeta.days;

  let attPeriodLabel = '';
  let periodFileTag = 'ToanBoHoSo';
  if (!isAttAllMonths) {
    const [yearNum, monthNum] = monthKey.split('-').map(Number);
    const mmPad = String(monthNum).padStart(2, '0');
    attPeriodLabel = `THÁNG ${mmPad}/${yearNum}${attRangeSuffix}`;
    periodFileTag = `T${mmPad}_${yearNum}`;
  } else if (matrixMeta.singleMonthKey) {
    const [sy, sm] = matrixMeta.singleMonthKey.split('-');
    attPeriodLabel = `THÁNG ${sm}/${sy}${attRangeSuffix}`;
    periodFileTag = `T${sm}_${sy}`;
  } else {
    attPeriodLabel = attRangeSuffix ? `TOÀN BỘ HỒ SƠ${attRangeSuffix}` : 'TẤT CẢ THÁNG';
    periodFileTag = 'ToanBoHoSo';
  }

  const weekOrder = [1, 2, 3, 4, 5, 6, 0];
  const hcDaysList: string[] = [];
  const offDaysList: string[] = [];
  for (const d of weekOrder) {
    const dm = getEffectiveDayShiftMode(d, officeCfg);
    if (dm === 'OFF_DAY') {
      offDaysList.push(DOW_LABELS[d]);
    } else if (dm === 'MORNING_ONLY') {
      hcDaysList.push(`${DOW_LABELS[d]} (Sáng ${officeCfg.morningStart}–${officeCfg.morningEnd})`);
    } else if (dm === 'AFTERNOON_ONLY') {
      hcDaysList.push(`${DOW_LABELS[d]} (Chiều ${officeCfg.afternoonStart}–${officeCfg.afternoonEnd})`);
    } else {
      hcDaysList.push(DOW_LABELS[d]);
    }
  }

  const setupSummaryText = `Giờ hành chính (Setup 24h): Sáng ${officeCfg.morningStart}–${officeCfg.morningEnd} | Chiều ${officeCfg.afternoonStart}–${officeCfg.afternoonEnd} | Ngày HC: ${hcDaysList.length > 0 ? hcDaysList.join(', ') : 'Không'} | Ngày nghỉ (NG): ${offDaysList.length > 0 ? offDaysList.join(', ') : 'Không'} | Trưa: ${officeCfg.lunchIsOvertime ? 'Ngoài giờ' : 'Trong HC'}  •  Thời gian xuất: ${realTime.fullDateTime}`;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  // Helper: Tạo 1 sheet ma trận chấm công theo tháng
  const addMonthlyMatrixSheet = (
    sheetName: string,
    title: string,
    scopeText: string,
    summaries: StaffMonthlySummary[],
    headerColorHex: string
  ) => {
    const ws = wb.addWorksheet(sheetName, {
      views: [{ state: 'frozen', xSplit: 6, ySplit: 4 }],
    });

    const fixedHeaders = [
      'STT',
      'Chứng chỉ hành nghề',
      'Mã NV',
      'Tên nhân viên',
      'Chức danh / Bác sĩ',
      'Vai trò (XML3)',
    ];
    const tailHeaders = [
      'Tổng ngày làm',
      'Ngày HC',
      'Ngày có NG',
      'Giờ trong HC',
      'Giờ ngoài HC',
      'Chi tiết ngoài giờ (Ngày • Giờ • Tên DVKT)',
    ];
    const totalCols = fixedHeaders.length + matrixDays.length + tailHeaders.length;

    ws.mergeCells(1, 1, 1, totalCols);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { name: 'Times New Roman', size: 14, bold: true, color: { argb: headerColorHex } };
    ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 26;
    ws.getRow(2).height = 8;

    fixedHeaders.forEach((h, idx) => {
      const col = idx + 1;
      ws.mergeCells(3, col, 4, col);
      const cell = ws.getCell(3, col);
      cell.value = h;
      cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
      ws.getCell(4, col).border = thinBorder;
    });

    ws.mergeCells(3, fixedHeaders.length + 1, 3, fixedHeaders.length + matrixDays.length);
    const cDaysGroup = ws.getCell(3, fixedHeaders.length + 1);
    cDaysGroup.value = matrixMeta.isMultiMonth ? 'Ngày chấm công (Đầy đủ theo hồ sơ)' : 'Ngày trong tháng';
    cDaysGroup.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    cDaysGroup.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    cDaysGroup.alignment = { horizontal: 'center', vertical: 'middle' };

    matrixDays.forEach((dayInfo, dIdx) => {
      const col = fixedHeaders.length + 1 + dIdx;
      const isWknd = dayInfo.isSatSun;

      ws.getCell(3, col).border = thinBorder;

      const cDay = ws.getCell(4, col);
      cDay.value = `${dayInfo.dowLabel}\n${dayInfo.ddMm}`;
      cDay.font = { name: 'Times New Roman', size: 9.5, bold: true, color: { argb: isWknd ? 'B91C1C' : '1E3A8A' } };
      cDay.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isWknd ? 'FEE2E2' : 'DBEAFE' } };
      cDay.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cDay.border = thinBorder;
    });

    tailHeaders.forEach((h, idx) => {
      const col = fixedHeaders.length + matrixDays.length + 1 + idx;
      ws.mergeCells(3, col, 4, col);
      const cell = ws.getCell(3, col);
      cell.value = h;
      cell.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx === 5 ? 'B45309' : '0F766E' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
      ws.getCell(4, col).border = thinBorder;
    });

    ws.getRow(3).height = 20;
    ws.getRow(4).height = 30;

    summaries.forEach((st, idx) => {
      const rIdx = 5 + idx;
      const row = ws.getRow(rIdx);
      const ovDetailsText = formatExcelOvertimeCell(st.overtimeDetailsList);
      row.height = Math.min(409, Math.max(38, 12 + calcWrappedLineCount(ovDetailsText, 56) * 14));

      const baseVals = [
        idx + 1,
        st.staffCode,
        st.maNv || '',
        st.staffName || '',
        st.chucDanh || (st.isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
        st.roleLabel,
      ];
      baseVals.forEach((v, bIdx) => {
        const c = row.getCell(bIdx + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: bIdx === 1 || bIdx === 3 };
        c.alignment = {
          horizontal: bIdx === 0 || bIdx === 2 || bIdx === 5 ? 'center' : 'left',
          vertical: 'middle',
          wrapText: true,
        };
        c.border = thinBorder;
      });

      matrixDays.forEach((dayInfo, dIdx) => {
        const col = fixedHeaders.length + 1 + dIdx;
        const cell = row.getCell(col);
        const rec = st.dailyByDate[dayInfo.dateKey];

        if (rec) {
          const rangeTxt = rec.firstTime === rec.lastTime ? rec.firstTime : `${rec.firstTime}\n${rec.lastTime}`;
          const ngLabel = rec.overtimeRanges.length > 0 ? `NG ${rec.overtimeRanges[0]}` : 'NG';
          cell.value = rec.hasOvertime ? `${rangeTxt}\n${ngLabel}` : rangeTxt;
          cell.font = {
            name: 'Times New Roman',
            size: 8.5,
            bold: rec.hasOvertime,
            color: { argb: rec.statusType === 'WEEKEND_OVERTIME' ? '991B1B' : rec.hasOvertime ? '9A3412' : '065F46' },
          };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: {
              argb:
                rec.statusType === 'WEEKEND_OVERTIME'
                  ? 'FEE2E2'
                  : rec.hasOvertime
                  ? 'FFEDD5'
                  : 'DCFCE7',
            },
          };
        } else {
          cell.value = '';
          if (dayInfo.isSatSun) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8FAFC' } };
          }
        }
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = thinBorder;
      });

      const tailVals = [
        st.totalWorkDays,
        st.inOfficeOnlyDays,
        st.overtimeDays,
        roundHours(st.inOfficeMinutes),
        roundHours(st.overtimeMinutes),
        ovDetailsText,
      ];
      tailVals.forEach((v, tIdx) => {
        const col = fixedHeaders.length + matrixDays.length + 1 + tIdx;
        const cell = row.getCell(col);
        cell.value = v;
        cell.font = {
          name: 'Times New Roman',
          size: tIdx === 5 ? 9 : 10,
          bold: tIdx === 0 || tIdx === 4 || (tIdx === 5 && st.overtimeDetailsList.length > 0),
          color: tIdx === 5 && st.overtimeDetailsList.length > 0 ? { argb: '9A3412' } : undefined,
        };
        cell.alignment = {
          horizontal: tIdx === 5 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: tIdx === 5,
        };
        if (tIdx === 3 || tIdx === 4) cell.numFmt = '0.00';
        cell.border = thinBorder;
      });
    });

    const footerRow = 5 + summaries.length + 2;
    ws.mergeCells(footerRow, totalCols - 6, footerRow, totalCols);
    ws.getCell(footerRow, totalCols - 6).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
    ws.getCell(footerRow, totalCols - 6).font = { name: 'Times New Roman', size: 10, italic: true };
    ws.getCell(footerRow, totalCols - 6).alignment = { horizontal: 'center' };

    [5, 20, 12, 24, 20, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    for (let dIdx = 0; dIdx < matrixDays.length; dIdx++) ws.getColumn(fixedHeaders.length + 1 + dIdx).width = 10;
    [12, 10, 10, 12, 12, 60].forEach((w, t) => (ws.getColumn(fixedHeaders.length + matrixDays.length + 1 + t).width = w));
  };

  // Helper: Tạo sheet chi tiết theo ngày (dùng cho cả Sheet Ngoài giờ & Sheet Chi tiết tất cả)
  const addDailyDetailsSheet = (
    sheetName: string,
    title: string,
    scopeText: string,
    records: DailyStaffRecord[],
    headerColorHex: string
  ) => {
    const ws = wb.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    const headers = [
      'STT',
      'Ngày',
      'Thứ',
      'Chứng chỉ hành nghề',
      'Mã NV',
      'Tên nhân viên',
      'Chức danh / Bác sĩ',
      'Vai trò (XML3)',
      'Khoa',
      'Từ giờ',
      'Đến giờ',
      'Khung sáng',
      'Khung chiều',
      'Lượt YL',
      'Lượt TH',
      'Lượt KQ',
      'Số HS',
      'Tổng giờ làm',
      'Giờ trong HC',
      'Giờ ngoài HC',
      'Phân loại',
      'Chi tiết ngoài giờ (Ngày • Giờ • Tên DVKT)',
    ];

    ws.mergeCells(1, 1, 1, headers.length);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
    ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 24;

    ws.getRow(2).height = 8;

    const hRow = ws.getRow(3);
    hRow.height = 24;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = thinBorder;
    });

    records.forEach((rec, idx) => {
      const [y, m, d] = rec.dateKey.split('-');
      const row = ws.getRow(4 + idx);
      const ovNotesText = formatExcelOvertimeCell(rec.overtimeNotes);
      row.height = Math.min(409, Math.max(22, 10 + calcWrappedLineCount(ovNotesText, 56) * 14));
      const vals = [
        idx + 1,
        `${d}/${m}/${y}`,
        rec.dayOfWeekLabel,
        rec.staffCode,
        rec.maNv || '',
        rec.staffName || '',
        rec.chucDanh || (rec.isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
        rec.roleLabel,
        rec.departments.join(', '),
        rec.firstTime,
        rec.lastTime,
        rec.morningRange,
        rec.afternoonRange,
        rec.ylCount,
        rec.thCount,
        rec.kqCount,
        rec.hoSoCount,
        roundHours(rec.totalMinutes),
        roundHours(rec.inOfficeMinutes),
        roundHours(rec.overtimeMinutes),
        rec.statusLabel,
        ovNotesText,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 3 || i === 5 };
        c.border = thinBorder;
        c.alignment = {
          horizontal: [3, 5, 6, 7, 21].includes(i) ? 'left' : 'center',
          vertical: 'middle',
          wrapText: i === 21,
        };
        if ([17, 18, 19].includes(i)) c.numFmt = '0.00';
        if ((i === 20 || i === 21) && rec.hasOvertime) {
          c.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: rec.statusType === 'WEEKEND_OVERTIME' ? 'FEE2E2' : 'FFEDD5' },
          };
          c.font = {
            name: 'Times New Roman',
            size: 10,
            bold: true,
            color: { argb: rec.statusType === 'WEEKEND_OVERTIME' ? '991B1B' : '9A3412' },
          };
        }
      });
    });

    const widths = [5, 12, 6, 20, 12, 24, 20, 22, 10, 9, 9, 15, 15, 8, 8, 8, 8, 11, 12, 12, 18, 60];
    widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  };

  // SHEET 1: Bảng chấm công tháng — TẤT CẢ
  addMonthlyMatrixSheet(
    '1_ChamCong_TatCa',
    `BẢNG CHẤM CÔNG TẤT CẢ NHÂN SỰ — ${attPeriodLabel}`,
    'Phạm vi: TẤT CẢ (BS chỉ định + NV thực hiện)',
    repAll.staffSummaries,
    '1D4ED8'
  );

  // SHEET 2: Bảng chấm công tháng — BÁC SĨ CHỈ ĐỊNH (Y LỆNH)
  addMonthlyMatrixSheet(
    '2_BS_ChiDinh_TheoThang',
    `BẢNG CHẤM CÔNG BÁC SĨ CHỈ ĐỊNH (Y LỆNH) — ${attPeriodLabel}`,
    'Phạm vi: RIÊNG BÁC SĨ CHỈ ĐỊNH (Chỉ tính từ NGAY_YL / NGAYGIO_YL)',
    repBs.staffSummaries,
    '1E40AF'
  );

  // SHEET 3: Bảng chấm công tháng — NHÂN VIÊN THỰC HIỆN (THỰC HIỆN & KẾT QUẢ)
  addMonthlyMatrixSheet(
    '3_NV_ThucHien_TheoThang',
    `BẢNG CHẤM CÔNG NHÂN VIÊN THỰC HIỆN (TH/KQ) — ${attPeriodLabel}`,
    'Phạm vi: RIÊNG NHÂN VIÊN THỰC HIỆN (Chỉ tính từ NGAY_TH_YL & NGAY_KQ)',
    repNv.staffSummaries,
    '6D28D9'
  );

  // SHEET 4: DANH SÁCH NGOÀI GIỜ HÀNH CHÍNH
  addDailyDetailsSheet(
    '4_NgoaiGio_HanhChinh',
    `DANH SÁCH LÀM VIỆC NGOÀI GIỜ HÀNH CHÍNH — ${attPeriodLabel}`,
    'Phạm vi: TẤT CẢ (BS chỉ định + NV thực hiện)',
    overtimeDaily,
    'B45309'
  );

  // SHEET 5: CHI TIẾT GIỜ LÀM VIỆC THEO NGÀY (TẤT CẢ)
  addDailyDetailsSheet(
    '5_ChiTiet_TheoNgay',
    `CHI TIẾT THỜI GIAN LÀM VIỆC THEO NGÀY — ${attPeriodLabel}`,
    'Phạm vi: TẤT CẢ (BS chỉ định + NV thực hiện)',
    repAll.dailyRecords,
    '1D4ED8'
  );

  // SHEET 6: TỔNG HỢP THEO NHÂN SỰ
  const ws6 = wb.addWorksheet('6_TongHop_NhanSu', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers6 = [
    'STT',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên nhân viên',
    'Chức danh / Bác sĩ',
    'Chức vụ',
    'Vai trò (XML3)',
    'Khoa',
    'Tổng ngày làm',
    'Ngày trong HC',
    'Ngày có NG',
    'Ngày T7/CN',
    'Sớm nhất',
    'Muộn nhất',
    'Tổng giờ làm',
    'Giờ trong HC',
    'Giờ ngoài HC',
    'Lượt YL',
    'Lượt TH',
    'Lượt KQ',
    'Danh sách ngày làm việc',
    'Chi tiết ngoài giờ (Ngày • Giờ • Tên DVKT)',
  ];

  ws6.mergeCells(1, 1, 1, headers6.length);
  ws6.getCell(1, 1).value = `TỔNG HỢP CHẤM CÔNG THEO NHÂN SỰ — ${attPeriodLabel}`;
  ws6.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '0F766E' } };
  ws6.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws6.getRow(1).height = 24;

  ws6.getRow(2).height = 8;

  const hRow6 = ws6.getRow(3);
  hRow6.height = 24;
  headers6.forEach((h, i) => {
    const c = hRow6.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  repAll.staffSummaries.forEach((st, idx) => {
    const row = ws6.getRow(4 + idx);
    const workText = st.workDatesList.join(', ');
    const ovText = formatExcelOvertimeCell(st.overtimeDetailsList);
    row.height = Math.min(
      409,
      Math.max(24, 10 + Math.max(calcWrappedLineCount(workText, 26), calcWrappedLineCount(ovText, 56), 1) * 14)
    );
    const vals = [
      idx + 1,
      st.staffCode,
      st.maNv || '',
      st.staffName || '',
      st.chucDanh || (st.isDoctor ? 'Bác Sĩ' : 'Nhân viên'),
      st.chucVu || '',
      st.roleLabel,
      st.departments.join(', '),
      st.totalWorkDays,
      st.inOfficeOnlyDays,
      st.overtimeDays,
      st.weekendDays,
      st.earliestTime,
      st.latestTime,
      roundHours(st.totalMinutes),
      roundHours(st.inOfficeMinutes),
      roundHours(st.overtimeMinutes),
      st.ylCount,
      st.thCount,
      st.kqCount,
      st.workDatesList.join(', '),
      ovText,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 3 || i === 8 };
      c.border = thinBorder;
      c.alignment = {
        horizontal: [1, 3, 4, 5, 6, 20, 21].includes(i) ? 'left' : 'center',
        vertical: 'middle',
        wrapText: i === 20 || i === 21,
      };
      if ([14, 15, 16].includes(i)) c.numFmt = '0.00';
      if (i === 21 && st.overtimeDetailsList.length > 0) {
        c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: '9A3412' } };
      }
    });
  });

  const widths6 = [5, 20, 12, 24, 20, 14, 22, 10, 11, 11, 11, 10, 10, 10, 12, 12, 12, 9, 9, 9, 28, 60];
  widths6.forEach((w, i) => (ws6.getColumn(i + 1).width = w));

  // SHEET 7: DANH SÁCH NHÂN VIÊN ĐÃ IMPORT (nếu có)
  if (staffDirectory.length > 0) {
    const xml3CchnSet = new Set(events.map(e => normalizeCchnKey(e.staffCode)));
    const ws7 = wb.addWorksheet('7_DanhSach_NhanVien', {
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers7 = [
      'STT',
      'Mã NV',
      'Tên nhân viên',
      'CMT Nhân viên',
      'Trình độ',
      'Chức danh',
      'Chức vụ',
      'Chứng chỉ hành nghề',
      'Trạng thái khớp XML3',
    ];
    ws7.mergeCells(1, 1, 1, headers7.length);
    ws7.getCell(1, 1).value = `DANH SÁCH NHÂN VIÊN ĐÃ IMPORT (${staffDirectory.length} NHÂN SỰ)`;
    ws7.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '334155' } };
    ws7.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws7.getRow(1).height = 24;

    ws7.getRow(2).height = 8;

    const hRow7 = ws7.getRow(3);
    hRow7.height = 22;
    headers7.forEach((h, i) => {
      const c = hRow7.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '334155' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = thinBorder;
    });

    staffDirectory.forEach((st, idx) => {
      const matched = Boolean(st.cchn && xml3CchnSet.has(normalizeCchnKey(st.cchn)));
      const row = ws7.getRow(4 + idx);
      row.height = 20;
      const vals = [
        idx + 1,
        st.maNv,
        st.tenNhanVien,
        st.cmt,
        st.trinhDo,
        st.chucDanh,
        st.chucVu,
        st.cchn,
        matched ? 'Có dữ liệu chấm công' : st.cchn ? 'Chưa phát sinh DL' : 'Không có CCHN',
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = {
          name: 'Times New Roman',
          size: 10,
          bold: i === 2 || (i === 8 && matched),
          color: i === 8 && matched ? { argb: '065F46' } : undefined,
        };
        c.border = thinBorder;
        c.alignment = { horizontal: i === 0 || i === 1 || i === 8 ? 'center' : 'left', vertical: 'middle' };
      });
    });

    [5, 14, 26, 18, 14, 22, 16, 22, 22].forEach((w, i) => (ws7.getColumn(i + 1).width = w));
  }

  // SHEET 8 - 12: THỐNG KÊ SỐ LƯỢNG, NHÓM DVKT & TỔNG HỢP DOANH THU NV (chỉ xuất khi exportMode === 'ALL')
  if (exportMode !== 'ATTENDANCE_ONLY' && dvktRecords.length > 0) {
    const dvktNv = computeDvktReport(dvktRecords, staffDirectory, 'NV_THUC_HIEN', effectiveRevMonth || undefined, {
      patients,
      patientDetails,
    });
    const dvktBs = computeDvktReport(dvktRecords, staffDirectory, 'BS_CHI_DINH', effectiveRevMonth || undefined, {
      patients,
      patientDetails,
    });

    addDvktReportSheet(
      wb,
      `${wb.worksheets.length + 1}_DVKT_NV_ThucHien`,
      `THỐNG KÊ SỐ LƯỢNG & TIỀN DVKT THEO NHÂN VIÊN THỰC HIỆN — ${revPeriodLabel}`,
      `Phạm vi: NHÂN VIÊN THỰC HIỆN (NGUOI_THUC_HIEN)  •  Dùng nút lọc ở dòng tiêu đề để lọc BS/NV hoặc Nhóm DVKT  •  Xuất: ${realTime.fullDateTime}`,
      dvktNv,
      '6D28D9',
      realTime,
      thinBorder
    );

    addDvktReportSheet(
      wb,
      `${wb.worksheets.length + 1}_DVKT_BS_ChiDinh`,
      `THỐNG KÊ SỐ LƯỢNG & TIỀN DVKT THEO BÁC SĨ CHỈ ĐỊNH — ${revPeriodLabel}`,
      `Phạm vi: BÁC SĨ CHỈ ĐỊNH (MA_BAC_SI)  •  Dùng nút lọc ở dòng tiêu đề để lọc BS hoặc Nhóm DVKT  •  Xuất: ${realTime.fullDateTime}`,
      dvktBs,
      '1E40AF',
      realTime,
      thinBorder
    );

    addDvktGroupSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_Nhom_NV`,
      `TỔNG HỢP TIỀN THEO NHÓM DVKT (NHÂN VIÊN THỰC HIỆN) — ${revPeriodLabel}`,
      `Phạm vi: NHÂN VIÊN THỰC HIỆN theo từng nhóm DVKT  •  Hỗ trợ AutoFilter  •  Xuất: ${realTime.fullDateTime}`,
      dvktNv,
      'NV thực hiện',
      '0F766E',
      realTime,
      thinBorder
    );

    addDvktGroupSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_Nhom_BS`,
      `TỔNG HỢP TIỀN THEO NHÓM DVKT (BÁC SĨ CHỈ ĐỊNH) — ${revPeriodLabel}`,
      `Phạm vi: BÁC SĨ CHỈ ĐỊNH theo từng nhóm DVKT  •  Hỗ trợ AutoFilter  •  Xuất: ${realTime.fullDateTime}`,
      dvktBs,
      'BS chỉ định',
      '0369A1',
      realTime,
      thinBorder
    );

    addDvktTypeSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_Theo_DVKT`,
      `TỔNG HỢP SỐ LƯỢNG & DOANH THU TỪNG LOẠI DVKT — ${revPeriodLabel}`,
      patientDetails,
      dvktRecords,
      effectiveRevMonth || undefined,
      { patients },
      '0F766E',
      realTime,
      thinBorder
    );
  }

  if (exportMode !== 'ATTENDANCE_ONLY' && drugRecords.length > 0) {
    const effectiveDrugMonth = resolveEffectiveDrugMonth(drugRecords, effectiveRevMonth || undefined, caseMonthMap);
    const scopedDrugsForRange = effectiveDrugMonth
      ? filterByCaseMonth(drugRecords, effectiveDrugMonth, caseMonthMap)
      : drugRecords;
    const drugMaLkSet = new Set(scopedDrugsForRange.map(r => r.maLk).filter(Boolean));
    const drugAllRangeSuffix = formatAdmissionDischargeRangeLabel({
      patients,
      patientDetails,
      drugRecords: scopedDrugsForRange,
      allowedMaLk: drugMaLkSet.size > 0 ? drugMaLkSet : undefined,
    });
    const drugPeriodNote = effectiveDrugMonth
      ? revPeriodLabel
      : `TOÀN BỘ FILE THUỐC ĐÃ NẠP${drugAllRangeSuffix}`;
    const drugRep = computeDrugReport(drugRecords, staffDirectory, effectiveDrugMonth, {
      patients,
      patientDetails,
    });
    addDrugDetailSheet(
      wb,
      `${wb.worksheets.length + 1}_ChiTiet_Thuoc_TheoBS`,
      `CHI TIẾT KÊ ĐƠN THUỐC THEO BÁC SĨ — ${drugPeriodNote}`,
      `Bác sĩ kê thuốc nào • Số lượng • Tổng tiền • Tiền BH thanh toán • Xuất: ${realTime.fullDateTime}`,
      drugRep,
      'B45309',
      realTime,
      thinBorder
    );
    addDoctorDrugSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_TienThuoc_BS`,
      `TỔNG HỢP TIỀN THUỐC THEO TỪNG BÁC SĨ — ${drugPeriodNote}`,
      `Mỗi bác sĩ 1 hàng • Chỉ báo cáo tổng tiền thuốc & BHTT • Xuất: ${realTime.fullDateTime}`,
      drugRep,
      '92400E',
      realTime,
      thinBorder
    );
    addDrugTypeSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_TheoLoaiThuoc`,
      `TỔNG DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC — ${drugPeriodNote}`,
      `Gộp toàn bộ theo từng loại thuốc • Số lượt kê • Tổng số lượng • Tổng tiền • Tiền BH thanh toán • Xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      '0F766E',
      realTime,
      thinBorder
    );
    addDrugDailyTypeSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_Thuoc_TheoNgay`,
      `DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC THEO NGÀY — ${drugPeriodNote}`,
      `Chi tiết từng ngày & từng loại thuốc • Số lượt kê • Tổng số lượng • Tổng tiền • Tiền BH thanh toán • Xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      '0369A1',
      realTime,
      thinBorder
    );
    addDoctorDailyDrugSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_BS_KeThuoc_TheoNgay`,
      `BÁC SĨ KÊ ĐƠN TỪNG LOẠI THUỐC THEO NGÀY (XML2) — ${drugPeriodNote}`,
      `Tổng hợp theo Ngày + Bác sĩ + Loại thuốc • Xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      staffDirectory,
      '1E40AF',
      realTime,
      thinBorder
    );
  }

  if (exportMode !== 'ATTENDANCE_ONLY' && patientDetails.length > 0) {
    const matchedDetailsByCase =
      effectiveRevMonth && effectiveRevMonth !== 'ALL'
        ? filterByCaseMonth(patientDetails, effectiveRevMonth, caseMonthMap)
        : patientDetails;
    const hasMonthMatch = Boolean(effectiveRevMonth && effectiveRevMonth !== 'ALL' && matchedDetailsByCase.length > 0);
    const enrichedAllDetails = enrichPatientDetails(patientDetails, patients);
    const enrichedDetails = hasMonthMatch
      ? filterByCaseMonth(enrichedAllDetails, effectiveRevMonth, caseMonthMap)
      : enrichedAllDetails;
    const sortedDetails = sortPatientDetails(enrichedDetails);
    const allPatMaLk = new Set(sortedDetails.map(d => d.maLk).filter(Boolean));
    const allPatRangeSuffix = formatAdmissionDischargeRangeLabel({
      patients,
      patientDetails: sortedDetails,
      allowedMaLk: allPatMaLk.size > 0 ? allPatMaLk : undefined,
    });
    const periodNote = hasMonthMatch ? revPeriodLabel : `TOÀN BỘ HỒ SƠ${allPatRangeSuffix}`;

    addPatientDetailRevenueSheet(
      wb,
      `${wb.worksheets.length + 1}_ChiTiet_DoanhThu_BN`,
      `BẢNG KÊ DOANH THU CHI TIẾT BỆNH NHÂN (DVKT & THUỐC) — ${periodNote}`,
      sortedDetails,
      realTime,
      thinBorder
    );
    addPatientVisitSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_Theo_BenhNhan`,
      `TỔNG HỢP DOANH THU THEO TỪNG BỆNH NHÂN — ${periodNote}`,
      sortedDetails,
      realTime,
      thinBorder
    );
    addCombinedDvktDrugSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_DVKT_Thuoc`,
      `TỔNG HỢP SỐ LƯỢNG DVKT & THUỐC (MÃ, TÊN, ĐVT, SỐ LƯỢNG, TIỀN) — ${periodNote}`,
      sortedDetails,
      realTime,
      thinBorder
    );
    addCostBreakdownSummarySheet(
      wb,
      `${wb.worksheets.length + 1}_TongHop_ChiPhi_KCB`,
      `TỔNG HỢP CHI PHÍ KCB BHYT THEO NHÓM CHI PHÍ — ${periodNote}`,
      sortedDetails,
      patients,
      realTime,
      thinBorder
    );
  }

  if (exportMode !== 'ATTENDANCE_ONLY' && (dvktRecords.length > 0 || drugRecords.length > 0)) {
    const revenueReport = computeStaffRevenueReport(dvktRecords, staffDirectory, effectiveRevMonth || undefined, {
      drugRecords,
      patients,
      patientDetails,
    });
    const revIdx = wb.worksheets.length + 1;
    addStaffRevenueSummarySheet(
      wb,
      `${revIdx}_TongHop_DoanhThu_NV`,
      `BÁO CÁO TỔNG HỢP DOANH THU TỪNG NHÂN VIÊN — ${revPeriodLabel}`,
      `Mỗi nhân viên 1 hàng • Nguồn: ${dvktRecords.length > 0 && drugRecords.length > 0 ? 'XML3 DVKT + XML2 Thuốc' : dvktRecords.length > 0 ? 'XML3 DVKT' : 'XML2 Thuốc'} • Chỉ tính tiền • Xuất: ${realTime.fullDateTime}`,
      revenueReport,
      realTime,
      thinBorder,
      'ALL'
    );
  }

  if (exportMode !== 'ATTENDANCE_ONLY' && patientDetails.some(d => d.loai === 'DVKT')) {
    addDvktGroupDetailSheets({
      wb,
      patientDetails,
      patients,
      xml4Records,
      staffDirectory,
      monthKey: effectiveRevMonth,
      realTime,
      thinBorder,
      prefixWithSheetIndex: true,
    });
  }

  if (exportMode !== 'ATTENDANCE_ONLY' && patientDetails.some(d => d.loai === 'DVKT' && Boolean((d.maMay || '').trim()))) {
    addMachineCapacitySheets({
      wb,
      patientDetails,
      patients,
      monthKey: effectiveRevMonth,
      filterOpts: { officeCfg },
      realTime,
      thinBorder,
      prefixWithSheetIndex: true,
    });
  }

  const fileName =
    exportMode === 'ATTENDANCE_ONLY'
      ? `ChamCong_NhanVien_${periodFileTag}_xuat_${realTime.fileStamp}.xlsx`
      : `ChamCong_ToanBo_${periodFileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

export async function exportChamCongWorkbook(params: {
  events: RawAttendanceEvent[];
  dvktRecords?: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  xml4Records?: Xml4ClsRecord[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string; // YYYY-MM
  revenueMonthKey?: string;
  officeCfg: OfficeHoursConfig;
  includeZeroWorkStaff?: boolean;
  exportMode?: 'ALL' | 'ATTENDANCE_ONLY';
}): Promise<void> {
  const { wb, fileName } = buildChamCongWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Tạo Workbook Excel Báo cáo Thống kê DVKT, Thuốc (nếu có) & Doanh thu theo nhân viên
 */
export function buildDvktReportWorkbook(params: {
  dvktRecords: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string;
  roleFilter?: ChamCongRole | 'ALL';
  groupCodes?: string[];
  staffCode?: string;
  searchQuery?: string;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const {
    dvktRecords,
    drugRecords = [],
    patientDetails = [],
    patients = [],
    staffDirectory,
    monthKey,
    roleFilter = 'ALL',
    groupCodes,
    staffCode,
    searchQuery,
  } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);
  const isAllMonths = !monthKey || monthKey === 'ALL';
  const [yearNum, monthNum] = !isAllMonths
    ? monthKey.split('-').map(Number)
    : [now.getFullYear(), now.getMonth() + 1];
  const mmPad = String(monthNum).padStart(2, '0');
  const caseMonthMap = buildCaseMonthMap({
    patients,
    patientDetails,
    dvktRecords,
    drugRecords,
  });
  const scopedDvkt = isAllMonths ? dvktRecords : filterByCaseMonth(dvktRecords, monthKey, caseMonthMap);
  const scopedDrugs = isAllMonths ? drugRecords : filterByCaseMonth(drugRecords, monthKey, caseMonthMap);
  const scopedDetails = isAllMonths
    ? patientDetails
    : filterByCaseMonth(patientDetails, monthKey, caseMonthMap);
  const allowedMaLk = new Set<string>();
  for (const r of scopedDvkt) if (r.maLk) allowedMaLk.add(r.maLk);
  for (const r of scopedDrugs) if (r.maLk) allowedMaLk.add(r.maLk);
  for (const d of scopedDetails) if (d.maLk) allowedMaLk.add(d.maLk);
  if (!isAllMonths) {
    for (const [lk, cm] of caseMonthMap.entries()) {
      if (cm === monthKey) allowedMaLk.add(lk);
    }
  }
  const rangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: scopedDetails,
    dvktRecords: scopedDvkt,
    drugRecords: scopedDrugs,
    allowedMaLk: !isAllMonths && allowedMaLk.size > 0 ? allowedMaLk : undefined,
  });
  const periodLabel = `${isAllMonths ? 'TOÀN BỘ HỒ SƠ' : `THÁNG ${mmPad}/${yearNum}`}${rangeSuffix}`;
  const fileTag = isAllMonths ? 'ToanBoHoSo' : `T${mmPad}_${yearNum}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bao Cao DVKT XML3 & Thuoc XML2';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  const filterOpts = { groupCodes, staffCode, searchQuery, patients, patientDetails };
  const filterParts: string[] = [];
  if (groupCodes && groupCodes.length > 0) {
    filterParts.push(
      `Nhóm: ${groupCodes.map(c => `${normalizeDvktGroupCode(c)} (${getDvktGroupName(c)})`).join(', ')}`
    );
  }
  if (staffCode) {
    const dirMatch = staffDirectory.find(
      s => normalizeCchnKey(s.cchn) === normalizeCchnKey(staffCode)
    );
    filterParts.push(
      `Nhân sự: ${dirMatch?.tenNhanVien ? `${dirMatch.tenNhanVien} (${staffCode})` : staffCode}`
    );
  }
  if (searchQuery && searchQuery.trim()) {
    filterParts.push(`Từ khóa: "${searchQuery.trim()}"`);
  }
  const hasCustomFilter = filterParts.length > 0 || roleFilter !== 'ALL';
  const filterDesc =
    filterParts.length > 0
      ? `Bộ lọc: ${filterParts.join(' | ')}`
      : 'Toàn bộ nhóm DVKT & nhân sự (dùng AutoFilter dòng 4 để lọc tùy chọn)';

  let nextIdx = 1;

  if (dvktRecords.length > 0 && (roleFilter === 'NV_THUC_HIEN' || roleFilter === 'ALL')) {
    const dvktNv = computeDvktReport(
      dvktRecords,
      staffDirectory,
      'NV_THUC_HIEN',
      monthKey || undefined,
      filterOpts
    );
    addDvktReportSheet(
      wb,
      `${nextIdx++}_DVKT_NV_ThucHien`,
      `THỐNG KÊ SỐ LƯỢNG & TIỀN DVKT — NHÂN VIÊN THỰC HIỆN — ${periodLabel}`,
      `${filterDesc}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      dvktNv,
      '6D28D9',
      realTime,
      thinBorder
    );
    addDvktGroupSummarySheet(
      wb,
      roleFilter === 'ALL' ? `${nextIdx++}_TongHop_Nhom_NV` : `${nextIdx++}_TongHop_TheoNhom`,
      `TỔNG HỢP TIỀN THEO NHÓM DVKT — NHÂN VIÊN THỰC HIỆN — ${periodLabel}`,
      `${filterDesc}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      dvktNv,
      'NV thực hiện',
      '0F766E',
      realTime,
      thinBorder
    );
  }

  if (dvktRecords.length > 0 && (roleFilter === 'BS_CHI_DINH' || roleFilter === 'ALL')) {
    const dvktBs = computeDvktReport(
      dvktRecords,
      staffDirectory,
      'BS_CHI_DINH',
      monthKey || undefined,
      filterOpts
    );
    addDvktReportSheet(
      wb,
      `${nextIdx++}_DVKT_BS_ChiDinh`,
      `THỐNG KÊ SỐ LƯỢNG & TIỀN DVKT — BÁC SĨ CHỈ ĐỊNH — ${periodLabel}`,
      `${filterDesc}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      dvktBs,
      '1E40AF',
      realTime,
      thinBorder
    );
    addDvktGroupSummarySheet(
      wb,
      roleFilter === 'ALL' ? `${nextIdx++}_TongHop_Nhom_BS` : `${nextIdx++}_TongHop_TheoNhom`,
      `TỔNG HỢP TIỀN THEO NHÓM DVKT — BÁC SĨ CHỈ ĐỊNH — ${periodLabel}`,
      `${filterDesc}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      dvktBs,
      'BS chỉ định',
      '0369A1',
      realTime,
      thinBorder
    );
  }

  if (dvktRecords.length > 0 || patientDetails.some(d => d.loai === 'DVKT')) {
    addDvktTypeSummarySheet(
      wb,
      `${nextIdx++}_TongHop_Theo_DVKT`,
      `TỔNG HỢP SỐ LƯỢNG & DOANH THU TỪNG LOẠI DVKT — ${periodLabel}`,
      patientDetails,
      dvktRecords,
      monthKey || undefined,
      filterOpts,
      '0F766E',
      realTime,
      thinBorder
    );
  }

  if (drugRecords.length > 0 && roleFilter !== 'NV_THUC_HIEN') {
    const effectiveDrugMonth = resolveEffectiveDrugMonth(drugRecords, monthKey || undefined, caseMonthMap);
    const scopedDrugForRange = effectiveDrugMonth
      ? filterByCaseMonth(drugRecords, effectiveDrugMonth, caseMonthMap)
      : drugRecords;
    const allDrugRangeSuffix = formatAdmissionDischargeRangeLabel({
      patients,
      patientDetails,
      drugRecords: scopedDrugForRange,
      allowedMaLk: (() => {
        const s = new Set(scopedDrugForRange.map(r => r.maLk).filter(Boolean));
        return s.size > 0 ? s : undefined;
      })(),
    });
    const drugPeriodLabel = effectiveDrugMonth
      ? periodLabel
      : `TOÀN BỘ FILE THUỐC${allDrugRangeSuffix}`;
    const drugRep = computeDrugReport(drugRecords, staffDirectory, effectiveDrugMonth, filterOpts);
    addDrugDetailSheet(
      wb,
      `${nextIdx++}_ChiTiet_Thuoc_TheoBS`,
      `CHI TIẾT BÁC SĨ KÊ ĐƠN TỪNG LOẠI THUỐC — ${drugPeriodLabel}`,
      `${filterDesc}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      drugRep,
      'B45309',
      realTime,
      thinBorder
    );
    addDoctorDrugSummarySheet(
      wb,
      `${nextIdx++}_TongHop_TienThuoc_BS`,
      `TỔNG HỢP TIỀN THUỐC THEO TỪNG BÁC SĨ — ${drugPeriodLabel}`,
      `Mỗi bác sĩ 1 hàng • Chỉ báo cáo tổng tiền thuốc & BHTT • Thời gian xuất: ${realTime.fullDateTime}`,
      drugRep,
      '92400E',
      realTime,
      thinBorder
    );
    addDrugTypeSummarySheet(
      wb,
      `${nextIdx++}_TongHop_TheoLoaiThuoc`,
      `TỔNG DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC — ${drugPeriodLabel}`,
      `Gộp toàn bộ theo từng loại thuốc • Số lượt kê • Tổng số lượng • Tổng tiền • Tiền BH thanh toán • Thời gian xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      '0F766E',
      realTime,
      thinBorder
    );
    addDrugDailyTypeSummarySheet(
      wb,
      `${nextIdx++}_Thuoc_TheoNgay`,
      `DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC THEO NGÀY — ${drugPeriodLabel}`,
      `${filterDesc} • Gộp theo từng ngày & từng loại thuốc • Thời gian xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      '0369A1',
      realTime,
      thinBorder
    );
    addDoctorDailyDrugSummarySheet(
      wb,
      `${nextIdx++}_BS_KeThuoc_TheoNgay`,
      `BÁC SĨ KÊ ĐƠN TỪNG LOẠI THUỐC THEO NGÀY (XML2) — ${drugPeriodLabel}`,
      `${filterDesc} • Tổng hợp theo Ngày + Bác sĩ + Loại thuốc • Thời gian xuất: ${realTime.fullDateTime}`,
      drugRep.filteredRecords,
      staffDirectory,
      '1E40AF',
      realTime,
      thinBorder
    );
  }

  if (dvktRecords.length > 0 || drugRecords.length > 0) {
    const revenueReport = computeStaffRevenueReport(
      dvktRecords,
      staffDirectory,
      monthKey || undefined,
      { ...filterOpts, drugRecords }
    );
    addStaffRevenueSummarySheet(
      wb,
      `${nextIdx++}_TongHop_DoanhThu_NV`,
      `BÁO CÁO TỔNG HỢP DOANH THU TỪNG NHÂN VIÊN — ${periodLabel}`,
      `${filterDesc}  •  Nguồn: ${dvktRecords.length > 0 && drugRecords.length > 0 ? 'XML3 DVKT + XML2 Thuốc' : dvktRecords.length > 0 ? 'XML3 DVKT' : 'XML2 Thuốc'}  •  Thời gian xuất: ${realTime.fullDateTime}`,
      revenueReport,
      realTime,
      thinBorder,
      roleFilter
    );
  }

  const prefix = hasCustomFilter ? 'BaoCao_DVKT_Loc' : 'KPI_DVKT_DoanhThu';
  const fileName = `${prefix}_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

/**
 * Tạo Workbook Excel 1 sheet Tổng hợp doanh thu từng nhân viên (Thực hiện & Chỉ định, chỉ tính tiền)
 */
export function buildStaffRevenueWorkbook(params: {
  dvktRecords: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string;
  roleFilter?: 'ALL' | ChamCongRole;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const {
    dvktRecords,
    drugRecords = [],
    patientDetails = [],
    patients = [],
    staffDirectory,
    monthKey,
    roleFilter = 'ALL',
  } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);
  const isAllMonths = !monthKey || monthKey === 'ALL';
  const [yearNum, monthNum] = !isAllMonths
    ? monthKey.split('-').map(Number)
    : [now.getFullYear(), now.getMonth() + 1];
  const mmPad = String(monthNum).padStart(2, '0');
  const caseMonthMap = buildCaseMonthMap({
    patients,
    patientDetails,
    dvktRecords,
    drugRecords,
  });
  const scopedDvkt = isAllMonths ? dvktRecords : filterByCaseMonth(dvktRecords, monthKey, caseMonthMap);
  const scopedDrugs = isAllMonths ? drugRecords : filterByCaseMonth(drugRecords, monthKey, caseMonthMap);
  const scopedDetails = isAllMonths
    ? patientDetails
    : filterByCaseMonth(patientDetails, monthKey, caseMonthMap);
  const allowedMaLk = new Set<string>();
  for (const r of scopedDvkt) if (r.maLk) allowedMaLk.add(r.maLk);
  for (const r of scopedDrugs) if (r.maLk) allowedMaLk.add(r.maLk);
  for (const d of scopedDetails) if (d.maLk) allowedMaLk.add(d.maLk);
  if (!isAllMonths) {
    for (const [lk, cm] of caseMonthMap.entries()) {
      if (cm === monthKey) allowedMaLk.add(lk);
    }
  }
  const rangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: scopedDetails,
    dvktRecords: scopedDvkt,
    drugRecords: scopedDrugs,
    allowedMaLk: !isAllMonths && allowedMaLk.size > 0 ? allowedMaLk : undefined,
  });
  const periodLabel = `${isAllMonths ? 'TOÀN BỘ HỒ SƠ' : `THÁNG ${mmPad}/${yearNum}`}${rangeSuffix}`;
  const fileTag = isAllMonths ? 'ToanBoHoSo' : `T${mmPad}_${yearNum}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tong Hop Doanh Thu NV XML3 & XML2';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  const revenueReport = computeStaffRevenueReport(
    dvktRecords,
    staffDirectory,
    monthKey || undefined,
    { drugRecords, patients, patientDetails }
  );
  addStaffRevenueSummarySheet(
    wb,
    'TongHop_DoanhThu_NV',
    `BÁO CÁO TỔNG HỢP DOANH THU TỪNG NHÂN VIÊN — ${periodLabel}`,
    `Mỗi nhân viên 1 hàng • Nguồn: ${dvktRecords.length > 0 && drugRecords.length > 0 ? 'XML3 DVKT + XML2 Thuốc' : dvktRecords.length > 0 ? 'XML3 DVKT' : 'XML2 Thuốc'} • Chỉ tính tiền • Xuất: ${realTime.fullDateTime}`,
    revenueReport,
    realTime,
    thinBorder,
    roleFilter
  );

  const fileName = `TongHop_DoanhThu_NV_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

/**
 * Xuất file Excel Báo cáo Tổng hợp Doanh Thu theo từng nhân viên (1 sheet tách Thực hiện & Chỉ định)
 */
export async function exportStaffRevenueWorkbook(params: {
  dvktRecords: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string;
  roleFilter?: 'ALL' | ChamCongRole;
}): Promise<void> {
  const { wb, fileName } = buildStaffRevenueWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Xuất riêng file Excel Báo cáo Thống kê DVKT, Thuốc & Tiền theo nhân viên / nhóm DVKT (hỗ trợ xuất theo bộ lọc tùy chọn)
 */
export async function exportDvktReportWorkbook(params: {
  dvktRecords: RawDvktRecord[];
  drugRecords?: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey: string;
  roleFilter?: ChamCongRole | 'ALL';
  groupCodes?: string[];
  staffCode?: string;
  searchQuery?: string;
}): Promise<void> {
  const { wb, fileName } = buildDvktReportWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Thống kê thuốc (XML2 / MẪU THUỐC.xlsx) theo từng bác sĩ chỉ định
 */
export function computeDrugReport(
  drugRecords: RawDrugRecord[],
  staffDirectory: StaffDirectoryItem[],
  monthFilter?: string,
  options?: {
    groupCodes?: string[];
    staffCode?: string;
    searchQuery?: string;
    patients?: PatientXml1Info[];
    patientDetails?: PatientDetailRevenueRow[];
  }
): DrugReportResult {
  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) dirByCchn.set(key, item);
  }

  const caseMonthMap = buildCaseMonthMap({
    patients: options?.patients,
    patientDetails: options?.patientDetails,
    drugRecords,
  });
  const availableMonths = collectAvailableCaseMonths({
    patients: options?.patients,
    patientDetails: options?.patientDetails,
    drugRecords,
  });

  const useMonth = monthFilter && monthFilter !== 'ALL' ? monthFilter : '';
  const baseForMonth = filterByCaseMonth(drugRecords, useMonth, caseMonthMap);

  const availGroupCounts = new Map<string, number>();
  for (const rec of baseForMonth) {
    const normCode = normalizeDvktGroupCode(rec.maNhom);
    availGroupCounts.set(normCode, (availGroupCounts.get(normCode) || 0) + 1);
  }
  const availableGroups = Array.from(availGroupCounts.entries())
    .map(([code, count]) => ({ code, name: getDvktGroupName(code), count }))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  const normalizedGroupFilter =
    options?.groupCodes && options.groupCodes.length > 0
      ? new Set(options.groupCodes.map(c => normalizeDvktGroupCode(c)))
      : null;
  const normalizedStaffFilter = options?.staffCode ? normalizeCchnKey(options.staffCode) : '';
  const searchQ = (options?.searchQuery || '').trim().toLowerCase();

  const preFiltered = baseForMonth.filter(r => {
    if (normalizedGroupFilter && !normalizedGroupFilter.has(normalizeDvktGroupCode(r.maNhom))) {
      return false;
    }
    if (normalizedStaffFilter && normalizeCchnKey(r.staffCode) !== normalizedStaffFilter) {
      return false;
    }
    return true;
  });

  const docBuckets = new Map<string, RawDrugRecord[]>();
  for (const rec of preFiltered) {
    const key = normalizeCchnKey(rec.staffCode);
    const arr = docBuckets.get(key);
    if (arr) arr.push(rec);
    else docBuckets.set(key, [rec]);
  }

  const doctorReports: DoctorDrugReport[] = [];
  const filteredRecords: RawDrugRecord[] = [];
  const globalCaseSet = new Set<string>();
  const globalDrugTypeSet = new Set<string>();
  let totalPrescriptions = 0;
  let totalQuantity = 0;
  let totalTienBv = 0;
  let totalTienBh = 0;
  let totalTienBhtt = 0;
  let totalTienBntt = 0;
  let totalTienBncct = 0;

  for (const [normKey, rawRecs] of docBuckets.entries()) {
    const dirInfo = dirByCchn.get(normKey);
    const staffCode = dirInfo?.cchn || rawRecs[0].staffCode;
    const maNv = dirInfo?.maNv || '';
    const staffName = dirInfo?.tenNhanVien || '';
    const chucDanh = dirInfo?.chucDanh || 'Bác sĩ';
    const chucVu = dirInfo?.chucVu || '';

    let recs = rawRecs;
    if (searchQ) {
      const staffMatch =
        staffCode.toLowerCase().includes(searchQ) ||
        staffName.toLowerCase().includes(searchQ) ||
        maNv.toLowerCase().includes(searchQ) ||
        chucDanh.toLowerCase().includes(searchQ);
      if (!staffMatch) {
        recs = rawRecs.filter(
          r =>
            r.maThuoc.toLowerCase().includes(searchQ) ||
            r.tenThuoc.toLowerCase().includes(searchQ) ||
            r.hamLuong.toLowerCase().includes(searchQ) ||
            r.donViTinh.toLowerCase().includes(searchQ) ||
            r.maNhom.toLowerCase().includes(searchQ) ||
            r.tenNhom.toLowerCase().includes(searchQ) ||
            r.maLk.toLowerCase().includes(searchQ)
        );
        if (recs.length === 0) continue;
      }
    }

    const deptSet = new Set<string>();
    const docCaseSet = new Set<string>();
    const drugMap = new Map<string, { item: DrugItemSummary; caseSet: Set<string> }>();

    let docLan = 0;
    let docSl = 0;
    let docBv = 0;
    let docBh = 0;
    let docBhtt = 0;
    let docBncct = 0;
    let docBntt = 0;

    for (const r of recs) {
      filteredRecords.push(r);
      if (r.maKhoa) deptSet.add(r.maKhoa);
      if (r.maLk) {
        docCaseSet.add(r.maLk);
        globalCaseSet.add(r.maLk);
      }
      globalDrugTypeSet.add(`${r.maThuoc}|${r.tenThuoc}`);

      const normNhom = normalizeDvktGroupCode(r.maNhom);
      const tenNhom = r.tenNhom || getDvktGroupName(normNhom);
      const dKey = `${r.maThuoc}|${r.tenThuoc}|${r.donViTinh}|${r.donGia}`;

      let entry = drugMap.get(dKey);
      if (!entry) {
        entry = {
          item: {
            maThuoc: r.maThuoc,
            tenThuoc: r.tenThuoc,
            donViTinh: r.donViTinh,
            hamLuong: r.hamLuong,
            maNhom: normNhom,
            tenNhom,
            soLanKe: 0,
            soHoSo: 0,
            tongSoLuong: 0,
            donGia: r.donGia,
            tongTienBv: 0,
            tongTienBh: 0,
            tongTienBhtt: 0,
            tongTienBncct: 0,
            tongTienBntt: 0,
          },
          caseSet: new Set<string>(),
        };
        drugMap.set(dKey, entry);
      }

      if (r.maLk) entry.caseSet.add(r.maLk);
      entry.item.soHoSo = entry.caseSet.size;
      entry.item.soLanKe += 1;
      entry.item.tongSoLuong = roundMoney2(entry.item.tongSoLuong + r.soLuong);
      entry.item.tongTienBv = roundMoney2(entry.item.tongTienBv + r.thanhTienBv);
      entry.item.tongTienBh = roundMoney2(entry.item.tongTienBh + r.thanhTienBh);
      entry.item.tongTienBhtt = roundMoney2(entry.item.tongTienBhtt + r.tienBhtt);
      entry.item.tongTienBncct = roundMoney2(entry.item.tongTienBncct + r.tienBncct);
      entry.item.tongTienBntt = roundMoney2(entry.item.tongTienBntt + r.tienBntt);

      docLan += 1;
      docSl = roundMoney2(docSl + r.soLuong);
      docBv = roundMoney2(docBv + r.thanhTienBv);
      docBh = roundMoney2(docBh + r.thanhTienBh);
      docBhtt = roundMoney2(docBhtt + r.tienBhtt);
      docBncct = roundMoney2(docBncct + r.tienBncct);
      docBntt = roundMoney2(docBntt + r.tienBntt);
    }

    const drugs = Array.from(drugMap.values())
      .map(e => e.item)
      .sort((a, b) => {
        if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
        return b.tongSoLuong - a.tongSoLuong;
      });

    doctorReports.push({
      staffCode,
      maNv,
      staffName,
      chucDanh,
      chucVu,
      inDirectory: Boolean(dirInfo),
      departments: Array.from(deptSet).sort(),
      soHoSo: docCaseSet.size,
      tongSoLoaiThuoc: drugs.length,
      tongSoLanKe: docLan,
      tongSoLuong: docSl,
      tongTienBv: docBv,
      tongTienBh: docBh,
      tongTienBhtt: docBhtt,
      tongTienBncct: docBncct,
      tongTienBntt: docBntt,
      drugs,
    });

    totalPrescriptions += docLan;
    totalQuantity = roundMoney2(totalQuantity + docSl);
    totalTienBv = roundMoney2(totalTienBv + docBv);
    totalTienBh = roundMoney2(totalTienBh + docBh);
    totalTienBhtt = roundMoney2(totalTienBhtt + docBhtt);
    totalTienBntt = roundMoney2(totalTienBntt + docBntt);
    totalTienBncct = roundMoney2(totalTienBncct + docBncct);
  }

  doctorReports.sort((a, b) => {
    if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
    return a.staffCode.localeCompare(b.staffCode);
  });

  return {
    doctorReports,
    filteredRecords,
    availableMonths,
    availableGroups,
    grandTotals: {
      totalDoctors: doctorReports.length,
      totalCases: globalCaseSet.size,
      totalDrugTypes: globalDrugTypeSet.size,
      totalPrescriptions,
      totalQuantity,
      totalTienBv,
      totalTienBh,
      totalTienBhtt,
      totalTienBntt,
      totalTienBncct,
    },
  };
}

function addDrugDetailSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  report: DrugReportResult,
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên bác sĩ',
    'Chức danh',
    'Mã thuốc',
    'Tên thuốc',
    'ĐVT',
    'Hàm lượng',
    'Mã nhóm',
    'Tên nhóm thuốc',
    'Số lượt kê',
    'Tổng SL',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 24;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let rowIdx = 4;
  let stt = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  report.doctorReports.forEach((docRep, docIdx) => {
    const rowBgHex = docIdx % 2 === 1 ? 'FFFBEB' : 'FFFFFF';
    for (const d of docRep.drugs) {
      stt++;
      const row = ws.getRow(rowIdx++);
      row.height = Math.max(20, 10 + Math.ceil((d.tenThuoc.length || 1) / 36) * 13);
      const vals = [
        stt,
        docRep.staffCode,
        docRep.maNv || '',
        docRep.staffName || docRep.staffCode,
        docRep.chucDanh || '',
        d.maThuoc,
        d.tenThuoc,
        d.donViTinh || '',
        d.hamLuong || '',
        d.maNhom || '',
        d.tenNhom || getDvktGroupName(d.maNhom),
        d.soLanKe,
        d.tongSoLuong,
        d.donGia,
        d.tongTienBv,
        d.tongTienBh,
        d.tongTienBhtt,
        d.tongTienBntt,
        d.tongTienBncct,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 3 || i === 14 || i === 15 || i === 16 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBgHex } };
        c.border = thinBorder;
        if ([1, 3, 4, 6, 8, 10].includes(i)) {
          c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 6 || i === 8 };
        } else if (i >= 13) {
          c.alignment = { horizontal: 'right', vertical: 'middle' };
          c.numFmt = moneyFmt(Number(v));
        } else {
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      });
    }
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 11);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG THUỐC (tự tính lại khi Filter • ${report.grandTotals.totalDoctors} BS • ${report.grandTotals.totalDrugTypes} loại thuốc)`,
    '', '', '', '', '', '', '', '', '', '',
    subCell('L', report.grandTotals.totalPrescriptions),
    subCell('M', report.grandTotals.totalQuantity),
    '',
    subCell('O', report.grandTotals.totalTienBv),
    subCell('P', report.grandTotals.totalTienBh),
    subCell('Q', report.grandTotals.totalTienBhtt),
    subCell('R', report.grandTotals.totalTienBntt),
    subCell('S', report.grandTotals.totalTienBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 11) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) c.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (i >= 14) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = {
        14: report.grandTotals.totalTienBv,
        15: report.grandTotals.totalTienBh,
        16: report.grandTotals.totalTienBhtt,
        17: report.grandTotals.totalTienBntt,
        18: report.grandTotals.totalTienBncct,
      };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    } else {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
  ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

  [5, 20, 12, 24, 18, 14, 34, 9, 20, 9, 22, 10, 10, 13, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function addDoctorDrugSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  report: DrugReportResult,
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên bác sĩ',
    'Chức danh',
    'Số hồ sơ (Đơn)',
    'Số loại thuốc',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 24;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let rowIdx = 4;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  report.doctorReports.forEach((docRep, idx) => {
    const r = ws.getRow(rowIdx++);
    r.height = 22;
    const bgHex = idx % 2 === 1 ? 'FFFBEB' : 'FFFFFF';
    const vals = [
      idx + 1,
      docRep.staffCode,
      docRep.maNv || '',
      docRep.staffName || docRep.staffCode,
      docRep.chucDanh || '',
      docRep.soHoSo,
      docRep.tongSoLoaiThuoc,
      docRep.tongTienBv,
      docRep.tongTienBh,
      docRep.tongTienBhtt,
      docRep.tongTienBntt,
      docRep.tongTienBncct,
    ];
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 3 || i === 7 || i === 8 || i === 9,
        color: i === 9 ? { argb: '065F46' } : i === 7 || i === 8 ? { argb: 'B45309' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if ([1, 3, 4].includes(i)) {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      } else if (i >= 7) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      }
    });
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 7);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG TIỀN THUỐC (${report.grandTotals.totalDoctors} bác sĩ • ${report.grandTotals.totalCases} hồ sơ)`,
    '', '', '', '', '', '',
    subCell('H', report.grandTotals.totalTienBv),
    subCell('I', report.grandTotals.totalTienBh),
    subCell('J', report.grandTotals.totalTienBhtt),
    subCell('K', report.grandTotals.totalTienBntt),
    subCell('L', report.grandTotals.totalTienBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 7) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) c.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = {
        7: report.grandTotals.totalTienBv,
        8: report.grandTotals.totalTienBh,
        9: report.grandTotals.totalTienBhtt,
        10: report.grandTotals.totalTienBntt,
        11: report.grandTotals.totalTienBncct,
      };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 3, fRow, headers.length);
  ws.getCell(fRow, headers.length - 3).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 3).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 3).alignment = { horizontal: 'center' };

  [6, 22, 12, 26, 20, 14, 14, 18, 18, 20, 18, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function addDrugOrderLogSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  records: RawDrugRecord[],
  staffDirectory: StaffDirectoryItem[],
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) dirByCchn.set(key, item);
  }

  const headers = [
    'STT',
    'Ngày YL',
    'Giờ YL',
    'Chứng chỉ hành nghề',
    'Tên bác sĩ',
    'Mã LK',
    'Khoa',
    'Mã nhóm',
    'Tên nhóm',
    'Mã thuốc',
    'Tên thuốc',
    'ĐVT',
    'Số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 24;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  const sorted = [...records].sort((a, b) => {
    if (a.staffCode !== b.staffCode) return a.staffCode.localeCompare(b.staffCode);
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.timeStr !== b.timeStr) return a.timeStr.localeCompare(b.timeStr);
    return a.maLk.localeCompare(b.maLk);
  });

  let rowIdx = 4;
  let totalSl = 0;
  let totalBv = 0;
  let totalBh = 0;
  let totalBhtt = 0;
  let totalBntt = 0;
  let totalBncct = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  sorted.forEach((rec, idx) => {
    const dirInfo = dirByCchn.get(normalizeCchnKey(rec.staffCode));
    const row = ws.getRow(rowIdx++);
    row.height = 20;
    const maNhom = normalizeDvktGroupCode(rec.maNhom);
    const tenNhom = rec.tenNhom || getDvktGroupName(maNhom);
    const vals = [
      idx + 1,
      rec.dateKey,
      rec.timeStr,
      dirInfo?.cchn || rec.staffCode,
      dirInfo?.tenNhanVien || rec.staffCode,
      rec.maLk,
      rec.maKhoa,
      maNhom,
      tenNhom,
      rec.maThuoc,
      rec.tenThuoc,
      rec.donViTinh,
      rec.soLuong,
      rec.donGia,
      rec.thanhTienBv,
      rec.thanhTienBh,
      rec.tienBhtt,
      rec.tienBntt,
      rec.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = { name: 'Times New Roman', size: 9.5, bold: i === 4 };
      c.border = thinBorder;
      if ([3, 4, 5, 8, 10].includes(i)) {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      } else if (i >= 13) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      }
    });
    totalSl = roundMoney2(totalSl + rec.soLuong);
    totalBv = roundMoney2(totalBv + rec.thanhTienBv);
    totalBh = roundMoney2(totalBh + rec.thanhTienBh);
    totalBhtt = roundMoney2(totalBhtt + rec.tienBhtt);
    totalBntt = roundMoney2(totalBntt + rec.tienBntt);
    totalBncct = roundMoney2(totalBncct + rec.tienBncct);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 12);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG NHẬT KÝ KÊ ĐƠN (${sorted.length} dòng)`,
    '', '', '', '', '', '', '', '', '', '', '',
    subCell('M', totalSl),
    '',
    subCell('O', totalBv),
    subCell('P', totalBh),
    subCell('Q', totalBhtt),
    subCell('R', totalBntt),
    subCell('S', totalBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 12) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) c.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (i >= 14) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 14: totalBv, 15: totalBh, 16: totalBhtt, 17: totalBntt, 18: totalBncct };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    } else {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
  ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

  [6, 12, 8, 20, 24, 24, 8, 9, 20, 14, 34, 9, 10, 13, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function addDrugTypeSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  records: RawDrugRecord[],
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Mã nhóm',
    'Tên nhóm',
    'Mã thuốc',
    'Tên thuốc / Chế phẩm',
    'Đơn vị tính',
    'Hàm lượng',
    'Số lượt kê',
    'Tổng số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 26;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface DrugTypeAgg {
    maNhom: string;
    tenNhom: string;
    maThuoc: string;
    tenThuoc: string;
    donViTinh: string;
    hamLuong: string;
    soLuotKe: number;
    tongSoLuong: number;
    donGia: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const aggMap = new Map<string, DrugTypeAgg>();
  for (const rec of records) {
    const key = `${rec.maThuoc.toUpperCase()}|${rec.tenThuoc.toLowerCase()}`;
    const existing = aggMap.get(key);
    if (existing) {
      existing.soLuotKe += 1;
      existing.tongSoLuong = roundMoney2(existing.tongSoLuong + rec.soLuong);
      existing.tongTienBv = roundMoney2(existing.tongTienBv + rec.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + rec.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + rec.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + rec.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + rec.tienBncct);
      if (!existing.donViTinh && rec.donViTinh) existing.donViTinh = rec.donViTinh;
      if (!existing.hamLuong && rec.hamLuong) existing.hamLuong = rec.hamLuong;
      if (existing.donGia === 0 && rec.donGia > 0) existing.donGia = rec.donGia;
    } else {
      aggMap.set(key, {
        maNhom: rec.maNhom,
        tenNhom: rec.tenNhom,
        maThuoc: rec.maThuoc,
        tenThuoc: rec.tenThuoc,
        donViTinh: rec.donViTinh,
        hamLuong: rec.hamLuong,
        soLuotKe: 1,
        tongSoLuong: roundMoney2(rec.soLuong),
        donGia: rec.donGia,
        tongTienBv: roundMoney2(rec.thanhTienBv),
        tongTienBh: roundMoney2(rec.thanhTienBh),
        tienBhtt: roundMoney2(rec.tienBhtt),
        tienBntt: roundMoney2(rec.tienBntt),
        tienBncct: roundMoney2(rec.tienBncct),
      });
    }
  }

  const items = Array.from(aggMap.values()).sort((a, b) => {
    if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
    return a.tenThuoc.localeCompare(b.tenThuoc, 'vi');
  });

  let rowIdx = 4;
  let totalCount = 0;
  let totalSl = 0;
  let totalBv = 0;
  let totalBh = 0;
  let totalBhtt = 0;
  let totalBntt = 0;
  let totalBncct = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  items.forEach((it, idx) => {
    const row = ws.getRow(rowIdx++);
    row.height = 20;
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      it.maNhom,
      it.tenNhom,
      it.maThuoc,
      it.tenThuoc,
      it.donViTinh,
      it.hamLuong,
      it.soLuotKe,
      it.tongSoLuong,
      it.donGia,
      it.tongTienBv,
      it.tongTienBh,
      it.tienBhtt,
      it.tienBntt,
      it.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 4 || i === 10 || i === 11 || i === 12,
        color: i === 12 ? { argb: '065F46' } : i === 11 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if (i === 0 || i === 1 || i === 5) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 7) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
    totalCount += it.soLuotKe;
    totalSl = roundMoney2(totalSl + it.tongSoLuong);
    totalBv = roundMoney2(totalBv + it.tongTienBv);
    totalBh = roundMoney2(totalBh + it.tongTienBh);
    totalBhtt = roundMoney2(totalBhtt + it.tienBhtt);
    totalBntt = roundMoney2(totalBntt + it.tienBntt);
    totalBncct = roundMoney2(totalBncct + it.tienBncct);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 7);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${items.length} loại thuốc)`,
    '', '', '', '', '', '',
    subCell('H', totalCount),
    subCell('I', totalSl),
    '',
    subCell('K', totalBv),
    subCell('L', totalBh),
    subCell('M', totalBhtt),
    subCell('N', totalBntt),
    subCell('O', totalBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 7) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 7) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 7: totalCount, 8: totalSl, 10: totalBv, 11: totalBh, 12: totalBhtt, 13: totalBntt, 14: totalBncct };
      if (i in previewMap) c.numFmt = moneyFmt(previewMap[i]);
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 3, fRow, headers.length);
  ws.getCell(fRow, headers.length - 3).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 3).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 3).alignment = { horizontal: 'center' };

  [6, 10, 14, 16, 36, 12, 16, 12, 14, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function addDrugDailyTypeSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  records: RawDrugRecord[],
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Ngày y lệnh',
    'Thứ',
    'Mã nhóm',
    'Tên nhóm',
    'Mã thuốc',
    'Tên thuốc / Chế phẩm',
    'Đơn vị tính',
    'Số lượt kê',
    'Tổng số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 26;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface DailyDrugAgg {
    dateKey: string;
    dateVn: string;
    dowLabel: string;
    maNhom: string;
    tenNhom: string;
    maThuoc: string;
    tenThuoc: string;
    donViTinh: string;
    soLuotKe: number;
    tongSoLuong: number;
    donGia: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const aggMap = new Map<string, DailyDrugAgg>();
  for (const rec of records) {
    const key = `${rec.dateKey}|${rec.maThuoc.toUpperCase()}|${rec.tenThuoc.toLowerCase()}`;
    const existing = aggMap.get(key);
    if (existing) {
      existing.soLuotKe += 1;
      existing.tongSoLuong = roundMoney2(existing.tongSoLuong + rec.soLuong);
      existing.tongTienBv = roundMoney2(existing.tongTienBv + rec.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + rec.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + rec.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + rec.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + rec.tienBncct);
      if (!existing.donViTinh && rec.donViTinh) existing.donViTinh = rec.donViTinh;
      if (existing.donGia === 0 && rec.donGia > 0) existing.donGia = rec.donGia;
    } else {
      const [y, m, d] = rec.dateKey.split('-');
      const dateVn = y && m && d ? `${d}/${m}/${y}` : rec.dateKey;
      const dowLabel = y && m && d ? DOW_LABELS[getDayOfWeek(rec.dateKey)] || '' : '';
      aggMap.set(key, {
        dateKey: rec.dateKey,
        dateVn,
        dowLabel,
        maNhom: rec.maNhom,
        tenNhom: rec.tenNhom,
        maThuoc: rec.maThuoc,
        tenThuoc: rec.tenThuoc,
        donViTinh: rec.donViTinh,
        soLuotKe: 1,
        tongSoLuong: roundMoney2(rec.soLuong),
        donGia: rec.donGia,
        tongTienBv: roundMoney2(rec.thanhTienBv),
        tongTienBh: roundMoney2(rec.thanhTienBh),
        tienBhtt: roundMoney2(rec.tienBhtt),
        tienBntt: roundMoney2(rec.tienBntt),
        tienBncct: roundMoney2(rec.tienBncct),
      });
    }
  }

  const items = Array.from(aggMap.values()).sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
    return a.tenThuoc.localeCompare(b.tenThuoc, 'vi');
  });

  let rowIdx = 4;
  let totalCount = 0;
  let totalSl = 0;
  let totalBv = 0;
  let totalBh = 0;
  let totalBhtt = 0;
  let totalBntt = 0;
  let totalBncct = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  items.forEach((it, idx) => {
    const row = ws.getRow(rowIdx++);
    row.height = 20;
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      it.dateVn,
      it.dowLabel,
      it.maNhom,
      it.tenNhom,
      it.maThuoc,
      it.tenThuoc,
      it.donViTinh,
      it.soLuotKe,
      it.tongSoLuong,
      it.donGia,
      it.tongTienBv,
      it.tongTienBh,
      it.tienBhtt,
      it.tienBntt,
      it.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 1 || i === 6 || i === 11 || i === 12 || i === 13,
        color: i === 13 ? { argb: '065F46' } : i === 12 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if (i === 0 || i === 1 || i === 2 || i === 3 || i === 7) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 8) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
    totalCount += it.soLuotKe;
    totalSl = roundMoney2(totalSl + it.tongSoLuong);
    totalBv = roundMoney2(totalBv + it.tongTienBv);
    totalBh = roundMoney2(totalBh + it.tongTienBh);
    totalBhtt = roundMoney2(totalBhtt + it.tienBhtt);
    totalBntt = roundMoney2(totalBntt + it.tienBntt);
    totalBncct = roundMoney2(totalBncct + it.tienBncct);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 8);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${items.length} dòng thuốc theo ngày)`,
    '', '', '', '', '', '', '',
    subCell('I', totalCount),
    subCell('J', totalSl),
    '',
    subCell('L', totalBv),
    subCell('M', totalBh),
    subCell('N', totalBhtt),
    subCell('O', totalBntt),
    subCell('P', totalBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 8) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 8) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 8: totalCount, 9: totalSl, 11: totalBv, 12: totalBh, 13: totalBhtt, 14: totalBntt, 15: totalBncct };
      if (i in previewMap) c.numFmt = moneyFmt(previewMap[i]);
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 3, fRow, headers.length);
  ws.getCell(fRow, headers.length - 3).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 3).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 3).alignment = { horizontal: 'center' };

  [6, 13, 7, 10, 14, 16, 36, 12, 12, 14, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function addDoctorDailyDrugSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  records: RawDrugRecord[],
  staffDirectory: StaffDirectoryItem[],
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) dirByCchn.set(key, item);
  }

  const headers = [
    'STT',
    'Ngày y lệnh',
    'Thứ',
    'Chứng chỉ hành nghề',
    'Mã NV',
    'Tên bác sĩ chỉ định',
    'Mã nhóm',
    'Tên nhóm',
    'Mã thuốc',
    'Tên thuốc / Chế phẩm',
    'Đơn vị tính',
    'Số lượt kê',
    'Tổng số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 26;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface DoctorDailyDrugAgg {
    dateKey: string;
    dateVn: string;
    dowLabel: string;
    staffCode: string;
    maNv: string;
    staffName: string;
    maNhom: string;
    tenNhom: string;
    maThuoc: string;
    tenThuoc: string;
    donViTinh: string;
    soLuotKe: number;
    tongSoLuong: number;
    donGia: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const aggMap = new Map<string, DoctorDailyDrugAgg>();
  for (const rec of records) {
    const normCode = normalizeCchnKey(rec.staffCode);
    const dirInfo = dirByCchn.get(normCode);
    const staffCode = dirInfo?.cchn || rec.staffCode;
    const maNv = dirInfo?.maNv || '';
    const staffName = dirInfo?.tenNhanVien || rec.staffCode;
    const key = `${rec.dateKey}|${normCode}|${rec.maThuoc.toUpperCase()}|${rec.tenThuoc.toLowerCase()}`;
    const existing = aggMap.get(key);
    if (existing) {
      existing.soLuotKe += 1;
      existing.tongSoLuong = roundMoney2(existing.tongSoLuong + rec.soLuong);
      existing.tongTienBv = roundMoney2(existing.tongTienBv + rec.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + rec.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + rec.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + rec.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + rec.tienBncct);
      if (!existing.donViTinh && rec.donViTinh) existing.donViTinh = rec.donViTinh;
      if (existing.donGia === 0 && rec.donGia > 0) existing.donGia = rec.donGia;
    } else {
      const [y, m, d] = rec.dateKey.split('-');
      const dateVn = y && m && d ? `${d}/${m}/${y}` : rec.dateKey;
      const dowLabel = y && m && d ? DOW_LABELS[getDayOfWeek(rec.dateKey)] || '' : '';
      const normGroup = normalizeDvktGroupCode(rec.maNhom);
      aggMap.set(key, {
        dateKey: rec.dateKey,
        dateVn,
        dowLabel,
        staffCode,
        maNv,
        staffName,
        maNhom: normGroup,
        tenNhom: rec.tenNhom || getDvktGroupName(normGroup),
        maThuoc: rec.maThuoc,
        tenThuoc: rec.tenThuoc,
        donViTinh: rec.donViTinh,
        soLuotKe: 1,
        tongSoLuong: roundMoney2(rec.soLuong),
        donGia: rec.donGia,
        tongTienBv: roundMoney2(rec.thanhTienBv),
        tongTienBh: roundMoney2(rec.thanhTienBh),
        tienBhtt: roundMoney2(rec.tienBhtt),
        tienBntt: roundMoney2(rec.tienBntt),
        tienBncct: roundMoney2(rec.tienBncct),
      });
    }
  }

  const items = Array.from(aggMap.values()).sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    const cmpName = a.staffName.localeCompare(b.staffName, 'vi');
    if (cmpName !== 0) return cmpName;
    if (b.tongTienBh !== a.tongTienBh) return b.tongTienBh - a.tongTienBh;
    return a.tenThuoc.localeCompare(b.tenThuoc, 'vi');
  });

  let rowIdx = 4;
  let totalCount = 0;
  let totalSl = 0;
  let totalBv = 0;
  let totalBh = 0;
  let totalBhtt = 0;
  let totalBntt = 0;
  let totalBncct = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  items.forEach((it, idx) => {
    const row = ws.getRow(rowIdx++);
    row.height = 20;
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      it.dateVn,
      it.dowLabel,
      it.staffCode,
      it.maNv,
      it.staffName,
      it.maNhom,
      it.tenNhom,
      it.maThuoc,
      it.tenThuoc,
      it.donViTinh,
      it.soLuotKe,
      it.tongSoLuong,
      it.donGia,
      it.tongTienBv,
      it.tongTienBh,
      it.tienBhtt,
      it.tienBntt,
      it.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 1 || i === 5 || i === 14 || i === 15 || i === 16,
        color: i === 16 ? { argb: '065F46' } : i === 15 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if (i === 0 || i === 1 || i === 2 || i === 4 || i === 6 || i === 10) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 11) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
    totalCount += it.soLuotKe;
    totalSl = roundMoney2(totalSl + it.tongSoLuong);
    totalBv = roundMoney2(totalBv + it.tongTienBv);
    totalBh = roundMoney2(totalBh + it.tongTienBh);
    totalBhtt = roundMoney2(totalBhtt + it.tienBhtt);
    totalBntt = roundMoney2(totalBntt + it.tienBntt);
    totalBncct = roundMoney2(totalBncct + it.tienBncct);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 11);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${items.length} dòng BS kê theo ngày)`,
    '', '', '', '', '', '', '', '', '', '',
    subCell('L', totalCount),
    subCell('M', totalSl),
    '',
    subCell('O', totalBv),
    subCell('P', totalBh),
    subCell('Q', totalBhtt),
    subCell('R', totalBntt),
    subCell('S', totalBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 11) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 11) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 11: totalCount, 12: totalSl, 14: totalBv, 15: totalBh, 16: totalBhtt, 17: totalBntt, 18: totalBncct };
      if (i in previewMap) c.numFmt = moneyFmt(previewMap[i]);
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 3, fRow, headers.length);
  ws.getCell(fRow, headers.length - 3).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 3).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 3).alignment = { horizontal: 'center' };

  [6, 13, 6, 20, 12, 24, 9, 20, 15, 34, 11, 11, 14, 13, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

export function buildDrugReportWorkbook(params: {
  drugRecords: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey?: string; // YYYY-MM or 'ALL' or ''
  groupCodes?: string[];
  staffCode?: string;
  searchQuery?: string;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const {
    drugRecords,
    patientDetails = [],
    patients = [],
    staffDirectory,
    monthKey = '',
    groupCodes,
    staffCode,
    searchQuery,
  } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bao Cao Thuoc XML2';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  const report = computeDrugReport(drugRecords, staffDirectory, monthKey || undefined, {
    groupCodes,
    staffCode,
    searchQuery,
    patients,
    patientDetails,
  });

  const drugMaLkSet = new Set(report.filteredRecords.map(r => r.maLk).filter(Boolean));
  const drugRangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails,
    drugRecords: report.filteredRecords,
    allowedMaLk: drugMaLkSet.size > 0 ? drugMaLkSet : undefined,
  });
  const periodLabel = `${
    monthKey && monthKey !== 'ALL'
      ? `THÁNG ${monthKey.split('-')[1]}/${monthKey.split('-')[0]}`
      : 'TOÀN BỘ HỒ SƠ'
  }${drugRangeSuffix}`;

  const filterParts: string[] = [];
  if (groupCodes && groupCodes.length > 0) {
    filterParts.push(`Nhóm: ${groupCodes.map(c => `${c} (${getDvktGroupName(c)})`).join(', ')}`);
  }
  if (staffCode) {
    const dirMatch = staffDirectory.find(
      s => normalizeCchnKey(s.cchn) === normalizeCchnKey(staffCode)
    );
    filterParts.push(
      `Bác sĩ: ${dirMatch?.tenNhanVien ? `${dirMatch.tenNhanVien} (${staffCode})` : staffCode}`
    );
  }
  if (searchQuery && searchQuery.trim()) {
    filterParts.push(`Từ khóa: "${searchQuery.trim()}"`);
  }
  const hasCustomFilter = filterParts.length > 0 || Boolean(monthKey && monthKey !== 'ALL');
  const filterDesc =
    filterParts.length > 0
      ? `Bộ lọc: ${filterParts.join(' | ')}`
      : 'Toàn bộ bác sĩ & thuốc (dùng AutoFilter dòng 4 để lọc tự do)';

  addDrugDetailSheet(
    wb,
    '1_ChiTiet_Thuoc_TheoBS',
    `CHI TIẾT BÁC SĨ KÊ ĐƠN TỪNG LOẠI THUỐC — ${periodLabel}`,
    `${filterDesc}  •  Xuất: ${realTime.fullDateTime}`,
    report,
    'B45309',
    realTime,
    thinBorder
  );

  addDoctorDrugSummarySheet(
    wb,
    '2_TongHop_TienThuoc_BS',
    `BÁO CÁO TỔNG HỢP TIỀN THUỐC THEO BÁC SĨ — ${periodLabel}`,
    `Mỗi bác sĩ 1 hàng • Chỉ báo cáo tổng tiền thuốc & BHTT  •  ${filterDesc}  •  Xuất: ${realTime.fullDateTime}`,
    report,
    '92400E',
    realTime,
    thinBorder
  );

  addDrugTypeSummarySheet(
    wb,
    '3_TongHop_TheoLoaiThuoc',
    `TỔNG DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC — ${periodLabel}`,
    `Gộp theo từng loại thuốc • Số lượt kê • Tổng số lượng • Tổng tiền • BHTT  •  ${filterDesc}  •  Xuất: ${realTime.fullDateTime}`,
    report.filteredRecords,
    '0F766E',
    realTime,
    thinBorder
  );

  addDrugDailyTypeSummarySheet(
    wb,
    '4_Thuoc_TheoNgay',
    `DOANH THU & SỐ LƯỢNG TỪNG LOẠI THUỐC THEO NGÀY — ${periodLabel}`,
    `Thống kê theo từng ngày & từng loại thuốc  •  ${filterDesc}  •  Xuất: ${realTime.fullDateTime}`,
    report.filteredRecords,
    '0369A1',
    realTime,
    thinBorder
  );

  addDoctorDailyDrugSummarySheet(
    wb,
    '5_BS_KeThuoc_TheoNgay',
    `BÁC SĨ KÊ ĐƠN TỪNG LOẠI THUỐC THEO NGÀY (XML2) — ${periodLabel}`,
    `${filterDesc}  •  Gộp theo Ngày + Bác sĩ + Loại thuốc (không tách theo giờ)  •  Xuất: ${realTime.fullDateTime}`,
    report.filteredRecords,
    staffDirectory,
    '1E40AF',
    realTime,
    thinBorder
  );

  const fileTag =
    monthKey && monthKey !== 'ALL'
      ? `T${monthKey.split('-')[1]}_${monthKey.split('-')[0]}`
      : 'TatCa';
  const prefix = hasCustomFilter ? 'BaoCao_Thuoc_Loc' : 'BaoCao_Thuoc_XML2';
  const fileName = `${prefix}_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

export async function exportDrugReportWorkbook(params: {
  drugRecords: RawDrugRecord[];
  patientDetails?: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  staffDirectory: StaffDirectoryItem[];
  monthKey?: string;
  groupCodes?: string[];
  staffCode?: string;
  searchQuery?: string;
}): Promise<void> {
  const { wb, fileName } = buildDrugReportWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Sheet riêng: Tổng hợp số lượng & doanh thu theo từng loại DVKT (Mã DVKT, Tên DVKT, Đơn giá BV/BH & đủ 5 cột tiền; không cộng đúp BS & NV)
 */
function addDvktTypeSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  patientDetails: PatientDetailRevenueRow[],
  dvktRecordsFallback: RawDvktRecord[],
  monthKey: string | undefined,
  filterOpts: { groupCodes?: string[]; staffCode?: string; searchQuery?: string; patients?: PatientXml1Info[] } | undefined,
  headerColorHex: string,
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers = [
    'STT',
    'Mã nhóm',
    'Tên nhóm DVKT',
    'Mã DVKT',
    'Tên dịch vụ kỹ thuật',
    'Số lần thực hiện',
    'Tổng số lượng',
    'Đơn giá BV',
    'Đơn giá BH',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;
  ws.getRow(2).height = 8;

  const hRow = ws.getRow(3);
  hRow.height = 26;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  const groupSet =
    filterOpts?.groupCodes && filterOpts.groupCodes.length > 0
      ? new Set(filterOpts.groupCodes.map(c => normalizeDvktGroupCode(c)))
      : null;
  const staffNorm = filterOpts?.staffCode ? normalizeCchnKey(filterOpts.staffCode) : '';
  const searchQ = (filterOpts?.searchQuery || '').trim().toLowerCase();

  interface DvktTypeSource {
    maNhom: string;
    tenNhom: string;
    maDichVu: string;
    tenDichVu: string;
    soLuong: number;
    donGiaBv: number;
    donGiaBh: number;
    thanhTienBv: number;
    thanhTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  let sourceItems: DvktTypeSource[] = [];
  const caseMonthMap = buildCaseMonthMap({
    patients: filterOpts?.patients,
    patientDetails,
    dvktRecords: dvktRecordsFallback,
  });
  const rawDvktDetails = patientDetails.filter(d => d.loai === 'DVKT');
  if (rawDvktDetails.length > 0) {
    sourceItems = filterByCaseMonth(rawDvktDetails, monthKey, caseMonthMap)
      .filter(d => {
        const normG = normalizeDvktGroupCode(d.maNhom);
        if (groupSet && !groupSet.has(normG)) return false;
        if (staffNorm) {
          const codes = [...splitStaffCodes(d.maBacSi), ...splitStaffCodes(d.nguoiThucHien)].map(normalizeCchnKey);
          if (!codes.includes(staffNorm)) return false;
        }
        if (searchQ) {
          const hay = `${d.maHang} ${d.tenHang} ${d.maNhom} ${d.tenNhom} ${d.maBacSi} ${d.nguoiThucHien}`.toLowerCase();
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      })
      .map(d => ({
        maNhom: normalizeDvktGroupCode(d.maNhom),
        tenNhom: d.tenNhom || getDvktGroupName(d.maNhom),
        maDichVu: d.maHang,
        tenDichVu: d.tenHang,
        soLuong: d.soLuong,
        donGiaBv: d.donGiaBv,
        donGiaBh: d.donGiaBh,
        thanhTienBv: d.thanhTienBv,
        thanhTienBh: d.thanhTienBh,
        tienBhtt: d.tienBhtt,
        tienBntt: d.tienBntt,
        tienBncct: d.tienBncct,
      }));
  } else {
    const hasNv = dvktRecordsFallback.some(r => r.role === 'NV_THUC_HIEN');
    const chosenRole: ChamCongRole = hasNv ? 'NV_THUC_HIEN' : 'BS_CHI_DINH';
    sourceItems = filterByCaseMonth(
      dvktRecordsFallback.filter(r => r.role === chosenRole),
      monthKey,
      caseMonthMap
    )
      .filter(r => {
        const normG = normalizeDvktGroupCode(r.maNhom);
        if (groupSet && !groupSet.has(normG)) return false;
        if (staffNorm && normalizeCchnKey(r.staffCode) !== staffNorm) return false;
        if (searchQ) {
          const hay = `${r.maDichVu} ${r.tenDichVu} ${r.maNhom} ${r.tenNhom} ${r.staffCode}`.toLowerCase();
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      })
      .map(r => ({
        maNhom: normalizeDvktGroupCode(r.maNhom),
        tenNhom: r.tenNhom || getDvktGroupName(r.maNhom),
        maDichVu: r.maDichVu,
        tenDichVu: r.tenDichVu,
        soLuong: r.soLuong,
        donGiaBv: r.donGiaBv,
        donGiaBh: r.donGiaBh,
        thanhTienBv: r.thanhTienBv,
        thanhTienBh: r.thanhTienBh,
        tienBhtt: r.tienBhtt,
        tienBntt: r.tienBntt,
        tienBncct: r.tienBncct,
      }));
  }

  interface DvktTypeAgg {
    maNhom: string;
    tenNhom: string;
    maDichVu: string;
    tenDichVu: string;
    soLan: number;
    tongSoLuong: number;
    donGiaBv: number;
    donGiaBh: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const aggMap = new Map<string, DvktTypeAgg>();
  for (const r of sourceItems) {
    const key = `${r.maNhom}|${r.maDichVu.toUpperCase()}|${r.tenDichVu.toLowerCase()}|${r.donGiaBv}|${r.donGiaBh}`;
    const existing = aggMap.get(key);
    if (existing) {
      existing.soLan += 1;
      existing.tongSoLuong = roundMoney2(existing.tongSoLuong + r.soLuong);
      existing.tongTienBv = roundMoney2(existing.tongTienBv + r.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + r.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + r.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + r.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + r.tienBncct);
    } else {
      aggMap.set(key, {
        maNhom: r.maNhom,
        tenNhom: r.tenNhom,
        maDichVu: r.maDichVu,
        tenDichVu: r.tenDichVu,
        soLan: 1,
        tongSoLuong: roundMoney2(r.soLuong),
        donGiaBv: r.donGiaBv,
        donGiaBh: r.donGiaBh,
        tongTienBv: roundMoney2(r.thanhTienBv),
        tongTienBh: roundMoney2(r.thanhTienBh),
        tienBhtt: roundMoney2(r.tienBhtt),
        tienBntt: roundMoney2(r.tienBntt),
        tienBncct: roundMoney2(r.tienBncct),
      });
    }
  }

  const items = Array.from(aggMap.values()).sort((a, b) => {
    if (b.tongTienBv !== a.tongTienBv) return b.tongTienBv - a.tongTienBv;
    if (b.soLan !== a.soLan) return b.soLan - a.soLan;
    return a.tenDichVu.localeCompare(b.tenDichVu, 'vi');
  });

  let rowIdx = 4;
  let totalLan = 0;
  let totalSl = 0;
  let totalBv = 0;
  let totalBh = 0;
  let totalBhtt = 0;
  let totalBntt = 0;
  let totalBncct = 0;
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');

  items.forEach((it, idx) => {
    const row = ws.getRow(rowIdx++);
    row.height = Math.max(20, 10 + Math.ceil((it.tenDichVu.length || 1) / 40) * 13);
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      it.maNhom,
      it.tenNhom,
      it.maDichVu,
      it.tenDichVu,
      it.soLan,
      it.tongSoLuong,
      it.donGiaBv,
      it.donGiaBh,
      it.tongTienBv,
      it.tongTienBh,
      it.tienBhtt,
      it.tienBntt,
      it.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 4 || i === 9 || i === 10 || i === 11,
        color: i === 11 ? { argb: '065F46' } : i === 10 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if (i === 0 || i === 1 || i === 5 || i === 6) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 7) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 4 };
      }
    });
    totalLan += it.soLan;
    totalSl = roundMoney2(totalSl + it.tongSoLuong);
    totalBv = roundMoney2(totalBv + it.tongTienBv);
    totalBh = roundMoney2(totalBh + it.tongTienBh);
    totalBhtt = roundMoney2(totalBhtt + it.tienBhtt);
    totalBntt = roundMoney2(totalBntt + it.tienBntt);
    totalBncct = roundMoney2(totalBncct + it.tienBncct);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 4) {
    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow, column: headers.length },
    };
  }

  const grandRow = ws.getRow(rowIdx++);
  grandRow.height = 25;
  ws.mergeCells(grandRow.number, 1, grandRow.number, 5);

  const hasData = lastDataRow >= 4;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const gVals: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${items.length} loại DVKT)`,
    '', '', '', '',
    subCell('F', totalLan),
    subCell('G', totalSl),
    '', '',
    subCell('J', totalBv),
    subCell('K', totalBh),
    subCell('L', totalBhtt),
    subCell('M', totalBntt),
    subCell('N', totalBncct),
  ];

  gVals.forEach((v, i) => {
    const c = grandRow.getCell(i + 1);
    if (i === 0 || i >= 5) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    c.border = thinBorder;
    if (i === 0 || i === 5 || i === 6) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 9) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 9: totalBv, 10: totalBh, 11: totalBhtt, 12: totalBntt, 13: totalBncct };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    }
  });

  const fRow = rowIdx + 1;
  ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
  ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

  [6, 9, 22, 16, 42, 12, 12, 14, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function formatXmlDateVn(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 8 && (digits.startsWith('19') || digits.startsWith('20'))) {
    const base = `${digits.slice(6, 8)}/${digits.slice(4, 6)}/${digits.slice(0, 4)}`;
    if (digits.length >= 12) return `${base} ${digits.slice(8, 10)}:${digits.slice(10, 12)}`;
    return base;
  }
  return s;
}

function sortPatientDetails(details: PatientDetailRevenueRow[]): PatientDetailRevenueRow[] {
  return [...details].sort((a, b) => {
    if (a.maLk !== b.maLk) return a.maLk.localeCompare(b.maLk);
    if (a.loai !== b.loai) return a.loai === 'DVKT' ? -1 : 1;
    if (a.ngayYl !== b.ngayYl) return a.ngayYl.localeCompare(b.ngayYl);
    return a.tenHang.localeCompare(b.tenHang, 'vi');
  });
}

function addPatientDetailRevenueSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  sorted: PatientDetailRevenueRow[],
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');
  const ws1 = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers1 = [
    'STT',
    'Mã LK',
    'Tên khách hàng',
    'Địa chỉ',
    'Ngày YL',
    'Loại',
    'Mã nhóm',
    'Tên nhóm',
    'Mã hàng',
    'Tên hàng',
    'ĐVT',
    'Số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws1.mergeCells(1, 1, 1, headers1.length);
  ws1.getCell(1, 1).value = title;
  ws1.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '0F766E' } };
  ws1.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws1.getRow(1).height = 24;
  ws1.getRow(2).height = 8;

  const hRow1 = ws1.getRow(3);
  hRow1.height = 26;
  headers1.forEach((h, i) => {
    const c = hRow1.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let rowIdx1 = 4;
  let sumSl1 = 0;
  let sumBv1 = 0;
  let sumBh1 = 0;
  let sumBhtt1 = 0;
  let sumBntt1 = 0;
  let sumBncct1 = 0;

  sorted.forEach((item, idx) => {
    const r = ws1.getRow(rowIdx1++);
    r.height = Math.max(20, 10 + Math.ceil(Math.max(item.tenHang.length / 40, item.diaChi.length / 36, 1)) * 13);
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const donGiaDisplay = item.donGiaBv || item.donGiaBh;
    const maNhom = normalizeDvktGroupCode(item.maNhom);
    const tenNhom = item.tenNhom || getDvktGroupName(maNhom);
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      item.maLk,
      item.hoTen,
      item.diaChi,
      formatXmlDateVn(item.ngayYl),
      item.loai === 'THUOC' ? 'Thuốc' : 'DVKT',
      maNhom,
      tenNhom,
      item.maHang,
      item.tenHang,
      item.donViTinh || (item.loai === 'THUOC' ? 'Viên' : 'Lần'),
      item.soLuong,
      donGiaDisplay,
      item.thanhTienBv,
      item.thanhTienBh,
      item.tienBhtt,
      item.tienBntt,
      item.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 2 || i === 13 || i === 14 || i === 15,
        color: i === 15 ? { argb: '065F46' } : i === 14 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if ([0, 4, 5, 6, 10].includes(i)) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 11) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 3 || i === 7 || i === 9 };
      }
    });
    sumSl1 = roundMoney2(sumSl1 + item.soLuong);
    sumBv1 = roundMoney2(sumBv1 + item.thanhTienBv);
    sumBh1 = roundMoney2(sumBh1 + item.thanhTienBh);
    sumBhtt1 = roundMoney2(sumBhtt1 + item.tienBhtt);
    sumBntt1 = roundMoney2(sumBntt1 + item.tienBntt);
    sumBncct1 = roundMoney2(sumBncct1 + item.tienBncct);
  });

  const lastDataRow1 = rowIdx1 - 1;
  if (lastDataRow1 >= 4) {
    ws1.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow1, column: headers1.length },
    };
  }

  const grandRow1 = ws1.getRow(rowIdx1++);
  grandRow1.height = 25;
  ws1.mergeCells(grandRow1.number, 1, grandRow1.number, 11);
  const hasData1 = lastDataRow1 >= 4;
  const subCell1 = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData1 ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow1})`, result: fallbackVal } : fallbackVal;

  const gVals1: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${sorted.length} mục chi tiết)`,
    '', '', '', '', '', '', '', '', '', '',
    subCell1('L', sumSl1),
    '',
    subCell1('N', sumBv1),
    subCell1('O', sumBh1),
    subCell1('P', sumBhtt1),
    subCell1('Q', sumBntt1),
    subCell1('R', sumBncct1),
  ];

  gVals1.forEach((v, i) => {
    const c = grandRow1.getCell(i + 1);
    if (i === 0 || i >= 11) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
    c.border = thinBorder;
    if (i === 0) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 11) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 11: sumSl1, 13: sumBv1, 14: sumBh1, 15: sumBhtt1, 16: sumBntt1, 17: sumBncct1 };
      if (i in previewMap) c.numFmt = moneyFmt(previewMap[i]);
    }
  });

  const fRow1 = rowIdx1 + 1;
  ws1.mergeCells(fRow1, headers1.length - 4, fRow1, headers1.length);
  ws1.getCell(fRow1, headers1.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws1.getCell(fRow1, headers1.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws1.getCell(fRow1, headers1.length - 4).alignment = { horizontal: 'center' };

  [6, 18, 26, 36, 12, 9, 10, 20, 15, 42, 9, 10, 13, 16, 16, 18, 16, 18].forEach((w, i) => (ws1.getColumn(i + 1).width = w));
}

function addPatientVisitSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  sorted: PatientDetailRevenueRow[],
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');
  const ws2 = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers2 = [
    'STT',
    'Mã LK',
    'Mã BN',
    'Tên khách hàng',
    'Địa chỉ',
    'Mã thẻ BHYT',
    'Ngày vào',
    'Số mục (DVKT+Thuốc)',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws2.mergeCells(1, 1, 1, headers2.length);
  ws2.getCell(1, 1).value = title;
  ws2.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '1E40AF' } };
  ws2.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws2.getRow(1).height = 24;
  ws2.getRow(2).height = 8;

  const hRow2 = ws2.getRow(3);
  hRow2.height = 26;
  headers2.forEach((h, i) => {
    const c = hRow2.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E40AF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface PatientVisitAgg {
    maLk: string;
    maBn: string;
    hoTen: string;
    diaChi: string;
    maTheBhyt: string;
    ngayVao: string;
    soMuc: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const visitMap = new Map<string, PatientVisitAgg>();
  for (const it of sorted) {
    const key = it.maLk || `${it.hoTen}|${it.ngayYl}`;
    const existing = visitMap.get(key);
    if (existing) {
      existing.soMuc += 1;
      existing.tongTienBv = roundMoney2(existing.tongTienBv + it.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + it.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + it.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + it.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + it.tienBncct);
    } else {
      visitMap.set(key, {
        maLk: it.maLk,
        maBn: it.maBn,
        hoTen: it.hoTen,
        diaChi: it.diaChi,
        maTheBhyt: it.maTheBhyt,
        ngayVao: formatXmlDateVn(it.ngayVao || it.ngayYl),
        soMuc: 1,
        tongTienBv: roundMoney2(it.thanhTienBv),
        tongTienBh: roundMoney2(it.thanhTienBh),
        tienBhtt: roundMoney2(it.tienBhtt),
        tienBntt: roundMoney2(it.tienBntt),
        tienBncct: roundMoney2(it.tienBncct),
      });
    }
  }

  const visits = Array.from(visitMap.values()).sort((a, b) => b.tongTienBv - a.tongTienBv);
  let rowIdx2 = 4;
  let sumMuc2 = 0;
  let sumBv2 = 0;
  let sumBh2 = 0;
  let sumBhtt2 = 0;
  let sumBntt2 = 0;
  let sumBncct2 = 0;

  visits.forEach((vItem, idx) => {
    const r = ws2.getRow(rowIdx2++);
    r.height = Math.max(20, 10 + Math.ceil((vItem.diaChi.length || 1) / 36) * 13);
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      vItem.maLk,
      vItem.maBn,
      vItem.hoTen,
      vItem.diaChi,
      vItem.maTheBhyt,
      vItem.ngayVao,
      vItem.soMuc,
      vItem.tongTienBv,
      vItem.tongTienBh,
      vItem.tienBhtt,
      vItem.tienBntt,
      vItem.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 3 || i === 8 || i === 9 || i === 10,
        color: i === 10 ? { argb: '065F46' } : i === 9 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if ([0, 2, 5, 6, 7].includes(i)) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 8) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 4 };
      }
    });
    sumMuc2 += vItem.soMuc;
    sumBv2 = roundMoney2(sumBv2 + vItem.tongTienBv);
    sumBh2 = roundMoney2(sumBh2 + vItem.tongTienBh);
    sumBhtt2 = roundMoney2(sumBhtt2 + vItem.tienBhtt);
    sumBntt2 = roundMoney2(sumBntt2 + vItem.tienBntt);
    sumBncct2 = roundMoney2(sumBncct2 + vItem.tienBncct);
  });

  const lastDataRow2 = rowIdx2 - 1;
  if (lastDataRow2 >= 4) {
    ws2.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow2, column: headers2.length },
    };
  }

  const grandRow2 = ws2.getRow(rowIdx2++);
  grandRow2.height = 25;
  ws2.mergeCells(grandRow2.number, 1, grandRow2.number, 7);
  const hasData2 = lastDataRow2 >= 4;
  const subCell2 = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData2 ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow2})`, result: fallbackVal } : fallbackVal;

  const gVals2: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${visits.length} hồ sơ bệnh nhân)`,
    '', '', '', '', '', '',
    subCell2('H', sumMuc2),
    subCell2('I', sumBv2),
    subCell2('J', sumBh2),
    subCell2('K', sumBhtt2),
    subCell2('L', sumBntt2),
    subCell2('M', sumBncct2),
  ];

  gVals2.forEach((v, i) => {
    const c = grandRow2.getCell(i + 1);
    if (i === 0 || i >= 7) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E40AF' } };
    c.border = thinBorder;
    if (i === 0 || i === 7) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 8) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 8: sumBv2, 9: sumBh2, 10: sumBhtt2, 11: sumBntt2, 12: sumBncct2 };
      c.numFmt = moneyFmt(previewMap[i] ?? 0);
    }
  });

  const fRow2 = rowIdx2 + 1;
  ws2.mergeCells(fRow2, headers2.length - 4, fRow2, headers2.length);
  ws2.getCell(fRow2, headers2.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws2.getCell(fRow2, headers2.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws2.getCell(fRow2, headers2.length - 4).alignment = { horizontal: 'center' };

  [6, 18, 14, 26, 36, 18, 16, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws2.getColumn(i + 1).width = w));
}

function addCombinedDvktDrugSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  sorted: PatientDetailRevenueRow[],
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.0#');
  const ws3 = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const headers3 = [
    'STT',
    'Loại',
    'Mã nhóm',
    'Tên nhóm',
    'Mã (DVKT / Thuốc)',
    'Tên (DVKT / Thuốc)',
    'Đơn vị tính',
    'Số lượng',
    'Đơn giá',
    'Tổng tiền BV',
    'Tổng tiền BH',
    'Tiền BH thanh toán (T_BHTT)',
    'Tiền BN thanh toán (T_BNTT)',
    'Tiền BN cùng chi trả (T_BNCCT)',
  ];

  ws3.mergeCells(1, 1, 1, headers3.length);
  ws3.getCell(1, 1).value = title;
  ws3.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '0369A1' } };
  ws3.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws3.getRow(1).height = 24;
  ws3.getRow(2).height = 8;

  const hRow3 = ws3.getRow(3);
  hRow3.height = 26;
  headers3.forEach((h, i) => {
    const c = hRow3.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0369A1' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface CombinedItemAgg {
    loai: 'DVKT' | 'THUOC';
    maNhom: string;
    tenNhom: string;
    maHang: string;
    tenHang: string;
    donViTinh: string;
    soLuong: number;
    donGia: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  }

  const aggMap = new Map<string, CombinedItemAgg>();
  for (const it of sorted) {
    const dvt = it.donViTinh || (it.loai === 'THUOC' ? 'Viên' : 'Lần');
    const donGia = it.donGiaBv || it.donGiaBh;
    const maNhom = normalizeDvktGroupCode(it.maNhom);
    const tenNhom = it.tenNhom || getDvktGroupName(maNhom);
    const key = `${it.loai}|${maNhom}|${it.maHang.toUpperCase()}|${it.tenHang.toLowerCase()}|${dvt.toLowerCase()}|${donGia}`;
    const existing = aggMap.get(key);
    if (existing) {
      existing.soLuong = roundMoney2(existing.soLuong + it.soLuong);
      existing.tongTienBv = roundMoney2(existing.tongTienBv + it.thanhTienBv);
      existing.tongTienBh = roundMoney2(existing.tongTienBh + it.thanhTienBh);
      existing.tienBhtt = roundMoney2(existing.tienBhtt + it.tienBhtt);
      existing.tienBntt = roundMoney2(existing.tienBntt + it.tienBntt);
      existing.tienBncct = roundMoney2(existing.tienBncct + it.tienBncct);
    } else {
      aggMap.set(key, {
        loai: it.loai,
        maNhom,
        tenNhom,
        maHang: it.maHang,
        tenHang: it.tenHang,
        donViTinh: dvt,
        soLuong: roundMoney2(it.soLuong),
        donGia,
        tongTienBv: roundMoney2(it.thanhTienBv),
        tongTienBh: roundMoney2(it.thanhTienBh),
        tienBhtt: roundMoney2(it.tienBhtt),
        tienBntt: roundMoney2(it.tienBntt),
        tienBncct: roundMoney2(it.tienBncct),
      });
    }
  }

  const items = Array.from(aggMap.values()).sort((a, b) => {
    if (a.loai !== b.loai) return a.loai === 'DVKT' ? -1 : 1;
    if (b.tongTienBv !== a.tongTienBv) return b.tongTienBv - a.tongTienBv;
    return a.tenHang.localeCompare(b.tenHang, 'vi');
  });

  let rowIdx3 = 4;
  let sumSl3 = 0;
  let sumBv3 = 0;
  let sumBh3 = 0;
  let sumBhtt3 = 0;
  let sumBntt3 = 0;
  let sumBncct3 = 0;

  items.forEach((it, idx) => {
    const r = ws3.getRow(rowIdx3++);
    r.height = Math.max(20, 10 + Math.ceil((it.tenHang.length || 1) / 42) * 13);
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      it.loai === 'THUOC' ? 'Thuốc' : 'DVKT',
      it.maNhom,
      it.tenNhom,
      it.maHang,
      it.tenHang,
      it.donViTinh,
      it.soLuong,
      it.donGia,
      it.tongTienBv,
      it.tongTienBh,
      it.tienBhtt,
      it.tienBntt,
      it.tienBncct,
    ];
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 5 || i === 9 || i === 10 || i === 11,
        color: i === 11 ? { argb: '065F46' } : i === 10 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if ([0, 1, 2, 6].includes(i)) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 7) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: i === 3 || i === 5 };
      }
    });
    sumSl3 = roundMoney2(sumSl3 + it.soLuong);
    sumBv3 = roundMoney2(sumBv3 + it.tongTienBv);
    sumBh3 = roundMoney2(sumBh3 + it.tongTienBh);
    sumBhtt3 = roundMoney2(sumBhtt3 + it.tienBhtt);
    sumBntt3 = roundMoney2(sumBntt3 + it.tienBntt);
    sumBncct3 = roundMoney2(sumBncct3 + it.tienBncct);
  });

  const lastDataRow3 = rowIdx3 - 1;
  if (lastDataRow3 >= 4) {
    ws3.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: lastDataRow3, column: headers3.length },
    };
  }

  const grandRow3 = ws3.getRow(rowIdx3++);
  grandRow3.height = 25;
  ws3.mergeCells(grandRow3.number, 1, grandRow3.number, 7);
  const hasData3 = lastDataRow3 >= 4;
  const subCell3 = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData3 ? { formula: `SUBTOTAL(9,${colLetter}4:${colLetter}${lastDataRow3})`, result: fallbackVal } : fallbackVal;

  const gVals3: Array<ExcelJS.CellValue> = [
    `TỔNG CỘNG (${items.length} danh mục DVKT & Thuốc)`,
    '', '', '', '', '', '',
    subCell3('H', sumSl3),
    '',
    subCell3('J', sumBv3),
    subCell3('K', sumBh3),
    subCell3('L', sumBhtt3),
    subCell3('M', sumBntt3),
    subCell3('N', sumBncct3),
  ];

  gVals3.forEach((v, i) => {
    const c = grandRow3.getCell(i + 1);
    if (i === 0 || i >= 7) c.value = v;
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0369A1' } };
    c.border = thinBorder;
    if (i === 0) {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    } else if (i >= 7) {
      c.alignment = { horizontal: 'right', vertical: 'middle' };
      const previewMap: Record<number, number> = { 7: sumSl3, 9: sumBv3, 10: sumBh3, 11: sumBhtt3, 12: sumBntt3, 13: sumBncct3 };
      if (i in previewMap) c.numFmt = moneyFmt(previewMap[i]);
    }
  });

  const fRow3 = rowIdx3 + 1;
  ws3.mergeCells(fRow3, headers3.length - 4, fRow3, headers3.length);
  ws3.getCell(fRow3, headers3.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws3.getCell(fRow3, headers3.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws3.getCell(fRow3, headers3.length - 4).alignment = { horizontal: 'center' };

  [6, 10, 10, 20, 16, 44, 12, 12, 14, 16, 16, 18, 16, 18].forEach((w, i) => (ws3.getColumn(i + 1).width = w));
}

function addCostBreakdownSummarySheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  sorted: PatientDetailRevenueRow[],
  patients: PatientXml1Info[],
  realTime: ReturnType<typeof formatRealDateTime>,
  thinBorder: Partial<ExcelJS.Borders>
): void {
  const moneyFmt = (val: number) => (Number.isInteger(val) ? '#,##0' : '#,##0.00');
  const ws4 = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 5 }],
  });

  const totalCols = 21;
  ws4.mergeCells(1, 1, 1, totalCols);
  ws4.getCell(1, 1).value = title;
  ws4.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: '0F766E' } };
  ws4.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws4.getRow(1).height = 24;

  ws4.mergeCells(2, 1, 2, totalCols);
  ws4.getCell(2, 1).value =
    `Mẫu tổng hợp chi phí KCB BHYT theo nhóm chi phí (Xét nghiệm • CĐHA, TDCN • Thuốc, DT • TTPT • Công khám • Chi phí khác • BNCCT • BNTT • BHTT • Ngoài quỹ ĐS) • Cộng trực tiếp từ file import • Xuất: ${realTime.fullDateTime}`;
  ws4.getCell(2, 1).font = { name: 'Times New Roman', size: 9.5, italic: true, color: { argb: '475569' } };
  ws4.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws4.getRow(2).height = 18;

  const r3 = ws4.getRow(3);
  const r4 = ws4.getRow(4);
  r3.height = 24;
  r4.height = 28;

  const singleHeaders: Array<{ col: number; label: string }> = [
    { col: 1, label: 'STT' },
    { col: 2, label: 'Mã LK' },
    { col: 3, label: 'Họ và tên người bệnh' },
    { col: 4, label: 'Năm sinh' },
    { col: 5, label: 'Giới tính' },
    { col: 6, label: 'Số thẻ BHYT' },
    { col: 7, label: 'Mã ĐKBĐ' },
    { col: 8, label: 'Mã bệnh' },
    { col: 9, label: 'Ngày khám / Vào' },
    { col: 10, label: 'Tổng tiền BV' },
    { col: 11, label: 'Tổng cộng\n(Tổng tiền BH)' },
    { col: 18, label: 'Chi phí người bệnh\ncùng chi trả\n(T_BNCCT)' },
    { col: 19, label: 'Tiền BN thanh toán\n(T_BNTT)' },
  ];

  const styleHeaderCell = (c: ExcelJS.Cell, text: string, bgHex = '0F766E') => {
    c.value = text;
    c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  };

  for (const h of singleHeaders) {
    ws4.mergeCells(3, h.col, 4, h.col);
    styleHeaderCell(r3.getCell(h.col), h.label);
    r4.getCell(h.col).border = thinBorder;
  }

  ws4.mergeCells(3, 12, 3, 17);
  styleHeaderCell(r3.getCell(12), 'Chi phí theo nhóm (Tổng tiền BH)');
  for (let c = 13; c <= 17; c++) r3.getCell(c).border = thinBorder;

  const groupSubHeaders: Array<{ col: number; label: string }> = [
    { col: 12, label: 'Xét nghiệm' },
    { col: 13, label: 'CĐHA, TDCN' },
    { col: 14, label: 'Thuốc, DT' },
    { col: 15, label: 'TTPT' },
    { col: 16, label: 'Công khám' },
    { col: 17, label: 'Chi phí khác' },
  ];
  for (const sh of groupSubHeaders) {
    styleHeaderCell(r4.getCell(sh.col), sh.label, '0D9488');
  }

  ws4.mergeCells(3, 20, 3, 21);
  styleHeaderCell(r3.getCell(20), 'Chi phí đề nghị BHXH thanh toán', '0369A1');
  r3.getCell(21).border = thinBorder;
  styleHeaderCell(r4.getCell(20), 'Số tiền\n(T_BHTT)', '0284C7');
  styleHeaderCell(r4.getCell(21), 'Trong đó CP\nngoài quỹ ĐS', '0284C7');

  const r5 = ws4.getRow(5);
  r5.height = 19;
  const colIndexLabels: Record<number, string> = {
    10: '(BV)',
    11: '(1)',
    12: '(2)',
    13: '(3)',
    14: '(4)',
    15: '(6)',
    16: '(11)',
    17: '(Khác)',
    18: '(13)',
    19: '(T_BNTT)',
    20: '(14)',
    21: '(15)',
  };
  for (let col = 1; col <= totalCols; col++) {
    const c = r5.getCell(col);
    c.value = colIndexLabels[col] || '';
    c.font = { name: 'Times New Roman', size: 9.5, bold: true, color: { argb: '1E293B' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = thinBorder;
  }

  const patientByMaLk = new Map<string, PatientXml1Info>();
  for (const p of patients) {
    const k = String(p.maLk || '').trim();
    if (k && !patientByMaLk.has(k)) patientByMaLk.set(k, p);
  }

  interface CostBreakdownVisitAgg {
    maLk: string;
    hoTen: string;
    namSinh: string;
    gioiTinh: string;
    maTheBhyt: string;
    maDkbd: string;
    maBenh: string;
    ngayVao: string;
    tongTienBv: number;
    tongCong: number;
    xetNghiem: number;
    cdhaTdcn: number;
    thuocDt: number;
    ttpt: number;
    congKham: number;
    chiPhiKhac: number;
    bncct: number;
    bntt: number;
    bhtt: number;
    cpNgoaiDs: number;
  }

  const visitMap = new Map<string, CostBreakdownVisitAgg>();
  for (const it of sorted) {
    const key = it.maLk || `${it.hoTen}|${it.maTheBhyt}|${it.ngayYl}`;
    const pInfo = it.maLk ? patientByMaLk.get(it.maLk) : undefined;
    let agg = visitMap.get(key);
    if (!agg) {
      agg = {
        maLk: it.maLk,
        hoTen: '',
        namSinh: '',
        gioiTinh: '',
        maTheBhyt: '',
        maDkbd: '',
        maBenh: '',
        ngayVao: '',
        tongTienBv: 0,
        tongCong: 0,
        xetNghiem: 0,
        cdhaTdcn: 0,
        thuocDt: 0,
        ttpt: 0,
        congKham: 0,
        chiPhiKhac: 0,
        bncct: 0,
        bntt: 0,
        bhtt: 0,
        cpNgoaiDs: 0,
      };
      visitMap.set(key, agg);
    }

    if (!agg.hoTen && (it.hoTen || pInfo?.hoTen)) agg.hoTen = it.hoTen || pInfo?.hoTen || '';
    if (!agg.namSinh) {
      const dobRaw = String(it.ngaySinh || pInfo?.ngaySinh || '').trim();
      const dobDigits = dobRaw.replace(/\D/g, '');
      if (dobDigits.length >= 4) agg.namSinh = dobDigits.slice(0, 4);
    }
    if (!agg.gioiTinh && (it.gioiTinh || pInfo?.gioiTinh)) {
      agg.gioiTinh = formatGenderVn(it.gioiTinh || pInfo?.gioiTinh);
    }
    if (!agg.maTheBhyt && (it.maTheBhyt || pInfo?.maTheBhyt)) agg.maTheBhyt = it.maTheBhyt || pInfo?.maTheBhyt || '';
    if (!agg.maDkbd && (it.maDkbd || pInfo?.maDkbd)) agg.maDkbd = it.maDkbd || pInfo?.maDkbd || '';
    if (!agg.maBenh && (it.maBenhChinh || pInfo?.maBenhChinh)) agg.maBenh = it.maBenhChinh || pInfo?.maBenhChinh || '';
    if (!agg.ngayVao) agg.ngayVao = formatXmlDateVn(it.ngayVao || pInfo?.ngayVao || it.ngayYl);

    agg.tongTienBv = roundMoney2(agg.tongTienBv + it.thanhTienBv);
    agg.tongCong = roundMoney2(agg.tongCong + it.thanhTienBh);

    if (it.loai === 'THUOC') {
      agg.thuocDt = roundMoney2(agg.thuocDt + it.thanhTienBh);
    } else {
      const code = normalizeDvktGroupCode(it.maNhom);
      if (code === '1') {
        agg.xetNghiem = roundMoney2(agg.xetNghiem + it.thanhTienBh);
      } else if (code === '2' || code === '3') {
        agg.cdhaTdcn = roundMoney2(agg.cdhaTdcn + it.thanhTienBh);
      } else if (code === '8' || code === '18') {
        agg.ttpt = roundMoney2(agg.ttpt + it.thanhTienBh);
      } else if (code === '13') {
        agg.congKham = roundMoney2(agg.congKham + it.thanhTienBh);
      } else {
        agg.chiPhiKhac = roundMoney2(agg.chiPhiKhac + it.thanhTienBh);
      }
    }

    agg.bncct = roundMoney2(agg.bncct + it.tienBncct);
    agg.bntt = roundMoney2(agg.bntt + it.tienBntt);
    agg.bhtt = roundMoney2(agg.bhtt + it.tienBhtt);
    agg.cpNgoaiDs = roundMoney2(agg.cpNgoaiDs + (it.tienNgoaiDs || 0));
  }

  for (const agg of visitMap.values()) {
    if (agg.cpNgoaiDs === 0 && agg.maLk) {
      const pInfo = patientByMaLk.get(agg.maLk);
      if (pInfo?.tienNgoaiDs) {
        agg.cpNgoaiDs = roundMoney2(pInfo.tienNgoaiDs);
      }
    }
  }

  const visits = Array.from(visitMap.values()).sort((a, b) => {
    if (b.tongCong !== a.tongCong) return b.tongCong - a.tongCong;
    return a.hoTen.localeCompare(b.hoTen, 'vi');
  });

  let rowIdx = 6;
  const sums = {
    tongTienBv: 0,
    tongCong: 0,
    xetNghiem: 0,
    cdhaTdcn: 0,
    thuocDt: 0,
    ttpt: 0,
    congKham: 0,
    chiPhiKhac: 0,
    bncct: 0,
    bntt: 0,
    bhtt: 0,
    cpNgoaiDs: 0,
  };

  visits.forEach((vItem, idx) => {
    const r = ws4.getRow(rowIdx++);
    r.height = 21;
    const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const vals: Array<ExcelJS.CellValue> = [
      idx + 1,
      vItem.maLk,
      vItem.hoTen,
      vItem.namSinh,
      vItem.gioiTinh,
      vItem.maTheBhyt,
      vItem.maDkbd,
      vItem.maBenh,
      vItem.ngayVao,
      vItem.tongTienBv,
      vItem.tongCong,
      vItem.xetNghiem,
      vItem.cdhaTdcn,
      vItem.thuocDt,
      vItem.ttpt,
      vItem.congKham,
      vItem.chiPhiKhac,
      vItem.bncct,
      vItem.bntt,
      vItem.bhtt,
      vItem.cpNgoaiDs,
    ];
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = {
        name: 'Times New Roman',
        size: 10,
        bold: i === 2 || i === 9 || i === 10 || i === 19,
        color: i === 19 ? { argb: '065F46' } : i === 10 ? { argb: '1D4ED8' } : undefined,
      };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      if ([0, 3, 4, 5, 6, 7, 8].includes(i)) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (i >= 9) {
        c.alignment = { horizontal: 'right', vertical: 'middle' };
        c.numFmt = moneyFmt(Number(v));
      } else {
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });

    sums.tongTienBv = roundMoney2(sums.tongTienBv + vItem.tongTienBv);
    sums.tongCong = roundMoney2(sums.tongCong + vItem.tongCong);
    sums.xetNghiem = roundMoney2(sums.xetNghiem + vItem.xetNghiem);
    sums.cdhaTdcn = roundMoney2(sums.cdhaTdcn + vItem.cdhaTdcn);
    sums.thuocDt = roundMoney2(sums.thuocDt + vItem.thuocDt);
    sums.ttpt = roundMoney2(sums.ttpt + vItem.ttpt);
    sums.congKham = roundMoney2(sums.congKham + vItem.congKham);
    sums.chiPhiKhac = roundMoney2(sums.chiPhiKhac + vItem.chiPhiKhac);
    sums.bncct = roundMoney2(sums.bncct + vItem.bncct);
    sums.bntt = roundMoney2(sums.bntt + vItem.bntt);
    sums.bhtt = roundMoney2(sums.bhtt + vItem.bhtt);
    sums.cpNgoaiDs = roundMoney2(sums.cpNgoaiDs + vItem.cpNgoaiDs);
  });

  const lastDataRow = rowIdx - 1;
  if (lastDataRow >= 6) {
    ws4.autoFilter = {
      from: { row: 5, column: 1 },
      to: { row: lastDataRow, column: totalCols },
    };
  }

  const grandRow = ws4.getRow(rowIdx++);
  grandRow.height = 25;
  ws4.mergeCells(grandRow.number, 1, grandRow.number, 9);
  const hasData = lastDataRow >= 6;
  const subCell = (colLetter: string, fallbackVal: number): ExcelJS.CellValue =>
    hasData ? { formula: `SUBTOTAL(9,${colLetter}6:${colLetter}${lastDataRow})`, result: fallbackVal } : fallbackVal;

  const colLetters = ['J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U'];
  const sumVals = [
    sums.tongTienBv,
    sums.tongCong,
    sums.xetNghiem,
    sums.cdhaTdcn,
    sums.thuocDt,
    sums.ttpt,
    sums.congKham,
    sums.chiPhiKhac,
    sums.bncct,
    sums.bntt,
    sums.bhtt,
    sums.cpNgoaiDs,
  ];

  const cLabel = grandRow.getCell(1);
  cLabel.value = `TỔNG CỘNG (${visits.length} hồ sơ bệnh nhân)`;
  cLabel.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
  cLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
  cLabel.alignment = { horizontal: 'center', vertical: 'middle' };
  cLabel.border = thinBorder;
  for (let col = 2; col <= 9; col++) {
    const c = grandRow.getCell(col);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
    c.border = thinBorder;
  }

  sumVals.forEach((sv, idx) => {
    const col = 10 + idx;
    const c = grandRow.getCell(col);
    c.value = subCell(colLetters[idx], sv);
    c.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
    c.alignment = { horizontal: 'right', vertical: 'middle' };
    c.border = thinBorder;
    c.numFmt = moneyFmt(sv);
  });

  const fRow = rowIdx + 1;
  ws4.mergeCells(fRow, totalCols - 4, fRow, totalCols);
  ws4.getCell(fRow, totalCols - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
  ws4.getCell(fRow, totalCols - 4).font = { name: 'Times New Roman', size: 10, italic: true };
  ws4.getCell(fRow, totalCols - 4).alignment = { horizontal: 'center' };

  [6, 16, 24, 9, 9, 18, 10, 10, 14, 15, 16, 15, 15, 15, 15, 14, 14, 16, 15, 16, 15].forEach(
    (w, i) => (ws4.getColumn(i + 1).width = w)
  );
}

/**
 * Tạo Workbook Excel Báo cáo Doanh thu Chi tiết Bệnh nhân (4 sheets):
 * 1. 1_ChiTiet_DoanhThu_BN     — Tên khách hàng, Địa chỉ, Tên hàng (DVKT & Thuốc), ĐVT, Số lượng, Đơn giá + đủ 5 cột tiền
 * 2. 2_TongHop_Theo_BenhNhan   — Tổng hợp 1 hàng / hồ sơ bệnh nhân (MA_LK) với đủ 5 cột tiền
 * 3. 3_TongHop_DVKT_Thuoc      — Tổng hợp số lượng DVKT & số lượng Thuốc (STT, Mã, Tên, ĐVT, Số lượng, Đơn giá + đủ 5 cột tiền)
 * 4. 4_TongHop_ChiPhi_KCB      — Tổng hợp chi phí KCB BHYT theo nhóm (C79a/80a: XN, CĐHA/TDCN, Thuốc/DT, TTPT, Công khám, CP khác, BNCCT, BNTT, BHTT, CP ngoài ĐS)
 */
export function buildPatientDetailRevenueWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  monthKey?: string;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const { patientDetails, patients = [], monthKey = '' } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);

  const caseMonthMap = buildCaseMonthMap({ patients, patientDetails });
  const enriched = filterByCaseMonth(enrichPatientDetails(patientDetails, patients), monthKey, caseMonthMap);

  const sorted = sortPatientDetails(enriched);
  const patMaLk = new Set(sorted.map(d => d.maLk).filter(Boolean));
  const rangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: sorted,
    allowedMaLk: patMaLk.size > 0 ? patMaLk : undefined,
  });

  const periodLabel = `${
    monthKey && monthKey !== 'ALL'
      ? `THÁNG ${monthKey.split('-')[1]}/${monthKey.split('-')[0]}`
      : 'TOÀN BỘ HỒ SƠ'
  }${rangeSuffix}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Doanh Thu Chi Tiet Benh Nhan XML 3176/3556';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  addPatientDetailRevenueSheet(
    wb,
    '1_ChiTiet_DoanhThu_BN',
    `BẢNG KÊ DOANH THU CHI TIẾT BỆNH NHÂN (DVKT & THUỐC) — ${periodLabel}`,
    sorted,
    realTime,
    thinBorder
  );

  addPatientVisitSummarySheet(
    wb,
    '2_TongHop_Theo_BenhNhan',
    `TỔNG HỢP DOANH THU THEO TỪNG BỆNH NHÂN — ${periodLabel}`,
    sorted,
    realTime,
    thinBorder
  );

  addCombinedDvktDrugSummarySheet(
    wb,
    '3_TongHop_DVKT_Thuoc',
    `TỔNG HỢP SỐ LƯỢNG DVKT & THUỐC (MÃ, TÊN, ĐVT, SỐ LƯỢNG, TIỀN) — ${periodLabel}`,
    sorted,
    realTime,
    thinBorder
  );

  addCostBreakdownSummarySheet(
    wb,
    '4_TongHop_ChiPhi_KCB',
    `TỔNG HỢP CHI PHÍ KCB BHYT THEO NHÓM CHI PHÍ — ${periodLabel}`,
    sorted,
    patients,
    realTime,
    thinBorder
  );

  const fileTag =
    monthKey && monthKey !== 'ALL'
      ? `T${monthKey.split('-')[1]}_${monthKey.split('-')[0]}`
      : 'TatCa';
  const fileName = `DoanhThu_ChiTiet_BenhNhan_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

export async function exportPatientDetailRevenueWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  monthKey?: string;
}): Promise<void> {
  const { wb, fileName } = buildPatientDetailRevenueWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parseFullDateTimeParts(raw: string): {
  year: number;
  month: number;
  day: number;
  hh: number;
  mm: number;
  ss: number;
  hasSeconds: boolean;
  ms: number;
} | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  const digits = s.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 14) && (digits.startsWith('19') || digits.startsWith('20'))) {
    const year = Number(digits.slice(0, 4));
    const month = Number(digits.slice(4, 6));
    const day = Number(digits.slice(6, 8));
    const hh = Number(digits.slice(8, 10));
    const mm = Number(digits.slice(10, 12));
    const ss = digits.length === 14 ? Number(digits.slice(12, 14)) : 0;
    const ms = new Date(year, month - 1, day, hh, mm, ss).getTime();
    if (!Number.isFinite(ms)) return null;
    return { year, month, day, hh, mm, ss, hasSeconds: digits.length === 14, ms };
  }

  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const hh = Number(dmy[4]);
    const mm = Number(dmy[5]);
    const ss = dmy[6] ? Number(dmy[6]) : 0;
    const ms = new Date(year, month - 1, day, hh, mm, ss).getTime();
    if (!Number.isFinite(ms)) return null;
    return { year, month, day, hh, mm, ss, hasSeconds: Boolean(dmy[6]), ms };
  }

  const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    const hh = Number(ymd[4]);
    const mm = Number(ymd[5]);
    const ss = ymd[6] ? Number(ymd[6]) : 0;
    const ms = new Date(year, month - 1, day, hh, mm, ss).getTime();
    if (!Number.isFinite(ms)) return null;
    return { year, month, day, hh, mm, ss, hasSeconds: Boolean(ymd[6]), ms };
  }

  return null;
}

function formatDateTimeFullVn(raw: string): string {
  const parsed = parseFullDateTimeParts(raw);
  if (!parsed) return formatXmlDateVn(raw);
  const p = (n: number) => String(n).padStart(2, '0');
  const base = `${p(parsed.day)}/${p(parsed.month)}/${parsed.year} ${p(parsed.hh)}:${p(parsed.mm)}`;
  return parsed.hasSeconds ? `${base}:${p(parsed.ss)}` : base;
}

function formatDurationMinutes(thRaw: string, kqRaw: string): string {
  const th = parseFullDateTimeParts(thRaw);
  const kq = parseFullDateTimeParts(kqRaw);
  if (!th || !kq) return '';
  const diffMs = kq.ms - th.ms;
  if (diffMs < 0) return '';
  const diffSec = Math.round(diffMs / 1000);
  if (diffSec === 0) return '0 phút';
  if (diffSec < 60) return `${diffSec} giây`;
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 60) return `${diffMin} phút`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m === 0 ? `${h} giờ` : `${h}g${String(m).padStart(2, '0')}p`;
}

function formatGenderVn(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (s === '1' || lower === 'nam' || lower === 'm') return 'Nam';
  if (s === '2' || lower === 'nu' || lower === 'nữ' || lower === 'f') return 'Nữ';
  return s;
}

function computeAgeFromDob(ngaySinh?: string, refDate?: string): number | string {
  const s = String(ngaySinh || '').trim();
  if (!s) return '';
  let birthYear = 0;
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 4 && (digits.startsWith('19') || digits.startsWith('20'))) {
    birthYear = Number(digits.slice(0, 4));
  } else {
    const m4 = s.match(/(\d{4})/);
    if (m4) birthYear = Number(m4[1]);
  }
  if (!birthYear || birthYear < 1900 || birthYear > 2100) return s;

  let refYear = new Date().getFullYear();
  if (refDate) {
    const refMatch = refDate.match(/(19\d{2}|20\d{2})/);
    if (refMatch) refYear = Number(refMatch[1]);
  }
  const age = refYear - birthYear;
  return age >= 0 && age <= 130 ? age : s;
}

function formatPpVoCam(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const map: Record<string, string> = {
    '1': 'Gây mê',
    '2': 'Gây tê',
    '3': 'Gây tê tủy sống',
    '4': 'Gây tê ngoài màng cứng',
    '5': 'Khác',
  };
  return map[s] || s;
}

function formatDiagnosisText(maBenhChinh?: string, chanDoan?: string): string {
  const code = String(maBenhChinh || '').trim();
  const text = String(chanDoan || '').trim();
  if (code && text) {
    if (text.toUpperCase().startsWith(code.toUpperCase())) return text;
    return `${code} - ${text}`;
  }
  return code || text;
}

function resolveStaffNames(rawCodes: string, dirByCchn: Map<string, StaffDirectoryItem>): string {
  const codes = splitStaffCodes(rawCodes);
  if (codes.length === 0) return '';
  const names = codes.map(c => {
    const item = dirByCchn.get(normalizeCchnKey(c));
    return item?.tenNhanVien || c;
  });
  return Array.from(new Set(names.filter(Boolean))).join(', ');
}

function sanitizeSheetNameUnique(raw: string, used: Set<string>): string {
  let clean = raw.replace(/[\\/?*[\]:]/g, '_').slice(0, 31);
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  let n = 2;
  while (true) {
    const suffix = `_${n}`;
    const cand = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    if (!used.has(cand)) {
      used.add(cand);
      return cand;
    }
    n++;
  }
}

const DVKT_GROUP_SHEET_NAMES: Record<string, string> = {
  '1': 'Nhom1_XetNghiem',
  '2': 'Nhom2_CDHA',
  '3': 'Nhom3_TDCN',
  '8_18': 'Nhom8_18_ThuThuat',
  '13': 'Nhom13_CongKham',
  '18': 'Nhom18_ThuThuat',
  '8': 'Nhom8_PhauThuat',
};

const DVKT_GROUP_HEADER_COLORS: Record<string, string> = {
  '1': '0369A1',
  '2': '6D28D9',
  '3': 'B45309',
  '8_18': '0D9488',
  '13': '0F766E',
  '18': '0D9488',
  '8': 'BE123C',
};

/**
 * Tạo Workbook Excel Chi tiết từng nhóm DVKT (mỗi nhóm 1 sheet):
 * - Nhóm Thủ thuật (gộp Nhóm 8, 18): mẫu Sổ Thủ thuật/Phẫu thuật + đầy đủ BS chỉ định, Kết quả XML4, BS đọc KQ, Thời gian TH/KQ & chênh lệch
 * - Nhóm 13 (Công khám) và các nhóm khác (1, 2, 3...): mỗi nhóm 1 sheet riêng với Họ và tên, Giới tính, Tuổi, Địa chỉ, Số BHYT, Chẩn đoán (ICD chính), Nơi gửi, BS chỉ định (YL), Tên DVKT, Kết quả (XML4), Người thực hiện, BS đọc kết quả, Thời gian TH, Thời gian KQ, Thời gian (KQ - TH)
 */
function addDvktGroupDetailSheets(params: {
  wb: ExcelJS.Workbook;
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  xml4Records?: Xml4ClsRecord[];
  staffDirectory: StaffDirectoryItem[];
  monthKey?: string;
  realTime: ReturnType<typeof formatRealDateTime>;
  thinBorder: Partial<ExcelJS.Borders>;
  prefixWithSheetIndex?: boolean;
}): { hasMonthMatch: boolean } {
  const {
    wb,
    patientDetails,
    patients = [],
    xml4Records = [],
    staffDirectory,
    monthKey = '',
    realTime,
    thinBorder,
    prefixWithSheetIndex = false,
  } = params;

  const dirByCchn = new Map<string, StaffDirectoryItem>();
  for (const item of staffDirectory) {
    const key = normalizeCchnKey(item.cchn);
    if (key && !dirByCchn.has(key)) dirByCchn.set(key, item);
  }

  const xml4Map = new Map<string, Xml4ClsRecord[]>();
  for (const rec of xml4Records) {
    const k = `${String(rec.maLk || '').trim()}|${String(rec.maDichVu || '').trim().toUpperCase()}`;
    const arr = xml4Map.get(k);
    if (arr) arr.push(rec);
    else xml4Map.set(k, [rec]);
  }

  const caseMonthMap = buildCaseMonthMap({ patients, patientDetails });
  const enrichedAll = enrichPatientDetails(patientDetails, patients).filter(d => d.loai === 'DVKT');
  const monthFiltered =
    monthKey && monthKey !== 'ALL'
      ? filterByCaseMonth(enrichedAll, monthKey, caseMonthMap)
      : enrichedAll;
  const hasMonthMatch = Boolean(monthKey && monthKey !== 'ALL' && monthFiltered.length > 0);
  const filtered = hasMonthMatch ? monthFiltered : enrichedAll;

  const groupBuckets = new Map<string, PatientDetailRevenueRow[]>();
  for (const d of filtered) {
    const rawCode = normalizeDvktGroupCode(d.maNhom) || 'Khac';
    const bucketKey = rawCode === '8' || rawCode === '18' ? '8_18' : rawCode;
    const arr = groupBuckets.get(bucketKey);
    if (arr) arr.push(d);
    else groupBuckets.set(bucketKey, [d]);
  }

  const primaryOrder = ['1', '2', '3', '13', '8_18'];
  const sortedGroupCodes = Array.from(groupBuckets.keys()).sort((a, b) => {
    const ia = primaryOrder.indexOf(a);
    const ib = primaryOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, undefined, { numeric: true });
  });

  const groupMaLk = new Set(filtered.map(d => d.maLk).filter(Boolean));
  const groupRangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: filtered,
    allowedMaLk: groupMaLk.size > 0 ? groupMaLk : undefined,
  });
  const periodLabel = `${
    hasMonthMatch
      ? `THÁNG ${monthKey.split('-')[1]}/${monthKey.split('-')[0]}`
      : 'TOÀN BỘ HỒ SƠ'
  }${groupRangeSuffix}`;

  const usedSheetNames = new Set<string>(wb.worksheets.map(s => s.name));

  for (const code of sortedGroupCodes) {
    const rows = [...(groupBuckets.get(code) || [])].sort((a, b) => {
      const thA = a.ngayThYlRaw || a.ngayYlRaw || a.ngayYl || '';
      const thB = b.ngayThYlRaw || b.ngayYlRaw || b.ngayYl || '';
      if (thA !== thB) return thA.localeCompare(thB);
      return a.hoTen.localeCompare(b.hoTen, 'vi');
    });

    const groupName =
      code === '8_18'
        ? 'Thủ thuật (Nhóm 8, 18)'
        : code === 'Khac'
          ? 'Chưa phân nhóm'
          : getDvktGroupName(code);
    const defaultSheetBase =
      DVKT_GROUP_SHEET_NAMES[code] ||
      `Nhom${code}_${stripDiacriticsUpper(groupName).replace(/\s+/g, '_')}`;
    const baseName = prefixWithSheetIndex
      ? `${wb.worksheets.length + 1}_${defaultSheetBase}`
      : defaultSheetBase;
    const sheetName = sanitizeSheetNameUnique(baseName, usedSheetNames);
    const headerColorHex = DVKT_GROUP_HEADER_COLORS[code] || '334155';

    const ws = wb.addWorksheet(sheetName, {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    const isPtttGroup = code === '8_18' || code === '8' || code === '18';
    const isCongKhamGroup = code === '13';

    const resolveRowDetails = (d: PatientDetailRevenueRow) => {
      const gender = formatGenderVn(d.gioiTinh);
      const age = computeAgeFromDob(d.ngaySinh, d.ngayVao || d.ngayYl);
      const diagBefore = formatDiagnosisText(d.maBenhChinh, d.chanDoanVao || d.chanDoanRv);
      const diagAfter = formatDiagnosisText(d.maBenhChinh, d.chanDoanRv || d.chanDoanVao);

      const x4Key = `${String(d.maLk || '').trim()}|${String(d.maHang || '').trim().toUpperCase()}`;
      const x4List = xml4Map.get(x4Key) || [];
      const ketLuanParts = Array.from(new Set(x4List.map(x => x.ketLuan).filter(Boolean)));
      let resultXml4 = ketLuanParts.join('; ');
      if (!resultXml4 && x4List.length > 0) {
        const altParts = x4List
          .map(x => {
            if (x.tenChiSo && x.giaTri) return `${x.tenChiSo}: ${x.giaTri}${x.donViDo ? ` ${x.donViDo}` : ''}`;
            return x.moTa || x.giaTri || '';
          })
          .filter(Boolean);
        resultXml4 = Array.from(new Set(altParts)).join('; ');
      }

      const bsChiDinhName = resolveStaffNames(d.maBacSi, dirByCchn);
      const nguoiThucHienName = resolveStaffNames(d.nguoiThucHien, dirByCchn);
      const xml4ReaderRaw = x4List.map(x => x.maBsDocKq).filter(Boolean).join(';');
      const bsDocKqName = xml4ReaderRaw ? resolveStaffNames(xml4ReaderRaw, dirByCchn) : nguoiThucHienName;

      const rawYl = d.ngayYlRaw || d.ngayYl || '';
      const rawTh = d.ngayThYlRaw || '';
      const xml4KqRaw = x4List.find(x => x.ngayKq)?.ngayKq || '';
      const rawKq = d.ngayKqRaw || xml4KqRaw || '';
      const durationBase = rawTh || (isCongKhamGroup ? rawYl : '');

      return {
        gender,
        age,
        diagBefore,
        diagAfter,
        resultXml4,
        bsChiDinhName,
        nguoiThucHienName,
        bsDocKqName,
        ylTimeStr: formatDateTimeFullVn(rawYl),
        thTimeStr: formatDateTimeFullVn(rawTh),
        kqTimeStr: formatDateTimeFullVn(rawKq),
        durationStr: formatDurationMinutes(durationBase, rawKq),
      };
    };

    const headers = isPtttGroup
      ? [
          'STT',
          'Họ và tên',
          'Giới tính',
          'Tuổi Nam',
          'Tuổi Nữ',
          'Địa chỉ',
          'Số BHYT',
          'Chẩn đoán trước thủ thuật (ICD chính)',
          'Chẩn đoán sau thủ thuật',
          'Bác sĩ chỉ định (YL)',
          'Yêu cầu (Tên DVKT)',
          'Phương pháp thủ thuật',
          'Phương pháp vô cảm',
          'Kết quả (XML4)',
          'Loại thủ thuật',
          'Người thực hiện (BS thủ thuật)',
          'Bác sĩ đọc kết quả',
          'Thời gian TH',
          'Thời gian KQ',
          'Thời gian (KQ - TH)',
        ]
      : isCongKhamGroup
        ? [
            'STT',
            'Họ và tên',
            'Giới tính',
            'Tuổi',
            'Địa chỉ',
            'Số BHYT',
            'Chẩn đoán (ICD chính)',
            'Nơi gửi (Khoa)',
            'Bác sĩ chỉ định (YL)',
            'Tên DVKT',
            'Kết quả (XML4)',
            'Người thực hiện',
            'Bác sĩ đọc kết quả',
            'Giờ y lệnh',
            'Thời gian TH',
            'Thời gian KQ',
            'Thời gian (KQ - YL/TH)',
          ]
        : [
            'STT',
            'Họ và tên',
            'Giới tính',
            'Tuổi',
            'Địa chỉ',
            'Số BHYT',
            'Chẩn đoán (ICD chính)',
            'Nơi gửi (Khoa)',
            'Bác sĩ chỉ định (YL)',
            'Tên DVKT',
            'Kết quả (XML4)',
            'Người thực hiện',
            'Bác sĩ đọc kết quả',
            'Thời gian TH',
            'Thời gian KQ',
            'Thời gian (KQ - TH)',
          ];

    ws.mergeCells(1, 1, 1, headers.length);
    ws.getCell(1, 1).value = `SỔ ${groupName.toUpperCase()} — ${periodLabel}`;
    ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: headerColorHex } };
    ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 24;
    ws.getRow(2).height = 8;

    const hRow = ws.getRow(3);
    hRow.height = 28;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = thinBorder;
    });

    let rowIdx = 4;
    rows.forEach((d, idx) => {
      const info = resolveRowDetails(d);
      const r = ws.getRow(rowIdx++);
      const bgHex = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
      const vals: Array<ExcelJS.CellValue> = isPtttGroup
        ? [
            idx + 1,
            d.hoTen,
            info.gender,
            info.gender === 'Nam' ? info.age : '',
            info.gender === 'Nữ' ? info.age : '',
            d.diaChi,
            d.maTheBhyt,
            info.diagBefore,
            info.diagAfter,
            info.bsChiDinhName,
            d.tenHang,
            d.tenHang,
            formatPpVoCam(d.ppVoCam),
            info.resultXml4,
            d.maPttt || d.maPtttQt || '',
            info.nguoiThucHienName,
            info.bsDocKqName,
            info.thTimeStr,
            info.kqTimeStr,
            info.durationStr,
          ]
        : isCongKhamGroup
          ? [
              idx + 1,
              d.hoTen,
              info.gender,
              info.age,
              d.diaChi,
              d.maTheBhyt,
              info.diagBefore,
              d.maKhoa,
              info.bsChiDinhName,
              d.tenHang,
              info.resultXml4,
              info.nguoiThucHienName,
              info.bsDocKqName,
              info.ylTimeStr,
              info.thTimeStr,
              info.kqTimeStr,
              info.durationStr,
            ]
          : [
              idx + 1,
              d.hoTen,
              info.gender,
              info.age,
              d.diaChi,
              d.maTheBhyt,
              info.diagBefore,
              d.maKhoa,
              info.bsChiDinhName,
              d.tenHang,
              info.resultXml4,
              info.nguoiThucHienName,
              info.bsDocKqName,
              info.thTimeStr,
              info.kqTimeStr,
              info.durationStr,
            ];

      const maxLen = Math.max(d.tenHang.length / 32, d.diaChi.length / 30, info.resultXml4.length / 32, 1);
      r.height = Math.max(22, 10 + Math.ceil(maxLen) * 13);

      const centerCols = isPtttGroup
        ? [0, 2, 3, 4, 12, 14, 17, 18, 19]
        : isCongKhamGroup
          ? [0, 2, 3, 7, 13, 14, 15, 16]
          : [0, 2, 3, 7, 13, 14, 15];
      vals.forEach((v, i) => {
        const c = r.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
        c.border = thinBorder;
        c.alignment = {
          horizontal: centerCols.includes(i) ? 'center' : 'left',
          vertical: 'middle',
          wrapText: !centerCols.includes(i),
        };
      });
    });

    const lastDataRow = rowIdx - 1;
    if (lastDataRow >= 4) {
      ws.autoFilter = {
        from: { row: 3, column: 1 },
        to: { row: lastDataRow, column: headers.length },
      };
    }

    const totalRow = ws.getRow(rowIdx++);
    totalRow.height = 24;
    ws.mergeCells(totalRow.number, 1, totalRow.number, headers.length);
    const tc = totalRow.getCell(1);
    tc.value =
      code === '8_18'
        ? `Tổng cộng ${groupName}: ${rows.length} lượt dịch vụ`
        : `Tổng cộng nhóm ${code} (${groupName}): ${rows.length} lượt dịch vụ`;
    tc.font = { name: 'Times New Roman', size: 10.5, bold: true, color: { argb: 'FFFFFF' } };
    tc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorHex } };
    tc.alignment = { horizontal: 'center', vertical: 'middle' };
    tc.border = thinBorder;

    const fRow = rowIdx + 1;
    ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
    ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
    ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
    ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

    const widths = isPtttGroup
      ? [6, 24, 9, 9, 9, 32, 18, 28, 28, 22, 34, 34, 16, 30, 14, 24, 22, 18, 18, 14]
      : isCongKhamGroup
        ? [6, 24, 9, 8, 32, 18, 28, 14, 22, 36, 32, 24, 22, 18, 18, 18, 16]
        : [6, 24, 9, 8, 32, 18, 28, 14, 22, 36, 32, 24, 22, 18, 18, 14];
    widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  }

  return { hasMonthMatch };
}

/**
 * Tạo Workbook Excel Chi tiết từng nhóm DVKT (mỗi nhóm 1 sheet):
 * - Nhóm Thủ thuật (gộp Nhóm 8, 18): mẫu Sổ Thủ thuật/Phẫu thuật + đầy đủ BS chỉ định, Kết quả XML4, BS đọc KQ, Thời gian TH/KQ & chênh lệch
 * - Nhóm 13 (Công khám) và các nhóm khác (1, 2, 3...): mỗi nhóm 1 sheet riêng
 */
export function buildDvktGroupDetailWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  xml4Records?: Xml4ClsRecord[];
  staffDirectory: StaffDirectoryItem[];
  monthKey?: string;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[] } {
  const { patientDetails, patients = [], xml4Records = [], staffDirectory, monthKey = '' } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Chi Tiet Nhom DVKT XML 3176/3556';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const formatExcelOvertimeCell = (notes: string[]): string => {
    const text = notes.join('\n');
    return text.length > 32000 ? `${text.slice(0, 32000)}...(rút gọn)` : text;
  };
  const calcWrappedLineCount = (text: string, charsPerLine: number): number => {
    if (!text) return 1;
    return text
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine)), 0);
  };

  const { hasMonthMatch } = addDvktGroupDetailSheets({
    wb,
    patientDetails,
    patients,
    xml4Records,
    staffDirectory,
    monthKey,
    realTime,
    thinBorder,
    prefixWithSheetIndex: false,
  });

  const fileTag = hasMonthMatch
    ? `T${monthKey.split('-')[1]}_${monthKey.split('-')[0]}`
    : 'TatCa';
  const fileName = `ChiTiet_Nhom_DVKT_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames };
}

export async function exportDvktGroupDetailWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  xml4Records?: Xml4ClsRecord[];
  staffDirectory: StaffDirectoryItem[];
  monthKey?: string;
}): Promise<void> {
  const { wb, fileName } = buildDvktGroupDetailWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


// ============================================================================
// BÁO CÁO CÔNG SUẤT MÁY, THỜI GIAN DÙNG MÁY, DOANH THU & CẢNH BÁO TRÙNG GIỜ
// ============================================================================

export type MachineConflictType =
  | 'NONE'
  | 'DIFF_PATIENT_EQUAL'
  | 'DIFF_PATIENT_OVERLAP'
  | 'SAME_PATIENT_OVERLAP';

export type MachineLabScope = 'ALL' | 'EXCLUDE_LAB' | 'ONLY_LAB';

export type MachineCapacityModality = 'XQUANG' | 'SIEUAM' | 'OTHER';

const MACHINE_QUOTA_8H: Record<'XQUANG' | 'SIEUAM', number> = {
  XQUANG: 58,
  SIEUAM: 48,
};

export interface MachineUsageDetailRow {
  maMay: string;
  maLk: string;
  maBn: string;
  hoTen: string;
  maTheBhyt: string;
  ngayVao: string;
  ngayRa: string;
  maKhoa: string;
  maNhom: string;
  tenNhom: string;
  maDichVu: string;
  tenDichVu: string;
  soLuong: number;
  dateKey: string;
  monthKey: string;
  dayOfWeekLabel: string;
  ngayYlFormatted: string;
  startFormatted: string;
  endFormatted: string;
  startTimeOnly: string;
  endTimeOnly: string;
  startMinuteOfDay: number;
  startEpochMin: number;
  endEpochMin: number;
  durationMinutes: number;
  thanhTienBv: number;
  thanhTienBh: number;
  tienBhtt: number;
  tienBntt: number;
  tienBncct: number;
  maBacSi: string;
  nguoiThucHien: string;
  conflictType: MachineConflictType;
  conflictLabel: string;
  conflictNote: string;
  conflictPeerCount: number;
}

export interface MachineSummaryRow {
  maMay: string;
  maNhom: string;
  tenNhom: string;
  mainGroupName: string;
  capacityModality: MachineCapacityModality;
  activeDays: number;
  patientCount: number;
  usageCount: number;
  totalQuantity: number;
  rawTotalMinutes: number;
  actualActiveMinutes: number;
  avgMinutesPerUse: number;
  conflictDiffPatientCount: number;
  conflictSamePatientCount: number;
  conflictSamePatientCases: number;
  capacityExceedCases: number;
  capacityExceedDays: number;
  tongTienBv: number;
  tongTienBh: number;
  tienBhtt: number;
  tienBntt: number;
  tienBncct: number;
  warningNote: string;
}

export interface MachineDvktSummaryRow {
  maMay: string;
  maNhom: string;
  tenNhom: string;
  maDichVu: string;
  tenDichVu: string;
  patientCount: number;
  usageCount: number;
  totalQuantity: number;
  rawTotalMinutes: number;
  avgMinutesPerUse: number;
  minMinutes: number;
  maxMinutes: number;
  conflictDiffPatientCount: number;
  tongTienBv: number;
  tongTienBh: number;
  tienBhtt: number;
  tienBntt: number;
  tienBncct: number;
}

export interface MachineDailySummaryRow {
  dateKey: string;
  dateVn: string;
  dowLabel: string;
  maMay: string;
  maNhom: string;
  tenNhom: string;
  capacityModality: MachineCapacityModality;
  patientCount: number;
  usageCount: number;
  totalQuantity: number;
  earliestTime: string;
  latestTime: string;
  rawTotalMinutes: number;
  actualActiveMinutes: number;
  conflictDiffPatientCount: number;
  inOfficeCases: number;
  inOfficeQuota: number;
  overtimeCases: number;
  overtimeWorkMinutes: number;
  overtimeQuota: number;
  capacityExceedCases: number;
  tongTienBv: number;
  tongTienBh: number;
  tienBhtt: number;
  tienBntt: number;
  tienBncct: number;
  conflictNote: string;
}

export interface MachineMonthlySummaryRow {
  monthKey: string;
  monthLabel: string;
  maMay: string;
  maNhom: string;
  tenNhom: string;
  capacityModality: MachineCapacityModality;
  activeDays: number;
  patientCount: number;
  usageCount: number;
  totalQuantity: number;
  rawTotalMinutes: number;
  actualActiveMinutes: number;
  conflictDiffPatientCount: number;
  capacityExceedCases: number;
  tongTienBv: number;
  tongTienBh: number;
  tienBhtt: number;
  tienBntt: number;
  tienBncct: number;
}

export interface MachineCapacityReportResult {
  detailRows: MachineUsageDetailRow[];
  machineSummaries: MachineSummaryRow[];
  dvktSummaries: MachineDvktSummaryRow[];
  dailySummaries: MachineDailySummaryRow[];
  monthlySummaries: MachineMonthlySummaryRow[];
  availableMachines: Array<{ code: string; usageCount: number; conflictCount: number }>;
  grandTotals: {
    totalMachines: number;
    totalPatients: number;
    totalUsages: number;
    totalQuantity: number;
    rawTotalMinutes: number;
    actualActiveMinutes: number;
    conflictDiffPatientCount: number;
    conflictSamePatientCount: number;
    conflictSamePatientCases: number;
    capacityExceedCases: number;
    tongTienBv: number;
    tongTienBh: number;
    tienBhtt: number;
    tienBntt: number;
    tienBncct: number;
  };
}

function parseDateTimeToEpochInfo(raw?: string): {
  dateKey: string;
  monthKey: string;
  timeStr: string;
  formatted: string;
  minuteOfDay: number;
  epochMin: number;
} | null {
  const parsed = parseXml3DateTime(raw);
  if (!parsed) return null;
  const [y, m, d] = parsed.dateKey.split('-').map(Number);
  const epochMin = Math.floor(Date.UTC(y, m - 1, d) / 60000) + parsed.minuteOfDay;
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return {
    dateKey: parsed.dateKey,
    monthKey: parsed.monthKey,
    timeStr: parsed.timeStr,
    formatted: `${dd}/${mm}/${y} ${parsed.timeStr}`,
    minuteOfDay: parsed.minuteOfDay,
    epochMin,
  };
}

function mergeEpochIntervalsMinutes(intervals: Array<[number, number]>): number {
  const valid = intervals
    .filter(([s, e]) => s > 0 && e >= s)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (valid.length === 0) return 0;
  let total = 0;
  let [curS, curE] = valid[0];
  for (let i = 1; i < valid.length; i++) {
    const [s, e] = valid[i];
    if (s <= curE) {
      if (e > curE) curE = e;
    } else {
      total += curE - curS;
      curS = s;
      curE = e;
    }
  }
  total += curE - curS;
  return total;
}

function isLabGroupCode(maNhom: string): boolean {
  return normalizeDvktGroupCode(maNhom) === '1';
}

function detectMachineModality(
  maMay: string,
  maNhom: string,
  serviceNames: Iterable<string>
): MachineCapacityModality {
  const code = String(maMay || '').trim().toUpperCase();
  if (/^(XQ|XQUANG|DR|CR)\b|^XQ\./.test(code)) return 'XQUANG';
  if (/^(SA|SIEUAM|US)\b|^SA\./.test(code)) return 'SIEUAM';
  const normGrp = normalizeDvktGroupCode(maNhom);
  if (normGrp === '2' || normGrp.split(',').some(g => g.trim() === '2')) {
    for (const rawName of serviceNames) {
      const low = String(rawName || '').toLowerCase();
      if (low.includes('x-quang') || low.includes('x quang') || low.includes('xquang')) return 'XQUANG';
      if (low.includes('siêu âm') || low.includes('sieu am')) return 'SIEUAM';
    }
  }
  return 'OTHER';
}

function getOfficeMinutesForDay(dayOfWeek: number, cfg: OfficeHoursConfig): number {
  const dayMode = getEffectiveDayShiftMode(dayOfWeek, cfg);
  if (dayMode === 'OFF_DAY') return 0;
  const mStart = parseHHMMToMinutes(cfg.morningStart, 420);
  const mEnd = parseHHMMToMinutes(cfg.morningEnd, 690);
  const aStart = parseHHMMToMinutes(cfg.afternoonStart, 810);
  const aEnd = parseHHMMToMinutes(cfg.afternoonEnd, 1020);
  if (dayMode === 'MORNING_ONLY') return Math.max(0, mEnd - mStart);
  if (dayMode === 'AFTERNOON_ONLY') return Math.max(0, aEnd - aStart);
  return Math.max(0, mEnd - mStart) + Math.max(0, aEnd - aStart);
}

function computeClusteredOvertimeMinutes(intervals: Array<[number, number]>, maxGapMin = 30): number {
  const valid = intervals
    .filter(([s, e]) => s > 0 && e >= s)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (valid.length === 0) return 0;
  let total = 0;
  let [curS, curE] = valid[0];
  for (let i = 1; i < valid.length; i++) {
    const [s, e] = valid[i];
    if (s <= curE + maxGapMin) {
      if (e > curE) curE = e;
    } else {
      total += Math.max(1, curE - curS);
      curS = s;
      curE = e;
    }
  }
  total += Math.max(1, curE - curS);
  return total;
}

function compareGroupCode(a: string, b: string): number {
  const firstA = String(a || '').split(',')[0].trim();
  const firstB = String(b || '').split(',')[0].trim();
  const na = firstA ? Number(firstA) : Number.MAX_SAFE_INTEGER;
  const nb = firstB ? Number(firstB) : Number.MAX_SAFE_INTEGER;
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return firstA.localeCompare(firstB);
}

function formatDistinctGroups(groupMap: Map<string, string>): { maNhom: string; tenNhom: string } {
  const entries = Array.from(groupMap.entries()).sort((a, b) => {
    const na = Number(a[0]);
    const nb = Number(b[0]);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a[0].localeCompare(b[0]);
  });
  const codes: string[] = [];
  const names: string[] = [];
  const seenNames = new Set<string>();
  for (const [code, name] of entries) {
    const cleanCode = code.trim();
    const cleanName = (name || '').trim();
    if (cleanCode && cleanCode !== cleanName) codes.push(cleanCode);
    if (cleanName && !seenNames.has(cleanName)) {
      seenNames.add(cleanName);
      names.push(cleanName);
    }
  }
  return {
    maNhom: codes.join(', '),
    tenNhom: names.join(', '),
  };
}

/**
 * Tổng hợp báo cáo Công suất Máy (`MA_MAY`), thời gian sử dụng trên từng DVKT,
 * thống kê theo Ngày / Tháng / Toàn kỳ XML, Doanh thu từng máy, Chi tiết từng bệnh nhân
 * và phát hiện trùng giờ / chồng chéo thời gian trên cùng 1 mã máy.
 */
export function computeMachineCapacityReport(
  patientDetails: PatientDetailRevenueRow[],
  patients: PatientXml1Info[] = [],
  monthFilter?: string,
  options?: {
    machineCode?: string;
    onlyConflicts?: boolean;
    searchQuery?: string;
    labScope?: MachineLabScope;
    officeCfg?: OfficeHoursConfig;
  }
): MachineCapacityReportResult {
  const effectiveOfficeCfg = options?.officeCfg || DEFAULT_OFFICE_HOURS;
  const enrichedAll = enrichPatientDetails(patientDetails, patients).filter(
    d => d.loai === 'DVKT' && Boolean((d.maMay || '').trim())
  );

  const caseMonthMap = buildCaseMonthMap({
    patients,
    patientDetails: enrichedAll,
  });
  const useMonth = monthFilter && monthFilter !== 'ALL' ? monthFilter : undefined;
  const monthScoped = filterByCaseMonth(enrichedAll, useMonth, caseMonthMap);
  const labScope: MachineLabScope = options?.labScope || 'ALL';
  const scoped = monthScoped.filter(d => {
    const isLab = isLabGroupCode(d.maNhom);
    if (labScope === 'EXCLUDE_LAB') return !isLab;
    if (labScope === 'ONLY_LAB') return isLab;
    return true;
  });

  const rawDetails: MachineUsageDetailRow[] = scoped.map(d => {
    const maMay = String(d.maMay || '').trim();
    const ylInfo = parseDateTimeToEpochInfo(d.ngayYlRaw || d.ngayYl);
    const thInfo = parseDateTimeToEpochInfo(d.ngayThYlRaw);
    const kqInfo = parseDateTimeToEpochInfo(d.ngayKqRaw);

    const startInfo = thInfo || ylInfo || kqInfo;
    const endInfo = kqInfo || thInfo || ylInfo;

    const startEpochMin = startInfo?.epochMin || 0;
    const endEpochMin = endInfo ? Math.max(startEpochMin, endInfo.epochMin) : startEpochMin;
    const durationMinutes = startEpochMin > 0 ? Math.max(0, endEpochMin - startEpochMin) : 0;

    const dateKey = startInfo?.dateKey || ylInfo?.dateKey || d.ngayYl || '';
    const monthKey = dateKey ? dateKey.slice(0, 7) : d.monthKey || '';
    const dowLabel = dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? DOW_LABELS[getDayOfWeek(dateKey)] || '' : '';

    return {
      maMay,
      maLk: d.maLk || '',
      maBn: d.maBn || '',
      hoTen: d.hoTen || '',
      maTheBhyt: d.maTheBhyt || '',
      ngayVao: d.ngayVao || '',
      ngayRa: d.ngayRa || '',
      maKhoa: d.maKhoa || '',
      maNhom: normalizeDvktGroupCode(d.maNhom),
      tenNhom: d.tenNhom || getDvktGroupName(d.maNhom),
      maDichVu: d.maHang || '',
      tenDichVu: d.tenHang || '',
      soLuong: d.soLuong || 0,
      dateKey,
      monthKey,
      dayOfWeekLabel: dowLabel,
      ngayYlFormatted: ylInfo?.formatted || d.ngayYlRaw || d.ngayYl || '',
      startFormatted: startInfo?.formatted || d.ngayThYlRaw || '',
      endFormatted: endInfo?.formatted || d.ngayKqRaw || '',
      startTimeOnly: startInfo?.timeStr || '',
      endTimeOnly: endInfo?.timeStr || '',
      startMinuteOfDay: startInfo?.minuteOfDay ?? -1,
      startEpochMin,
      endEpochMin,
      durationMinutes,
      thanhTienBv: d.thanhTienBv || 0,
      thanhTienBh: d.thanhTienBh || 0,
      tienBhtt: d.tienBhtt || 0,
      tienBntt: d.tienBntt || 0,
      tienBncct: d.tienBncct || 0,
      maBacSi: d.maBacSi || '',
      nguoiThucHien: d.nguoiThucHien || '',
      conflictType: 'NONE',
      conflictLabel: 'Hợp lệ',
      conflictNote: '',
      conflictPeerCount: 0,
    };
  });

  // Phát hiện trùng giờ (= nhau) hoặc chồng chéo thời gian trên CÙNG 1 MÃ MÁY (chạy trước khi lọc search/onlyConflicts)
  const byMachineForConflict = new Map<string, MachineUsageDetailRow[]>();
  for (const row of rawDetails) {
    const key = row.maMay.toUpperCase();
    const arr = byMachineForConflict.get(key);
    if (arr) arr.push(row);
    else byMachineForConflict.set(key, [row]);
  }

  for (const list of byMachineForConflict.values()) {
    list.sort(
      (a, b) =>
        a.startEpochMin - b.startEpochMin ||
        a.endEpochMin - b.endEpochMin ||
        a.maLk.localeCompare(b.maLk)
    );

    const diffNotes: string[][] = list.map(() => []);
    const sameNotes: string[][] = list.map(() => []);
    const hasDiffEqual: boolean[] = list.map(() => false);
    const hasDiffOverlap: boolean[] = list.map(() => false);

    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.startEpochMin <= 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.startEpochMin <= 0) continue;
        // Đã sort theo startEpochMin tăng dần nên nếu b bắt đầu sau khi a kết thúc thì dừng luôn vòng j
        if (b.startEpochMin > a.endEpochMin) break;

        const isEqual = a.startEpochMin === b.startEpochMin && a.endEpochMin === b.endEpochMin;
        const aHasDur = a.endEpochMin > a.startEpochMin;
        const bHasDur = b.endEpochMin > b.startEpochMin;
        const isOverlap =
          isEqual ||
          (aHasDur && bHasDur
            ? b.startEpochMin < a.endEpochMin
            : b.startEpochMin <= a.endEpochMin);

        if (!isOverlap) continue;

        const ovMin = Math.max(
          0,
          Math.min(a.endEpochMin, b.endEpochMin) - Math.max(a.startEpochMin, b.startEpochMin)
        );
        const isSamePatient = Boolean(a.maLk && b.maLk && a.maLk === b.maLk);

        const peerLabel = (p: MachineUsageDetailRow) => {
          const who = p.hoTen ? `${p.hoTen}${p.maLk ? ` (${p.maLk})` : ''}` : p.maLk || 'BN';
          const span =
            p.startTimeOnly && p.endTimeOnly && p.startTimeOnly !== p.endTimeOnly
              ? `${p.startTimeOnly}–${p.endTimeOnly}`
              : p.startTimeOnly || p.startFormatted;
          return `${who} • ${p.tenDichVu} (${span})`;
        };

        if (!isSamePatient) {
          if (isEqual) {
            hasDiffEqual[i] = true;
            hasDiffEqual[j] = true;
          } else {
            hasDiffOverlap[i] = true;
            hasDiffOverlap[j] = true;
          }
          const tag = isEqual ? 'TRÙNG GIỜ (= nhau)' : `CHỒNG CHÉO ${ovMin}p`;
          diffNotes[i].push(`- ${tag} với ${peerLabel(b)}`);
          diffNotes[j].push(`- ${tag} với ${peerLabel(a)}`);
        } else {
          const spanB =
            b.startTimeOnly && b.endTimeOnly && b.startTimeOnly !== b.endTimeOnly
              ? `${b.startTimeOnly}–${b.endTimeOnly}`
              : b.startTimeOnly;
          const spanA =
            a.startTimeOnly && a.endTimeOnly && a.startTimeOnly !== a.endTimeOnly
              ? `${a.startTimeOnly}–${a.endTimeOnly}`
              : a.startTimeOnly;
          sameNotes[i].push(`- Cùng HS chạy đồng thời: ${b.tenDichVu} (${spanB})`);
          sameNotes[j].push(`- Cùng HS chạy đồng thời: ${a.tenDichVu} (${spanA})`);
        }
      }
    }

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (hasDiffEqual[i] || hasDiffOverlap[i]) {
        r.conflictType = hasDiffEqual[i] ? 'DIFF_PATIENT_EQUAL' : 'DIFF_PATIENT_OVERLAP';
        r.conflictLabel = hasDiffEqual[i]
          ? 'TRÙNG GIỜ (Khác BN)'
          : 'CHỒNG CHÉO GIỜ (Khác BN)';
        r.conflictPeerCount = diffNotes[i].length;
        const shown = diffNotes[i].slice(0, 6);
        const extra = diffNotes[i].length > 6 ? `\n- (+${diffNotes[i].length - 6} lượt khác)` : '';
        r.conflictNote = shown.join('\n') + extra;
      } else if (sameNotes[i].length > 0) {
        r.conflictType = 'SAME_PATIENT_OVERLAP';
        r.conflictLabel = 'Đồng thời (Cùng HS)';
        r.conflictPeerCount = sameNotes[i].length;
        const shown = sameNotes[i].slice(0, 6);
        const extra = sameNotes[i].length > 6 ? `\n- (+${sameNotes[i].length - 6} DVKT khác)` : '';
        r.conflictNote = shown.join('\n') + extra;
      }
    }
  }

  // Danh sách máy khả dụng (trước khi lọc machineCode / onlyConflicts / searchQuery)
  const availMachineMap = new Map<string, { code: string; usageCount: number; conflictCount: number }>();
  for (const r of rawDetails) {
    const k = r.maMay.toUpperCase();
    const cur = availMachineMap.get(k);
    const isDiffConflict =
      r.conflictType === 'DIFF_PATIENT_EQUAL' || r.conflictType === 'DIFF_PATIENT_OVERLAP';
    if (cur) {
      cur.usageCount++;
      if (isDiffConflict) cur.conflictCount++;
    } else {
      availMachineMap.set(k, {
        code: r.maMay,
        usageCount: 1,
        conflictCount: isDiffConflict ? 1 : 0,
      });
    }
  }
  const availableMachines = Array.from(availMachineMap.values()).sort(
    (a, b) => b.conflictCount - a.conflictCount || b.usageCount - a.usageCount || a.code.localeCompare(b.code)
  );

  // Áp bộ lọc tùy chọn từ UI / xuất lọc
  const normMachineFilter = (options?.machineCode || '').trim().toUpperCase();
  const onlyConflicts = Boolean(options?.onlyConflicts);
  const searchQ = (options?.searchQuery || '').trim().toLowerCase();

  const detailRows = rawDetails
    .filter(r => {
      if (normMachineFilter && r.maMay.toUpperCase() !== normMachineFilter) return false;
      if (
        onlyConflicts &&
        r.conflictType !== 'DIFF_PATIENT_EQUAL' &&
        r.conflictType !== 'DIFF_PATIENT_OVERLAP'
      ) {
        return false;
      }
      if (searchQ) {
        const hay = `${r.maMay} ${r.maLk} ${r.maBn} ${r.hoTen} ${r.maDichVu} ${r.tenDichVu} ${r.maNhom} ${r.tenNhom} ${r.maKhoa} ${r.conflictNote}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        compareGroupCode(a.maNhom, b.maNhom) ||
        a.maMay.localeCompare(b.maMay) ||
        a.startEpochMin - b.startEpochMin ||
        a.endEpochMin - b.endEpochMin ||
        a.maLk.localeCompare(b.maLk)
    );

  // 1. Tổng hợp Công suất & Doanh thu theo từng Máy
  const machineAgg = new Map<
    string,
    {
      maMay: string;
      groups: Map<string, string>;
      groupCounts: Map<string, number>;
      days: Set<string>;
      patients: Set<string>;
      intervals: Array<[number, number]>;
      usageCount: number;
      totalQuantity: number;
      rawTotalMinutes: number;
      conflictDiffPatientCount: number;
      conflictSamePatientCount: number;
      samePatientCases: Set<string>;
      tongTienBv: number;
      tongTienBh: number;
      tienBhtt: number;
      tienBntt: number;
      tienBncct: number;
      conflictDayCounts: Map<string, number>;
    }
  >();

  // 2. Tổng hợp theo từng Máy + DVKT
  const dvktAgg = new Map<
    string,
    {
      maMay: string;
      maNhom: string;
      tenNhom: string;
      maDichVu: string;
      tenDichVu: string;
      patients: Set<string>;
      usageCount: number;
      totalQuantity: number;
      rawTotalMinutes: number;
      minMinutes: number;
      maxMinutes: number;
      conflictDiffPatientCount: number;
      tongTienBv: number;
      tongTienBh: number;
      tienBhtt: number;
      tienBntt: number;
      tienBncct: number;
    }
  >();

  // 3. Tổng hợp theo từng Ngày + Máy
  const dailyAgg = new Map<
    string,
    {
      dateKey: string;
      dowLabel: string;
      maMay: string;
      groups: Map<string, string>;
      serviceNames: Set<string>;
      patients: Set<string>;
      intervals: Array<[number, number]>;
      usageCount: number;
      totalQuantity: number;
      earliestMin: number;
      latestMin: number;
      earliestTime: string;
      latestTime: string;
      rawTotalMinutes: number;
      conflictDiffPatientCount: number;
      inOfficeCases: number;
      overtimeCases: number;
      overtimeIntervals: Array<[number, number]>;
      tongTienBv: number;
      tongTienBh: number;
      tienBhtt: number;
      tienBntt: number;
      tienBncct: number;
      conflictSamples: string[];
    }
  >();

  // 4. Tổng hợp theo từng Tháng + Máy
  const monthlyAgg = new Map<
    string,
    {
      monthKey: string;
      maMay: string;
      groups: Map<string, string>;
      days: Set<string>;
      patients: Set<string>;
      intervals: Array<[number, number]>;
      usageCount: number;
      totalQuantity: number;
      rawTotalMinutes: number;
      conflictDiffPatientCount: number;
      tongTienBv: number;
      tongTienBh: number;
      tienBhtt: number;
      tienBntt: number;
      tienBncct: number;
    }
  >();

  const allPatientsSet = new Set<string>();
  const allSamePatientCases = new Set<string>();

  for (const r of detailRows) {
    const mKey = r.maMay.toUpperCase();
    const patKey = r.maLk || r.maBn || r.hoTen;
    if (patKey) allPatientsSet.add(patKey);
    const isDiffConflict =
      r.conflictType === 'DIFF_PATIENT_EQUAL' || r.conflictType === 'DIFF_PATIENT_OVERLAP';
    const isSameConflict = r.conflictType === 'SAME_PATIENT_OVERLAP';
    if (isSameConflict && patKey) allSamePatientCases.add(patKey);

    // Machine summary
    let ms = machineAgg.get(mKey);
    if (!ms) {
      ms = {
        maMay: r.maMay,
        groups: new Map(),
        groupCounts: new Map(),
        days: new Set(),
        patients: new Set(),
        intervals: [],
        usageCount: 0,
        totalQuantity: 0,
        rawTotalMinutes: 0,
        conflictDiffPatientCount: 0,
        conflictSamePatientCount: 0,
        samePatientCases: new Set(),
        tongTienBv: 0,
        tongTienBh: 0,
        tienBhtt: 0,
        tienBntt: 0,
        tienBncct: 0,
        conflictDayCounts: new Map(),
      };
      machineAgg.set(mKey, ms);
    }
    ms.groups.set(r.maNhom || r.tenNhom, r.tenNhom);
    ms.groupCounts.set(r.tenNhom, (ms.groupCounts.get(r.tenNhom) || 0) + 1);
    if (r.dateKey) ms.days.add(r.dateKey);
    if (patKey) ms.patients.add(patKey);
    if (r.startEpochMin > 0) ms.intervals.push([r.startEpochMin, r.endEpochMin]);
    ms.usageCount++;
    ms.totalQuantity = roundMoney2(ms.totalQuantity + r.soLuong);
    ms.rawTotalMinutes += r.durationMinutes;
    if (isDiffConflict) {
      ms.conflictDiffPatientCount++;
      const dk = r.dateKey || 'KHONG_NGAY';
      ms.conflictDayCounts.set(dk, (ms.conflictDayCounts.get(dk) || 0) + 1);
    }
    if (isSameConflict) {
      ms.conflictSamePatientCount++;
      if (patKey) ms.samePatientCases.add(patKey);
    }
    ms.tongTienBv = roundMoney2(ms.tongTienBv + r.thanhTienBv);
    ms.tongTienBh = roundMoney2(ms.tongTienBh + r.thanhTienBh);
    ms.tienBhtt = roundMoney2(ms.tienBhtt + r.tienBhtt);
    ms.tienBntt = roundMoney2(ms.tienBntt + r.tienBntt);
    ms.tienBncct = roundMoney2(ms.tienBncct + r.tienBncct);

    // Machine + DVKT summary
    const dvKey = `${mKey}|${r.maDichVu.toUpperCase()}|${r.tenDichVu.toUpperCase()}`;
    let dv = dvktAgg.get(dvKey);
    if (!dv) {
      dv = {
        maMay: r.maMay,
        maNhom: r.maNhom,
        tenNhom: r.tenNhom,
        maDichVu: r.maDichVu,
        tenDichVu: r.tenDichVu,
        patients: new Set(),
        usageCount: 0,
        totalQuantity: 0,
        rawTotalMinutes: 0,
        minMinutes: r.durationMinutes,
        maxMinutes: r.durationMinutes,
        conflictDiffPatientCount: 0,
        tongTienBv: 0,
        tongTienBh: 0,
        tienBhtt: 0,
        tienBntt: 0,
        tienBncct: 0,
      };
      dvktAgg.set(dvKey, dv);
    }
    if (patKey) dv.patients.add(patKey);
    dv.usageCount++;
    dv.totalQuantity = roundMoney2(dv.totalQuantity + r.soLuong);
    dv.rawTotalMinutes += r.durationMinutes;
    if (r.durationMinutes < dv.minMinutes) dv.minMinutes = r.durationMinutes;
    if (r.durationMinutes > dv.maxMinutes) dv.maxMinutes = r.durationMinutes;
    if (isDiffConflict) dv.conflictDiffPatientCount++;
    dv.tongTienBv = roundMoney2(dv.tongTienBv + r.thanhTienBv);
    dv.tongTienBh = roundMoney2(dv.tongTienBh + r.thanhTienBh);
    dv.tienBhtt = roundMoney2(dv.tienBhtt + r.tienBhtt);
    dv.tienBntt = roundMoney2(dv.tienBntt + r.tienBntt);
    dv.tienBncct = roundMoney2(dv.tienBncct + r.tienBncct);

    // Daily summary
    const dKey = `${r.dateKey || 'KHONG_NGAY'}|${mKey}`;
    let dy = dailyAgg.get(dKey);
    if (!dy) {
      dy = {
        dateKey: r.dateKey || '',
        dowLabel: r.dayOfWeekLabel,
        maMay: r.maMay,
        groups: new Map(),
        serviceNames: new Set(),
        patients: new Set(),
        intervals: [],
        usageCount: 0,
        totalQuantity: 0,
        earliestMin: Number.MAX_SAFE_INTEGER,
        latestMin: 0,
        earliestTime: '',
        latestTime: '',
        rawTotalMinutes: 0,
        conflictDiffPatientCount: 0,
        inOfficeCases: 0,
        overtimeCases: 0,
        overtimeIntervals: [],
        tongTienBv: 0,
        tongTienBh: 0,
        tienBhtt: 0,
        tienBntt: 0,
        tienBncct: 0,
        conflictSamples: [],
      };
      dailyAgg.set(dKey, dy);
    }
    dy.groups.set(r.maNhom || r.tenNhom, r.tenNhom);
    if (r.tenDichVu) dy.serviceNames.add(r.tenDichVu);
    if (patKey) dy.patients.add(patKey);
    const caseQty = r.soLuong > 0 ? r.soLuong : 1;
    if (r.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey) && r.startMinuteOfDay >= 0) {
      const dow = getDayOfWeek(r.dateKey);
      const dayIntervals = getOfficeIntervalsForDay(dow, effectiveOfficeCfg);
      if (dayIntervals.some(([s, e]) => r.startMinuteOfDay >= s && r.startMinuteOfDay < e)) {
        dy.inOfficeCases = roundMoney2(dy.inOfficeCases + caseQty);
      } else {
        dy.overtimeCases = roundMoney2(dy.overtimeCases + caseQty);
        if (r.startEpochMin > 0) {
          dy.overtimeIntervals.push([r.startEpochMin, Math.max(r.startEpochMin, r.endEpochMin)]);
        }
      }
    } else {
      dy.inOfficeCases = roundMoney2(dy.inOfficeCases + caseQty);
    }
    if (r.startEpochMin > 0) {
      dy.intervals.push([r.startEpochMin, r.endEpochMin]);
      if (r.startEpochMin < dy.earliestMin) {
        dy.earliestMin = r.startEpochMin;
        dy.earliestTime = r.startTimeOnly;
      }
      if (r.endEpochMin > dy.latestMin) {
        dy.latestMin = r.endEpochMin;
        dy.latestTime = r.endTimeOnly;
      }
    }
    dy.usageCount++;
    dy.totalQuantity = roundMoney2(dy.totalQuantity + r.soLuong);
    dy.rawTotalMinutes += r.durationMinutes;
    if (isDiffConflict) {
      dy.conflictDiffPatientCount++;
      if (dy.conflictSamples.length < 12) {
        dy.conflictSamples.push(
          `- ${r.hoTen || r.maLk} (${r.startTimeOnly}–${r.endTimeOnly})`
        );
      }
    }
    dy.tongTienBv = roundMoney2(dy.tongTienBv + r.thanhTienBv);
    dy.tongTienBh = roundMoney2(dy.tongTienBh + r.thanhTienBh);
    dy.tienBhtt = roundMoney2(dy.tienBhtt + r.tienBhtt);
    dy.tienBntt = roundMoney2(dy.tienBntt + r.tienBntt);
    dy.tienBncct = roundMoney2(dy.tienBncct + r.tienBncct);

    // Monthly summary
    const moKey = `${r.monthKey || 'KHONG_THANG'}|${mKey}`;
    let mo = monthlyAgg.get(moKey);
    if (!mo) {
      mo = {
        monthKey: r.monthKey || '',
        maMay: r.maMay,
        groups: new Map(),
        days: new Set(),
        patients: new Set(),
        intervals: [],
        usageCount: 0,
        totalQuantity: 0,
        rawTotalMinutes: 0,
        conflictDiffPatientCount: 0,
        tongTienBv: 0,
        tongTienBh: 0,
        tienBhtt: 0,
        tienBntt: 0,
        tienBncct: 0,
      };
      monthlyAgg.set(moKey, mo);
    }
    mo.groups.set(r.maNhom || r.tenNhom, r.tenNhom);
    if (r.dateKey) mo.days.add(r.dateKey);
    if (patKey) mo.patients.add(patKey);
    if (r.startEpochMin > 0) mo.intervals.push([r.startEpochMin, r.endEpochMin]);
    mo.usageCount++;
    mo.totalQuantity = roundMoney2(mo.totalQuantity + r.soLuong);
    mo.rawTotalMinutes += r.durationMinutes;
    if (isDiffConflict) mo.conflictDiffPatientCount++;
    mo.tongTienBv = roundMoney2(mo.tongTienBv + r.thanhTienBv);
    mo.tongTienBh = roundMoney2(mo.tongTienBh + r.thanhTienBh);
    mo.tienBhtt = roundMoney2(mo.tienBhtt + r.tienBhtt);
    mo.tienBntt = roundMoney2(mo.tienBntt + r.tienBntt);
    mo.tienBncct = roundMoney2(mo.tienBncct + r.tienBncct);
  }

  const dailySummaries: MachineDailySummaryRow[] = Array.from(dailyAgg.values())
    .map(dy => {
      const grp = formatDistinctGroups(dy.groups);
      const modality = detectMachineModality(dy.maMay, grp.maNhom, dy.serviceNames);
      let inOfficeQuota = 0;
      let overtimeWorkMinutes = 0;
      let overtimeQuota = 0;
      let capacityExceedCases = 0;
      if (modality === 'XQUANG' || modality === 'SIEUAM') {
        const baseQuota8h = MACHINE_QUOTA_8H[modality];
        const officeMins =
          dy.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dy.dateKey)
            ? getOfficeMinutesForDay(getDayOfWeek(dy.dateKey), effectiveOfficeCfg)
            : 480;
        inOfficeQuota = Math.round((officeMins / 480) * baseQuota8h);
        overtimeWorkMinutes = computeClusteredOvertimeMinutes(dy.overtimeIntervals, 30);
        overtimeQuota =
          dy.overtimeCases > 0 ? Math.max(1, Math.round((overtimeWorkMinutes / 480) * baseQuota8h)) : 0;
        const inOfficeExceed = Math.max(0, roundMoney2(dy.inOfficeCases - inOfficeQuota));
        const overtimeExceed = Math.max(0, roundMoney2(dy.overtimeCases - overtimeQuota));
        capacityExceedCases = roundMoney2(inOfficeExceed + overtimeExceed);
      }
      const noteParts: string[] = [];
      if (capacityExceedCases > 0) {
        const quotaLabel = modality === 'XQUANG' ? 'X-quang 58 ca/8h' : 'Siêu âm 48 ca/8h';
        const otPart =
          dy.overtimeCases > 0
            ? ` • NG ${dy.overtimeCases}/${overtimeQuota} ca (${overtimeWorkMinutes}p)`
            : '';
        noteParts.push(
          `- VƯỢT CÔNG SUẤT (${quotaLabel}): HC ${dy.inOfficeCases}/${inOfficeQuota} ca${otPart} -> Vượt ${capacityExceedCases} ca`
        );
      }
      if (dy.conflictDiffPatientCount > 0) {
        noteParts.push(...dy.conflictSamples);
        if (dy.conflictDiffPatientCount > dy.conflictSamples.length) {
          noteParts.push(`- (+${dy.conflictDiffPatientCount - dy.conflictSamples.length} lượt trùng/chồng khác)`);
        }
      }
      return {
        dateKey: dy.dateKey,
        dateVn: dy.dateKey ? formatYmdToVnDate(dy.dateKey) : '(Chưa rõ ngày)',
        dowLabel: dy.dowLabel,
        maMay: dy.maMay,
        maNhom: grp.maNhom,
        tenNhom: grp.tenNhom,
        capacityModality: modality,
        patientCount: dy.patients.size,
        usageCount: dy.usageCount,
        totalQuantity: dy.totalQuantity,
        earliestTime: dy.earliestTime,
        latestTime: dy.latestTime,
        rawTotalMinutes: dy.rawTotalMinutes,
        actualActiveMinutes: mergeEpochIntervalsMinutes(dy.intervals),
        conflictDiffPatientCount: dy.conflictDiffPatientCount,
        inOfficeCases: dy.inOfficeCases,
        inOfficeQuota,
        overtimeCases: dy.overtimeCases,
        overtimeWorkMinutes,
        overtimeQuota,
        capacityExceedCases,
        tongTienBv: dy.tongTienBv,
        tongTienBh: dy.tongTienBh,
        tienBhtt: dy.tienBhtt,
        tienBntt: dy.tienBntt,
        tienBncct: dy.tienBncct,
        conflictNote: noteParts.join('\n'),
      };
    })
    .sort(
      (a, b) =>
        compareGroupCode(a.maNhom, b.maNhom) ||
        a.dateKey.localeCompare(b.dateKey) ||
        a.maMay.localeCompare(b.maMay)
    );

  const exceedByMachine = new Map<
    string,
    { modality: MachineCapacityModality; totalExceed: number; days: MachineDailySummaryRow[] }
  >();
  const exceedByMonthMachine = new Map<string, { modality: MachineCapacityModality; totalExceed: number }>();
  for (const dy of dailySummaries) {
    const mk = dy.maMay.toUpperCase();
    const curM = exceedByMachine.get(mk) || {
      modality: dy.capacityModality,
      totalExceed: 0,
      days: [],
    };
    if (curM.modality === 'OTHER' && dy.capacityModality !== 'OTHER') curM.modality = dy.capacityModality;
    if (dy.capacityExceedCases > 0) {
      curM.totalExceed = roundMoney2(curM.totalExceed + dy.capacityExceedCases);
      curM.days.push(dy);
    }
    exceedByMachine.set(mk, curM);

    const monthKeyOfDay = dy.dateKey ? dy.dateKey.slice(0, 7) : '';
    const mmk = `${monthKeyOfDay || 'KHONG_THANG'}|${mk}`;
    const curMM = exceedByMonthMachine.get(mmk) || {
      modality: dy.capacityModality,
      totalExceed: 0,
    };
    if (curMM.modality === 'OTHER' && dy.capacityModality !== 'OTHER') curMM.modality = dy.capacityModality;
    if (dy.capacityExceedCases > 0) {
      curMM.totalExceed = roundMoney2(curMM.totalExceed + dy.capacityExceedCases);
    }
    exceedByMonthMachine.set(mmk, curMM);
  }

  const machineSummaries: MachineSummaryRow[] = Array.from(machineAgg.values())
    .map(ms => {
      let mainGroupName = '';
      let maxCnt = -1;
      for (const [gn, cnt] of ms.groupCounts.entries()) {
        if (cnt > maxCnt) {
          maxCnt = cnt;
          mainGroupName = gn;
        }
      }
      const actualActiveMinutes = mergeEpochIntervalsMinutes(ms.intervals);
      const dayEntries = Array.from(ms.conflictDayCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      const exceedInfo = exceedByMachine.get(ms.maMay.toUpperCase()) || {
        modality: 'OTHER' as MachineCapacityModality,
        totalExceed: 0,
        days: [],
      };
      const noteLines: string[] = [];
      if (exceedInfo.totalExceed > 0) {
        const quotaLabel = exceedInfo.modality === 'XQUANG' ? 'X-quang 58 ca/8h HC' : 'Siêu âm 48 ca/8h HC';
        noteLines.push(
          `- VƯỢT CÔNG SUẤT (${quotaLabel}): Tổng vượt ${exceedInfo.totalExceed} ca (${exceedInfo.days.length} ngày):`
        );
        for (const d of exceedInfo.days.slice(0, 10)) {
          const otTxt =
            d.overtimeCases > 0 ? `, NG ${d.overtimeCases}/${d.overtimeQuota} ca (${d.overtimeWorkMinutes}p)` : '';
          noteLines.push(`- Ngày ${d.dateVn}: HC ${d.inOfficeCases}/${d.inOfficeQuota} ca${otTxt} -> Vượt ${d.capacityExceedCases} ca`);
        }
        if (exceedInfo.days.length > 10) {
          noteLines.push(`- ... và ${exceedInfo.days.length - 10} ngày vượt khác`);
        }
      }
      if (ms.conflictDiffPatientCount > 0) {
        noteLines.push(
          `- CẢNH BÁO: ${ms.conflictDiffPatientCount} lượt trùng/chồng giờ khác BN (${dayEntries.length} ngày):`
        );
        for (const [dk, cnt] of dayEntries.slice(0, 10)) {
          const dayLabel = dk === 'KHONG_NGAY' ? 'Chưa rõ ngày' : formatYmdToVnDate(dk);
          noteLines.push(`- Ngày ${dayLabel}: ${cnt} lượt`);
        }
        if (dayEntries.length > 10) {
          noteLines.push(`- ... và ${dayEntries.length - 10} ngày khác`);
        }
      }
      if (ms.conflictSamePatientCount > 0) {
        noteLines.push(
          `- Đồng thời cùng HS: ${ms.conflictSamePatientCount} lượt / ${ms.samePatientCases.size} hồ sơ (mỗi HS >=2 DVKT cùng thời điểm)`
        );
      }
      const warningNote = noteLines.length > 0 ? noteLines.join('\n') : 'Bình thường';
      const grp = formatDistinctGroups(ms.groups);
      return {
        maMay: ms.maMay,
        maNhom: grp.maNhom,
        tenNhom: grp.tenNhom || mainGroupName,
        mainGroupName,
        capacityModality: exceedInfo.modality,
        activeDays: ms.days.size,
        patientCount: ms.patients.size,
        usageCount: ms.usageCount,
        totalQuantity: ms.totalQuantity,
        rawTotalMinutes: ms.rawTotalMinutes,
        actualActiveMinutes,
        avgMinutesPerUse: ms.usageCount > 0 ? Math.round((ms.rawTotalMinutes / ms.usageCount) * 10) / 10 : 0,
        conflictDiffPatientCount: ms.conflictDiffPatientCount,
        conflictSamePatientCount: ms.conflictSamePatientCount,
        conflictSamePatientCases: ms.samePatientCases.size,
        capacityExceedCases: exceedInfo.totalExceed,
        capacityExceedDays: exceedInfo.days.length,
        tongTienBv: ms.tongTienBv,
        tongTienBh: ms.tongTienBh,
        tienBhtt: ms.tienBhtt,
        tienBntt: ms.tienBntt,
        tienBncct: ms.tienBncct,
        warningNote,
      };
    })
    .sort(
      (a, b) =>
        compareGroupCode(a.maNhom, b.maNhom) ||
        b.tongTienBv - a.tongTienBv ||
        b.usageCount - a.usageCount ||
        a.maMay.localeCompare(b.maMay)
    );

  const dvktSummaries: MachineDvktSummaryRow[] = Array.from(dvktAgg.values())
    .map(dv => ({
      maMay: dv.maMay,
      maNhom: dv.maNhom,
      tenNhom: dv.tenNhom,
      maDichVu: dv.maDichVu,
      tenDichVu: dv.tenDichVu,
      patientCount: dv.patients.size,
      usageCount: dv.usageCount,
      totalQuantity: dv.totalQuantity,
      rawTotalMinutes: dv.rawTotalMinutes,
      avgMinutesPerUse: dv.usageCount > 0 ? Math.round((dv.rawTotalMinutes / dv.usageCount) * 10) / 10 : 0,
      minMinutes: dv.minMinutes,
      maxMinutes: dv.maxMinutes,
      conflictDiffPatientCount: dv.conflictDiffPatientCount,
      tongTienBv: dv.tongTienBv,
      tongTienBh: dv.tongTienBh,
      tienBhtt: dv.tienBhtt,
      tienBntt: dv.tienBntt,
      tienBncct: dv.tienBncct,
    }))
    .sort(
      (a, b) =>
        compareGroupCode(a.maNhom, b.maNhom) ||
        a.maMay.localeCompare(b.maMay) ||
        b.tongTienBv - a.tongTienBv ||
        b.usageCount - a.usageCount
    );

  const monthlySummaries: MachineMonthlySummaryRow[] = Array.from(monthlyAgg.values())
    .map(mo => {
      const [yy, mm] = mo.monthKey ? mo.monthKey.split('-') : ['', ''];
      const grp = formatDistinctGroups(mo.groups);
      const exMM = exceedByMonthMachine.get(`${mo.monthKey || 'KHONG_THANG'}|${mo.maMay.toUpperCase()}`) || {
        modality: 'OTHER' as MachineCapacityModality,
        totalExceed: 0,
      };
      return {
        monthKey: mo.monthKey,
        monthLabel: yy && mm ? `Tháng ${mm}/${yy}` : '(Chưa rõ tháng)',
        maMay: mo.maMay,
        maNhom: grp.maNhom,
        tenNhom: grp.tenNhom,
        capacityModality: exMM.modality,
        activeDays: mo.days.size,
        patientCount: mo.patients.size,
        usageCount: mo.usageCount,
        totalQuantity: mo.totalQuantity,
        rawTotalMinutes: mo.rawTotalMinutes,
        actualActiveMinutes: mergeEpochIntervalsMinutes(mo.intervals),
        conflictDiffPatientCount: mo.conflictDiffPatientCount,
        capacityExceedCases: exMM.totalExceed,
        tongTienBv: mo.tongTienBv,
        tongTienBh: mo.tongTienBh,
        tienBhtt: mo.tienBhtt,
        tienBntt: mo.tienBntt,
        tienBncct: mo.tienBncct,
      };
    })
    .sort(
      (a, b) =>
        compareGroupCode(a.maNhom, b.maNhom) ||
        a.monthKey.localeCompare(b.monthKey) ||
        b.tongTienBv - a.tongTienBv ||
        a.maMay.localeCompare(b.maMay)
    );

  const grandTotals = {
    totalMachines: machineSummaries.length,
    totalPatients: allPatientsSet.size,
    totalUsages: detailRows.length,
    totalQuantity: roundMoney2(detailRows.reduce((s, r) => s + r.soLuong, 0)),
    rawTotalMinutes: detailRows.reduce((s, r) => s + r.durationMinutes, 0),
    actualActiveMinutes: machineSummaries.reduce((s, m) => s + m.actualActiveMinutes, 0),
    conflictDiffPatientCount: detailRows.filter(
      r => r.conflictType === 'DIFF_PATIENT_EQUAL' || r.conflictType === 'DIFF_PATIENT_OVERLAP'
    ).length,
    conflictSamePatientCount: detailRows.filter(r => r.conflictType === 'SAME_PATIENT_OVERLAP').length,
    conflictSamePatientCases: allSamePatientCases.size,
    capacityExceedCases: roundMoney2(machineSummaries.reduce((s, m) => s + m.capacityExceedCases, 0)),
    tongTienBv: roundMoney2(detailRows.reduce((s, r) => s + r.thanhTienBv, 0)),
    tongTienBh: roundMoney2(detailRows.reduce((s, r) => s + r.thanhTienBh, 0)),
    tienBhtt: roundMoney2(detailRows.reduce((s, r) => s + r.tienBhtt, 0)),
    tienBntt: roundMoney2(detailRows.reduce((s, r) => s + r.tienBntt, 0)),
    tienBncct: roundMoney2(detailRows.reduce((s, r) => s + r.tienBncct, 0)),
  };

  return {
    detailRows,
    machineSummaries,
    dvktSummaries,
    dailySummaries,
    monthlySummaries,
    availableMachines,
    grandTotals,
  };
}

function addMachineCapacitySheets(params: {
  wb: ExcelJS.Workbook;
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  monthKey?: string;
  filterOpts?: {
    machineCode?: string;
    onlyConflicts?: boolean;
    searchQuery?: string;
    labScope?: MachineLabScope;
    officeCfg?: OfficeHoursConfig;
  };
  realTime: ReturnType<typeof formatRealDateTime>;
  thinBorder: Partial<ExcelJS.Borders>;
  prefixWithSheetIndex?: boolean;
}): { report: MachineCapacityReportResult; labReport: MachineCapacityReportResult; hasMonthMatch: boolean } {
  const {
    wb,
    patientDetails,
    patients = [],
    monthKey = '',
    filterOpts,
    realTime,
    thinBorder,
    prefixWithSheetIndex = false,
  } = params;

  const explicitScope = filterOpts?.labScope;
  const mainReport = computeMachineCapacityReport(patientDetails, patients, monthKey || undefined, {
    ...filterOpts,
    labScope: explicitScope || 'EXCLUDE_LAB',
  });
  const labReport =
    explicitScope === 'ONLY_LAB'
      ? mainReport
      : computeMachineCapacityReport(patientDetails, patients, monthKey || undefined, {
          ...filterOpts,
          labScope: 'ONLY_LAB',
        });

  const hasMonthMatch = Boolean(
    monthKey && monthKey !== 'ALL' && (mainReport.detailRows.length > 0 || labReport.detailRows.length > 0)
  );
  const maLkSet = new Set<string>();
  for (const r of mainReport.detailRows) if (r.maLk) maLkSet.add(r.maLk);
  for (const r of labReport.detailRows) if (r.maLk) maLkSet.add(r.maLk);
  const rangeSuffix = formatAdmissionDischargeRangeLabel({
    patients,
    patientDetails: patientDetails.filter(d => d.loai === 'DVKT' && Boolean((d.maMay || '').trim())),
    allowedMaLk: maLkSet.size > 0 ? maLkSet : undefined,
  });
  const periodLabel = `${
    hasMonthMatch ? `THÁNG ${monthKey.split('-')[1]}/${monthKey.split('-')[0]}` : 'TOÀN BỘ HỒ SƠ'
  }${rangeSuffix}`;

  const usedNames = new Set<string>(wb.worksheets.map(s => s.name));
  const makeName = (rawBase: string) => {
    const base = prefixWithSheetIndex ? `${wb.worksheets.length + 1}_${rawBase}` : rawBase;
    return sanitizeSheetNameUnique(base, usedNames);
  };
  const moneyFmt = '#,##0';

  const setupHeader = (ws: ExcelJS.Worksheet, title: string, headers: string[], bgHex: string) => {
    ws.mergeCells(1, 1, 1, headers.length);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: bgHex } };
    ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 25;
    ws.getRow(2).height = 8;

    const hRow = ws.getRow(3);
    hRow.height = 28;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = thinBorder;
    });
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: headers.length } };
  };

  const renderMachineSummarySheet = (opts: {
    sheetName: string;
    title: string;
    bgHex: string;
    targetReport: MachineCapacityReportResult;
    isLabSheet: boolean;
  }) => {
    const { sheetName, title, bgHex, targetReport, isLabSheet } = opts;
    const ws = wb.addWorksheet(sheetName, {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers = [
      'STT',
      'Mã máy (MA_MAY)',
      'Mã nhóm',
      'Tên nhóm',
      'Số ngày hoạt động',
      'Số HS (BN)',
      'Số lượt DVKT',
      'Tổng số lượng',
      'Tổng TG cộng dồn (phút)',
      'TG chạy thực gộp trùng (giờ)',
      'TB phút / lượt',
      'Lượt trùng/chồng giờ (Khác BN)',
      'Lượt đồng thời (Cùng HS)',
      'Vượt công suất (ca)',
      'Tổng tiền BV',
      'Tổng tiền BH',
      'Tiền BH thanh toán (T_BHTT)',
      'Tiền BN thanh toán (T_BNTT)',
      'Tiền BN cùng chi trả (T_BNCCT)',
      'Ghi chú cảnh báo',
    ];
    setupHeader(ws, title, headers, bgHex);

    targetReport.machineSummaries.forEach((m, idx) => {
      const row = ws.getRow(4 + idx);
      const displayNote =
        isLabSheet && (m.conflictDiffPatientCount > 0 || m.conflictSamePatientCount > 0)
          ? `${m.warningNote}\n- Lưu ý: Máy XN chạy mẫu hàng loạt nên có thể trùng giờ thực hiện`
          : m.warningNote;
      const noteLineCount = Math.max(1, (displayNote || '').split('\n').length);
      row.height = Math.max(22, noteLineCount * 15 + 8);
      const vals = [
        idx + 1,
        m.maMay,
        m.maNhom,
        m.tenNhom,
        m.activeDays,
        m.patientCount,
        m.usageCount,
        m.totalQuantity,
        m.rawTotalMinutes,
        roundHours(m.actualActiveMinutes),
        m.avgMinutesPerUse,
        m.conflictDiffPatientCount,
        m.conflictSamePatientCount,
        m.capacityExceedCases,
        m.tongTienBv,
        m.tongTienBh,
        m.tienBhtt,
        m.tienBntt,
        m.tienBncct,
        displayNote,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 };
        c.border = thinBorder;
        c.alignment = {
          horizontal: [1, 3, 19].includes(i) ? 'left' : [14, 15, 16, 17, 18].includes(i) ? 'right' : 'center',
          vertical: 'middle',
          wrapText: i === 1 || i === 3 || i === 19,
        };
        if (i === 9) c.numFmt = '0.00';
        if (i === 10) c.numFmt = '0.0';
        if ([14, 15, 16, 17, 18].includes(i)) c.numFmt = moneyFmt;
        const isConflictCol = i === 11 && m.conflictDiffPatientCount > 0;
        const isCapCol = i === 13 && m.capacityExceedCases > 0;
        const isNoteCol = i === 19 && (m.conflictDiffPatientCount > 0 || m.capacityExceedCases > 0);
        if (isCapCol) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: '991B1B' } };
        } else if (isConflictCol || isNoteCol) {
          const useAmber = isLabSheet && m.capacityExceedCases === 0;
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: useAmber ? 'FEF3C7' : 'FEE2E2' } };
          c.font = {
            name: 'Times New Roman',
            size: 10,
            bold: !useAmber || i === 11,
            color: { argb: useAmber ? '92400E' : '991B1B' },
          };
        }
      });
    });

    const totRowIdx = 4 + targetReport.machineSummaries.length;
    const totRow = ws.getRow(totRowIdx);
    totRow.height = 24;
    const totSummaryParts: string[] = [];
    if (targetReport.grandTotals.conflictDiffPatientCount > 0) {
      totSummaryParts.push(
        isLabSheet
          ? `${targetReport.grandTotals.conflictDiffPatientCount} lượt XN cùng khung giờ (chạy mẻ/hàng loạt)`
          : `${targetReport.grandTotals.conflictDiffPatientCount} lượt trùng/chồng giờ khác BN`
      );
    }
    if (targetReport.grandTotals.capacityExceedCases > 0) {
      totSummaryParts.push(`Vượt công suất ${targetReport.grandTotals.capacityExceedCases} ca`);
    }
    const totVals = [
      '',
      `TỔNG CỘNG (${targetReport.grandTotals.totalMachines} máy)`,
      '',
      '',
      '',
      targetReport.grandTotals.totalPatients,
      targetReport.grandTotals.totalUsages,
      targetReport.grandTotals.totalQuantity,
      targetReport.grandTotals.rawTotalMinutes,
      roundHours(targetReport.grandTotals.actualActiveMinutes),
      targetReport.grandTotals.totalUsages > 0
        ? Math.round((targetReport.grandTotals.rawTotalMinutes / targetReport.grandTotals.totalUsages) * 10) / 10
        : 0,
      targetReport.grandTotals.conflictDiffPatientCount,
      targetReport.grandTotals.conflictSamePatientCount,
      targetReport.grandTotals.capacityExceedCases,
      targetReport.grandTotals.tongTienBv,
      targetReport.grandTotals.tongTienBh,
      targetReport.grandTotals.tienBhtt,
      targetReport.grandTotals.tienBntt,
      targetReport.grandTotals.tienBncct,
      totSummaryParts.length > 0 ? totSummaryParts.join(' • ') : 'Không có cảnh báo',
    ];
    totVals.forEach((v, i) => {
      const c = totRow.getCell(i + 1);
      c.value = v;
      c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      c.border = thinBorder;
      c.alignment = {
        horizontal: [1, 19].includes(i) ? 'left' : [14, 15, 16, 17, 18].includes(i) ? 'right' : 'center',
        vertical: 'middle',
      };
      if (i === 9) c.numFmt = '0.00';
      if ([14, 15, 16, 17, 18].includes(i)) c.numFmt = moneyFmt;
    });

    const fRow = totRowIdx + 2;
    ws.mergeCells(fRow, headers.length - 4, fRow, headers.length);
    ws.getCell(fRow, headers.length - 4).value = `${realTime.vnSignDate} (Xuất lúc ${realTime.fullDateTime})`;
    ws.getCell(fRow, headers.length - 4).font = { name: 'Times New Roman', size: 10, italic: true };
    ws.getCell(fRow, headers.length - 4).alignment = { horizontal: 'center' };

    [5, 34, 10, 22, 11, 11, 12, 12, 14, 15, 11, 14, 13, 14, 15, 15, 15, 15, 15, 48].forEach(
      (w, i) => (ws.getColumn(i + 1).width = w)
    );
  };

  // SHEET 1: TỔNG HỢP CÔNG SUẤT & DOANH THU TỪNG MÁY (KHÔNG GỒM XÉT NGHIỆM NẾU KHÔNG CHỌN ONLY_LAB)
  renderMachineSummarySheet({
    sheetName: makeName(prefixWithSheetIndex ? 'CongSuat_May' : '1_CongSuat_DoanhThu_May'),
    title:
      explicitScope === 'ONLY_LAB'
        ? `BÁO CÁO CÔNG SUẤT & DOANH THU MÁY XÉT NGHIỆM (NHÓM 1) — ${periodLabel}`
        : `BÁO CÁO CÔNG SUẤT & DOANH THU TỪNG MÁY — ${periodLabel}`,
    bgHex: explicitScope === 'ONLY_LAB' ? '0E7490' : '0F766E',
    targetReport: mainReport,
    isLabSheet: explicitScope === 'ONLY_LAB',
  });

  // SHEET 2: THỜI GIAN DÙNG MÁY & DOANH THU TRÊN TỪNG DVKT
  {
    const ws = wb.addWorksheet(makeName(prefixWithSheetIndex ? 'May_Theo_DVKT' : '2_May_Theo_DVKT'), {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers = [
      'STT',
      'Mã máy (MA_MAY)',
      'Mã nhóm',
      'Tên nhóm',
      'Mã DVKT',
      'Tên dịch vụ kỹ thuật',
      'Số HS (BN)',
      'Số lượt',
      'Tổng SL',
      'Tổng TG (phút)',
      'Tổng TG (giờ)',
      'TB phút / lượt',
      'Min–Max (phút)',
      'Trùng/chồng giờ (Khác BN)',
      'Tổng tiền BV',
      'Tổng tiền BH',
      'T_BHTT',
      'T_BNTT',
      'T_BNCCT',
    ];
    setupHeader(ws, `THỜI GIAN DÙNG MÁY & DOANH THU TRÊN TỪNG DVKT — ${periodLabel}`, headers, '1E40AF');

    mainReport.dvktSummaries.forEach((dv, idx) => {
      const row = ws.getRow(4 + idx);
      row.height = 22;
      const vals = [
        idx + 1,
        dv.maMay,
        dv.maNhom,
        dv.tenNhom,
        dv.maDichVu,
        dv.tenDichVu,
        dv.patientCount,
        dv.usageCount,
        dv.totalQuantity,
        dv.rawTotalMinutes,
        roundHours(dv.rawTotalMinutes),
        dv.avgMinutesPerUse,
        `${dv.minMinutes}–${dv.maxMinutes}`,
        dv.conflictDiffPatientCount,
        dv.tongTienBv,
        dv.tongTienBh,
        dv.tienBhtt,
        dv.tienBntt,
        dv.tienBncct,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 };
        c.border = thinBorder;
        c.alignment = {
          horizontal: [1, 3, 4, 5].includes(i) ? 'left' : [14, 15, 16, 17, 18].includes(i) ? 'right' : 'center',
          vertical: 'middle',
          wrapText: i === 1 || i === 5,
        };
        if (i === 10) c.numFmt = '0.00';
        if (i === 11) c.numFmt = '0.0';
        if ([14, 15, 16, 17, 18].includes(i)) c.numFmt = moneyFmt;
        if (i === 13 && dv.conflictDiffPatientCount > 0) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: '991B1B' } };
        }
      });
    });

    [5, 32, 9, 18, 16, 40, 10, 10, 10, 13, 12, 12, 13, 14, 15, 15, 15, 15, 15].forEach(
      (w, i) => (ws.getColumn(i + 1).width = w)
    );
  }

  // SHEET 3: SỐ LƯỢNG & THỜI GIAN DÙNG TỪNG MÁY THEO NGÀY
  {
    const ws = wb.addWorksheet(makeName(prefixWithSheetIndex ? 'May_Theo_Ngay' : '3_SoLuong_May_TheoNgay'), {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers = [
      'STT',
      'Ngày thực hiện',
      'Thứ',
      'Mã máy (MA_MAY)',
      'Mã nhóm',
      'Tên nhóm',
      'Số HS (BN)',
      'Số lượt DVKT',
      'Tổng SL',
      'Giờ BĐ sớm nhất',
      'Giờ KT muộn nhất',
      'Tổng TG cộng dồn (phút)',
      'TG chạy thực (giờ)',
      'Trùng/chồng giờ (Khác BN)',
      'Vượt công suất (ca)',
      'Tổng tiền BV',
      'Tổng tiền BH',
      'T_BHTT',
      'T_BNTT',
      'T_BNCCT',
      'Ghi chú trùng giờ / vượt công suất',
    ];
    setupHeader(ws, `SỐ LƯỢNG & THỜI GIAN DÙNG TỪNG MÁY THEO NGÀY — ${periodLabel}`, headers, '0369A1');

    mainReport.dailySummaries.forEach((dy, idx) => {
      const row = ws.getRow(4 + idx);
      const noteLineCount = dy.conflictNote ? dy.conflictNote.split('\n').length : 1;
      row.height = Math.max(22, noteLineCount * 15 + 8);
      const vals = [
        idx + 1,
        dy.dateVn,
        dy.dowLabel,
        dy.maMay,
        dy.maNhom,
        dy.tenNhom,
        dy.patientCount,
        dy.usageCount,
        dy.totalQuantity,
        dy.earliestTime,
        dy.latestTime,
        dy.rawTotalMinutes,
        roundHours(dy.actualActiveMinutes),
        dy.conflictDiffPatientCount,
        dy.capacityExceedCases,
        dy.tongTienBv,
        dy.tongTienBh,
        dy.tienBhtt,
        dy.tienBntt,
        dy.tienBncct,
        dy.conflictNote,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 3 };
        c.border = thinBorder;
        c.alignment = {
          horizontal: [3, 5, 20].includes(i) ? 'left' : [15, 16, 17, 18, 19].includes(i) ? 'right' : 'center',
          vertical: 'middle',
          wrapText: i === 3 || i === 5 || i === 20,
        };
        if (i === 12) c.numFmt = '0.00';
        if ([15, 16, 17, 18, 19].includes(i)) c.numFmt = moneyFmt;
        if (
          (i === 13 && dy.conflictDiffPatientCount > 0) ||
          (i === 14 && dy.capacityExceedCases > 0) ||
          (i === 20 && (dy.conflictDiffPatientCount > 0 || dy.capacityExceedCases > 0))
        ) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: '991B1B' } };
        }
      });
    });

    [5, 13, 6, 32, 10, 20, 10, 11, 10, 12, 12, 14, 14, 14, 14, 15, 15, 15, 15, 15, 48].forEach(
      (w, i) => (ws.getColumn(i + 1).width = w)
    );
  }

  // SHEET 4: SỐ LƯỢNG & DOANH THU DÙNG TỪNG MÁY THEO THÁNG
  {
    const ws = wb.addWorksheet(makeName(prefixWithSheetIndex ? 'May_Theo_Thang' : '4_SoLuong_May_TheoThang'), {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers = [
      'STT',
      'Tháng',
      'Mã máy (MA_MAY)',
      'Mã nhóm',
      'Tên nhóm',
      'Số ngày hoạt động',
      'Số HS (BN)',
      'Số lượt DVKT',
      'Tổng SL',
      'Tổng TG cộng dồn (phút)',
      'TG chạy thực (giờ)',
      'Trùng/chồng giờ (Khác BN)',
      'Vượt công suất (ca)',
      'Tổng tiền BV',
      'Tổng tiền BH',
      'T_BHTT',
      'T_BNTT',
      'T_BNCCT',
    ];
    setupHeader(ws, `SỐ LƯỢNG & DOANH THU DÙNG TỪNG MÁY THEO THÁNG — ${periodLabel}`, headers, '6D28D9');

    mainReport.monthlySummaries.forEach((mo, idx) => {
      const row = ws.getRow(4 + idx);
      row.height = 22;
      const vals = [
        idx + 1,
        mo.monthLabel,
        mo.maMay,
        mo.maNhom,
        mo.tenNhom,
        mo.activeDays,
        mo.patientCount,
        mo.usageCount,
        mo.totalQuantity,
        mo.rawTotalMinutes,
        roundHours(mo.actualActiveMinutes),
        mo.conflictDiffPatientCount,
        mo.capacityExceedCases,
        mo.tongTienBv,
        mo.tongTienBh,
        mo.tienBhtt,
        mo.tienBntt,
        mo.tienBncct,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: 'Times New Roman', size: 10, bold: i === 1 || i === 2 };
        c.border = thinBorder;
        c.alignment = {
          horizontal: [2, 4].includes(i) ? 'left' : [13, 14, 15, 16, 17].includes(i) ? 'right' : 'center',
          vertical: 'middle',
          wrapText: i === 2 || i === 4,
        };
        if (i === 10) c.numFmt = '0.00';
        if ([13, 14, 15, 16, 17].includes(i)) c.numFmt = moneyFmt;
        if ((i === 11 && mo.conflictDiffPatientCount > 0) || (i === 12 && mo.capacityExceedCases > 0)) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
          c.font = { name: 'Times New Roman', size: 10, bold: true, color: { argb: '991B1B' } };
        }
      });
    });

    [5, 14, 34, 10, 22, 12, 11, 12, 10, 14, 14, 14, 14, 15, 15, 15, 15, 15].forEach(
      (w, i) => (ws.getColumn(i + 1).width = w)
    );
  }

  // SHEET 5: CHI TIẾT TỪNG BỆNH NHÂN DÙNG MÁY & BÁO ĐỎ TRÙNG / CHỒNG CHÉO THỜI GIAN
  {
    const ws = wb.addWorksheet(makeName(prefixWithSheetIndex ? 'ChiTiet_BN_May' : '5_ChiTiet_BN_DungMay'), {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    const headers = [
      'STT',
      'Mã máy (MA_MAY)',
      'Mã LK',
      'Mã BN',
      'Họ và tên bệnh nhân',
      'Số thẻ BHYT',
      'Khoa',
      'Mã nhóm',
      'Tên nhóm',
      'Mã DVKT',
      'Tên dịch vụ kỹ thuật',
      'SL',
      'Thời gian YL (NGAY_YL)',
      'Bắt đầu TH (NGAY_TH_YL)',
      'Kết thúc / KQ (NGAY_KQ)',
      'Thời gian SD (phút)',
      'Tổng tiền BV',
      'Tổng tiền BH',
      'T_BHTT',
      'T_BNTT',
      'T_BNCCT',
      'BS chỉ định',
      'Người thực hiện',
      'Trạng thái thời gian máy',
      'Ghi chú trùng / chồng chéo thời gian',
    ];
    setupHeader(
      ws,
      `CHI TIẾT TỪNG BỆNH NHÂN DÙNG MÁY & CẢNH BÁO TRÙNG / CHỒNG CHÉO THỜI GIAN — ${periodLabel}`,
      headers,
      'B91C1C'
    );

    mainReport.detailRows.forEach((r, idx) => {
      const row = ws.getRow(4 + idx);
      const isDiffConflict =
        r.conflictType === 'DIFF_PATIENT_EQUAL' || r.conflictType === 'DIFF_PATIENT_OVERLAP';
      const isSameConflict = r.conflictType === 'SAME_PATIENT_OVERLAP';
      const noteLineCount = r.conflictNote ? r.conflictNote.split('\n').length : 1;
      row.height = Math.max(isDiffConflict ? 28 : 21, noteLineCount * 15 + 8);

      const vals = [
        idx + 1,
        r.maMay,
        r.maLk,
        r.maBn,
        r.hoTen,
        r.maTheBhyt,
        r.maKhoa,
        r.maNhom,
        r.tenNhom,
        r.maDichVu,
        r.tenDichVu,
        r.soLuong,
        r.ngayYlFormatted,
        r.startFormatted,
        r.endFormatted,
        r.durationMinutes,
        r.thanhTienBv,
        r.thanhTienBh,
        r.tienBhtt,
        r.tienBntt,
        r.tienBncct,
        r.maBacSi,
        r.nguoiThucHien,
        r.conflictLabel,
        r.conflictNote,
      ];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.border = thinBorder;
        c.font = {
          name: 'Times New Roman',
          size: 9.5,
          bold: isDiffConflict && [1, 4, 13, 14, 23, 24].includes(i),
          color: isDiffConflict
            ? { argb: '991B1B' }
            : isSameConflict && (i === 23 || i === 24)
            ? { argb: '92400E' }
            : !isDiffConflict && !isSameConflict && i === 23
            ? { argb: '065F46' }
            : undefined,
        };
        if (isDiffConflict) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
        } else if (isSameConflict && (i === 23 || i === 24)) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEF3C7' } };
        }
        c.alignment = {
          horizontal: [1, 2, 4, 8, 9, 10, 21, 22, 24].includes(i)
            ? 'left'
            : [16, 17, 18, 19, 20].includes(i)
            ? 'right'
            : 'center',
          vertical: 'middle',
          wrapText: [1, 4, 8, 10, 23, 24].includes(i),
        };
        if ([16, 17, 18, 19, 20].includes(i)) c.numFmt = moneyFmt;
      });
    });

    [5, 28, 22, 12, 22, 18, 8, 9, 18, 14, 34, 6, 16, 16, 16, 11, 13, 13, 13, 13, 13, 16, 16, 22, 52].forEach(
      (w, i) => (ws.getColumn(i + 1).width = w)
    );
  }

  // SHEET 6: TÁCH RIÊNG MÁY XÉT NGHIỆM (NHÓM 1) NẾU KHÔNG BỊ CHỌN ONLY_LAB / ALL ĐÃ GỘP
  if (!explicitScope && labReport.detailRows.length > 0) {
    renderMachineSummarySheet({
      sheetName: makeName(prefixWithSheetIndex ? 'May_XetNghiem' : '6_May_XetNghiem'),
      title: `BÁO CÁO CÔNG SUẤT & DOANH THU MÁY XÉT NGHIỆM (NHÓM 1 — TÁCH RIÊNG) — ${periodLabel}`,
      bgHex: '0E7490',
      targetReport: labReport,
      isLabSheet: true,
    });
  }

  return { report: mainReport, labReport, hasMonthMatch };
}

/**
 * Tạo Workbook Excel riêng cho Báo cáo Công suất Máy, Thời gian dùng máy, Doanh thu & Cảnh báo trùng/chồng giờ (tách riêng Xét nghiệm).
 */
export function buildMachineCapacityWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  monthKey?: string;
  machineCode?: string;
  onlyConflicts?: boolean;
  searchQuery?: string;
  labScope?: MachineLabScope;
  officeCfg?: OfficeHoursConfig;
}): { wb: ExcelJS.Workbook; fileName: string; sheetNames: string[]; report: MachineCapacityReportResult } {
  const { patientDetails, patients = [], monthKey = '', machineCode, onlyConflicts, searchQuery, labScope, officeCfg } = params;
  const now = new Date();
  const realTime = formatRealDateTime(now);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bao Cao Cong Suat May XML3';
  wb.created = now;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  const { report, hasMonthMatch } = addMachineCapacitySheets({
    wb,
    patientDetails,
    patients,
    monthKey,
    filterOpts: { machineCode, onlyConflicts, searchQuery, labScope, officeCfg },
    realTime,
    thinBorder,
    prefixWithSheetIndex: false,
  });

  const fileTag = hasMonthMatch
    ? `T${monthKey.split('-')[1]}_${monthKey.split('-')[0]}`
    : 'ToanBoHoSo';
  const fileName = `BaoCao_CongSuat_May_${fileTag}_xuat_${realTime.fileStamp}.xlsx`;
  const sheetNames = wb.worksheets.map(s => s.name);
  return { wb, fileName, sheetNames, report };
}

export async function exportMachineCapacityWorkbook(params: {
  patientDetails: PatientDetailRevenueRow[];
  patients?: PatientXml1Info[];
  monthKey?: string;
  machineCode?: string;
  onlyConflicts?: boolean;
  searchQuery?: string;
  labScope?: MachineLabScope;
  officeCfg?: OfficeHoursConfig;
}): Promise<void> {
  const { wb, fileName } = buildMachineCapacityWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

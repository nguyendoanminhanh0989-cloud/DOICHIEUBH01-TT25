import React, { useState, useMemo, useRef } from 'react';
import {
  FileUp,
  Download,
  Clock,
  Users,
  CalendarDays,
  AlertTriangle,
  CheckCircle2,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  Stethoscope,
  ClipboardCheck,
  Table2,
  ListChecks,
  BarChart3,
  ShieldAlert,
  RotateCcw,
  Coins,
  Filter,
  X,
  TrendingUp,
  Pill,
  Cpu,
} from 'lucide-react';
import { cn } from '../lib/utils';
import {
  RawAttendanceEvent,
  RawDvktRecord,
  RawDrugRecord,
  PatientXml1Info,
  PatientDetailRevenueRow,
  Xml4ClsRecord,
  OfficeHoursConfig,
  DEFAULT_OFFICE_HOURS,
  StaffDirectoryItem,
  ChamCongRole,
  ChamCongRoleFilter,
  PatientPaymentType,
  PatientPaymentFilter,
  DayShiftMode,
  SaturdayMode,
  StaffRevenueSection,
  MachineLabScope,
  PRIMARY_DVKT_GROUPS,
  normalizeDvktGroupCode,
  getDvktGroupName,
  normalizeCchnKey,
  getEffectiveWorkDays,
  getEffectiveDayShiftMode,
  parseAttendanceFile,
  parseStaffDirectoryExcel,
  computeAttendanceReport,
  buildAttendanceMatrixDays,
  buildCaseMonthMap,
  filterByCaseMonth,
  collectAvailableCaseMonths,
  computeDvktReport,
  computeStaffRevenueReport,
  computeDrugReport,
  computeMachineCapacityReport,
  exportChamCongWorkbook,
  exportDvktReportWorkbook,
  exportStaffRevenueWorkbook,
  exportDrugReportWorkbook,
  exportPatientDetailRevenueWorkbook,
  exportDvktGroupDetailWorkbook,
  exportMachineCapacityWorkbook,
  formatMinutesAsHours,
  roundHours,
  formatRealDateTime,
} from '../lib/chamCongService';

const DVKT_GROUP_BADGE_CLASSES: Record<string, string> = {
  '1': 'bg-sky-50 text-sky-800 border-sky-200',
  '2': 'bg-violet-50 text-violet-800 border-violet-200',
  '3': 'bg-amber-50 text-amber-800 border-amber-200',
  '13': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  '18': 'bg-teal-50 text-teal-800 border-teal-200',
  '8': 'bg-rose-50 text-rose-800 border-rose-200',
};

const getDvktGroupBadgeClass = (code: string): string =>
  DVKT_GROUP_BADGE_CLASSES[normalizeDvktGroupCode(code)] ||
  'bg-slate-100 text-slate-700 border-slate-200';

type ViewTab = 'setup' | 'matrix' | 'daily' | 'summary' | 'dvkt' | 'revenue' | 'drug' | 'machine';

const formatMoneyVn = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val)
    ? val.toLocaleString('vi-VN')
    : val.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
};

const DOW_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAY_CHECKBOXES: Array<{ dow: number; short: string; label: string }> = [
  { dow: 1, short: 'T2', label: 'Thứ 2' },
  { dow: 2, short: 'T3', label: 'Thứ 3' },
  { dow: 3, short: 'T4', label: 'Thứ 4' },
  { dow: 4, short: 'T5', label: 'Thứ 5' },
  { dow: 5, short: 'T6', label: 'Thứ 6' },
  { dow: 6, short: 'T7', label: 'Thứ 7' },
  { dow: 0, short: 'CN', label: 'Chủ Nhật' },
];
const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function Time24Input({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const parts = String(value || '07:00').split(':');
  const hh = HOURS_24.includes(parts[0]?.padStart(2, '0')) ? parts[0].padStart(2, '0') : '07';
  const mm = MINUTES_60.includes(parts[1]?.padStart(2, '0')) ? parts[1].padStart(2, '0') : '00';

  return (
    <div className="flex items-center gap-1.5 bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500">
      <select
        value={hh}
        onChange={e => onChange(`${e.target.value}:${mm}`)}
        aria-label="Giờ (24h)"
        className="flex-1 bg-transparent font-mono font-extrabold text-sm text-slate-900 outline-none cursor-pointer text-center"
      >
        {HOURS_24.map(h => (
          <option key={h} value={h}>
            {h} giờ
          </option>
        ))}
      </select>
      <span className="font-mono font-black text-slate-400">:</span>
      <select
        value={mm}
        onChange={e => onChange(`${hh}:${e.target.value}`)}
        aria-label="Phút"
        className="flex-1 bg-transparent font-mono font-extrabold text-sm text-slate-900 outline-none cursor-pointer text-center"
      >
        {MINUTES_60.map(m => (
          <option key={m} value={m}>
            {m} phút
          </option>
        ))}
      </select>
    </div>
  );
}

export default function ChamCongModule() {
  // Toàn bộ dữ liệu chỉ giữ trong phiên (KHÔNG lưu localStorage theo yêu cầu)
  const [events, setEvents] = useState<RawAttendanceEvent[]>([]);
  const [dvktRecords, setDvktRecords] = useState<RawDvktRecord[]>([]);
  const [drugRecords, setDrugRecords] = useState<RawDrugRecord[]>([]);
  const [patients, setPatients] = useState<PatientXml1Info[]>([]);
  const [patientDetails, setPatientDetails] = useState<PatientDetailRevenueRow[]>([]);
  const [xml4Records, setXml4Records] = useState<Xml4ClsRecord[]>([]);
  const [loadedFiles, setLoadedFiles] = useState<
    Array<{
      name: string;
      rows: number;
      events: number;
      kind?: 'XML3' | 'THUOC' | 'MIXED' | 'XML1_VP';
      xmlStandard?: '3176' | '3556';
      patientsCount?: number;
    }>
  >([]);
  const [patientTypeFilter, setPatientTypeFilter] = useState<PatientPaymentFilter>('ALL');
  const [appendMode, setAppendMode] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [exportingKind, setExportingKind] = useState<'all' | 'attendance' | 'kpi' | 'drug' | 'patient' | 'dvkt_groups' | 'machine' | null>(null);
  const [machineSubTab, setMachineSubTab] = useState<'summary' | 'dvkt' | 'daily' | 'monthly' | 'detail'>('summary');
  const [machineLabScope, setMachineLabScope] = useState<MachineLabScope>('EXCLUDE_LAB');
  const [machineSelectedCode, setMachineSelectedCode] = useState<string>('');
  const [machineOnlyConflicts, setMachineOnlyConflicts] = useState<boolean>(false);
  const [machineSearch, setMachineSearch] = useState<string>('');
  const [machineDetailLimit, setMachineDetailLimit] = useState<number>(200);
  const [isExportingDvkt, setIsExportingDvkt] = useState<boolean>(false);
  const [isExportingRevenue, setIsExportingRevenue] = useState<boolean>(false);
  const [isExportingDrug, setIsExportingDrug] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Setup thời gian làm việc trong/ngoài giờ hành chính (phiên hiện tại)
  const [officeCfg, setOfficeCfg] = useState<OfficeHoursConfig>(() => ({ ...DEFAULT_OFFICE_HOURS }));

  // Danh sách nhân viên import từ Excel (KHÔNG lưu localStorage)
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryItem[]>([]);
  const [staffFileName, setStaffFileName] = useState<string>('');
  const [staffSearch, setStaffSearch] = useState<string>('');
  const [includeZeroWorkStaff, setIncludeZeroWorkStaff] = useState<boolean>(false);

  const [roleFilter, setRoleFilter] = useState<ChamCongRoleFilter>('ALL');
  const [dvktRole, setDvktRole] = useState<ChamCongRole>('NV_THUC_HIEN');
  const [dvktSearch, setDvktSearch] = useState<string>('');
  const [dvktSelectedGroups, setDvktSelectedGroups] = useState<string[]>([]);
  const [dvktSelectedStaff, setDvktSelectedStaff] = useState<string>('');
  const [revenueScope, setRevenueScope] = useState<'ALL' | ChamCongRole>('ALL');
  const [revenueSearch, setRevenueSearch] = useState<string>('');
  const [revenueMonthFilter, setRevenueMonthFilter] = useState<string>('ALL');
  const [drugMonthFilter, setDrugMonthFilter] = useState<string>('ALL');
  const [drugSelectedStaff, setDrugSelectedStaff] = useState<string>('');
  const [drugSelectedGroups, setDrugSelectedGroups] = useState<string[]>([]);
  const [drugSearch, setDrugSearch] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [onlyOvertime, setOnlyOvertime] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewTab, setViewTab] = useState<ViewTab>('setup');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const staffFileInputRef = useRef<HTMLInputElement>(null);

  const updateOfficeCfg = (patch: Partial<OfficeHoursConfig>) => {
    setOfficeCfg(prev => ({ ...prev, ...patch }));
  };

  const handleFilesSelected = async (
    fileList: FileList | null,
    sourceKind: 'xml3' | 'drug' = 'xml3'
  ) => {
    if (!fileList || fileList.length === 0) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const incomingEvents: RawAttendanceEvent[] = [];
      const incomingDvkt: RawDvktRecord[] = [];
      const incomingDrugs: RawDrugRecord[] = [];
      const incomingPatients: PatientXml1Info[] = [];
      const incomingPatientDetails: PatientDetailRevenueRow[] = [];
      const incomingXml4: Xml4ClsRecord[] = [];
      const incomingMeta: Array<{
        name: string;
        rows: number;
        events: number;
        kind?: 'XML3' | 'THUOC' | 'MIXED' | 'XML1_VP';
        xmlStandard?: '3176' | '3556';
        patientsCount?: number;
      }> = [];

      for (let i = 0; i < fileList.length; i++) {
        const f = fileList[i];
        const parsed = await parseAttendanceFile(f);
        incomingEvents.push(...parsed.events);
        incomingDvkt.push(...parsed.dvktRecords);
        incomingDrugs.push(...parsed.drugRecords);
        incomingPatients.push(...parsed.patients);
        incomingPatientDetails.push(...parsed.patientDetails);
        incomingXml4.push(...parsed.xml4Records);
        const fileKind: 'XML3' | 'THUOC' | 'MIXED' | 'XML1_VP' =
          parsed.events.length === 0 &&
          parsed.patients.length > 0 &&
          parsed.patients.every(p => p.doiTuong === 'VIEN_PHI')
            ? 'XML1_VP'
            : parsed.drugRecords.length > 0 && parsed.dvktRecords.length > 0
              ? 'MIXED'
              : parsed.drugRecords.length > 0 && parsed.dvktRecords.length === 0
                ? 'THUOC'
                : 'XML3';
        incomingMeta.push({
          name: f.name,
          rows: parsed.totalRows,
          events: parsed.events.length,
          kind: fileKind,
          xmlStandard: parsed.xmlStandard,
          patientsCount: parsed.patients.length,
        });
      }

      if (
        incomingEvents.length === 0 &&
        incomingDvkt.length === 0 &&
        incomingDrugs.length === 0 &&
        incomingPatientDetails.length === 0
      ) {
        if (incomingPatients.length > 0) {
          setErrorMsg(
            `File đã nạp chỉ chứa XML1 (${incomingPatients.length} hồ sơ bệnh nhân), không có dữ liệu XML2 (Thuốc) hoặc XML3 (DVKT). Vui lòng nạp file XML 3176/3556 đầy đủ hoặc kèm thêm Excel XML2/XML3.`
          );
        } else {
          setErrorMsg(
            'Không tìm thấy dữ liệu hợp lệ (XML 3176 / 3556, XML1 / XML2 / XML3, NGAY_YL / NGAY_TH_YL / NGAY_KQ và MA_BAC_SI / NGUOI_THUC_HIEN / MA_THUOC) trong file đã chọn.'
          );
          return;
        }
      }

      const incomingFileNames = new Set(incomingMeta.map(m => m.name));
      const hasIncomingXml3 =
        incomingDvkt.length > 0 ||
        incomingMeta.some(m => m.kind === 'XML3' || m.kind === 'MIXED' || m.kind === 'XML1_VP');
      const hasIncomingThuoc =
        incomingDrugs.length > 0 ||
        incomingMeta.some(m => m.kind === 'THUOC' || m.kind === 'MIXED' || m.kind === 'XML1_VP');

      const nextEvents = appendMode
        ? [...events.filter(e => !incomingFileNames.has(e.sourceFile)), ...incomingEvents]
        : [
            ...events.filter(e => {
              const evKind = e.sourceKind === 'XML2' ? 'THUOC' : 'XML3';
              if (evKind === 'XML3' && hasIncomingXml3) return false;
              if (evKind === 'THUOC' && hasIncomingThuoc) return false;
              return true;
            }),
            ...incomingEvents,
          ];
      const nextDvkt = appendMode
        ? [...dvktRecords.filter(r => !incomingFileNames.has(r.sourceFile)), ...incomingDvkt]
        : hasIncomingXml3
          ? incomingDvkt
          : dvktRecords;
      const nextDrugs = appendMode
        ? [...drugRecords.filter(r => !incomingFileNames.has(r.sourceFile)), ...incomingDrugs]
        : hasIncomingThuoc
          ? incomingDrugs
          : drugRecords;
      const nextPatients = appendMode
        ? [...patients.filter(p => !incomingFileNames.has(p.sourceFile)), ...incomingPatients]
        : incomingPatients.length > 0
          ? incomingPatients
          : patients;
      const nextPatientDetails = appendMode
        ? [...patientDetails.filter(d => !incomingFileNames.has(d.sourceFile)), ...incomingPatientDetails]
        : [
            ...patientDetails.filter(d => {
              if (d.loai === 'DVKT' && hasIncomingXml3) return false;
              if (d.loai === 'THUOC' && hasIncomingThuoc) return false;
              return true;
            }),
            ...incomingPatientDetails,
          ];
      const nextFiles = appendMode
        ? [...loadedFiles.filter(f => !incomingFileNames.has(f.name)), ...incomingMeta]
        : [
            ...loadedFiles.filter(f => {
              const fKind = f.kind || 'XML3';
              if ((fKind === 'MIXED' || fKind === 'XML1_VP') && (hasIncomingXml3 || hasIncomingThuoc)) return false;
              if (fKind === 'XML3' && hasIncomingXml3) return false;
              if (fKind === 'THUOC' && hasIncomingThuoc) return false;
              return true;
            }),
            ...incomingMeta,
          ];
      setEvents(nextEvents);
      setDvktRecords(nextDvkt);
      setDrugRecords(nextDrugs);
      setPatients(nextPatients);
      setPatientDetails(nextPatientDetails);
      setXml4Records(
        appendMode
          ? [...xml4Records.filter(x => !incomingFileNames.has(x.sourceFile)), ...incomingXml4]
          : incomingXml4.length > 0
            ? incomingXml4
            : xml4Records
      );
      setLoadedFiles(nextFiles);

      const months = collectAvailableCaseMonths({
        patients: nextPatients,
        patientDetails: nextPatientDetails,
        events: nextEvents,
        dvktRecords: nextDvkt,
        drugRecords: nextDrugs,
      });
      if (months.length > 0 && selectedMonth && selectedMonth !== 'ALL' && !months.includes(selectedMonth)) {
        setSelectedMonth('ALL');
      }
      if (months.length > 0 && revenueMonthFilter && revenueMonthFilter !== 'ALL' && !months.includes(revenueMonthFilter)) {
        setRevenueMonthFilter('ALL');
      }
      if (months.length > 0 && drugMonthFilter && drugMonthFilter !== 'ALL' && !months.includes(drugMonthFilter)) {
        setDrugMonthFilter('ALL');
      }

      if (sourceKind === 'drug' || (incomingDrugs.length > 0 && incomingDvkt.length === 0 && viewTab === 'setup')) {
        setViewTab('drug');
      } else if (viewTab === 'setup') {
        setViewTab(
          incomingEvents.length === 0 &&
            (incomingDvkt.length > 0 || incomingDrugs.length > 0 || incomingPatientDetails.length > 0)
            ? 'revenue'
            : 'matrix'
        );
      }
    } catch (err: any) {
      setErrorMsg(`Lỗi đọc file: ${err?.message || String(err)}`);
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStaffFileSelected = async (file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const parsed = await parseStaffDirectoryExcel(file);
      if (parsed.length === 0) {
        setErrorMsg(
          'Không đọc được danh sách nhân viên. Vui lòng kiểm tra file Excel có cột "Tên nhân viên" / "HO_TEN" / "Chứng chỉ hành nghề" / "MACCHN".'
        );
        return;
      }
      setStaffDirectory(parsed);
      setStaffFileName(file.name);
    } catch (err: any) {
      setErrorMsg(`Lỗi đọc file Danh sách nhân viên: ${err?.message || String(err)}`);
    } finally {
      if (staffFileInputRef.current) staffFileInputRef.current.value = '';
    }
  };

  const handleClearXml3 = () => {
    if ((events.length > 0 || drugRecords.length > 0 || patientDetails.length > 0) && !confirm('Xóa toàn bộ dữ liệu XML 3176 / 3556 / XML3 / Thuốc đang nạp?')) return;
    setEvents([]);
    setDvktRecords([]);
    setDrugRecords([]);
    setPatients([]);
    setPatientDetails([]);
    setXml4Records([]);
    setLoadedFiles([]);
    setSelectedMonth('ALL');
    setRevenueMonthFilter('ALL');
    setDrugMonthFilter('ALL');
    setErrorMsg('');
  };

  const handleClearStaffDirectory = () => {
    setStaffDirectory([]);
    setStaffFileName('');
    setStaffSearch('');
  };

  // Đếm hồ sơ theo đối tượng thanh toán (BHYT vs Viện phí / Không BH) & tạo các mảng dữ liệu đã lọc
  const patientPaymentCounts = useMemo(() => {
    const byMaLk = new Map<string, PatientPaymentType>();
    for (const p of patients) {
      if (p.maLk) byMaLk.set(p.maLk, p.doiTuong || 'BHYT');
    }
    for (const d of patientDetails) {
      if (d.maLk && !byMaLk.has(d.maLk)) byMaLk.set(d.maLk, d.doiTuong || 'BHYT');
    }
    for (const r of dvktRecords) {
      if (r.maLk && !byMaLk.has(r.maLk)) byMaLk.set(r.maLk, r.doiTuong || 'BHYT');
    }
    for (const r of drugRecords) {
      if (r.maLk && !byMaLk.has(r.maLk)) byMaLk.set(r.maLk, r.doiTuong || 'BHYT');
    }
    let bhyt = 0;
    let vienPhi = 0;
    for (const dt of byMaLk.values()) {
      if (dt === 'VIEN_PHI') vienPhi++;
      else bhyt++;
    }
    return { all: byMaLk.size, bhyt, vienPhi };
  }, [patients, patientDetails, dvktRecords, drugRecords]);

  const scopedEvents = useMemo(
    () =>
      patientTypeFilter === 'ALL'
        ? events
        : events.filter(e => (e.doiTuong || 'BHYT') === patientTypeFilter),
    [events, patientTypeFilter]
  );

  const scopedDvktRecords = useMemo(
    () =>
      patientTypeFilter === 'ALL'
        ? dvktRecords
        : dvktRecords.filter(r => (r.doiTuong || 'BHYT') === patientTypeFilter),
    [dvktRecords, patientTypeFilter]
  );

  const scopedDrugRecords = useMemo(
    () =>
      patientTypeFilter === 'ALL'
        ? drugRecords
        : drugRecords.filter(r => (r.doiTuong || 'BHYT') === patientTypeFilter),
    [drugRecords, patientTypeFilter]
  );

  const scopedPatients = useMemo(
    () =>
      patientTypeFilter === 'ALL'
        ? patients
        : patients.filter(p => (p.doiTuong || 'BHYT') === patientTypeFilter),
    [patients, patientTypeFilter]
  );

  const scopedPatientDetails = useMemo(
    () =>
      patientTypeFilter === 'ALL'
        ? patientDetails
        : patientDetails.filter(d => (d.doiTuong || 'BHYT') === patientTypeFilter),
    [patientDetails, patientTypeFilter]
  );

  const scopedXml4Records = useMemo(() => {
    if (patientTypeFilter === 'ALL') return xml4Records;
    const allowed = new Set<string>();
    for (const p of scopedPatients) if (p.maLk) allowed.add(p.maLk);
    for (const d of scopedPatientDetails) if (d.maLk) allowed.add(d.maLk);
    return xml4Records.filter(x => x.maLk && allowed.has(x.maLk));
  }, [xml4Records, patientTypeFilter, scopedPatients, scopedPatientDetails]);

  // Tập các CCHN đang xuất hiện trong XML3 để đánh dấu khớp trong bảng DS Nhân viên
  const xml3CchnSet = useMemo(() => {
    const s = new Set<string>();
    for (const ev of scopedEvents) s.add(normalizeCchnKey(ev.staffCode));
    return s;
  }, [scopedEvents]);

  const caseMonthMap = useMemo(() => {
    return buildCaseMonthMap({
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
      events: scopedEvents,
      dvktRecords: scopedDvktRecords,
      drugRecords: scopedDrugRecords,
    });
  }, [scopedPatients, scopedPatientDetails, scopedEvents, scopedDvktRecords, scopedDrugRecords]);

  const report = useMemo(() => {
    return computeAttendanceReport(
      scopedEvents,
      officeCfg,
      staffDirectory,
      roleFilter,
      selectedMonth && selectedMonth !== 'ALL' ? selectedMonth : undefined,
      includeZeroWorkStaff,
      scopedPatients
    );
  }, [scopedEvents, officeCfg, staffDirectory, roleFilter, selectedMonth, includeZeroWorkStaff, scopedPatients]);

  const activeMonth = useMemo(() => {
    if (!selectedMonth || selectedMonth === 'ALL') return 'ALL';
    if (report.availableMonths.includes(selectedMonth)) return selectedMonth;
    return 'ALL';
  }, [selectedMonth, report.availableMonths]);

  const availableRevenueMonths = useMemo(() => {
    return collectAvailableCaseMonths({
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
      events: scopedEvents,
      dvktRecords: scopedDvktRecords,
      drugRecords: scopedDrugRecords,
    });
  }, [scopedPatients, scopedPatientDetails, scopedEvents, scopedDvktRecords, scopedDrugRecords]);

  const effectiveRevenueMonth = useMemo(() => {
    if (revenueMonthFilter === 'ALL') return 'ALL';
    if (availableRevenueMonths.includes(revenueMonthFilter)) return revenueMonthFilter;
    return 'ALL';
  }, [revenueMonthFilter, availableRevenueMonths]);

  const headerMoneySummary = useMemo(() => {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const maLkSet = new Set<string>();
    let tongTienBv = 0;
    let tongTienBh = 0;
    let tongBhtt = 0;
    let tongBntt = 0;
    let tongBncct = 0;
    let totalRows = 0;
    const useMonth = effectiveRevenueMonth !== 'ALL' ? effectiveRevenueMonth : undefined;

    if (scopedPatientDetails.length > 0) {
      const matched = useMonth
        ? filterByCaseMonth(scopedPatientDetails, useMonth, caseMonthMap)
        : scopedPatientDetails;
      const rows = useMonth && matched.length > 0 ? matched : scopedPatientDetails;
      totalRows = rows.length;
      for (const d of rows) {
        if (d.maLk) maLkSet.add(d.maLk);
        tongTienBv = round2(tongTienBv + d.thanhTienBv);
        tongTienBh = round2(tongTienBh + d.thanhTienBh);
        tongBhtt = round2(tongBhtt + d.tienBhtt);
        tongBntt = round2(tongBntt + d.tienBntt);
        tongBncct = round2(tongBncct + d.tienBncct);
      }
    } else {
      const dvktBs = filterByCaseMonth(
        scopedDvktRecords.filter(r => r.role === 'BS_CHI_DINH'),
        useMonth,
        caseMonthMap
      );
      const drugs = filterByCaseMonth(scopedDrugRecords, useMonth, caseMonthMap);
      totalRows = dvktBs.length + drugs.length;
      for (const r of dvktBs) {
        if (r.maLk) maLkSet.add(r.maLk);
        tongTienBv = round2(tongTienBv + r.thanhTienBv);
        tongTienBh = round2(tongTienBh + r.thanhTienBh);
        tongBhtt = round2(tongBhtt + r.tienBhtt);
        tongBntt = round2(tongBntt + r.tienBntt);
        tongBncct = round2(tongBncct + r.tienBncct);
      }
      for (const r of drugs) {
        if (r.maLk) maLkSet.add(r.maLk);
        tongTienBv = round2(tongTienBv + r.thanhTienBv);
        tongTienBh = round2(tongTienBh + r.thanhTienBh);
        tongBhtt = round2(tongBhtt + r.tienBhtt);
        tongBntt = round2(tongBntt + r.tienBntt);
        tongBncct = round2(tongBncct + r.tienBncct);
      }
    }

    if (!useMonth) {
      for (const p of scopedPatients) {
        if (p.maLk) maLkSet.add(p.maLk);
      }
    } else {
      for (const p of scopedPatients) {
        if (p.maLk && caseMonthMap.get(p.maLk) === useMonth) maLkSet.add(p.maLk);
      }
    }

    return {
      totalHoso: maLkSet.size,
      totalRows,
      tongTienBv,
      tongTienBh,
      tongBhtt,
      tongBntt,
      tongBncct,
    };
  }, [scopedPatientDetails, scopedDvktRecords, scopedDrugRecords, scopedPatients, effectiveRevenueMonth, caseMonthMap]);

  const filteredDaily = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.dailyRecords.filter(r => {
      if (onlyOvertime && !r.hasOvertime) return false;
      if (!q) return true;
      return (
        r.staffCode.toLowerCase().includes(q) ||
        r.staffName.toLowerCase().includes(q) ||
        r.maNv.toLowerCase().includes(q) ||
        r.chucDanh.toLowerCase().includes(q) ||
        r.departments.some(d => d.toLowerCase().includes(q)) ||
        r.dateKey.includes(q)
      );
    });
  }, [report.dailyRecords, onlyOvertime, searchQuery]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.staffSummaries.filter(st => {
      if (onlyOvertime && st.overtimeDays === 0) return false;
      if (!q) return true;
      return (
        st.staffCode.toLowerCase().includes(q) ||
        st.staffName.toLowerCase().includes(q) ||
        st.maNv.toLowerCase().includes(q) ||
        st.chucDanh.toLowerCase().includes(q) ||
        st.departments.some(d => d.toLowerCase().includes(q))
      );
    });
  }, [report.staffSummaries, onlyOvertime, searchQuery]);

  const filteredStaffDirectory = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staffDirectory;
    return staffDirectory.filter(
      s =>
        s.maNv.toLowerCase().includes(q) ||
        s.tenNhanVien.toLowerCase().includes(q) ||
        s.cchn.toLowerCase().includes(q) ||
        s.chucDanh.toLowerCase().includes(q) ||
        s.chucVu.toLowerCase().includes(q)
    );
  }, [staffDirectory, staffSearch]);

  const staffStats = useMemo(() => {
    const total = staffDirectory.length;
    const withCchn = staffDirectory.filter(s => Boolean(s.cchn)).length;
    const doctors = staffDirectory.filter(s => s.isDoctor).length;
    const matchedXml3 = staffDirectory.filter(
      s => s.cchn && xml3CchnSet.has(normalizeCchnKey(s.cchn))
    ).length;
    return { total, withCchn, doctors, matchedXml3 };
  }, [staffDirectory, xml3CchnSet]);

  const kpis = useMemo(() => {
    const totalStaff = filteredSummaries.length;
    const doctorCount = filteredSummaries.filter(s => s.isDoctor || s.roles.includes('BS_CHI_DINH')).length;
    const performerCount = filteredSummaries.filter(s => s.roles.includes('NV_THUC_HIEN')).length;
    const totalWorkDays = filteredDaily.length;
    const overtimeDays = filteredDaily.filter(r => r.hasOvertime).length;
    const inOfficeOnlyDays = totalWorkDays - overtimeDays;
    const totalInOfficeMins = filteredDaily.reduce((s, r) => s + r.inOfficeMinutes, 0);
    const totalOvertimeMins = filteredDaily.reduce((s, r) => s + r.overtimeMinutes, 0);
    return {
      totalStaff,
      doctorCount,
      performerCount,
      totalWorkDays,
      inOfficeOnlyDays,
      overtimeDays,
      totalInOfficeMins,
      totalOvertimeMins,
    };
  }, [filteredSummaries, filteredDaily]);

  const effectiveWorkDays = useMemo(() => getEffectiveWorkDays(officeCfg), [officeCfg]);

  const officeTimeError = useMemo(() => {
    const toMins = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number);
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const mS = toMins(officeCfg.morningStart);
    const mE = toMins(officeCfg.morningEnd);
    const aS = toMins(officeCfg.afternoonStart);
    const aE = toMins(officeCfg.afternoonEnd);
    if (mE <= mS) return 'Giờ kết thúc Ca Sáng phải lớn hơn giờ bắt đầu Ca Sáng.';
    if (aS < mE) return 'Giờ bắt đầu Ca Chiều không được nhỏ hơn giờ kết thúc Ca Sáng.';
    if (aE <= aS) return 'Giờ kết thúc Ca Chiều phải lớn hơn giờ bắt đầu Ca Chiều.';
    return '';
  }, [officeCfg.morningStart, officeCfg.morningEnd, officeCfg.afternoonStart, officeCfg.afternoonEnd]);

  const toggleWorkDay = (dow: number) => {
    const nextSet = new Set(effectiveWorkDays);
    if (nextSet.has(dow)) nextSet.delete(dow);
    else nextSet.add(dow);
    const nextWorkDays = [1, 2, 3, 4, 5, 6, 0].filter(d => nextSet.has(d));
    const curSatMode = getEffectiveDayShiftMode(6, officeCfg);
    const curSunMode = getEffectiveDayShiftMode(0, officeCfg);
    const nextSaturdayMode: DayShiftMode = !nextSet.has(6)
      ? 'OFF_DAY'
      : curSatMode === 'OFF_DAY'
        ? 'FULL_WORKDAY'
        : curSatMode;
    const nextSundayMode: DayShiftMode = !nextSet.has(0)
      ? 'OFF_DAY'
      : curSunMode === 'OFF_DAY'
        ? 'FULL_WORKDAY'
        : curSunMode;
    updateOfficeCfg({
      workDays: nextWorkDays,
      saturdayMode: nextSaturdayMode,
      sundayMode: nextSundayMode,
      sundayIsOvertime: !nextSet.has(0),
    });
  };

  const setWeekendShiftMode = (dow: 6 | 0, mode: DayShiftMode) => {
    const nextSet = new Set(effectiveWorkDays);
    if (mode === 'OFF_DAY') nextSet.delete(dow);
    else nextSet.add(dow);
    const nextWorkDays = [1, 2, 3, 4, 5, 6, 0].filter(d => nextSet.has(d));
    if (dow === 6) {
      updateOfficeCfg({ workDays: nextWorkDays, saturdayMode: mode });
    } else {
      updateOfficeCfg({
        workDays: nextWorkDays,
        sundayMode: mode,
        sundayIsOvertime: mode === 'OFF_DAY',
      });
    }
  };

  const monthDaysInfo = useMemo(() => {
    const scopedMonthEvents =
      activeMonth === 'ALL'
        ? scopedEvents
        : filterByCaseMonth(scopedEvents, activeMonth, caseMonthMap);
    const meta = buildAttendanceMatrixDays({
      monthKey: activeMonth,
      events: scopedMonthEvents,
      dailyRecords: report.dailyRecords,
      officeCfg,
    });
    let titleLabel = 'Tất cả ngày';
    if (activeMonth !== 'ALL') {
      const [yy, mm] = activeMonth.split('-');
      titleLabel = `Hồ sơ Tháng ${mm}/${yy}`;
    } else if (meta.singleMonthKey) {
      const [sy, sm] = meta.singleMonthKey.split('-');
      titleLabel = `Tháng ${sm}/${sy}`;
    } else if (meta.days.length > 0) {
      const firstDay = meta.days[0];
      const lastDay = meta.days[meta.days.length - 1];
      titleLabel = `Toàn bộ hồ sơ (${firstDay.ddMm}/${firstDay.year} – ${lastDay.ddMm}/${lastDay.year})`;
    }
    return {
      days: meta.days,
      isMultiMonth: meta.isMultiMonth,
      singleMonthKey: meta.singleMonthKey,
      titleLabel,
    };
  }, [activeMonth, scopedEvents, report.dailyRecords, officeCfg, caseMonthMap]);

  const dvktBaseReport = useMemo(() => {
    return computeDvktReport(scopedDvktRecords, staffDirectory, dvktRole, effectiveRevenueMonth, {
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
    });
  }, [scopedDvktRecords, staffDirectory, dvktRole, effectiveRevenueMonth, scopedPatients, scopedPatientDetails]);

  const effectiveDvktSelectedStaff = useMemo(() => {
    if (!dvktSelectedStaff) return '';
    const normSel = normalizeCchnKey(dvktSelectedStaff);
    const exists = dvktBaseReport.staffReports.some(
      st => normalizeCchnKey(st.staffCode) === normSel
    );
    return exists ? normSel : '';
  }, [dvktSelectedStaff, dvktBaseReport.staffReports]);

  const dvktFilteredReport = useMemo(() => {
    return computeDvktReport(scopedDvktRecords, staffDirectory, dvktRole, effectiveRevenueMonth, {
      groupCodes: dvktSelectedGroups.length > 0 ? dvktSelectedGroups : undefined,
      staffCode: effectiveDvktSelectedStaff || undefined,
      searchQuery: dvktSearch || undefined,
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
    });
  }, [
    scopedDvktRecords,
    staffDirectory,
    dvktRole,
    effectiveRevenueMonth,
    dvktSelectedGroups,
    effectiveDvktSelectedStaff,
    dvktSearch,
    scopedPatients,
    scopedPatientDetails,
  ]);

  const dvktGroupOptions = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const ag of dvktBaseReport.availableGroups) {
      countMap.set(ag.code, ag.count);
    }
    const list: Array<{ code: string; name: string; count: number; isPrimary: boolean }> =
      PRIMARY_DVKT_GROUPS.map(g => ({
        code: g.code,
        name: g.name,
        count: countMap.get(g.code) || 0,
        isPrimary: true,
      }));
    const primarySet = new Set(PRIMARY_DVKT_GROUPS.map(g => g.code));
    for (const ag of dvktBaseReport.availableGroups) {
      if (!primarySet.has(ag.code)) {
        list.push({ code: ag.code, name: ag.name, count: ag.count, isPrimary: false });
      }
    }
    return list;
  }, [dvktBaseReport.availableGroups]);

  const hasActiveDvktFilter =
    dvktSelectedGroups.length > 0 ||
    Boolean(effectiveDvktSelectedStaff) ||
    dvktSearch.trim().length > 0;

  const toggleDvktGroup = (code: string) => {
    const norm = normalizeDvktGroupCode(code);
    setDvktSelectedGroups(prev =>
      prev.includes(norm) ? prev.filter(c => c !== norm) : [...prev, norm]
    );
  };

  const resetDvktFilters = () => {
    setDvktSelectedGroups([]);
    setDvktSelectedStaff('');
    setDvktSearch('');
  };

  const handleExportAll = async () => {
    if (
      scopedEvents.length === 0 &&
      scopedDvktRecords.length === 0 &&
      scopedDrugRecords.length === 0 &&
      scopedPatientDetails.length === 0
    ) {
      return;
    }
    setExportingKind('all');
    try {
      await exportChamCongWorkbook({
        events: scopedEvents,
        dvktRecords: scopedDvktRecords,
        drugRecords: scopedDrugRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        xml4Records: scopedXml4Records,
        staffDirectory,
        monthKey: activeMonth,
        revenueMonthKey: effectiveRevenueMonth,
        officeCfg,
        includeZeroWorkStaff,
        exportMode: 'ALL',
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Toàn bộ: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportAttendanceOnly = async () => {
    if (scopedEvents.length === 0) return;
    setExportingKind('attendance');
    try {
      await exportChamCongWorkbook({
        events: scopedEvents,
        dvktRecords: [],
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: activeMonth,
        officeCfg,
        includeZeroWorkStaff,
        exportMode: 'ATTENDANCE_ONLY',
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Chấm công nhân viên: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportKpiDvktRevenue = async () => {
    if (scopedDvktRecords.length === 0 && scopedDrugRecords.length === 0) return;
    setExportingKind('kpi');
    try {
      await exportDvktReportWorkbook({
        dvktRecords: scopedDvktRecords,
        drugRecords: scopedDrugRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: effectiveRevenueMonth,
        roleFilter: 'ALL',
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel KPI DVKT & Doanh thu: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportPatientDetails = async () => {
    if (scopedPatientDetails.length === 0) return;
    setExportingKind('patient');
    try {
      await exportPatientDetailRevenueWorkbook({
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        monthKey: effectiveRevenueMonth,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Doanh thu chi tiết Bệnh nhân: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportDvktGroupDetails = async () => {
    if (!scopedPatientDetails.some(d => d.loai === 'DVKT')) return;
    setExportingKind('dvkt_groups');
    try {
      await exportDvktGroupDetailWorkbook({
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        xml4Records: scopedXml4Records,
        staffDirectory,
        monthKey: effectiveRevenueMonth,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Chi tiết từng nhóm DVKT: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const machineScopeCounts = useMemo(() => {
    let nonLab = 0;
    let lab = 0;
    for (const d of scopedPatientDetails) {
      if (d.loai !== 'DVKT' || !(d.maMay || '').trim()) continue;
      if (normalizeDvktGroupCode(d.maNhom) === '1') lab++;
      else nonLab++;
    }
    return { nonLab, lab, total: nonLab + lab };
  }, [scopedPatientDetails]);

  const effectiveMachineLabScope: MachineLabScope =
    machineLabScope === 'EXCLUDE_LAB' && machineScopeCounts.nonLab === 0 && machineScopeCounts.lab > 0
      ? 'ONLY_LAB'
      : machineLabScope;

  const machineBaseReport = useMemo(() => {
    return computeMachineCapacityReport(scopedPatientDetails, scopedPatients, effectiveRevenueMonth, {
      labScope: effectiveMachineLabScope,
      officeCfg,
    });
  }, [scopedPatientDetails, scopedPatients, effectiveRevenueMonth, effectiveMachineLabScope, officeCfg]);

  const machineFilteredReport = useMemo(() => {
    return computeMachineCapacityReport(scopedPatientDetails, scopedPatients, effectiveRevenueMonth, {
      machineCode: machineSelectedCode || undefined,
      onlyConflicts: machineOnlyConflicts,
      searchQuery: machineSearch || undefined,
      labScope: effectiveMachineLabScope,
      officeCfg,
    });
  }, [
    scopedPatientDetails,
    scopedPatients,
    effectiveRevenueMonth,
    machineSelectedCode,
    machineOnlyConflicts,
    machineSearch,
    effectiveMachineLabScope,
    officeCfg,
  ]);

  const handleExportMachineCapacity = async (useFilters = false) => {
    if (machineScopeCounts.total === 0) return;
    setExportingKind('machine');
    try {
      await exportMachineCapacityWorkbook({
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        monthKey: effectiveRevenueMonth,
        machineCode: useFilters && machineSelectedCode ? machineSelectedCode : undefined,
        onlyConflicts: useFilters ? machineOnlyConflicts : false,
        searchQuery: useFilters && machineSearch.trim() ? machineSearch.trim() : undefined,
        labScope: useFilters && effectiveMachineLabScope !== 'EXCLUDE_LAB' ? effectiveMachineLabScope : undefined,
        officeCfg,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Báo cáo Công suất Máy: ${err?.message || String(err)}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportDvktFiltered = async (overrideStaffCode?: string) => {
    if (scopedDvktRecords.length === 0) return;
    setIsExportingDvkt(true);
    try {
      const targetStaff = overrideStaffCode || effectiveDvktSelectedStaff || undefined;
      await exportDvktReportWorkbook({
        dvktRecords: scopedDvktRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: effectiveRevenueMonth,
        roleFilter: overrideStaffCode || hasActiveDvktFilter ? dvktRole : 'ALL',
        groupCodes: dvktSelectedGroups.length > 0 ? dvktSelectedGroups : undefined,
        staffCode: targetStaff,
        searchQuery: !overrideStaffCode && dvktSearch.trim() ? dvktSearch.trim() : undefined,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel DVKT: ${err?.message || String(err)}`);
    } finally {
      setIsExportingDvkt(false);
    }
  };

  const handleExportDvktFull = async () => {
    if (scopedDvktRecords.length === 0) return;
    setIsExportingDvkt(true);
    try {
      await exportDvktReportWorkbook({
        dvktRecords: scopedDvktRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: effectiveRevenueMonth,
        roleFilter: 'ALL',
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel DVKT: ${err?.message || String(err)}`);
    } finally {
      setIsExportingDvkt(false);
    }
  };

  const staffRevenueReport = useMemo(() => {
    return computeStaffRevenueReport(scopedDvktRecords, staffDirectory, effectiveRevenueMonth, {
      drugRecords: scopedDrugRecords,
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
    });
  }, [scopedDvktRecords, scopedDrugRecords, staffDirectory, effectiveRevenueMonth, scopedPatients, scopedPatientDetails]);

  const filterRevenueSection = (sec: StaffRevenueSection): StaffRevenueSection => {
    const q = revenueSearch.trim().toLowerCase();
    if (!q) return sec;
    const rows = sec.rows.filter(
      r =>
        r.staffName.toLowerCase().includes(q) ||
        r.staffCode.toLowerCase().includes(q) ||
        r.maNv.toLowerCase().includes(q) ||
        r.chucDanh.toLowerCase().includes(q)
    );
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const totals = rows.reduce(
      (acc, r) => ({
        xetNghiem: round2(acc.xetNghiem + r.xetNghiem),
        cdha: round2(acc.cdha + r.cdha),
        congKham: round2(acc.congKham + r.congKham),
        dvkt: round2(acc.dvkt + r.dvkt),
        tienThuoc: round2(acc.tienThuoc + r.tienThuoc),
        tongTienBv: round2(acc.tongTienBv + r.tongTienBv),
        tongTien: round2(acc.tongTien + r.tongTien),
        tienBhThanhToan: round2(acc.tienBhThanhToan + r.tienBhThanhToan),
        tienBntt: round2(acc.tienBntt + r.tienBntt),
        tienBncct: round2(acc.tienBncct + r.tienBncct),
      }),
      { xetNghiem: 0, cdha: 0, congKham: 0, dvkt: 0, tienThuoc: 0, tongTienBv: 0, tongTien: 0, tienBhThanhToan: 0, tienBntt: 0, tienBncct: 0 }
    );
    return { rows, totals };
  };

  const filteredRevenueThucHien = useMemo(
    () => filterRevenueSection(staffRevenueReport.thucHien),
    [staffRevenueReport.thucHien, revenueSearch]
  );

  const filteredRevenueChiDinh = useMemo(
    () => filterRevenueSection(staffRevenueReport.chiDinh),
    [staffRevenueReport.chiDinh, revenueSearch]
  );

  const handleExportRevenueSheet = async () => {
    if (scopedDvktRecords.length === 0 && scopedDrugRecords.length === 0) return;
    setIsExportingRevenue(true);
    try {
      await exportStaffRevenueWorkbook({
        dvktRecords: scopedDvktRecords,
        drugRecords: scopedDrugRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: effectiveRevenueMonth,
        roleFilter: revenueScope,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Doanh thu: ${err?.message || String(err)}`);
    } finally {
      setIsExportingRevenue(false);
    }
  };

  const drugBaseReport = useMemo(() => {
    return computeDrugReport(scopedDrugRecords, staffDirectory, drugMonthFilter, {
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
    });
  }, [scopedDrugRecords, staffDirectory, drugMonthFilter, scopedPatients, scopedPatientDetails]);

  const effectiveDrugSelectedStaff = useMemo(() => {
    if (!drugSelectedStaff) return '';
    const normSel = normalizeCchnKey(drugSelectedStaff);
    return drugBaseReport.doctorReports.some(d => normalizeCchnKey(d.staffCode) === normSel)
      ? normSel
      : '';
  }, [drugSelectedStaff, drugBaseReport.doctorReports]);

  const drugFilteredReport = useMemo(() => {
    return computeDrugReport(scopedDrugRecords, staffDirectory, drugMonthFilter, {
      groupCodes: drugSelectedGroups.length > 0 ? drugSelectedGroups : undefined,
      staffCode: effectiveDrugSelectedStaff || undefined,
      searchQuery: drugSearch || undefined,
      patients: scopedPatients,
      patientDetails: scopedPatientDetails,
    });
  }, [
    scopedDrugRecords,
    staffDirectory,
    drugMonthFilter,
    drugSelectedGroups,
    effectiveDrugSelectedStaff,
    drugSearch,
    scopedPatients,
    scopedPatientDetails,
  ]);

  const hasActiveDrugFilter =
    (drugMonthFilter && drugMonthFilter !== 'ALL') ||
    drugSelectedGroups.length > 0 ||
    Boolean(effectiveDrugSelectedStaff) ||
    drugSearch.trim().length > 0;

  const toggleDrugGroup = (code: string) => {
    const norm = normalizeDvktGroupCode(code);
    setDrugSelectedGroups(prev =>
      prev.includes(norm) ? prev.filter(c => c !== norm) : [...prev, norm]
    );
  };

  const resetDrugFilters = () => {
    setDrugMonthFilter('ALL');
    setDrugSelectedGroups([]);
    setDrugSelectedStaff('');
    setDrugSearch('');
  };

  const handleExportDrugReport = async (overrideStaffCode?: string, useFilters = false) => {
    if (scopedDrugRecords.length === 0) return;
    setIsExportingDrug(true);
    setExportingKind('drug');
    try {
      await exportDrugReportWorkbook({
        drugRecords: scopedDrugRecords,
        patientDetails: scopedPatientDetails,
        patients: scopedPatients,
        staffDirectory,
        monthKey: useFilters || overrideStaffCode ? drugMonthFilter : 'ALL',
        groupCodes:
          (useFilters || overrideStaffCode) && drugSelectedGroups.length > 0
            ? drugSelectedGroups
            : undefined,
        staffCode: overrideStaffCode || (useFilters ? effectiveDrugSelectedStaff || undefined : undefined),
        searchQuery: !overrideStaffCode && useFilters && drugSearch.trim() ? drugSearch.trim() : undefined,
      });
    } catch (err: any) {
      alert(`Lỗi xuất Excel Thuốc: ${err?.message || String(err)}`);
    } finally {
      setIsExportingDrug(false);
      setExportingKind(null);
    }
  };

  const realNow = formatRealDateTime(new Date());

  return (
    <div className="w-full flex flex-col gap-3 pb-6">
      {/* Thanh tiêu đề & công cụ chính */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                CHẤM CÔNG VÀ DOANH THU (XML 3176 / 3556 • XML 2 + XML 3)
              </h2>
              <p className="text-xs text-slate-500">
                100% tính theo giờ Setup (Sáng <b>{officeCfg.morningStart}–{officeCfg.morningEnd}</b> • Chiều{' '}
                <b>{officeCfg.afternoonStart}–{officeCfg.afternoonEnd}</b>) & Danh sách NV • Ngày thực tế:{' '}
                <b className="text-teal-700">{realNow.dateOnly}</b>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-2 rounded-xl cursor-pointer select-none">
              <input
                type="checkbox"
                checked={appendMode}
                onChange={e => setAppendMode(e.target.checked)}
                className="rounded text-teal-600 focus:ring-teal-500"
              />
              Gộp nhiều file (BHYT + Viện phí / XML2 / XML3)
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.xml"
              multiple
              className="hidden"
              onChange={e => handleFilesSelected(e.target.files, 'xml3')}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              title="Nhập 1 hoặc nhiều file: Excel XML2 / XML3 (.xlsx/.xls), XML 3176 / 3556 có BHYT, hoặc XML Viện phí / Không bảo hiểm (.xml)"
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-50"
            >
              <FileUp className="w-4 h-4" />
              {isLoading ? 'Đang đọc file...' : 'Nhập Excel XML2/3 hoặc XML (BHYT / Viện phí)'}
            </button>

            <button
              type="button"
              onClick={handleExportAll}
              disabled={
                (scopedEvents.length === 0 &&
                  scopedDvktRecords.length === 0 &&
                  scopedDrugRecords.length === 0 &&
                  scopedPatientDetails.length === 0) ||
                exportingKind !== null
              }
              title="1. Tải file Excel toàn bộ (đầy đủ tất cả các sheet: Chấm công NV + KPI DVKT + 5 sheet Báo cáo Thuốc + 4 sheet Doanh thu chi tiết BN & C79a/80a + Tổng hợp Doanh thu NV + Sổ từng nhóm DVKT + 6 sheet Báo cáo Công suất Máy theo máy, DVKT, ngày, tháng, chi tiết BN & tách riêng Máy Xét nghiệm)"
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingKind === 'all' ? 'Đang xuất...' : '1. Tải toàn bộ'}
            </button>

            <button
              type="button"
              onClick={handleExportAttendanceOnly}
              disabled={scopedEvents.length === 0 || exportingKind !== null}
              title="2. Tải riêng file Excel Chấm công nhân viên (Bảng chấm công tháng, Ngoài giờ HC, Chi tiết ngày, Tổng hợp nhân sự, DS nhân viên)"
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <Clock className="w-3.5 h-3.5" />
              {exportingKind === 'attendance' ? 'Đang xuất...' : '2. Tải chấm công NV'}
            </button>

            {scopedDrugRecords.length > 0 && (
              <button
                type="button"
                onClick={() => handleExportDrugReport(undefined, false)}
                disabled={exportingKind !== null}
                title="3. Tải file Excel Báo cáo Thuốc (5 sheet: Chi tiết theo BS, Tổng hợp tiền theo BS, Tổng hợp từng loại thuốc, Thuốc theo ngày, BS kê thuốc theo ngày)"
                className="px-3 py-2 bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
              >
                <Pill className="w-3.5 h-3.5" />
                {exportingKind === 'drug' ? 'Đang xuất...' : '3. Tải Báo cáo Thuốc'}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportKpiDvktRevenue}
              disabled={(scopedDvktRecords.length === 0 && scopedDrugRecords.length === 0) || exportingKind !== null}
              title="4. Tải file Excel Báo cáo KPI DVKT, Thuốc (nếu có) & Doanh thu (Chi tiết DVKT NV/BS, Tổng hợp theo nhóm DVKT, Tổng hợp theo từng loại DVKT, Thuốc, Tổng hợp Doanh thu 1 hàng/NV ở sheet cuối)"
              className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {exportingKind === 'kpi' ? 'Đang xuất...' : '4. Tải KPI DVKT & Doanh thu'}
            </button>

            <button
              type="button"
              onClick={handleExportPatientDetails}
              disabled={scopedPatientDetails.length === 0 || exportingKind !== null}
              title="5. Tải riêng file Excel Doanh thu chi tiết Bệnh nhân (4 sheets: Chi tiết BN, Tổng hợp theo BN, Tổng hợp DVKT & Thuốc, Tổng hợp chi phí KCB theo nhóm C79a/80a)"
              className="px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingKind === 'patient' ? 'Đang xuất...' : '5. Tải Doanh thu chi tiết BN'}
            </button>

            <button
              type="button"
              onClick={handleExportDvktGroupDetails}
              disabled={!scopedPatientDetails.some(d => d.loai === 'DVKT') || exportingKind !== null}
              title="6. Tải riêng file Excel Chi tiết từng nhóm DVKT (mỗi nhóm 1 sheet: Xét nghiệm, CĐHA, TDCN, Công khám, Thủ thuật/Phẫu thuật... kèm Kết quả XML4, BS chỉ định, Người TH, BS đọc KQ, Thời gian TH/KQ & chênh lệch)"
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <Table2 className="w-3.5 h-3.5" />
              {exportingKind === 'dvkt_groups' ? 'Đang xuất...' : '6. Tải Chi tiết từng nhóm DVKT'}
            </button>

            <button
              type="button"
              onClick={() => handleExportMachineCapacity(false)}
              disabled={machineScopeCounts.total === 0 || exportingKind !== null}
              title="7. Tải file Excel Báo cáo Công suất Máy (5 sheet chính cho CĐHA/TDCN/nhóm khác + sheet 6 tách riêng Máy Xét nghiệm Nhóm 1, ghi chú cảnh báo tách dòng gạch đầu dòng)"
              className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
            >
              <Cpu className="w-3.5 h-3.5" />
              {exportingKind === 'machine' ? 'Đang xuất...' : '7. Tải Công suất Máy'}
            </button>

            {(events.length > 0 || drugRecords.length > 0 || patientDetails.length > 0) && (
              <button
                type="button"
                onClick={handleClearXml3}
                className="px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer transition"
                title="Xóa dữ liệu XML3 / Thuốc đang nạp"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa dữ liệu
              </button>
            )}
          </div>
        </div>

        {/* 4 Tab chính của phân hệ */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200 gap-1">
            <button
              type="button"
              onClick={() => setViewTab('setup')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'setup'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <Settings2 className="w-3.5 h-3.5" />
              1. Setup Thời Gian & DS Nhân Viên
              {staffDirectory.length > 0 && (
                <span
                  className={cn(
                    'text-[10px] px-1.5 py-px rounded-full font-black',
                    viewTab === 'setup' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                  )}
                >
                  {staffDirectory.length} NV
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewTab('matrix')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'matrix'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <Table2 className="w-3.5 h-3.5" />
              2. Bảng Chấm Công Tháng
            </button>
            <button
              type="button"
              onClick={() => setViewTab('daily')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'daily'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <ListChecks className="w-3.5 h-3.5" />
              3. Chi Tiết Theo Ngày ({filteredDaily.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('summary')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'summary'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              4. Tổng Hợp Nhân Sự ({filteredSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('dvkt')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'dvkt'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <Coins className="w-3.5 h-3.5" />
              5. Thống Kê DVKT & Tiền
            </button>
            <button
              type="button"
              onClick={() => setViewTab('revenue')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'revenue'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              6. Tổng Hợp Doanh Thu NV
            </button>
            <button
              type="button"
              onClick={() => setViewTab('drug')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'drug'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <Pill className="w-3.5 h-3.5" />
              7. Báo Cáo Thuốc (XML2)
              {scopedDrugRecords.length > 0 && (
                <span
                  className={cn(
                    'text-[10px] px-1.5 py-px rounded-full font-black',
                    viewTab === 'drug' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                  )}
                >
                  {scopedDrugRecords.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewTab('machine')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer',
                viewTab === 'machine'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              )}
            >
              <Cpu className="w-3.5 h-3.5" />
              8. Công Suất Máy
              {machineBaseReport.grandTotals.totalMachines > 0 && (
                <span
                  className={cn(
                    'text-[10px] px-1.5 py-px rounded-full font-black',
                    viewTab === 'machine' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                  )}
                >
                  {machineBaseReport.grandTotals.totalMachines} máy
                </span>
              )}
              {machineBaseReport.grandTotals.conflictDiffPatientCount > 0 && (
                <span
                  className={cn(
                    'text-[10px] px-1.5 py-px rounded-full font-black',
                    viewTab === 'machine' ? 'bg-amber-300 text-rose-950' : 'bg-rose-100 text-rose-700'
                  )}
                  title="Số lượt trùng giờ hoặc chồng chéo thời gian giữa các bệnh nhân khác nhau trên cùng mã máy"
                >
                  ⚠ {machineBaseReport.grandTotals.conflictDiffPatientCount}
                </span>
              )}
            </button>
          </div>

          {loadedFiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-500">Đã nạp ({loadedFiles.length}):</span>
              {loadedFiles.map((f, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'px-2 py-0.5 rounded-lg border font-semibold',
                    f.kind === 'XML1_VP'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : f.kind === 'MIXED'
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        : f.kind === 'THUOC'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-teal-50 text-teal-800 border-teal-200'
                  )}
                >
                  [{f.kind === 'XML1_VP' ? 'VIỆN PHÍ XML1' : f.kind === 'MIXED' ? 'XML3+XML2' : f.kind === 'THUOC' ? 'XML2/THUỐC' : 'XML3'}] {f.name} ({f.rows} dòng{f.patientsCount ? ` • ${f.patientsCount} HS` : ''})
                </span>
              ))}
            </div>
          )}
        </div>

        {(patientDetails.length > 0 || dvktRecords.length > 0 || drugRecords.length > 0 || patients.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng HS:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-blue-700 tabular-nums shadow-2xs">
                  {headerMoneySummary.totalHoso.toLocaleString('vi-VN')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng tiền BV:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-slate-900 tabular-nums shadow-2xs">
                  {formatMoneyVn(headerMoneySummary.tongTienBv)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng tiền BH:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-blue-700 tabular-nums shadow-2xs">
                  {formatMoneyVn(headerMoneySummary.tongTienBh)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng BHTT:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-emerald-700 tabular-nums shadow-2xs">
                  {formatMoneyVn(headerMoneySummary.tongBhtt)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng BNTT:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-amber-700 tabular-nums shadow-2xs">
                  {formatMoneyVn(headerMoneySummary.tongBntt)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">Tổng BNCCT:</span>
                <span className="px-2.5 py-0.5 rounded-lg border border-slate-300 bg-white font-mono font-black text-sm text-rose-700 tabular-nums shadow-2xs">
                  {formatMoneyVn(headerMoneySummary.tongBncct)}
                </span>
              </div>
            </div>

            <div className="inline-flex items-center rounded-xl bg-white p-0.5 border border-slate-200 shadow-2xs gap-0.5">
              <button
                type="button"
                onClick={() => setPatientTypeFilter('ALL')}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                  patientTypeFilter === 'ALL'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Gộp chung ({patientPaymentCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setPatientTypeFilter('BHYT')}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                  patientTypeFilter === 'BHYT'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                BHYT ({patientPaymentCounts.bhyt})
              </button>
              <button
                type="button"
                onClick={() => setPatientTypeFilter('VIEN_PHI')}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                  patientTypeFilter === 'VIEN_PHI'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Viện phí / Không BH ({patientPaymentCounts.vienPhi})
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SETUP THỜI GIAN LÀM VIỆC & IMPORT DANH SÁCH NHÂN VIÊN (KO LƯU) */}
      {/* ===================================================================== */}
      {viewTab === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Cột trái: Setup thời gian trong/ngoài giờ hành chính */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-black text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-600" />
                  1. Setup Thời Gian Làm Việc
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Mọi bảng chấm công & file Excel xuất ra đều tính 100% theo khung giờ thiết lập tại đây.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfficeCfg({ ...DEFAULT_OFFICE_HOURS })}
                className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                title="Khôi phục mặc định 07:00–11:30 & 13:30–17:00"
              >
                <RotateCcw className="w-3 h-3" />
                Mặc định
              </button>
            </div>

            {/* Trong giờ hành chính (Định dạng 24/24) */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-emerald-900 uppercase">
                  Khung TRONG giờ hành chính (Định dạng 24/24)
                </div>
                <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  {officeCfg.morningStart}–{officeCfg.morningEnd} & {officeCfg.afternoonStart}–{officeCfg.afternoonEnd}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ca Sáng — Bắt đầu (00–23h)</label>
                  <Time24Input
                    value={officeCfg.morningStart}
                    onChange={val => updateOfficeCfg({ morningStart: val })}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ca Sáng — Kết thúc (00–23h)</label>
                  <Time24Input
                    value={officeCfg.morningEnd}
                    onChange={val => updateOfficeCfg({ morningEnd: val })}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ca Chiều — Bắt đầu (00–23h)</label>
                  <Time24Input
                    value={officeCfg.afternoonStart}
                    onChange={val => updateOfficeCfg({ afternoonStart: val })}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ca Chiều — Kết thúc (00–23h)</label>
                  <Time24Input
                    value={officeCfg.afternoonEnd}
                    onChange={val => updateOfficeCfg({ afternoonEnd: val })}
                  />
                </div>
              </div>
              {officeTimeError && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-300 text-[11px] font-bold text-rose-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{officeTimeError}</span>
                </div>
              )}
            </div>

            {/* Quy định 7 ngày làm việc hành chính & Ngoài giờ */}
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="text-xs font-black text-amber-900 uppercase">
                  Ngày làm việc hành chính (7 ngày) &amp; Ngoài giờ
                </div>
                <span className="text-[10.5px] font-bold text-amber-800">
                  Tích = Giờ HC • Bỏ tích = Nghỉ (NG cả ngày)
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {WEEKDAY_CHECKBOXES.map(day => {
                      const dayMode = getEffectiveDayShiftMode(day.dow, officeCfg);
                      const isChecked = dayMode !== 'OFF_DAY';
                      const shortModeLabel =
                        dayMode === 'OFF_DAY'
                          ? 'Ngoài giờ'
                          : dayMode === 'MORNING_ONLY'
                            ? 'HC Sáng'
                            : dayMode === 'AFTERNOON_ONLY'
                              ? 'HC Chiều'
                              : 'Sáng+Chiều';
                      return (
                        <label
                          key={day.dow}
                          className={cn(
                            'flex flex-col items-center justify-center gap-1 px-1.5 py-2 rounded-lg border cursor-pointer select-none transition text-center',
                            isChecked
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-2xs'
                              : 'bg-rose-50/70 border-rose-200 text-rose-700 hover:border-rose-300'
                          )}
                          title={
                            isChecked
                              ? `${day.label}: ${shortModeLabel} theo giờ Setup ở trên (bấm để đổi thành Ngày nghỉ)`
                              : `${day.label}: Ngày nghỉ — tính Ngoài giờ cả ngày (bấm để tích Giờ hành chính)`
                          }
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleWorkDay(day.dow)}
                            className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span className="text-[11px] font-black leading-none">{day.label}</span>
                          <span
                            className={cn(
                              'text-[9.5px] font-bold leading-none',
                              isChecked ? 'text-emerald-700' : 'text-rose-600'
                            )}
                          >
                            {shortModeLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {effectiveWorkDays.has(6) && (
                  <div className="bg-white/85 border border-amber-200 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-700">Chế độ ngày Thứ 7 (đang tích HC):</span>
                    <select
                      value={getEffectiveDayShiftMode(6, officeCfg)}
                      onChange={e => setWeekendShiftMode(6, e.target.value as DayShiftMode)}
                      className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg font-bold text-slate-800 text-xs outline-none cursor-pointer"
                    >
                      <option value="MORNING_ONLY">
                        Hành chính Sáng ({officeCfg.morningStart}–{officeCfg.morningEnd}), Chiều Ngoài giờ
                      </option>
                      <option value="AFTERNOON_ONLY">
                        Hành chính Chiều ({officeCfg.afternoonStart}–{officeCfg.afternoonEnd}), Sáng Ngoài giờ
                      </option>
                      <option value="FULL_WORKDAY">
                        Hành chính Sáng + Chiều ({officeCfg.morningStart}–{officeCfg.morningEnd} &amp; {officeCfg.afternoonStart}–{officeCfg.afternoonEnd})
                      </option>
                    </select>
                  </div>
                )}

                {effectiveWorkDays.has(0) && (
                  <div className="bg-white/85 border border-amber-200 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-700">Chế độ ngày Chủ Nhật (đang tích HC):</span>
                    <select
                      value={getEffectiveDayShiftMode(0, officeCfg)}
                      onChange={e => setWeekendShiftMode(0, e.target.value as DayShiftMode)}
                      className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg font-bold text-slate-800 text-xs outline-none cursor-pointer"
                    >
                      <option value="MORNING_ONLY">
                        Hành chính Sáng ({officeCfg.morningStart}–{officeCfg.morningEnd}), Chiều Ngoài giờ
                      </option>
                      <option value="AFTERNOON_ONLY">
                        Hành chính Chiều ({officeCfg.afternoonStart}–{officeCfg.afternoonEnd}), Sáng Ngoài giờ
                      </option>
                      <option value="FULL_WORKDAY">
                        Hành chính Sáng + Chiều ({officeCfg.morningStart}–{officeCfg.morningEnd} &amp; {officeCfg.afternoonStart}–{officeCfg.afternoonEnd})
                      </option>
                    </select>
                  </div>
                )}

                <label className="flex items-start gap-2 font-bold text-slate-800 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={officeCfg.lunchIsOvertime}
                    onChange={e => updateOfficeCfg({ lunchIsOvertime: e.target.checked })}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>
                    Tính hoạt động trong giờ nghỉ trưa ({officeCfg.morningEnd}–{officeCfg.afternoonStart}) là Ngoài giờ HC
                    <span className="block text-[10.5px] font-normal text-slate-500">
                      (Mặc định tắt để các lượt trả kết quả/làm việc liên tục trong khung {officeCfg.morningStart}–{officeCfg.afternoonEnd} không bị báo nhầm là ngoài giờ)
                    </span>
                  </span>
                </label>
              </div>

              {/* Tóm tắt tự động khung ngoài giờ */}
              <div className="pt-2 border-t border-amber-200/80 text-[11px] text-amber-950 space-y-1">
                <div className="font-extrabold">Hệ thống tự động tính Ngoài giờ HC cho các khung:</div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold">
                    Sớm: trước {officeCfg.morningStart}
                  </span>
                  {officeCfg.lunchIsOvertime && (
                    <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold">
                      Trưa: {officeCfg.morningEnd} – {officeCfg.afternoonStart}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold">
                    Tối: sau {officeCfg.afternoonEnd}
                  </span>
                  {([6, 0] as const).map(dowKey => {
                    const dm = getEffectiveDayShiftMode(dowKey, officeCfg);
                    const lbl = dowKey === 6 ? 'T7' : 'CN';
                    if (dm === 'MORNING_ONLY') {
                      return (
                        <span
                          key={`half_${dowKey}`}
                          className="px-2 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-800 font-bold"
                        >
                          Chiều {lbl} (sau {officeCfg.morningEnd})
                        </span>
                      );
                    }
                    if (dm === 'AFTERNOON_ONLY') {
                      return (
                        <span
                          key={`half_${dowKey}`}
                          className="px-2 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-800 font-bold"
                        >
                          Sáng {lbl} (trước {officeCfg.afternoonStart})
                        </span>
                      );
                    }
                    return null;
                  })}
                  {WEEKDAY_CHECKBOXES.filter(d => !effectiveWorkDays.has(d.dow)).map(d => (
                    <span
                      key={d.dow}
                      className="px-2 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-800 font-bold"
                    >
                      Cả ngày {d.short}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Cột phải: Import Danh sách Nhân viên (KHÔNG LƯU) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-black text-teal-900 uppercase tracking-wide flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-teal-600" />
                  2. Import Danh Sách Nhân Viên (Không lưu trên trình duyệt)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Hỗ trợ cả <b>mẫu 7 cột cũ</b> (MÃ NV • Tên NV • CMT • Trình độ • Chức danh • Chức vụ • CCHN) và{' '}
                  <b>mẫu trên Cổng BHXH</b> (HO_TEN • SO_DINH_DANH • CHUCDANH_NN • VI_TRI • MACCHN) — chỉ lấy đúng các cột thông tin chuẩn như cũ, tự xóa khi F5/tắt web.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={staffFileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={e => handleStaffFileSelected(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => staffFileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Import DS Nhân Viên (.xlsx)
                </button>
                {staffDirectory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearStaffDirectory}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Xóa DS
                  </button>
                )}
              </div>
            </div>

            {staffDirectory.length === 0 ? (
              <div
                onClick={() => staffFileInputRef.current?.click()}
                className="flex-1 min-h-[240px] border-2 border-dashed border-indigo-200 hover:border-indigo-400 rounded-xl bg-indigo-50/30 flex flex-col items-center justify-center p-6 text-center cursor-pointer transition"
              >
                <Users className="w-10 h-10 text-indigo-500 mb-2" />
                <div className="text-sm font-extrabold text-slate-800">
                  Bấm để chọn file Excel Danh sách nhân viên
                </div>
                <div className="text-xs text-slate-500 mt-1 max-w-md">
                  Dữ liệu nhân sự sẽ tự động ghép theo <b>Chứng chỉ hành nghề</b> để hiển thị đầy đủ Tên nhân viên, Chức danh/Bác sĩ trong mọi danh sách & file Excel xuất ra.
                </div>
                <div className="mt-3 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Bảo mật: Danh sách NV chỉ giữ tạm trong phiên, không lưu vào trình duyệt
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">
                      File: {staffFileName}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                      Tổng: {staffStats.total} NV
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 font-bold">
                      Có CCHN: {staffStats.withCchn}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-blue-50 text-blue-800 font-bold">
                      Bác sĩ: {staffStats.doctors}
                    </span>
                    {scopedEvents.length > 0 && (
                      <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                        Khớp XML3: {staffStats.matchedXml3}
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={staffSearch}
                      onChange={e => setStaffSearch(e.target.value)}
                      placeholder="Tìm mã NV, tên, CCHN..."
                      className="pl-8 pr-3 py-1 border border-slate-300 rounded-lg text-xs w-48 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeZeroWorkStaff}
                    onChange={e => setIncludeZeroWorkStaff(e.target.checked)}
                    className="rounded text-teal-600"
                  />
                  Hiển thị cả nhân viên có CCHN trong danh sách này chưa phát sinh lượt XML3 (0 ngày công)
                </label>

                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-800 text-white">
                      <tr>
                        <th className="px-2 py-2 text-center w-10">STT</th>
                        <th className="px-2.5 py-2 text-left">Mã NV</th>
                        <th className="px-2.5 py-2 text-left">Tên nhân viên</th>
                        <th className="px-2.5 py-2 text-left">Chức danh</th>
                        <th className="px-2.5 py-2 text-left">Chức vụ</th>
                        <th className="px-2.5 py-2 text-left">Chứng chỉ hành nghề</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredStaffDirectory.map((st, idx) => {
                        const matched = Boolean(st.cchn && xml3CchnSet.has(normalizeCchnKey(st.cchn)));
                        return (
                          <tr key={`${st.maNv}_${st.cchn}_${idx}`} className={cn(matched ? 'bg-emerald-50/50' : 'hover:bg-slate-50')}>
                            <td className="px-2 py-1.5 text-center text-slate-500 font-bold">{idx + 1}</td>
                            <td className="px-2.5 py-1.5 font-mono text-slate-700">{st.maNv || '—'}</td>
                            <td className="px-2.5 py-1.5 font-bold text-slate-900">
                              {st.tenNhanVien}
                              {st.isDoctor && (
                                <span className="ml-1.5 px-1.5 py-px rounded bg-blue-100 text-blue-700 text-[9.5px] font-extrabold">
                                  BS
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-700">{st.chucDanh || st.trinhDo || '—'}</td>
                            <td className="px-2.5 py-1.5 text-slate-600">{st.chucVu || '—'}</td>
                            <td className="px-2.5 py-1.5 font-mono font-bold">
                              {st.cchn ? (
                                <span className={cn(matched ? 'text-emerald-700' : 'text-slate-800')}>
                                  {st.cchn} {matched && '✓'}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: THỐNG KÊ SỐ LƯỢNG & THÀNH TIỀN DVKT THEO TỪNG NHÂN VIÊN        */}
      {/* ===================================================================== */}
      {viewTab === 'dvkt' && (
        <>
          {scopedDvktRecords.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="bg-white rounded-2xl border-2 border-dashed border-purple-300 hover:border-purple-500 p-12 text-center cursor-pointer transition group"
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                <Coins className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-800">
                Nhập file XML3 để xem Thống kê số lượng & tiền DVKT theo từng nhân viên
              </h3>
              <p className="text-sm text-slate-500 mt-1.5 max-w-2xl mx-auto">
                Tự động tính số lần thực hiện, tổng số lượng, đơn giá BV/BH, thành tiền và tổng tiền BHXH thanh toán (<code>T_BHTT</code>) của từng loại DVKT cho từng nhân viên thực hiện & bác sĩ chỉ định.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* KPI tổng quan DVKT (tính động theo bộ lọc hiện tại) */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      Nhân sự có DVKT ({dvktRole === 'NV_THUC_HIEN' ? 'NV thực hiện' : 'BS chỉ định'})
                    </div>
                    <div className="text-2xl font-black text-purple-700 mt-1">
                      {dvktFilteredReport.grandTotals.totalStaff}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Tổng loại DVKT: <b>{dvktFilteredReport.grandTotals.totalServiceTypes}</b>
                      {hasActiveDvktFilter ? ' (đang lọc)' : ''}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng lượt & số lượng</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">
                      {dvktFilteredReport.grandTotals.totalExecutions.toLocaleString('vi-VN')} lượt
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Tổng SL (SO_LUONG): <b>{formatMoneyVn(dvktFilteredReport.grandTotals.totalQuantity)}</b>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng tiền BV</div>
                    <div className="text-lg font-black text-slate-900 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(dvktFilteredReport.grandTotals.totalTienBv)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-blue-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-blue-700 uppercase">Tổng tiền BH</div>
                    <div className="text-lg font-black text-blue-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(dvktFilteredReport.grandTotals.totalTienBh)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-emerald-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-emerald-700 uppercase">BH thanh toán (T_BHTT)</div>
                    <div className="text-lg font-black text-emerald-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(dvktFilteredReport.grandTotals.totalTienBhtt)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-rose-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-rose-700 uppercase">BN thanh toán (T_BNTT)</div>
                    <div className="text-lg font-black text-rose-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(dvktFilteredReport.grandTotals.totalTienBntt)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-amber-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-amber-700 uppercase">BN cùng chi trả (T_BNCCT)</div>
                    <div className="text-lg font-black text-amber-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(dvktFilteredReport.grandTotals.totalTienBncct)} đ
                    </div>
                  </div>
                </div>
              </div>

              {/* Thanh lọc 2 tầng: Vai trò + Chọn từng BS/NV + Lọc từng Nhóm DVKT + Xuất Excel tùy chọn */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {availableRevenueMonths.length > 0 && (
                      <select
                        value={effectiveRevenueMonth}
                        onChange={e => setRevenueMonthFilter(e.target.value)}
                        className="px-3 py-1.5 bg-purple-50 border border-purple-300 text-purple-900 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
                      >
                        <option value="ALL">Tất cả hồ sơ (Toàn bộ dữ liệu import)</option>
                        {availableRevenueMonths.map(m => {
                          const [yy, mm] = m.split('-');
                          return (
                            <option key={m} value={m}>
                              Hồ sơ Tháng {mm}/{yy}
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setDvktRole('NV_THUC_HIEN')}
                        className={cn(
                          'px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                          dvktRole === 'NV_THUC_HIEN'
                            ? 'bg-purple-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        )}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        NV thực hiện (NGUOI_THUC_HIEN)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDvktRole('BS_CHI_DINH')}
                        className={cn(
                          'px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                          dvktRole === 'BS_CHI_DINH'
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        )}
                      >
                        <Stethoscope className="w-3.5 h-3.5" />
                        BS chỉ định (MA_BAC_SI)
                      </button>
                    </div>

                    {/* Dropdown lọc riêng từng Bác sĩ / Nhân viên */}
                    <select
                      value={effectiveDvktSelectedStaff}
                      onChange={e => setDvktSelectedStaff(e.target.value)}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-bold border outline-none cursor-pointer max-w-[260px]',
                        effectiveDvktSelectedStaff
                          ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                          : 'bg-white border-slate-300 text-slate-700'
                      )}
                      title="Lọc riêng theo 1 Bác sĩ hoặc Nhân viên thực hiện"
                    >
                      <option value="">
                        Tất cả {dvktRole === 'NV_THUC_HIEN' ? 'NV thực hiện' : 'Bác sĩ chỉ định'} ({dvktBaseReport.staffReports.length})
                      </option>
                      {dvktBaseReport.staffReports.map(st => {
                        const norm = normalizeCchnKey(st.staffCode);
                        const label = st.staffName
                          ? `${st.staffName} (${st.staffCode}) — ${st.tongSoLan} lượt`
                          : `${st.staffCode} — ${st.tongSoLan} lượt`;
                        return (
                          <option key={norm} value={norm}>
                            {label}
                          </option>
                        );
                      })}
                    </select>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={dvktSearch}
                        onChange={e => setDvktSearch(e.target.value)}
                        placeholder="Tìm BS, CCHN, mã/tên DVKT, tên nhóm..."
                        className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs w-60 focus:ring-2 focus:ring-purple-500 outline-none"
                      />
                    </div>

                    {hasActiveDvktFilter && (
                      <button
                        type="button"
                        onClick={resetDvktFilters}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Xóa tất cả bộ lọc đang chọn"
                      >
                        <X className="w-3.5 h-3.5" />
                        Xóa lọc
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasActiveDvktFilter && (
                      <button
                        type="button"
                        onClick={() => handleExportDvktFiltered()}
                        disabled={isExportingDvkt || dvktFilteredReport.staffReports.length === 0}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                        title="Xuất file Excel chỉ gồm dữ liệu đang lọc (BS/NV + Nhóm DVKT đang chọn)"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isExportingDvkt ? 'Đang xuất...' : 'Xuất Excel theo bộ lọc'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleExportDvktFull}
                      disabled={isExportingDvkt}
                      className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                      title="Xuất toàn bộ 4 sheet Báo cáo DVKT + Tổng hợp theo nhóm (Excel có sẵn AutoFilter để lọc tự do)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isExportingDvkt ? 'Đang xuất...' : 'Xuất Excel DVKT (có AutoFilter)'}
                    </button>
                  </div>
                </div>

                {/* Bộ lọc nhanh theo từng Nhóm DVKT */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-extrabold text-slate-600 flex items-center gap-1 mr-1">
                    <Filter className="w-3.5 h-3.5 text-purple-600" />
                    Lọc nhóm DVKT:
                  </span>
                  <button
                    type="button"
                    onClick={() => setDvktSelectedGroups([])}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer',
                      dvktSelectedGroups.length === 0
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    Tất cả nhóm ({dvktBaseReport.grandTotals.totalExecutions})
                  </button>
                  {dvktGroupOptions.map(g => {
                    const active = dvktSelectedGroups.includes(g.code);
                    return (
                      <button
                        key={g.code || 'empty'}
                        type="button"
                        onClick={() => toggleDvktGroup(g.code)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5',
                          active
                            ? 'bg-purple-600 text-white border-purple-700 shadow-2xs'
                            : g.count > 0
                            ? 'bg-white text-slate-700 border-slate-300 hover:bg-purple-50 hover:border-purple-300'
                            : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                        )}
                      >
                        <span className="font-mono">{g.code || '?'}</span>
                        <span>= {g.name}</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.2 rounded-full text-[10px] font-extrabold',
                            active
                              ? 'bg-white/25 text-white'
                              : g.count > 0
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-slate-100 text-slate-400'
                          )}
                        >
                          {g.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tổng hợp tiền theo từng Nhóm DVKT (trên phạm vi đang lọc) */}
              {dvktFilteredReport.groupSummaries.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3">
                  <div className="text-[11px] font-extrabold text-slate-600 uppercase mb-2 flex items-center justify-between gap-2">
                    <span>
                      Tổng hợp theo từng Nhóm DVKT ({dvktFilteredReport.groupSummaries.length} nhóm • Bấm vào thẻ nhóm để lọc nhanh)
                    </span>
                    <span className="text-[10.5px] font-semibold text-slate-400 normal-case">
                      Tổng khớp 100% số liệu đang hiển thị
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
                    {dvktFilteredReport.groupSummaries.map(gs => {
                      const active = dvktSelectedGroups.includes(gs.maNhom);
                      return (
                        <button
                          key={gs.maNhom || 'empty'}
                          type="button"
                          onClick={() => toggleDvktGroup(gs.maNhom)}
                          className={cn(
                            'text-left p-2.5 rounded-xl border transition cursor-pointer',
                            active
                              ? 'bg-purple-50 border-purple-500 ring-1 ring-purple-400'
                              : 'bg-slate-50/70 border-slate-200 hover:border-purple-300 hover:bg-white'
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded border text-[10px] font-extrabold',
                                getDvktGroupBadgeClass(gs.maNhom)
                              )}
                            >
                              Nhóm {gs.maNhom || '?'} • {gs.tenNhom}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-baseline justify-between text-xs">
                            <span className="text-slate-500 font-semibold">
                              <b>{gs.soLan}</b> lần ({gs.soLoaiDvkt} loại)
                            </span>
                            <span className="font-mono font-black text-blue-700">
                              BH: {formatMoneyVn(gs.tongTienBh)} đ
                            </span>
                          </div>
                          <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-semibold border-t border-slate-200/70 pt-1">
                            <span className="text-slate-600">BV: <b>{formatMoneyVn(gs.tongTienBv)}</b></span>
                            <span className="text-emerald-700 text-right">BHTT: <b>{formatMoneyVn(gs.tongTienBhtt)}</b></span>
                            <span className="text-rose-700">BNTT: <b>{formatMoneyVn(gs.tongTienBntt)}</b></span>
                            <span className="text-amber-700 text-right">BNCCT: <b>{formatMoneyVn(gs.tongTienBncct)}</b></span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Danh sách từng nhân viên & chi tiết DVKT */}
              {dvktFilteredReport.staffReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                  <div className="text-sm font-bold text-slate-700">
                    Không có dữ liệu DVKT phù hợp với bộ lọc hiện tại.
                  </div>
                  <button
                    type="button"
                    onClick={resetDvktFilters}
                    className="px-3.5 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Hiển thị lại tất cả
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {dvktFilteredReport.staffReports.map((st, sIdx) => (
                    <div
                      key={st.staffCode}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-gradient-to-r from-purple-50 to-indigo-50 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-purple-600 text-white font-black flex items-center justify-center text-[11px]">
                            {sIdx + 1}
                          </span>
                          <span className="font-mono font-black text-slate-900">{st.staffCode}</span>
                          {st.staffName && (
                            <span className="font-extrabold text-purple-900 text-sm">{st.staffName}</span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-white border border-purple-200 text-purple-800 font-bold text-[10.5px]">
                            {st.chucDanh}
                          </span>
                          {st.maNv && (
                            <span className="text-[11px] text-slate-500 font-mono">Mã NV: {st.maNv}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 font-bold">
                          <span className="text-slate-700">
                            <b>{st.tongSoLoaiDvkt}</b> loại • <b>{st.tongSoLan}</b> lần (SL: {formatMoneyVn(st.tongSoLuong)})
                          </span>
                          <span className="text-slate-800">
                            BV: <b>{formatMoneyVn(st.tongTienBv)} đ</b>
                          </span>
                          <span className="text-blue-700">
                            BH: <b>{formatMoneyVn(st.tongTienBh)} đ</b>
                          </span>
                          <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                            BHTT: <b>{formatMoneyVn(st.tongTienBhtt)} đ</b>
                          </span>
                          <span className="text-rose-700">
                            BNTT: <b>{formatMoneyVn(st.tongTienBntt)} đ</b>
                          </span>
                          <span className="text-amber-700">
                            BNCCT: <b>{formatMoneyVn(st.tongTienBncct)} đ</b>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleExportDvktFiltered(st.staffCode)}
                            disabled={isExportingDvkt}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-600 text-purple-700 hover:text-white border border-purple-300 text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer"
                            title={`Xuất riêng file Excel DVKT của ${st.staffName || st.staffCode}`}
                          >
                            <Download className="w-3 h-3" />
                            Xuất Excel riêng
                          </button>
                        </div>
                      </div>

                      {/* Dải tổng hợp từng Nhóm DVKT của riêng nhân sự này */}
                      {st.groupSummaries.length > 0 && (
                        <div className="px-4 py-2 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-bold text-slate-500 mr-1">Cơ cấu theo nhóm:</span>
                          {st.groupSummaries.map(gs => (
                            <button
                              key={`${st.staffCode}_${gs.maNhom}`}
                              type="button"
                              onClick={() => toggleDvktGroup(gs.maNhom)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border font-bold cursor-pointer transition hover:shadow-2xs',
                                getDvktGroupBadgeClass(gs.maNhom)
                              )}
                              title={`Bấm để lọc theo nhóm "${gs.tenNhom}"`}
                            >
                              <span>
                                {gs.maNhom ? `${gs.maNhom} - ` : ''}
                                {gs.tenNhom}:
                              </span>
                              <span>{gs.soLan} lần</span>
                              <span>•</span>
                              <span className="font-mono">BH {formatMoneyVn(gs.tongTienBh)} đ</span>
                              <span className="opacity-80">(BHTT {formatMoneyVn(gs.tongTienBhtt)} đ)</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                              <th className="px-2.5 py-2 text-center w-10">STT</th>
                              <th className="px-2.5 py-2 text-left">Mã DVKT</th>
                              <th className="px-3 py-2 text-left">Tên dịch vụ kỹ thuật</th>
                              <th className="px-2 py-2 text-center">Mã nhóm</th>
                              <th className="px-2.5 py-2 text-left">Tên nhóm DVKT</th>
                              <th className="px-2.5 py-2 text-center">Số lần</th>
                              <th className="px-2.5 py-2 text-center">Tổng SL</th>
                              <th className="px-2.5 py-2 text-right">Đơn giá BV</th>
                              <th className="px-2.5 py-2 text-right">Đơn giá BH</th>
                              <th className="px-2.5 py-2 text-right">Tổng tiền BV</th>
                              <th className="px-2.5 py-2 text-right">Tổng tiền BH</th>
                              <th className="px-2.5 py-2 text-right text-emerald-800">BH thanh toán (T_BHTT)</th>
                              <th className="px-2.5 py-2 text-right text-rose-800">BN thanh toán (T_BNTT)</th>
                              <th className="px-3 py-2 text-right text-amber-800">BN cùng chi trả (T_BNCCT)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {st.services.map((svc, idx) => (
                              <tr key={`${svc.maDichVu}_${svc.maNhom}_${svc.donGiaBh}_${idx}`} className="hover:bg-slate-50">
                                <td className="px-2.5 py-1.5 text-center text-slate-400 font-bold">{idx + 1}</td>
                                <td className="px-2.5 py-1.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                                  {svc.maDichVu}
                                </td>
                                <td className="px-3 py-1.5 text-slate-800 font-medium">{svc.tenDichVu}</td>
                                <td className="px-2 py-1.5 text-center font-mono text-slate-600 font-bold">
                                  {svc.maNhom || '—'}
                                </td>
                                <td className="px-2.5 py-1.5 whitespace-nowrap">
                                  <span
                                    className={cn(
                                      'inline-block px-2 py-0.5 rounded-md border text-[10.5px] font-bold',
                                      getDvktGroupBadgeClass(svc.maNhom)
                                    )}
                                  >
                                    {svc.tenNhom || getDvktGroupName(svc.maNhom)}
                                  </span>
                                </td>
                                <td className="px-2.5 py-1.5 text-center font-black text-purple-700">
                                  {svc.soLanThucHien}
                                </td>
                                <td className="px-2.5 py-1.5 text-center font-bold text-slate-800">
                                  {formatMoneyVn(svc.tongSoLuong)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-slate-600 whitespace-nowrap">
                                  {formatMoneyVn(svc.donGiaBv)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 whitespace-nowrap">
                                  {formatMoneyVn(svc.donGiaBh)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 font-semibold whitespace-nowrap">
                                  {formatMoneyVn(svc.tongTienBv)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                                  {formatMoneyVn(svc.tongTienBh)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono font-black text-emerald-700 whitespace-nowrap">
                                  {formatMoneyVn(svc.tongTienBhtt)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                                  {formatMoneyVn(svc.tongTienBntt)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono font-semibold text-amber-700 whitespace-nowrap">
                                  {formatMoneyVn(svc.tongTienBncct)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: BÁO CÁO TỔNG HỢP DOANH THU TỪNG NHÂN VIÊN (MỖI NV 1 HÀNG)     */}
      {/* ===================================================================== */}
      {viewTab === 'revenue' && (
        <>
          {scopedDvktRecords.length === 0 && scopedDrugRecords.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="bg-white rounded-2xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 p-12 text-center cursor-pointer transition group"
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                <TrendingUp className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-800">
                Nhập file XML3 hoặc MẪU THUỐC (XML2) để xem Báo cáo Tổng hợp Doanh thu
              </h3>
              <p className="text-sm text-slate-500 mt-1.5 max-w-2xl mx-auto">
                Mỗi bác sĩ / nhân viên chỉ 1 hàng, tách riêng 2 nhóm <b>Thực hiện</b> và <b>Chỉ định</b>, tổng hợp tiền theo <b>Xét nghiệm • CĐHA (Nhóm 2, 3) • Công khám • DVKT • Tiền thuốc (XML2) • Tổng tiền • Tiền BH thanh toán</b>.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Thanh điều khiển Tab 6 */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {availableRevenueMonths.length > 0 && (
                    <select
                      value={effectiveRevenueMonth}
                      onChange={e => setRevenueMonthFilter(e.target.value)}
                      className="px-3 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
                    >
                      <option value="ALL">Tất cả hồ sơ (Toàn bộ dữ liệu import)</option>
                      {availableRevenueMonths.map(m => {
                        const [yy, mm] = m.split('-');
                        return (
                          <option key={m} value={m}>
                            Hồ sơ Tháng {mm}/{yy}
                          </option>
                        );
                      })}
                    </select>
                  )}

                  <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setRevenueScope('ALL')}
                      className={cn(
                        'px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer',
                        revenueScope === 'ALL'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      Cả 2 nhóm (Thực hiện & Chỉ định)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevenueScope('NV_THUC_HIEN')}
                      className={cn(
                        'px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                        revenueScope === 'NV_THUC_HIEN'
                          ? 'bg-purple-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      Nhóm Thực hiện ({filteredRevenueThucHien.rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevenueScope('BS_CHI_DINH')}
                      className={cn(
                        'px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                        revenueScope === 'BS_CHI_DINH'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      Nhóm Chỉ định ({filteredRevenueChiDinh.rows.length})
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={revenueSearch}
                      onChange={e => setRevenueSearch(e.target.value)}
                      placeholder="Tìm tên bác sĩ, NV, CCHN..."
                      className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs w-56 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportRevenueSheet}
                  disabled={isExportingRevenue}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isExportingRevenue ? 'Đang xuất...' : 'Xuất 1 Sheet Tổng Hợp Doanh Thu NV'}
                </button>
              </div>

              {/* Thẻ KPI & Thanh tỷ trọng cơ cấu doanh thu trực quan */}
              {(() => {
                const useChiDinhTotals =
                  revenueScope === 'BS_CHI_DINH' ||
                  filteredRevenueThucHien.rows.length === 0 ||
                  (revenueScope === 'ALL' && staffRevenueReport.hasDrugRevenue);
                const refTotals = useChiDinhTotals
                  ? filteredRevenueChiDinh.totals
                  : filteredRevenueThucHien.totals;
                const total = refTotals.tongTien || 1;
                const pct = (v: number) => Math.round((v / total) * 1000) / 10;
                const cards = [
                  {
                    label: 'Xét nghiệm (Nhóm 1)',
                    val: refTotals.xetNghiem,
                    pctVal: pct(refTotals.xetNghiem),
                    barCls: 'bg-sky-500',
                    textCls: 'text-sky-700',
                    bgCls: 'border-sky-200 bg-sky-50/40',
                  },
                  {
                    label: 'Chẩn đoán hình ảnh (Nhóm 2, 3)',
                    val: refTotals.cdha,
                    pctVal: pct(refTotals.cdha),
                    barCls: 'bg-violet-500',
                    textCls: 'text-violet-700',
                    bgCls: 'border-violet-200 bg-violet-50/40',
                  },
                  {
                    label: 'Công khám (Nhóm 13)',
                    val: refTotals.congKham,
                    pctVal: pct(refTotals.congKham),
                    barCls: 'bg-emerald-500',
                    textCls: 'text-emerald-700',
                    bgCls: 'border-emerald-200 bg-emerald-50/40',
                  },
                  {
                    label: 'Dịch vụ kỹ thuật (Nhóm 18, 8...)',
                    val: refTotals.dvkt,
                    pctVal: pct(refTotals.dvkt),
                    barCls: 'bg-amber-500',
                    textCls: 'text-amber-700',
                    bgCls: 'border-amber-200 bg-amber-50/40',
                  },
                  ...(staffRevenueReport.hasDrugRevenue
                    ? [
                        {
                          label: 'Tiền thuốc (XML2)',
                          val: refTotals.tienThuoc,
                          pctVal: pct(refTotals.tienThuoc),
                          barCls: 'bg-orange-500',
                          textCls: 'text-orange-700',
                          bgCls: 'border-orange-200 bg-orange-50/40',
                        },
                      ]
                    : []),
                ];

                return (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-slate-700 uppercase">
                        Cơ cấu Doanh thu{' '}
                        {scopedDvktRecords.length > 0 && staffRevenueReport.hasDrugRevenue
                          ? 'XML3 + Thuốc (XML2)'
                          : staffRevenueReport.hasDrugRevenue
                            ? 'Thuốc (XML2)'
                            : 'XML3'}{' '}
                        (
                        {useChiDinhTotals
                          ? staffRevenueReport.hasDrugRevenue
                            ? 'Theo Bác sĩ chỉ định — DVKT & Thuốc'
                            : 'Theo Bác sĩ chỉ định'
                          : 'Theo NV thực hiện'}
                        )
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      <div className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70">
                        <div className="text-[10.5px] font-bold text-slate-600 uppercase">Tổng tiền BV</div>
                        <div className="text-base font-black text-slate-900 font-mono tabular-nums mt-0.5">
                          {formatMoneyVn(refTotals.tongTienBv)} đ
                        </div>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50/50">
                        <div className="text-[10.5px] font-bold text-blue-700 uppercase">Tổng tiền BH</div>
                        <div className="text-base font-black text-blue-700 font-mono tabular-nums mt-0.5">
                          {formatMoneyVn(refTotals.tongTien)} đ
                        </div>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50/60">
                        <div className="text-[10.5px] font-bold text-emerald-700 uppercase">BH thanh toán (T_BHTT)</div>
                        <div className="text-base font-black text-emerald-700 font-mono tabular-nums mt-0.5">
                          {formatMoneyVn(refTotals.tienBhThanhToan)} đ
                        </div>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50/50">
                        <div className="text-[10.5px] font-bold text-rose-700 uppercase">BN thanh toán (T_BNTT)</div>
                        <div className="text-base font-black text-rose-700 font-mono tabular-nums mt-0.5">
                          {formatMoneyVn(refTotals.tienBntt)} đ
                        </div>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl border border-amber-200 bg-amber-50/50">
                        <div className="text-[10.5px] font-bold text-amber-700 uppercase">BN cùng chi trả (T_BNCCT)</div>
                        <div className="text-base font-black text-amber-700 font-mono tabular-nums mt-0.5">
                          {formatMoneyVn(refTotals.tienBncct)} đ
                        </div>
                      </div>
                    </div>

                    <div
                      className={cn(
                        'grid grid-cols-2 gap-2.5',
                        staffRevenueReport.hasDrugRevenue ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                      )}
                    >
                      {cards.map(c => (
                        <div key={c.label} className={cn('p-2.5 rounded-xl border', c.bgCls)}>
                          <div className="text-[11px] font-bold text-slate-600">{c.label}</div>
                          <div className={cn('text-lg font-black font-mono mt-0.5', c.textCls)}>
                            {formatMoneyVn(c.val)} đ
                          </div>
                          <div className="text-[10.5px] text-slate-500 font-semibold">
                            Tỷ trọng: <b>{refTotals.tongTien > 0 ? `${c.pctVal}%` : '0%'}</b>
                          </div>
                        </div>
                      ))}
                    </div>

                    {refTotals.tongTien > 0 && (
                      <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200">
                        {cards.map(c =>
                          c.val > 0 ? (
                            <div
                              key={c.label}
                              style={{ width: `${(c.val / total) * 100}%` }}
                              className={cn(c.barCls, 'h-full transition-all')}
                              title={`${c.label}: ${formatMoneyVn(c.val)} đ (${c.pctVal}%)`}
                            />
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Bảng I: Nhóm Nhân viên thực hiện */}
              {(revenueScope === 'NV_THUC_HIEN' ||
                (revenueScope === 'ALL' &&
                  (filteredRevenueThucHien.rows.length > 0 || filteredRevenueChiDinh.rows.length === 0))) && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-gradient-to-r from-purple-50 to-indigo-50 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-purple-900 uppercase">
                      <ClipboardCheck className="w-4 h-4 text-purple-600" />
                      I. Nhóm Nhân Viên Thực Hiện (NGUOI_THUC_HIEN) — {filteredRevenueThucHien.rows.length} nhân sự (Mỗi NV 1 hàng)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                      <span className="text-slate-700">BV: {formatMoneyVn(filteredRevenueThucHien.totals.tongTienBv)} đ</span>
                      <span className="text-blue-700">BH: {formatMoneyVn(filteredRevenueThucHien.totals.tongTien)} đ</span>
                      <span className="text-emerald-700">BHTT: {formatMoneyVn(filteredRevenueThucHien.totals.tienBhThanhToan)} đ</span>
                      <span className="text-rose-700">BNTT: {formatMoneyVn(filteredRevenueThucHien.totals.tienBntt)} đ</span>
                      <span className="text-amber-700">BNCCT: {formatMoneyVn(filteredRevenueThucHien.totals.tienBncct)} đ</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-purple-700 text-white">
                          <th className="px-2.5 py-2.5 text-center w-10">STT</th>
                          <th className="px-2.5 py-2.5 text-left">Chứng chỉ hành nghề</th>
                          <th className="px-3 py-2.5 text-left">Tên bác sĩ / NV thực hiện</th>
                          <th className="px-2.5 py-2.5 text-left">Chức danh</th>
                          <th className="px-2.5 py-2.5 text-right">Xét nghiệm</th>
                          <th className="px-2.5 py-2.5 text-right">Chẩn đoán hình ảnh (Nhóm 2, 3)</th>
                          <th className="px-2.5 py-2.5 text-right">Công khám</th>
                          <th className="px-2.5 py-2.5 text-right">Dịch vụ kỹ thuật</th>
                          {staffRevenueReport.hasDrugRevenue && (
                            <th className="px-2.5 py-2.5 text-right">Tiền thuốc (XML2)</th>
                          )}
                          <th className="px-2.5 py-2.5 text-right">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right">Tổng tiền BH</th>
                          <th className="px-2.5 py-2.5 text-right">BH thanh toán (T_BHTT)</th>
                          <th className="px-2.5 py-2.5 text-right">BN thanh toán (T_BNTT)</th>
                          <th className="px-3 py-2.5 text-right">BN cùng chi trả (T_BNCCT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRevenueThucHien.rows.map((r, idx) => (
                          <tr key={`th_${r.staffCode}_${idx}`} className="hover:bg-purple-50/40">
                            <td className="px-2.5 py-2 text-center text-slate-400 font-bold">{idx + 1}</td>
                            <td className="px-2.5 py-2 font-mono font-bold text-slate-700 whitespace-nowrap">{r.staffCode}</td>
                            <td className="px-3 py-2 font-extrabold text-slate-900">{r.staffName || r.staffCode}</td>
                            <td className="px-2.5 py-2 text-slate-600">{r.chucDanh || '—'}</td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-sky-800 whitespace-nowrap">
                              {r.xetNghiem > 0 ? formatMoneyVn(r.xetNghiem) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-violet-800 whitespace-nowrap">
                              {r.cdha > 0 ? formatMoneyVn(r.cdha) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                              {r.congKham > 0 ? formatMoneyVn(r.congKham) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                              {r.dvkt > 0 ? formatMoneyVn(r.dvkt) : <span className="text-slate-300">—</span>}
                            </td>
                            {staffRevenueReport.hasDrugRevenue && (
                              <td className="px-2.5 py-2 text-right font-mono tabular-nums text-orange-700 whitespace-nowrap">
                                {r.tienThuoc > 0 ? formatMoneyVn(r.tienThuoc) : <span className="text-slate-300">—</span>}
                              </td>
                            )}
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                              {formatMoneyVn(r.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-blue-700 whitespace-nowrap">
                              {formatMoneyVn(r.tongTien)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-emerald-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBhThanhToan)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBntt)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBncct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-purple-50 border-t-2 border-purple-300 font-black text-slate-900">
                          <td colSpan={4} className="px-3 py-2.5 text-center uppercase text-[11px] text-purple-900">
                            CỘNG NHÓM THỰC HIỆN ({filteredRevenueThucHien.rows.length} nhân sự)
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-sky-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.xetNghiem)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-violet-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.cdha)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.congKham)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.dvkt)}
                          </td>
                          {staffRevenueReport.hasDrugRevenue && (
                            <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-orange-700 whitespace-nowrap">
                              {formatMoneyVn(filteredRevenueThucHien.totals.tienThuoc)}
                            </td>
                          )}
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.tongTienBv)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-blue-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.tongTien)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.tienBhThanhToan)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-rose-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.tienBntt)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueThucHien.totals.tienBncct)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Bảng II: Nhóm Bác sĩ chỉ định */}
              {(revenueScope === 'ALL' || revenueScope === 'BS_CHI_DINH') && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-gradient-to-r from-blue-50 to-sky-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-blue-900 uppercase">
                      <Stethoscope className="w-4 h-4 text-blue-600" />
                      {filteredRevenueThucHien.rows.length > 0 ? 'II. ' : ''}
                      Nhóm Bác Sĩ Chỉ Định (MA_BAC_SI) — {filteredRevenueChiDinh.rows.length} bác sĩ (Mỗi BS 1 hàng)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                      <span className="text-slate-700">BV: {formatMoneyVn(filteredRevenueChiDinh.totals.tongTienBv)} đ</span>
                      <span className="text-blue-700">BH: {formatMoneyVn(filteredRevenueChiDinh.totals.tongTien)} đ</span>
                      <span className="text-emerald-700">BHTT: {formatMoneyVn(filteredRevenueChiDinh.totals.tienBhThanhToan)} đ</span>
                      <span className="text-rose-700">BNTT: {formatMoneyVn(filteredRevenueChiDinh.totals.tienBntt)} đ</span>
                      <span className="text-amber-700">BNCCT: {formatMoneyVn(filteredRevenueChiDinh.totals.tienBncct)} đ</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-blue-700 text-white">
                          <th className="px-2.5 py-2.5 text-center w-10">STT</th>
                          <th className="px-2.5 py-2.5 text-left">Chứng chỉ hành nghề</th>
                          <th className="px-3 py-2.5 text-left">Tên bác sĩ chỉ định</th>
                          <th className="px-2.5 py-2.5 text-left">Chức danh</th>
                          <th className="px-2.5 py-2.5 text-right">Xét nghiệm</th>
                          <th className="px-2.5 py-2.5 text-right">Chẩn đoán hình ảnh (Nhóm 2, 3)</th>
                          <th className="px-2.5 py-2.5 text-right">Công khám</th>
                          <th className="px-2.5 py-2.5 text-right">Dịch vụ kỹ thuật</th>
                          {staffRevenueReport.hasDrugRevenue && (
                            <th className="px-2.5 py-2.5 text-right">Tiền thuốc (XML2)</th>
                          )}
                          <th className="px-2.5 py-2.5 text-right">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right">Tổng tiền BH</th>
                          <th className="px-2.5 py-2.5 text-right">BH thanh toán (T_BHTT)</th>
                          <th className="px-2.5 py-2.5 text-right">BN thanh toán (T_BNTT)</th>
                          <th className="px-3 py-2.5 text-right">BN cùng chi trả (T_BNCCT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRevenueChiDinh.rows.map((r, idx) => (
                          <tr key={`cd_${r.staffCode}_${idx}`} className="hover:bg-blue-50/40">
                            <td className="px-2.5 py-2 text-center text-slate-400 font-bold">{idx + 1}</td>
                            <td className="px-2.5 py-2 font-mono font-bold text-slate-700 whitespace-nowrap">{r.staffCode}</td>
                            <td className="px-3 py-2 font-extrabold text-slate-900">{r.staffName || r.staffCode}</td>
                            <td className="px-2.5 py-2 text-slate-600">{r.chucDanh || '—'}</td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-sky-800 whitespace-nowrap">
                              {r.xetNghiem > 0 ? formatMoneyVn(r.xetNghiem) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-violet-800 whitespace-nowrap">
                              {r.cdha > 0 ? formatMoneyVn(r.cdha) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                              {r.congKham > 0 ? formatMoneyVn(r.congKham) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                              {r.dvkt > 0 ? formatMoneyVn(r.dvkt) : <span className="text-slate-300">—</span>}
                            </td>
                            {staffRevenueReport.hasDrugRevenue && (
                              <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-orange-700 whitespace-nowrap">
                                {r.tienThuoc > 0 ? formatMoneyVn(r.tienThuoc) : <span className="text-slate-300">—</span>}
                              </td>
                            )}
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                              {formatMoneyVn(r.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-blue-700 whitespace-nowrap">
                              {formatMoneyVn(r.tongTien)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-emerald-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBhThanhToan)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBntt)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">
                              {formatMoneyVn(r.tienBncct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-blue-50 border-t-2 border-blue-300 font-black text-slate-900">
                          <td colSpan={4} className="px-3 py-2.5 text-center uppercase text-[11px] text-blue-900">
                            CỘNG NHÓM CHỈ ĐỊNH ({filteredRevenueChiDinh.rows.length} bác sĩ)
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-sky-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.xetNghiem)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-violet-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.cdha)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.congKham)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.dvkt)}
                          </td>
                          {staffRevenueReport.hasDrugRevenue && (
                            <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-orange-700 whitespace-nowrap">
                              {formatMoneyVn(filteredRevenueChiDinh.totals.tienThuoc)}
                            </td>
                          )}
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.tongTienBv)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-blue-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.tongTien)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.tienBhThanhToan)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-rose-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.tienBntt)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                            {formatMoneyVn(filteredRevenueChiDinh.totals.tienBncct)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: BÁO CÁO THUỐC THEO BÁC SĨ (XML2 / MẪU THUỐC)                   */}
      {/* ===================================================================== */}
      {viewTab === 'drug' && (
        <>
          {scopedDrugRecords.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="bg-white rounded-2xl border-2 border-dashed border-amber-300 hover:border-amber-500 p-12 text-center cursor-pointer transition group"
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                <Pill className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-800">
                Nhập file Excel MẪU THUỐC (hoặc XML2) để xem Báo cáo Kê đơn Thuốc theo Bác sĩ
              </h3>
              <p className="text-sm text-slate-500 mt-1.5 max-w-2xl mx-auto">
                Tự động đọc <b>Giờ Y lệnh (`NGAY_YL`), loại thuốc, số lượng, tổng tiền (`THANH_TIEN_BH`), tiền BH thanh toán (`T_BHTT`)</b> — tổng hợp bác sĩ nào kê thuốc nào và xuất 3 sheet Excel chuẩn mẫu.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Thẻ KPI Thuốc tách đủ 5 ô tiền độc lập */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Bác sĩ kê thuốc</div>
                    <div className="text-2xl font-black text-amber-700 mt-1">
                      {drugFilteredReport.grandTotals.totalDoctors} BS
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Số hồ sơ: <b>{drugFilteredReport.grandTotals.totalCases}</b> • <b>{drugFilteredReport.grandTotals.totalDrugTypes}</b> loại thuốc
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Lượt kê & Tổng số lượng</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">
                      {drugFilteredReport.grandTotals.totalPrescriptions.toLocaleString('vi-VN')} lượt
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Tổng SL thuốc: <b>{formatMoneyVn(drugFilteredReport.grandTotals.totalQuantity)}</b>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng tiền BV</div>
                    <div className="text-lg font-black text-slate-900 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBv)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-blue-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-blue-700 uppercase">Tổng tiền BH</div>
                    <div className="text-lg font-black text-blue-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBh)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-emerald-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-emerald-700 uppercase">BH thanh toán (T_BHTT)</div>
                    <div className="text-lg font-black text-emerald-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBhtt)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-rose-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-rose-700 uppercase">BN thanh toán (T_BNTT)</div>
                    <div className="text-lg font-black text-rose-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBntt)} đ
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-amber-200 p-3 shadow-2xs">
                    <div className="text-[11px] font-bold text-amber-700 uppercase">BN cùng chi trả (T_BNCCT)</div>
                    <div className="text-lg font-black text-amber-700 mt-1 font-mono tabular-nums">
                      {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBncct)} đ
                    </div>
                  </div>
                </div>
              </div>

              {/* Thanh lọc & Xuất Excel Báo cáo Thuốc */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={drugMonthFilter}
                      onChange={e => setDrugMonthFilter(e.target.value)}
                      className="px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
                    >
                      <option value="ALL">
                        Tất cả hồ sơ ({drugBaseReport.availableMonths.length} tháng)
                      </option>
                      {drugBaseReport.availableMonths.map(m => {
                        const [yy, mm] = m.split('-');
                        return (
                          <option key={m} value={m}>
                            Hồ sơ Tháng {mm}/{yy}
                          </option>
                        );
                      })}
                    </select>

                    <select
                      value={effectiveDrugSelectedStaff}
                      onChange={e => setDrugSelectedStaff(e.target.value)}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-bold border outline-none cursor-pointer max-w-[260px]',
                        effectiveDrugSelectedStaff
                          ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                          : 'bg-white border-slate-300 text-slate-700'
                      )}
                    >
                      <option value="">
                        Tất cả Bác sĩ ({drugBaseReport.doctorReports.length})
                      </option>
                      {drugBaseReport.doctorReports.map(d => {
                        const norm = normalizeCchnKey(d.staffCode);
                        const label = d.staffName
                          ? `${d.staffName} (${d.staffCode}) — ${d.tongSoLanKe} lượt`
                          : `${d.staffCode} — ${d.tongSoLanKe} lượt`;
                        return (
                          <option key={norm} value={norm}>
                            {label}
                          </option>
                        );
                      })}
                    </select>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={drugSearch}
                        onChange={e => setDrugSearch(e.target.value)}
                        placeholder="Tìm bác sĩ, CCHN, mã/tên thuốc, hàm lượng..."
                        className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs w-64 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>

                    {hasActiveDrugFilter && (
                      <button
                        type="button"
                        onClick={resetDrugFilters}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Xóa lọc
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasActiveDrugFilter && (
                      <button
                        type="button"
                        onClick={() => handleExportDrugReport(undefined, true)}
                        disabled={isExportingDrug || drugFilteredReport.doctorReports.length === 0}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isExportingDrug ? 'Đang xuất...' : 'Xuất Excel theo bộ lọc'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleExportDrugReport(undefined, false)}
                      disabled={isExportingDrug}
                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                      title="Xuất 5 sheet: Chi tiết BS kê thuốc, Tổng hợp tiền thuốc 1 hàng/BS, Tổng hợp từng loại thuốc, Thuốc theo ngày, BS kê thuốc theo ngày"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isExportingDrug ? 'Đang xuất...' : 'Xuất Excel Báo cáo Thuốc (5 sheets)'}
                    </button>
                  </div>
                </div>

                {drugBaseReport.availableGroups.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-extrabold text-slate-600 flex items-center gap-1 mr-1">
                      <Filter className="w-3.5 h-3.5 text-amber-600" />
                      Nhóm thuốc:
                    </span>
                    <button
                      type="button"
                      onClick={() => setDrugSelectedGroups([])}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer',
                        drugSelectedGroups.length === 0
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      )}
                    >
                      Tất cả nhóm ({drugBaseReport.grandTotals.totalPrescriptions})
                    </button>
                    {drugBaseReport.availableGroups.map(g => {
                      const active = drugSelectedGroups.includes(g.code);
                      return (
                        <button
                          key={g.code || 'empty'}
                          type="button"
                          onClick={() => toggleDrugGroup(g.code)}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5',
                            active
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                          )}
                        >
                          <span className="font-mono">{g.code || '?'}</span>
                          <span>= {g.name}</span>
                          <span className={cn('px-1.5 rounded-full text-[10px] font-extrabold', active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700')}>
                            {g.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bảng 1: Tổng hợp tiền thuốc theo từng Bác sĩ (Mỗi BS 1 hàng) */}
              {drugFilteredReport.doctorReports.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-amber-900 uppercase">
                      <Stethoscope className="w-4 h-4 text-amber-700" />
                      Bảng 1. Tổng Hợp Tiền Thuốc Theo Bác Sĩ (Mỗi Bác Sĩ 1 Hàng)
                    </div>
                    <div className="text-xs font-extrabold text-emerald-700">
                      Tổng tiền thuốc: {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBh)} đ • BH thanh toán: {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBhtt)} đ
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-amber-700 text-white">
                          <th className="px-2.5 py-2 text-center w-10">STT</th>
                          <th className="px-2.5 py-2 text-left">Chứng chỉ hành nghề</th>
                          <th className="px-3 py-2 text-left">Tên bác sĩ</th>
                          <th className="px-2.5 py-2 text-left">Chức danh</th>
                          <th className="px-2.5 py-2 text-center">Số hồ sơ (Đơn)</th>
                          <th className="px-2.5 py-2 text-center">Số loại thuốc</th>
                          <th className="px-2.5 py-2 text-right">Tổng tiền BV</th>
                          <th className="px-2.5 py-2 text-right">Tổng tiền BH</th>
                          <th className="px-2.5 py-2 text-right">BH thanh toán (T_BHTT)</th>
                          <th className="px-2.5 py-2 text-right">BN thanh toán (T_BNTT)</th>
                          <th className="px-3 py-2 text-right">BN cùng chi trả (T_BNCCT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {drugFilteredReport.doctorReports.map((docRep, idx) => (
                          <tr
                            key={`sum_drug_${docRep.staffCode}_${idx}`}
                            onClick={() => setDrugSelectedStaff(normalizeCchnKey(docRep.staffCode))}
                            className="hover:bg-amber-50/50 cursor-pointer"
                            title="Bấm để lọc xem riêng bác sĩ này"
                          >
                            <td className="px-2.5 py-2 text-center text-slate-400 font-bold">{idx + 1}</td>
                            <td className="px-2.5 py-2 font-mono font-bold text-slate-700 whitespace-nowrap">{docRep.staffCode}</td>
                            <td className="px-3 py-2 font-extrabold text-slate-900">{docRep.staffName || docRep.staffCode}</td>
                            <td className="px-2.5 py-2 text-slate-600">{docRep.chucDanh || '—'}</td>
                            <td className="px-2.5 py-2 text-center font-bold text-slate-700">{docRep.soHoSo}</td>
                            <td className="px-2.5 py-2 text-center font-bold text-amber-800">{docRep.tongSoLoaiThuoc}</td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                              {formatMoneyVn(docRep.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-blue-700 whitespace-nowrap">
                              {formatMoneyVn(docRep.tongTienBh)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-black text-emerald-700 whitespace-nowrap">
                              {formatMoneyVn(docRep.tongTienBhtt)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                              {formatMoneyVn(docRep.tongTienBntt)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">
                              {formatMoneyVn(docRep.tongTienBncct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-amber-50 border-t-2 border-amber-300 font-black text-slate-900">
                          <td colSpan={4} className="px-3 py-2 text-center uppercase text-[11px] text-amber-900">
                            TỔNG CỘNG ({drugFilteredReport.grandTotals.totalDoctors} BÁC SĨ)
                          </td>
                          <td className="px-2.5 py-2 text-center">{drugFilteredReport.grandTotals.totalCases}</td>
                          <td className="px-2.5 py-2 text-center">{drugFilteredReport.grandTotals.totalDrugTypes}</td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-800">
                            {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBv)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-blue-800">
                            {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBh)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-800">
                            {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBhtt)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-rose-800">
                            {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBntt)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-800">
                            {formatMoneyVn(drugFilteredReport.grandTotals.totalTienBncct)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Bảng 2: Chi tiết Bác sĩ cho từng loại thuốc */}
              {drugFilteredReport.doctorReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                  <div className="text-sm font-bold text-slate-700">
                    Không có dữ liệu thuốc phù hợp với bộ lọc hiện tại.
                  </div>
                  <button
                    type="button"
                    onClick={resetDrugFilters}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Hiển thị lại tất cả
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {drugFilteredReport.doctorReports.map((docRep, dIdx) => (
                    <div
                      key={`doc_drug_${docRep.staffCode}_${dIdx}`}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-gradient-to-r from-amber-50 to-yellow-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-amber-600 text-white font-black flex items-center justify-center text-[11px]">
                            {dIdx + 1}
                          </span>
                          <span className="font-mono font-black text-slate-900">{docRep.staffCode}</span>
                          {docRep.staffName && (
                            <span className="font-extrabold text-amber-900 text-sm">{docRep.staffName}</span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 font-bold text-[10.5px]">
                            {docRep.chucDanh}
                          </span>
                          <span className="text-[11px] text-slate-500 font-semibold">
                            {docRep.soHoSo} hồ sơ
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 font-bold">
                          <span className="text-slate-700">
                            <b>{docRep.tongSoLoaiThuoc}</b> loại thuốc • <b>{docRep.tongSoLanKe}</b> lượt (SL: {formatMoneyVn(docRep.tongSoLuong)})
                          </span>
                          <span className="text-slate-800">
                            BV: <b>{formatMoneyVn(docRep.tongTienBv)} đ</b>
                          </span>
                          <span className="text-blue-700">
                            BH: <b>{formatMoneyVn(docRep.tongTienBh)} đ</b>
                          </span>
                          <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                            BHTT: <b>{formatMoneyVn(docRep.tongTienBhtt)} đ</b>
                          </span>
                          <span className="text-rose-700">
                            BNTT: <b>{formatMoneyVn(docRep.tongTienBntt)} đ</b>
                          </span>
                          <span className="text-amber-700">
                            BNCCT: <b>{formatMoneyVn(docRep.tongTienBncct)} đ</b>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleExportDrugReport(docRep.staffCode, true)}
                            disabled={isExportingDrug}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-300 text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Xuất Excel riêng
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                              <th className="px-2.5 py-2 text-center w-10">STT</th>
                              <th className="px-2.5 py-2 text-left">Mã thuốc</th>
                              <th className="px-3 py-2 text-left">Tên thuốc</th>
                              <th className="px-2 py-2 text-center">ĐVT</th>
                              <th className="px-2.5 py-2 text-left">Hàm lượng</th>
                              <th className="px-2 py-2 text-center">Nhóm</th>
                              <th className="px-2.5 py-2 text-center">Số lượt kê</th>
                              <th className="px-2.5 py-2 text-center">Tổng SL</th>
                              <th className="px-2.5 py-2 text-right">Đơn giá</th>
                              <th className="px-2.5 py-2 text-right">Tổng tiền BV</th>
                              <th className="px-2.5 py-2 text-right">Tổng tiền BH</th>
                              <th className="px-2.5 py-2 text-right text-emerald-800">BH thanh toán (T_BHTT)</th>
                              <th className="px-2.5 py-2 text-right text-rose-800">BN thanh toán (T_BNTT)</th>
                              <th className="px-3 py-2 text-right text-amber-800">BN cùng chi trả (T_BNCCT)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {docRep.drugs.map((dr, idx) => (
                              <tr key={`${dr.maThuoc}_${dr.donGia}_${idx}`} className="hover:bg-amber-50/30">
                                <td className="px-2.5 py-1.5 text-center text-slate-400 font-bold">{idx + 1}</td>
                                <td className="px-2.5 py-1.5 font-mono font-bold text-slate-800 whitespace-nowrap">{dr.maThuoc}</td>
                                <td className="px-3 py-1.5 text-slate-900 font-semibold">{dr.tenThuoc}</td>
                                <td className="px-2 py-1.5 text-center text-slate-600">{dr.donViTinh || '—'}</td>
                                <td className="px-2.5 py-1.5 text-slate-500 max-w-[200px] truncate" title={dr.hamLuong}>{dr.hamLuong || '—'}</td>
                                <td className="px-2 py-1.5 text-center font-mono text-slate-600">{dr.maNhom || '—'}</td>
                                <td className="px-2.5 py-1.5 text-center font-black text-amber-700">{dr.soLanKe}</td>
                                <td className="px-2.5 py-1.5 text-center font-bold text-slate-800">{formatMoneyVn(dr.tongSoLuong)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatMoneyVn(dr.donGia)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">{formatMoneyVn(dr.tongTienBv)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-bold text-blue-700 whitespace-nowrap">{formatMoneyVn(dr.tongTienBh)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-black text-emerald-700 whitespace-nowrap">{formatMoneyVn(dr.tongTienBhtt)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">{formatMoneyVn(dr.tongTienBntt)}</td>
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold text-amber-700 whitespace-nowrap">{formatMoneyVn(dr.tongTienBncct)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 8: BÁO CÁO CÔNG SUẤT MÁY, DOANH THU & CẢNH BÁO TRÙNG / CHỒNG GIỜ  */}
      {/* ===================================================================== */}
      {viewTab === 'machine' && (
        <div className="space-y-3">
          {machineBaseReport.detailRows.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-dashed border-rose-200 p-10 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Cpu className="w-7 h-7" />
              </div>
              <h3 className="text-base font-black text-slate-800">
                Chưa có dữ liệu Mã máy (MA_MAY) từ XML3 / XML 3176
              </h3>
              <p className="text-xs text-slate-500 max-w-xl mx-auto">
                Hãy nạp file <b>Excel XML3</b> hoặc <b>XML 3176 / 3556</b> có cột <code>MA_MAY</code> (và thời gian <code>NGAY_YL</code>, <code>NGAY_TH_YL</code>, <code>NGAY_KQ</code>) để hệ thống tự động thống kê công suất máy, doanh thu từng máy, chi tiết bệnh nhân dùng máy và cảnh báo trùng/chồng chéo thời gian.
              </p>
            </div>
          ) : (
            <>
              {/* 5 Thẻ tổng hợp KPI Công suất máy */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng số máy (MA_MAY)</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {machineFilteredReport.grandTotals.totalMachines}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {machineFilteredReport.grandTotals.totalPatients} HS (BN) • {machineFilteredReport.grandTotals.totalUsages} lượt
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Thời gian chạy thực (gộp trùng)</div>
                  <div className="text-2xl font-black text-teal-700 mt-1">
                    {roundHours(machineFilteredReport.grandTotals.actualActiveMinutes).toFixed(2)} giờ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Cộng dồn các lượt: {machineFilteredReport.grandTotals.rawTotalMinutes.toLocaleString('vi-VN')} phút
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng doanh thu BV</div>
                  <div className="text-xl font-black text-indigo-700 mt-1 font-mono tabular-nums">
                    {formatMoneyVn(machineFilteredReport.grandTotals.tongTienBv)} đ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Tổng tiền BH: {formatMoneyVn(machineFilteredReport.grandTotals.tongTienBh)} đ
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">BH thanh toán (T_BHTT)</div>
                  <div className="text-xl font-black text-emerald-700 mt-1 font-mono tabular-nums">
                    {formatMoneyVn(machineFilteredReport.grandTotals.tienBhtt)} đ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    BNTT: {formatMoneyVn(machineFilteredReport.grandTotals.tienBntt)} • BNCCT: {formatMoneyVn(machineFilteredReport.grandTotals.tienBncct)}
                  </div>
                </div>
                <div
                  className={cn(
                    'rounded-2xl border p-3.5 shadow-xs',
                    machineFilteredReport.grandTotals.conflictDiffPatientCount > 0 ||
                      machineFilteredReport.grandTotals.capacityExceedCases > 0
                      ? 'bg-rose-50 border-rose-300'
                      : 'bg-emerald-50 border-emerald-200'
                  )}
                >
                  <div
                    className={cn(
                      'text-[11px] font-bold uppercase flex items-center gap-1',
                      machineFilteredReport.grandTotals.conflictDiffPatientCount > 0 ||
                        machineFilteredReport.grandTotals.capacityExceedCases > 0
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    )}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Trùng giờ / Vượt công suất
                  </div>
                  <div
                    className={cn(
                      'text-2xl font-black mt-1',
                      machineFilteredReport.grandTotals.conflictDiffPatientCount > 0 ||
                        machineFilteredReport.grandTotals.capacityExceedCases > 0
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    )}
                  >
                    {machineFilteredReport.grandTotals.conflictDiffPatientCount} lượt
                    {machineFilteredReport.grandTotals.capacityExceedCases > 0 && (
                      <span className="ml-2 text-sm font-black text-rose-800">
                        • Vượt {machineFilteredReport.grandTotals.capacityExceedCases} ca
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Cùng HS (≥2 DVKT): {machineFilteredReport.grandTotals.conflictSamePatientCount} lượt /{' '}
                    {machineFilteredReport.grandTotals.conflictSamePatientCases} hồ sơ
                  </div>
                </div>
              </div>

              {/* Thanh lọc & chọn 5 bảng con */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {availableRevenueMonths.length > 0 && (
                      <select
                        value={effectiveRevenueMonth}
                        onChange={e => setRevenueMonthFilter(e.target.value)}
                        className="px-3 py-1.5 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
                      >
                        <option value="ALL">Tất cả hồ sơ (Toàn bộ dữ liệu import)</option>
                        {availableRevenueMonths.map(m => {
                          const [yy, mm] = m.split('-');
                          return (
                            <option key={m} value={m}>
                              Hồ sơ Tháng {mm}/{yy}
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                      {(
                        [
                          { id: 'EXCLUDE_LAB' as const, label: `Máy CĐHA / TDCN / Khác (${machineScopeCounts.nonLab})` },
                          { id: 'ONLY_LAB' as const, label: `Riêng Xét nghiệm (${machineScopeCounts.lab})` },
                          { id: 'ALL' as const, label: `Tất cả (Gom theo nhóm)` },
                        ]
                      ).map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setMachineLabScope(opt.id);
                            setMachineSelectedCode('');
                          }}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                            effectiveMachineLabScope === opt.id
                              ? opt.id === 'ONLY_LAB'
                                ? 'bg-cyan-700 text-white shadow-2xs'
                                : 'bg-teal-700 text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={machineSelectedCode}
                      onChange={e => setMachineSelectedCode(e.target.value)}
                      className="px-3 py-1.5 bg-white border border-slate-300 text-slate-800 rounded-xl text-xs font-bold outline-none cursor-pointer max-w-[280px]"
                    >
                      <option value="">Tất cả máy ({machineBaseReport.availableMachines.length} mã máy)</option>
                      {machineBaseReport.availableMachines.map(m => (
                        <option key={m.code} value={m.code}>
                          {m.code} ({m.usageCount} lượt{m.conflictCount > 0 ? ` • ⚠ ${m.conflictCount} trùng giờ` : ''})
                        </option>
                      ))}
                    </select>

                    <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-800 text-xs font-extrabold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={machineOnlyConflicts}
                        onChange={e => setMachineOnlyConflicts(e.target.checked)}
                        className="rounded text-rose-600 focus:ring-rose-500"
                      />
                      Chỉ xem trùng / chồng giờ (Khác BN)
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={machineSearch}
                        onChange={e => setMachineSearch(e.target.value)}
                        placeholder="Tìm mã máy, DVKT, tên BN, mã LK..."
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs w-60 focus:outline-none focus:border-rose-400"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportMachineCapacity(true)}
                      disabled={machineFilteredReport.detailRows.length === 0 || exportingKind !== null}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Xuất Excel Công suất Máy (Tách riêng XN)
                    </button>
                  </div>
                </div>

                <div className="text-[11px] font-semibold text-teal-900 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-extrabold">Định mức công suất CĐHA (theo giờ HC đã Setup):</span>
                  <span>X-quang = <b>58 ca / 8h</b></span>
                  <span>•</span>
                  <span>Siêu âm = <b>48 ca / 8h</b></span>
                  <span className="text-slate-600">(Số ca ngoài giờ HC được quy đổi thêm tương ứng theo số phút ngoài giờ / 480 phút)</span>
                </div>

                {/* 5 sub-tab */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                  {[
                    { id: 'summary' as const, label: `1. Công suất & Doanh thu Máy (${machineFilteredReport.machineSummaries.length})` },
                    { id: 'dvkt' as const, label: `2. Theo từng DVKT (${machineFilteredReport.dvktSummaries.length})` },
                    { id: 'daily' as const, label: `3. Theo Ngày (${machineFilteredReport.dailySummaries.length})` },
                    { id: 'monthly' as const, label: `4. Theo Tháng (${machineFilteredReport.monthlySummaries.length})` },
                    {
                      id: 'detail' as const,
                      label: `5. Chi tiết BN & Cảnh báo trùng giờ (${machineFilteredReport.detailRows.length})`,
                    },
                  ].map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setMachineSubTab(st.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-extrabold border transition cursor-pointer',
                        machineSubTab === st.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                      )}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SUB-TAB 1: TỔNG HỢP CÔNG SUẤT & DOANH THU TỪNG MÁY */}
              {machineSubTab === 'summary' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-teal-800 text-white">
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">STT</th>
                          <th className="px-3 py-2.5 text-left border-r border-teal-700">Mã máy (MA_MAY)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">Mã nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-teal-700">Tên nhóm</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">Ngày HĐ</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">Số HS (BN)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">Số lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">Tổng SL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">TG cộng dồn (phút)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">TG chạy thực (giờ)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700">TB phút/lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700 bg-rose-800">Trùng/Chồng (Khác BN)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-teal-700 bg-rose-900">Vượt công suất (ca)</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-teal-700">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-teal-700">Tổng tiền BH</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-teal-700">T_BHTT</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-teal-700">T_BNTT</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-teal-700">T_BNCCT</th>
                          <th className="px-3 py-2.5 text-left">Cảnh báo / Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {machineFilteredReport.machineSummaries.map((m, idx) => (
                          <tr
                            key={m.maMay}
                            className={cn(
                              'hover:bg-slate-50',
                              (m.conflictDiffPatientCount > 0 || m.capacityExceedCases > 0) && 'bg-rose-50/40'
                            )}
                          >
                            <td className="px-2.5 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2 font-mono font-extrabold text-slate-900">
                              <button
                                type="button"
                                onClick={() => {
                                  setMachineSelectedCode(m.maMay);
                                  setMachineSubTab('detail');
                                }}
                                className="text-left hover:text-rose-700 underline decoration-dotted cursor-pointer"
                                title="Bấm để xem chi tiết bệnh nhân dùng máy này"
                              >
                                {m.maMay}
                              </button>
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-700">{m.maNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-700 font-semibold max-w-xs">{m.tenNhom || m.mainGroupName || '—'}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{m.activeDays}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{m.patientCount}</td>
                            <td className="px-2.5 py-2 text-center font-black text-slate-900">{m.usageCount}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{m.totalQuantity}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-800">
                              {m.rawTotalMinutes.toLocaleString('vi-VN')}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono font-extrabold text-teal-700">
                              {roundHours(m.actualActiveMinutes).toFixed(2)}g
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono">{m.avgMinutesPerUse.toFixed(1)}</td>
                            <td className="px-2.5 py-2 text-center">
                              {m.conflictDiffPatientCount > 0 ? (
                                <span className="inline-block px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-black">
                                  ⚠ {m.conflictDiffPatientCount}
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-bold">0</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {m.capacityExceedCases > 0 ? (
                                <span
                                  className="inline-block px-2 py-0.5 rounded-full bg-rose-600 text-white font-black"
                                  title={`Vượt định mức công suất ở ${m.capacityExceedDays} ngày`}
                                >
                                  ⚠ +{m.capacityExceedCases} ca
                                </span>
                              ) : m.capacityModality !== 'OTHER' ? (
                                <span className="text-emerald-700 font-bold">0</span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                              {formatMoneyVn(m.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                              {formatMoneyVn(m.tongTienBh)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatMoneyVn(m.tienBhtt)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                              {formatMoneyVn(m.tienBntt)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-amber-700 tabular-nums">
                              {formatMoneyVn(m.tienBncct)}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2 text-[11px] max-w-sm whitespace-pre-line leading-relaxed',
                                m.capacityExceedCases > 0
                                  ? 'text-rose-800 font-extrabold'
                                  : m.conflictDiffPatientCount > 0
                                  ? effectiveMachineLabScope === 'ONLY_LAB'
                                    ? 'text-amber-900 font-semibold'
                                    : 'text-rose-800 font-extrabold'
                                  : 'text-slate-600'
                              )}
                            >
                              {m.warningNote}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: THỜI GIAN DÙNG MÁY TRÊN TỪNG DVKT */}
              {machineSubTab === 'dvkt' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-blue-900 text-white">
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">STT</th>
                          <th className="px-3 py-2.5 text-left border-r border-blue-800">Mã máy</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Mã nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-blue-800">Tên nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-blue-800">Mã DVKT</th>
                          <th className="px-3 py-2.5 text-left border-r border-blue-800">Tên dịch vụ kỹ thuật</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Số HS</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Số lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Tổng SL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Tổng TG (phút)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">TB phút/lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800">Min–Max (p)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-blue-800 bg-rose-800">Trùng giờ</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-blue-800">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right">T_BHTT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {machineFilteredReport.dvktSummaries.map((dv, idx) => (
                          <tr key={`${dv.maMay}_${dv.maDichVu}_${idx}`} className="hover:bg-slate-50">
                            <td className="px-2.5 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">{dv.maMay}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-700">{dv.maNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-600">{dv.tenNhom}</td>
                            <td className="px-2.5 py-2 font-mono text-slate-700">{dv.maDichVu}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900 max-w-md">{dv.tenDichVu}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{dv.patientCount}</td>
                            <td className="px-2.5 py-2 text-center font-black">{dv.usageCount}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{dv.totalQuantity}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-blue-800">
                              {dv.rawTotalMinutes.toLocaleString('vi-VN')}p ({roundHours(dv.rawTotalMinutes).toFixed(2)}g)
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono">{dv.avgMinutesPerUse.toFixed(1)}</td>
                            <td className="px-2.5 py-2 text-center font-mono text-slate-600">
                              {dv.minMinutes}–{dv.maxMinutes}
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {dv.conflictDiffPatientCount > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black border border-rose-300">
                                  ⚠ {dv.conflictDiffPatientCount}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                              {formatMoneyVn(dv.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatMoneyVn(dv.tienBhtt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: SỐ LƯỢNG & THỜI GIAN DÙNG MÁY THEO NGÀY */}
              {machineSubTab === 'daily' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-sky-800 text-white">
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">STT</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Ngày</th>
                          <th className="px-2 py-2.5 text-center border-r border-sky-700">Thứ</th>
                          <th className="px-3 py-2.5 text-left border-r border-sky-700">Mã máy</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Mã nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-sky-700">Tên nhóm</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Số HS</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Số lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Tổng SL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">Khung giờ HĐ</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">TG cộng dồn</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700">TG chạy thực</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700 bg-rose-800">Trùng giờ</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-sky-700 bg-rose-900">Vượt công suất (ca)</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-sky-700">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-sky-700">T_BHTT</th>
                          <th className="px-3 py-2.5 text-left">Ghi chú trùng giờ / vượt công suất</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {machineFilteredReport.dailySummaries.map((dy, idx) => (
                          <tr
                            key={`${dy.dateKey}_${dy.maMay}`}
                            className={cn(
                              'hover:bg-slate-50',
                              (dy.conflictDiffPatientCount > 0 || dy.capacityExceedCases > 0) && 'bg-rose-50/50'
                            )}
                          >
                            <td className="px-2.5 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-900">{dy.dateVn}</td>
                            <td className="px-2 py-2 text-center font-bold text-slate-600">{dy.dowLabel}</td>
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">{dy.maMay}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-700">{dy.maNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-700 font-semibold max-w-xs">{dy.tenNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{dy.patientCount}</td>
                            <td className="px-2.5 py-2 text-center font-black">{dy.usageCount}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{dy.totalQuantity}</td>
                            <td className="px-2.5 py-2 text-center font-mono text-slate-700">
                              {dy.earliestTime ? `${dy.earliestTime} → ${dy.latestTime}` : '—'}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono">{dy.rawTotalMinutes}p</td>
                            <td className="px-2.5 py-2 text-center font-mono font-extrabold text-teal-700">
                              {roundHours(dy.actualActiveMinutes).toFixed(2)}g
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {dy.conflictDiffPatientCount > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-black">
                                  ⚠ {dy.conflictDiffPatientCount}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {dy.capacityExceedCases > 0 ? (
                                <span
                                  className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-black whitespace-nowrap"
                                  title={`Trong HC: ${dy.inOfficeCases}/${dy.inOfficeQuota} ca${dy.overtimeCases > 0 ? ` • Ngoài giờ: ${dy.overtimeCases}/${dy.overtimeQuota} ca (${dy.overtimeWorkMinutes}p)` : ''}`}
                                >
                                  ⚠ +{dy.capacityExceedCases} ca
                                </span>
                              ) : dy.capacityModality !== 'OTHER' ? (
                                <span
                                  className="text-emerald-700 font-bold text-[11px]"
                                  title={`Trong HC: ${dy.inOfficeCases}/${dy.inOfficeQuota} ca${dy.overtimeCases > 0 ? ` • Ngoài giờ: ${dy.overtimeCases}/${dy.overtimeQuota} ca` : ''}`}
                                >
                                  0 ({dy.inOfficeCases + dy.overtimeCases}/{dy.inOfficeQuota + dy.overtimeQuota})
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                              {formatMoneyVn(dy.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatMoneyVn(dy.tienBhtt)}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-rose-800 font-semibold max-w-md whitespace-pre-line leading-relaxed">
                              {dy.conflictNote || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUB-TAB 4: SỐ LƯỢNG & DOANH THU DÙNG MÁY THEO THÁNG */}
              {machineSubTab === 'monthly' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-purple-800 text-white">
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">STT</th>
                          <th className="px-3 py-2.5 text-center border-r border-purple-700">Tháng</th>
                          <th className="px-3 py-2.5 text-left border-r border-purple-700">Mã máy</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">Mã nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-purple-700">Tên nhóm</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">Ngày HĐ</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">Số HS</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">Số lượt</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">Tổng SL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">TG cộng dồn (phút)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700">TG chạy thực (giờ)</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700 bg-rose-800">Trùng giờ</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-purple-700 bg-rose-900">Vượt công suất (ca)</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-purple-700">Tổng tiền BV</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-purple-700">Tổng tiền BH</th>
                          <th className="px-2.5 py-2.5 text-right">T_BHTT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {machineFilteredReport.monthlySummaries.map((mo, idx) => (
                          <tr key={`${mo.monthKey}_${mo.maMay}`} className="hover:bg-slate-50">
                            <td className="px-2.5 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2 text-center font-extrabold text-purple-900">{mo.monthLabel}</td>
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">{mo.maMay}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-700">{mo.maNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-700 font-semibold max-w-xs">{mo.tenNhom || '—'}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{mo.activeDays}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{mo.patientCount}</td>
                            <td className="px-2.5 py-2 text-center font-black">{mo.usageCount}</td>
                            <td className="px-2.5 py-2 text-center font-bold">{mo.totalQuantity}</td>
                            <td className="px-2.5 py-2 text-center font-mono">{mo.rawTotalMinutes.toLocaleString('vi-VN')}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-extrabold text-teal-700">
                              {roundHours(mo.actualActiveMinutes).toFixed(2)}g
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {mo.conflictDiffPatientCount > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-black">
                                  ⚠ {mo.conflictDiffPatientCount}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              {mo.capacityExceedCases > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-black whitespace-nowrap">
                                  ⚠ +{mo.capacityExceedCases} ca
                                </span>
                              ) : mo.capacityModality !== 'OTHER' ? (
                                <span className="text-emerald-700 font-bold">0</span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                              {formatMoneyVn(mo.tongTienBv)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                              {formatMoneyVn(mo.tongTienBh)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatMoneyVn(mo.tienBhtt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUB-TAB 5: CHI TIẾT TỪNG BỆNH NHÂN DÙNG MÁY & BÁO ĐỎ TRÙNG / CHỒNG CHÉO THỜI GIAN */}
              {machineSubTab === 'detail' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-slate-700">
                      Hiển thị {Math.min(machineDetailLimit, machineFilteredReport.detailRows.length)} /{' '}
                      {machineFilteredReport.detailRows.length} lượt dùng máy (sắp xếp theo Mã máy &amp; Thời gian bắt đầu)
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 text-rose-800">
                        <span className="w-3 h-3 rounded bg-rose-200 border border-rose-400 inline-block" /> Trùng/Chồng giờ khác BN
                      </span>
                      <span className="flex items-center gap-1 text-amber-800">
                        <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400 inline-block" /> Đồng thời cùng 1 BN
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-rose-900 text-white">
                          <th className="px-2 py-2.5 text-center border-r border-rose-800">STT</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-rose-800">Mã máy</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-rose-800">Mã LK / Bệnh nhân</th>
                          <th className="px-2 py-2.5 text-center border-r border-rose-800">Mã nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-rose-800">Tên nhóm</th>
                          <th className="px-2.5 py-2.5 text-left border-r border-rose-800">Dịch vụ kỹ thuật</th>
                          <th className="px-2 py-2.5 text-center border-r border-rose-800">SL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-rose-800">Thời gian YL</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-rose-800">Bắt đầu TH</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-rose-800">Kết thúc / KQ</th>
                          <th className="px-2 py-2.5 text-center border-r border-rose-800">TG SD</th>
                          <th className="px-2.5 py-2.5 text-right border-r border-rose-800">Tiền BV</th>
                          <th className="px-2.5 py-2.5 text-center border-r border-rose-800">Trạng thái</th>
                          <th className="px-3 py-2.5 text-left">Ghi chú trùng / chồng chéo thời gian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {machineFilteredReport.detailRows.slice(0, machineDetailLimit).map((r, idx) => {
                          const isDiff =
                            r.conflictType === 'DIFF_PATIENT_EQUAL' ||
                            r.conflictType === 'DIFF_PATIENT_OVERLAP';
                          const isSame = r.conflictType === 'SAME_PATIENT_OVERLAP';
                          return (
                            <tr
                              key={`${r.maMay}_${r.maLk}_${r.maDichVu}_${idx}`}
                              className={cn(
                                isDiff
                                  ? 'bg-rose-100/80 hover:bg-rose-100 text-rose-950'
                                  : isSame
                                  ? 'bg-amber-50/50 hover:bg-amber-50'
                                  : 'hover:bg-slate-50'
                              )}
                            >
                              <td className="px-2 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                              <td className="px-2.5 py-2 font-mono font-bold text-[11px]">{r.maMay}</td>
                              <td className="px-2.5 py-2">
                                <div className="font-extrabold text-slate-900">{r.hoTen || '(Chưa rõ tên)'}</div>
                                <div className="text-[10.5px] font-mono text-slate-500">{r.maLk}</div>
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-700">
                                {r.maNhom || '—'}
                              </td>
                              <td className="px-2.5 py-2 font-semibold text-slate-700 max-w-[160px]">
                                {r.tenNhom || '—'}
                              </td>
                              <td className="px-2.5 py-2 max-w-xs">
                                <div className="font-semibold text-slate-900">{r.tenDichVu}</div>
                                <div className="text-[10px] font-mono text-slate-500">{r.maDichVu}</div>
                              </td>
                              <td className="px-2 py-2 text-center font-bold">{r.soLuong}</td>
                              <td className="px-2.5 py-2 text-center font-mono text-[11px] whitespace-nowrap">
                                {r.ngayYlFormatted || '—'}
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono font-bold text-[11px] whitespace-nowrap">
                                {r.startFormatted || '—'}
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono font-bold text-[11px] whitespace-nowrap">
                                {r.endFormatted || '—'}
                              </td>
                              <td className="px-2 py-2 text-center font-mono font-extrabold text-teal-800 whitespace-nowrap">
                                {r.durationMinutes}p
                              </td>
                              <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                                {formatMoneyVn(r.thanhTienBv)}
                              </td>
                              <td className="px-2.5 py-2 text-center whitespace-nowrap">
                                {isDiff ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                                    {r.conflictLabel}
                                  </span>
                                ) : isSame ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                                    {r.conflictLabel}
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    Hợp lệ
                                  </span>
                                )}
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-2 text-[11px] max-w-md whitespace-pre-line leading-relaxed',
                                  isDiff ? 'text-rose-900 font-bold' : isSame ? 'text-amber-900' : 'text-slate-400'
                                )}
                              >
                                {r.conflictNote || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {machineFilteredReport.detailRows.length > machineDetailLimit && (
                    <div className="p-3 text-center border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setMachineDetailLimit(prev => prev + 300)}
                        className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold cursor-pointer transition"
                      >
                        Xem thêm (+300 dòng) — còn {machineFilteredReport.detailRows.length - machineDetailLimit} dòng
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CÁC TAB BÁO CÁO CHẤM CÔNG (MATRIX / DAILY / SUMMARY)                  */}
      {/* ===================================================================== */}
      {viewTab !== 'setup' && viewTab !== 'dvkt' && viewTab !== 'revenue' && viewTab !== 'drug' && viewTab !== 'machine' && (
        <>
          {scopedEvents.length === 0 ? (
            scopedPatients.length > 0 ||
            scopedPatientDetails.length > 0 ||
            scopedDvktRecords.length > 0 ||
            scopedDrugRecords.length > 0 ? (
              <div className="bg-amber-50/80 rounded-2xl border border-amber-200 p-8 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <div className="space-y-1.5 max-w-2xl mx-auto">
                  <h3 className="text-base font-black text-slate-900">
                    Dữ liệu đang chọn chỉ chứa XML1 (&lt;TONG_HOP&gt;), chưa có XML2/XML3 để chấm công từng nhân viên
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Đã nạp thành công <b>{headerMoneySummary.totalHoso.toLocaleString('vi-VN')} hồ sơ</b> (Tổng tiền BV:{' '}
                    <b>{formatMoneyVn(headerMoneySummary.tongTienBv)} đ</b>), nhưng file XML1 tổng hợp không chứa thẻ{' '}
                    <code>MA_BAC_SI</code>, <code>NGUOI_THUC_HIEN</code>, <code>NGAY_YL</code>, <code>NGAY_TH_YL</code> nên
                    không tính được giờ công từng nhân sự. Nếu cần chấm công cả bệnh nhân không BHYT, vui lòng xuất từ HIS file XML kèm{' '}
                    <b>XML2/XML3</b> hoặc nạp thêm <b>Excel XML2/XML3</b>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setViewTab('revenue')}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                  >
                    <TrendingUp className="w-4 h-4" />
                    Xem Tab 6. Tổng hợp Doanh thu
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewTab('dvkt')}
                    className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                  >
                    <Coins className="w-4 h-4" />
                    Xem Tab 5. Thống kê DVKT
                  </button>
                  {scopedDrugRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewTab('drug')}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                    >
                      <Pill className="w-4 h-4" />
                      Xem Tab 7. Báo cáo Thuốc
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportPatientDetails}
                    disabled={scopedPatientDetails.length === 0 || exportingKind !== null}
                    className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition disabled:opacity-40"
                  >
                    <Download className="w-4 h-4" />
                    Tải Doanh thu chi tiết BN
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="bg-white rounded-2xl border-2 border-dashed border-teal-300 hover:border-teal-500 p-10 text-center cursor-pointer transition group"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                  <FileUp className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-slate-800">
                  Bấm để chọn 1 hoặc nhiều file XML3 & XML2 (.xlsx / .xls / .xml)
                </h3>
                <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-1.5 mt-2 inline-block">
                  Ghi chú: Có thể chọn nhiều file XML3 và XML2 cùng một lần hoặc chọn nhiều file riêng lẻ.
                </p>
                <p className="text-sm text-slate-500 mt-2 max-w-2xl mx-auto">
                  Dữ liệu chấm công sẽ tự động ghép với <b>Danh sách nhân viên</b> ({staffDirectory.length} NV đã nạp) và tính 100% theo <b>Giờ hành chính đã setup</b> (Sáng {officeCfg.morningStart}–{officeCfg.morningEnd}, Chiều {officeCfg.afternoonStart}–{officeCfg.afternoonEnd}).
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                  >
                    <FileUp className="w-4 h-4" />
                    Chọn file Excel XML2/3 hoặc XML 3176/3556 (.xlsx / .xls / .xml)
                  </button>
                </div>
              </div>
            )
          ) : (
            <>
              {/* Thẻ KPI tổng quan */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-teal-600" /> Tổng nhân sự
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1">{kpis.totalStaff}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Bác sĩ: <b>{kpis.doctorCount}</b> • NV thực hiện: <b>{kpis.performerCount}</b>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-blue-600" /> Tổng lượt ngày công
                  </div>
                  <div className="text-2xl font-black text-blue-700 mt-1">{kpis.totalWorkDays}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Trong giờ HC: <b className="text-emerald-700">{kpis.inOfficeOnlyDays}</b> • Có ngoài giờ:{' '}
                    <b className="text-amber-700">{kpis.overtimeDays}</b>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Tổng giờ trong HC
                  </div>
                  <div className="text-2xl font-black text-emerald-700 mt-1">
                    {roundHours(kpis.totalInOfficeMins).toFixed(2)} giờ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Quy đổi: <b>{formatMinutesAsHours(kpis.totalInOfficeMins)}</b> (theo giờ Setup)
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Tổng giờ ngoài HC
                  </div>
                  <div className="text-2xl font-black text-amber-700 mt-1">
                    {roundHours(kpis.totalOvertimeMins).toFixed(2)} giờ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Quy đổi: <b>{formatMinutesAsHours(kpis.totalOvertimeMins)}</b> (Sớm/Trưa/Tối/T7-CN)
                  </div>
                </div>
              </div>

              {/* Thanh lọc dữ liệu */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {report.availableMonths.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={activeMonth}
                        onChange={e => setSelectedMonth(e.target.value)}
                        className="px-3 py-1.5 bg-teal-50 border border-teal-300 text-teal-900 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
                      >
                        <option value="ALL">
                          Tất cả hồ sơ (Toàn bộ dữ liệu import)
                        </option>
                        {report.availableMonths.map(m => {
                          const [yy, mm] = m.split('-');
                          return (
                            <option key={m} value={m}>
                              Hồ sơ Tháng {mm}/{yy}
                            </option>
                          );
                        })}
                      </select>
                      {report.availableMonths.length > 1 && (
                        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setSelectedMonth('ALL')}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                              activeMonth === 'ALL'
                                ? 'bg-teal-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            )}
                          >
                            Tất cả
                          </button>
                          {report.availableMonths.map(m => {
                            const [yy, mm] = m.split('-');
                            const isActive = m === activeMonth;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setSelectedMonth(m)}
                                className={cn(
                                  'px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer',
                                  isActive
                                    ? 'bg-teal-600 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                )}
                              >
                                T{mm}/{yy}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setRoleFilter('ALL')}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer',
                        roleFilter === 'ALL' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoleFilter('BS_CHI_DINH')}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                        roleFilter === 'BS_CHI_DINH'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      BS chỉ định (YL)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoleFilter('NV_THUC_HIEN')}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer',
                        roleFilter === 'NV_THUC_HIEN'
                          ? 'bg-purple-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      NV thực hiện (TH/KQ)
                    </button>
                  </div>

                  <label className="flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyOvertime}
                      onChange={e => setOnlyOvertime(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    Chỉ xem ngoài giờ HC
                  </label>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Tìm CCHN, tên NV, bác sĩ, khoa..."
                    className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs w-60 focus:ring-2 focus:ring-teal-500 outline-none"
                  />
                </div>
              </div>

              {/* VIEW 2: MA TRẬN CHẤM CÔNG THEO NGÀY TRONG THÁNG */}
              {viewTab === 'matrix' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-extrabold text-slate-800">
                      Bảng chấm công {monthDaysInfo.titleLabel} — Di chuột vào ô ngày để xem chi tiết ca sáng/chiều & ghi chú ngoài giờ
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400 inline-block" /> Trong giờ HC
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400 inline-block" /> Có ngoài giờ (NG)
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded bg-rose-100 border border-rose-400 inline-block" /> Cuối tuần (NG)
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-800 text-white">
                          <th
                            rowSpan={2}
                            className="sticky left-0 z-20 bg-slate-800 px-2 py-2 border border-slate-700 text-center w-10"
                          >
                            STT
                          </th>
                          <th
                            rowSpan={2}
                            className="sticky left-10 z-20 bg-slate-800 px-3 py-2 border border-slate-700 text-left min-w-[230px]"
                          >
                            CCHN • Tên nhân viên / Bác sĩ
                          </th>
                          <th
                            rowSpan={2}
                            className="px-2.5 py-2 border border-slate-700 text-center min-w-[130px]"
                          >
                            Chức danh / Vai trò
                          </th>
                          <th
                            colSpan={monthDaysInfo.days.length}
                            className="px-2 py-1.5 border border-slate-700 text-center bg-slate-800 font-bold"
                          >
                            {monthDaysInfo.isMultiMonth ? 'Ngày chấm công (Đầy đủ theo hồ sơ)' : 'Ngày trong tháng'}
                          </th>
                          <th rowSpan={2} className="px-2 py-2 border border-slate-700 text-center bg-teal-800">
                            Ngày làm
                          </th>
                          <th rowSpan={2} className="px-2 py-2 border border-slate-700 text-center bg-teal-800">
                            Ngày NG
                          </th>
                          <th rowSpan={2} className="px-2 py-2 border border-slate-700 text-center bg-teal-800">
                            Giờ HC
                          </th>
                          <th rowSpan={2} className="px-2 py-2 border border-slate-700 text-center bg-teal-800">
                            Giờ NG
                          </th>
                          <th
                            rowSpan={2}
                            className="px-2.5 py-2 border border-slate-700 text-left bg-amber-800 min-w-[300px]"
                          >
                            Chi tiết ngoài giờ (Ngày • Giờ • Tên DVKT)
                          </th>
                        </tr>
                        <tr className="bg-slate-800 text-white">
                          {monthDaysInfo.days.map(d => (
                            <th
                              key={d.dateKey}
                              className={cn(
                                'px-1 py-1 border border-slate-700 text-center min-w-[56px]',
                                d.isWeekend ? 'bg-rose-900/80 text-rose-100' : 'bg-slate-800'
                              )}
                            >
                              <div className="text-[10px] font-bold opacity-90">{d.dowLabel}</div>
                              <div className="font-black text-[11px]">{d.ddMm}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSummaries.map((st, idx) => (
                          <tr key={st.staffCode} className="hover:bg-slate-50/80 border-b border-slate-200">
                            <td className="sticky left-0 z-10 bg-white px-2 py-2 border-r border-slate-200 text-center font-bold text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="sticky left-10 z-10 bg-white px-3 py-2 border-r border-slate-200">
                              <div className="font-extrabold text-slate-900 font-mono text-[11.5px]">
                                {st.staffCode}
                                {st.maNv && <span className="ml-1.5 text-[10px] text-slate-400 font-normal">({st.maNv})</span>}
                              </div>
                              {st.staffName ? (
                                <div className="text-[11.5px] text-teal-800 font-extrabold">{st.staffName}</div>
                              ) : (
                                <div className="text-[10.5px] text-slate-400 italic">(Chưa có trong DS nhân viên)</div>
                              )}
                            </td>
                            <td className="px-2 py-2 border-r border-slate-200 text-center space-y-0.5">
                              <div className="text-[11px] font-bold text-slate-800">{st.chucDanh}</div>
                              <span
                                className={cn(
                                  'inline-block px-2 py-0.5 rounded-full text-[9.5px] font-bold border',
                                  st.roles.length === 2
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : st.roles[0] === 'BS_CHI_DINH'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : st.roles[0] === 'NV_THUC_HIEN'
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : 'bg-slate-50 text-slate-500 border-slate-200'
                                )}
                              >
                                {st.roleLabel}
                              </span>
                            </td>
                            {monthDaysInfo.days.map(d => {
                              const rec = st.dailyByDate[d.dateKey];
                              if (!rec) {
                                return (
                                  <td
                                    key={d.dateKey}
                                    className={cn(
                                      'px-1 py-1.5 border-r border-slate-100 text-center text-slate-300',
                                      d.isWeekend && 'bg-slate-50'
                                    )}
                                  >
                                    —
                                  </td>
                                );
                              }
                              const tooltip = [
                                `${rec.staffCode}${rec.staffName ? ` — ${rec.staffName}` : ''} (${rec.chucDanh})`,
                                `Ngày ${rec.dateKey} (${rec.dayOfWeekLabel})`,
                                `Khung giờ: ${rec.firstTime} → ${rec.lastTime}`,
                                rec.morningRange ? `Sáng: ${rec.morningRange}` : '',
                                rec.afternoonRange ? `Chiều: ${rec.afternoonRange}` : '',
                                `Trong HC: ${formatMinutesAsHours(rec.inOfficeMinutes)} | Ngoài HC: ${formatMinutesAsHours(rec.overtimeMinutes)}`,
                                `YL: ${rec.ylCount} | TH: ${rec.thCount} | KQ: ${rec.kqCount} | HS: ${rec.hoSoCount}`,
                                rec.overtimeNotes.length > 0 ? `Ghi chú: ${rec.overtimeNotes.join('; ')}` : '',
                              ]
                                .filter(Boolean)
                                .join('\n');

                              return (
                                <td
                                  key={d.dateKey}
                                  title={tooltip}
                                  className={cn(
                                    'px-1 py-1 border-r border-slate-200 text-center leading-tight font-mono text-[10px] cursor-help',
                                    rec.statusType === 'WEEKEND_OVERTIME'
                                      ? 'bg-rose-100 text-rose-900 font-bold'
                                      : rec.hasOvertime
                                      ? 'bg-amber-100 text-amber-950 font-bold'
                                      : 'bg-emerald-100 text-emerald-900 font-semibold'
                                  )}
                                >
                                  <div>{rec.firstTime}</div>
                                  {rec.lastTime !== rec.firstTime && <div>{rec.lastTime}</div>}
                                  {rec.hasOvertime && (
                                    <div className="text-[8.5px] font-black text-rose-700 mt-0.5 leading-tight">
                                      NG {rec.overtimeRanges[0] || ''}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-2 py-2 border-l border-slate-200 text-center font-black text-slate-900 bg-teal-50/40">
                              {st.totalWorkDays}
                            </td>
                            <td className="px-2 py-2 border-l border-slate-200 text-center font-bold text-amber-700 bg-teal-50/40">
                              {st.overtimeDays}
                            </td>
                            <td className="px-2 py-2 border-l border-slate-200 text-center font-bold text-emerald-700 bg-teal-50/40">
                              {roundHours(st.inOfficeMinutes).toFixed(2)}
                            </td>
                            <td className="px-2 py-2 border-l border-slate-200 text-center font-bold text-rose-700 bg-teal-50/40">
                              {roundHours(st.overtimeMinutes).toFixed(2)}
                            </td>
                            <td className="px-2.5 py-2 border-l border-slate-200 text-[10.5px] text-amber-900 bg-amber-50/30 min-w-[300px] max-w-[460px]">
                              {st.overtimeDetailsList.length > 0 ? (
                                <div className="space-y-0.5 font-medium">
                                  {st.overtimeDetailsList.map((note, nIdx) => (
                                    <div key={nIdx} className="leading-snug whitespace-pre-line">
                                      • {note}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW 3: CHI TIẾT THEO NHÂN SỰ & NGÀY */}
              {viewTab === 'daily' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-800 text-white text-left">
                          <th className="px-2.5 py-2.5 text-center">STT</th>
                          <th className="px-2.5 py-2.5">Ngày</th>
                          <th className="px-2 py-2.5 text-center">Thứ</th>
                          <th className="px-3 py-2.5">Chứng chỉ hành nghề</th>
                          <th className="px-3 py-2.5">Tên nhân viên / Bác sĩ</th>
                          <th className="px-2.5 py-2.5 text-center">Chức danh / Vai trò</th>
                          <th className="px-2.5 py-2.5 text-center">Từ giờ → Đến giờ</th>
                          <th className="px-2.5 py-2.5 text-center">Ca sáng</th>
                          <th className="px-2.5 py-2.5 text-center">Ca chiều</th>
                          <th className="px-2 py-2.5 text-center">YL / TH / KQ</th>
                          <th className="px-2 py-2.5 text-center">Giờ HC</th>
                          <th className="px-2 py-2.5 text-center">Giờ NG</th>
                          <th className="px-3 py-2.5 min-w-[280px]">Phân loại &amp; Chi tiết ngoài giờ (Giờ • Tên DVKT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredDaily.map((rec, idx) => {
                          const [y, m, d] = rec.dateKey.split('-');
                          return (
                            <tr key={rec.key} className="hover:bg-slate-50">
                              <td className="px-2.5 py-2 text-center text-slate-500 font-bold">{idx + 1}</td>
                              <td className="px-2.5 py-2 font-mono font-bold text-slate-800 whitespace-nowrap">
                                {d}/{m}/{y}
                              </td>
                              <td className="px-2 py-2 text-center">
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded text-[10px] font-bold',
                                    rec.isWeekend ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
                                  )}
                                >
                                  {rec.dayOfWeekLabel}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-mono font-extrabold text-slate-900 whitespace-nowrap">
                                {rec.staffCode}
                              </td>
                              <td className="px-3 py-2">
                                <div className="font-extrabold text-teal-800">{rec.staffName || '—'}</div>
                                {rec.maNv && <div className="text-[10.5px] text-slate-400 font-mono">Mã NV: {rec.maNv}</div>}
                              </td>
                              <td className="px-2.5 py-2 text-center">
                                <div className="font-bold text-slate-800 text-[11px]">{rec.chucDanh}</div>
                                <span className="text-[10px] text-slate-500">{rec.roleLabel}</span>
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono font-black text-slate-900 whitespace-nowrap">
                                {rec.firstTime} → {rec.lastTime}
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono text-slate-700 whitespace-nowrap">
                                {rec.morningRange || '—'}
                              </td>
                              <td className="px-2.5 py-2 text-center font-mono text-slate-700 whitespace-nowrap">
                                {rec.afternoonRange || '—'}
                              </td>
                              <td className="px-2 py-2 text-center font-mono text-[11px] whitespace-nowrap">
                                <span className="text-blue-700 font-bold">{rec.ylCount}</span> /{' '}
                                <span className="text-purple-700 font-bold">{rec.thCount}</span> /{' '}
                                <span className="text-teal-700 font-bold">{rec.kqCount}</span>
                              </td>
                              <td className="px-2 py-2 text-center font-bold text-emerald-700 whitespace-nowrap">
                                {formatMinutesAsHours(rec.inOfficeMinutes)}
                              </td>
                              <td className="px-2 py-2 text-center font-bold text-amber-700 whitespace-nowrap">
                                {rec.overtimeMinutes > 0 ? formatMinutesAsHours(rec.overtimeMinutes) : '—'}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={cn(
                                    'inline-block px-2 py-0.5 rounded-md text-[10.5px] font-bold',
                                    rec.statusType === 'WEEKEND_OVERTIME'
                                      ? 'bg-rose-100 text-rose-800'
                                      : rec.hasOvertime
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-emerald-100 text-emerald-800'
                                  )}
                                >
                                  {rec.statusLabel}
                                </span>
                                {rec.overtimeNotes.length > 0 && (
                                  <div className="text-[11px] text-amber-900 mt-1 space-y-0.5 font-medium">
                                    {rec.overtimeNotes.map((note, nIdx) => (
                                      <div key={nIdx} className="leading-snug whitespace-pre-line">
                                        • {note}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW 4: TỔNG HỢP THEO NHÂN SỰ */}
              {viewTab === 'summary' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-teal-800 text-white text-left">
                          <th className="px-2.5 py-2.5 text-center">STT</th>
                          <th className="px-3 py-2.5">Chứng chỉ hành nghề</th>
                          <th className="px-3 py-2.5">Tên nhân viên / Bác sĩ</th>
                          <th className="px-2.5 py-2.5 text-center">Chức danh</th>
                          <th className="px-2.5 py-2.5 text-center">Vai trò (XML3)</th>
                          <th className="px-2.5 py-2.5 text-center">Tổng ngày</th>
                          <th className="px-2.5 py-2.5 text-center">Ngày HC</th>
                          <th className="px-2.5 py-2.5 text-center">Ngày có NG</th>
                          <th className="px-2.5 py-2.5 text-center">Sớm nhất → Muộn nhất</th>
                          <th className="px-2.5 py-2.5 text-center">Tổng giờ HC</th>
                          <th className="px-2.5 py-2.5 text-center">Tổng giờ NG</th>
                          <th className="px-3 py-2.5">Các ngày làm việc</th>
                          <th className="px-3 py-2.5 bg-amber-800 min-w-[280px]">Chi tiết ngoài giờ (Ngày • Giờ • Tên DVKT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredSummaries.map((st, idx) => (
                          <tr key={st.staffCode} className="hover:bg-slate-50">
                            <td className="px-2.5 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2 font-mono font-extrabold text-slate-900 whitespace-nowrap">
                              {st.staffCode}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-extrabold text-teal-800">{st.staffName || '—'}</div>
                              {st.maNv && <div className="text-[10.5px] text-slate-400 font-mono">Mã NV: {st.maNv}</div>}
                            </td>
                            <td className="px-2.5 py-2 text-center font-bold text-slate-800">{st.chucDanh}</td>
                            <td className="px-2.5 py-2 text-center">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200 whitespace-nowrap">
                                {st.roleLabel}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-center font-black text-slate-900">{st.totalWorkDays}</td>
                            <td className="px-2.5 py-2 text-center font-bold text-emerald-700">{st.inOfficeOnlyDays}</td>
                            <td className="px-2.5 py-2 text-center font-bold text-amber-700">{st.overtimeDays}</td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                              {st.earliestTime ? `${st.earliestTime} → ${st.latestTime}` : '—'}
                            </td>
                            <td className="px-2.5 py-2 text-center font-bold text-emerald-700 whitespace-nowrap">
                              {roundHours(st.inOfficeMinutes).toFixed(2)}g ({formatMinutesAsHours(st.inOfficeMinutes)})
                            </td>
                            <td className="px-2.5 py-2 text-center font-bold text-rose-700 whitespace-nowrap">
                              {roundHours(st.overtimeMinutes).toFixed(2)}g ({formatMinutesAsHours(st.overtimeMinutes)})
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-600 max-w-xs">
                              {st.workDatesList.length > 0 ? st.workDatesList.join(', ') : '—'}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-amber-900 bg-amber-50/30 min-w-[280px] max-w-md">
                              {st.overtimeDetailsList.length > 0 ? (
                                <div className="space-y-0.5 font-semibold">
                                  {st.overtimeDetailsList.map((note, nIdx) => (
                                    <div key={nIdx} className="leading-snug whitespace-pre-line">• {note}</div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Xml3176ParsedDoc, XmlStandardVersion } from '../lib/xml3176Service';
import {
  MachineCatalogItem,
  MachineScheduleStats,
  Xml3ImportedSource,
  Xml3MachineRow,
  autoAssignMachinesNoOverlap,
  buildXml3SourceFromParsedDoc,
  countMachineOverlaps,
  exportScheduledXml3For3176,
  exportScheduledXml3ForMau09,
  extractDistinctDvkts,
  loadDvktMachineMap,
  loadMachineCatalog,
  parseMachineCatalogExcel,
  parseXml3ExcelForMachineSchedule,
  saveDvktMachineMap,
  saveMachineCatalog,
} from '../lib/xml3176MachineSchedulerService';

interface MachineSchedulerModalProps {
  isOpen: boolean;
  onClose: () => void;
  doc: Xml3176ParsedDoc | null;
  exportStandard: XmlStandardVersion;
  selectedHosoIndices: number[];
  normalizeSttPerPatient: boolean;
  onApplyDirectToDoc?: (source: Xml3ImportedSource, scheduledRows: Xml3MachineRow[]) => void;
}

type ModalTab = 'MAPPING' | 'PREVIEW';
type PreviewStatusFilter = 'ALL' | 'ASSIGNED' | 'CONFLICT' | 'UNMAPPED' | 'UNCHANGED';

const PAGE_SIZE = 50;

export default function MachineSchedulerModal({
  isOpen,
  onClose,
  doc,
  exportStandard,
  selectedHosoIndices,
  normalizeSttPerPatient,
  onApplyDirectToDoc,
}: MachineSchedulerModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('MAPPING');

  // Dữ liệu XML3 đang xử lý (từ file Excel XML3 import hoặc lấy trực tiếp từ doc đang mở)
  const [source, setSource] = useState<Xml3ImportedSource | null>(null);
  const [rows, setRows] = useState<Xml3MachineRow[]>([]);
  const [scheduleStats, setScheduleStats] = useState<MachineScheduleStats | null>(null);

  // Danh mục Mã máy & bảng móc DVKT <-> nhiều Mã máy (lưu bền trên localStorage)
  const [catalog, setCatalog] = useState<MachineCatalogItem[]>(() => loadMachineCatalog());
  const [dvktMachineMap, setDvktMachineMap] = useState<Record<string, string[]>>(() =>
    loadDvktMachineMap()
  );

  // Tùy chọn
  const [preserveValidExisting, setPreserveValidExisting] = useState<boolean>(true);
  const [mau09Reason, setMau09Reason] = useState<string>('Cập nhật mã máy');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // State cho Tab 1 (Móc DVKT <-> Mã máy)
  const [selectedDvktKey, setSelectedDvktKey] = useState<string>('');
  const [dvktSearch, setDvktSearch] = useState<string>('');
  const [machineSearch, setMachineSearch] = useState<string>('');

  // State cho Tab 2 (Xem trước & kết quả sắp xếp XML3)
  const [previewFilter, setPreviewFilter] = useState<PreviewStatusFilter>('ALL');
  const [previewSearch, setPreviewSearch] = useState<string>('');
  const [previewPage, setPreviewPage] = useState<number>(1);

  const xml3ExcelInputRef = useRef<HTMLInputElement>(null);
  const machineCatalogInputRef = useRef<HTMLInputElement>(null);

  // Khi mở modal lần đầu nếu chưa có source và đã có doc -> tự nạp sẵn XML3 đang mở cho tiện
  useEffect(() => {
    if (!isOpen) return;
    if (!source && doc && doc.tables.XML3.length > 0) {
      const useSelected =
        selectedHosoIndices.length > 0 && selectedHosoIndices.length < doc.hosoFiles.length;
      const built = buildXml3SourceFromParsedDoc(doc, {
        selectedHosoIndices: useSelected ? selectedHosoIndices : undefined,
        exportStandard,
        normalizeSttPerPatient,
      });
      setSource(built);
      setRows(built.rows);
      setScheduleStats(null);
    }
  }, [isOpen, doc]);

  // Danh sách DVKT duy nhất lấy từ XML3 đang nạp (hoặc từ doc đang mở nếu chưa import file XML3)
  const dvktList = useMemo(() => {
    if (rows.length > 0) return extractDistinctDvkts(rows);
    if (doc && doc.tables.XML3.length > 0) {
      const built = buildXml3SourceFromParsedDoc(doc, { exportStandard, normalizeSttPerPatient });
      return extractDistinctDvkts(built.rows);
    }
    return [];
  }, [rows, doc, exportStandard, normalizeSttPerPatient]);

  // Tự chọn DVKT đầu tiên nếu chưa chọn
  useEffect(() => {
    if (!selectedDvktKey && dvktList.length > 0) {
      setSelectedDvktKey(dvktList[0].dvktKey);
    } else if (selectedDvktKey && dvktList.length > 0 && !dvktList.some(d => d.dvktKey === selectedDvktKey)) {
      setSelectedDvktKey(dvktList[0].dvktKey);
    }
  }, [dvktList, selectedDvktKey]);

  const filteredDvkts = useMemo(() => {
    const q = dvktSearch.trim().toLowerCase();
    if (!q) return dvktList;
    return dvktList.filter(
      d =>
        d.tenDichVu.toLowerCase().includes(q) ||
        d.maDichVu.toLowerCase().includes(q) ||
        (dvktMachineMap[d.dvktKey] || []).some(m => m.toLowerCase().includes(q))
    );
  }, [dvktList, dvktSearch, dvktMachineMap]);

  const filteredCatalog = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      m =>
        m.maMay.toLowerCase().includes(q) ||
        m.tenTb.toLowerCase().includes(q) ||
        m.kyHieu.toLowerCase().includes(q) ||
        (m.soLuuHanh || '').toLowerCase().includes(q)
    );
  }, [catalog, machineSearch]);

  const catalogByCode = useMemo(() => {
    const map = new Map<string, MachineCatalogItem>();
    for (const c of catalog) map.set(c.maMay, c);
    return map;
  }, [catalog]);

  const currentOverlapBefore = useMemo(() => countMachineOverlaps(rows, false), [rows]);
  const currentOverlapAfter = useMemo(() => countMachineOverlaps(rows, true), [rows]);

  const mappedDvktCount = useMemo(
    () => dvktList.filter(d => (dvktMachineMap[d.dvktKey] || []).length > 0).length,
    [dvktList, dvktMachineMap]
  );

  // Lọc danh sách xem trước
  const filteredPreviewRows = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    return rows.filter(r => {
      if (previewFilter !== 'ALL' && r.status !== previewFilter) return false;
      if (!q) return true;
      return (
        r.maLk.toLowerCase().includes(q) ||
        r.hoTen.toLowerCase().includes(q) ||
        r.maDichVu.toLowerCase().includes(q) ||
        r.tenDichVu.toLowerCase().includes(q) ||
        r.originalMaMay.toLowerCase().includes(q) ||
        r.assignedMaMay.toLowerCase().includes(q)
      );
    });
  }, [rows, previewFilter, previewSearch]);

  const totalPreviewPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PAGE_SIZE));
  const pagedPreviewRows = useMemo(() => {
    const safePage = Math.min(previewPage, totalPreviewPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPreviewRows.slice(start, start + PAGE_SIZE);
  }, [filteredPreviewRows, previewPage, totalPreviewPages]);

  const updateMap = (next: Record<string, string[]>) => {
    setDvktMachineMap(next);
    saveDvktMachineMap(next);
  };

  const handleImportXml3Excel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseXml3ExcelForMachineSchedule(buf, file.name);
      setSource(parsed);
      setRows(parsed.rows);
      setScheduleStats(null);
      setPreviewPage(1);
      const ov = countMachineOverlaps(parsed.rows, false);
      setStatusMsg({
        ok: true,
        text: `✅ Đã nạp "${file.name}": ${parsed.rows.length.toLocaleString()} dòng XML3 • ${extractDistinctDvkts(parsed.rows).length} loại DVKT • Hiện có ${ov.toLocaleString()} dòng trùng giờ máy.`,
      });
    } catch (err: any) {
      setStatusMsg({ ok: false, text: `❌ Lỗi đọc file Excel XML3: ${err?.message || err}` });
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadFromOpenDoc = () => {
    if (!doc || doc.tables.XML3.length === 0) {
      setStatusMsg({ ok: false, text: 'Chưa mở file XML 3176 / 3556 hoặc XML3 trống!' });
      return;
    }
    const useSelected =
      selectedHosoIndices.length > 0 && selectedHosoIndices.length < doc.hosoFiles.length;
    const built = buildXml3SourceFromParsedDoc(doc, {
      selectedHosoIndices: useSelected ? selectedHosoIndices : undefined,
      exportStandard,
      normalizeSttPerPatient,
    });
    setSource(built);
    setRows(built.rows);
    setScheduleStats(null);
    setPreviewPage(1);
    const ov = countMachineOverlaps(built.rows, false);
    setStatusMsg({
      ok: true,
      text: `✅ Đã lấy trực tiếp ${built.rows.length.toLocaleString()} dòng XML3 từ hồ sơ đang mở (${extractDistinctDvkts(built.rows).length} loại DVKT • Hiện có ${ov.toLocaleString()} dòng trùng giờ máy).`,
    });
  };

  const handleImportMachineCatalog = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const items = parseMachineCatalogExcel(buf);
      if (items.length === 0) {
        setStatusMsg({
          ok: false,
          text: '⚠️ Không tìm thấy cột MA_MAY (hoặc MA_THIET_BI / MA_TB) hợp lệ trong file Excel Danh mục Máy!',
        });
        return;
      }
      setCatalog(items);
      saveMachineCatalog(items);
      setStatusMsg({
        ok: true,
        text: `✅ Đã nạp Danh mục ${items.length.toLocaleString()} mã máy từ "${file.name}" (tự động lưu lại cho các lần sau). Hãy chọn DVKT bên trái rồi tích chọn các mã máy tương ứng bên phải!`,
      });
    } catch (err: any) {
      setStatusMsg({ ok: false, text: `❌ Lỗi đọc file Danh mục Mã máy: ${err?.message || err}` });
    } finally {
      e.target.value = '';
    }
  };

  const toggleMachineForSelectedDvkt = (maMay: string) => {
    if (!selectedDvktKey) return;
    const current = dvktMachineMap[selectedDvktKey] || [];
    const exists = current.includes(maMay);
    const nextList = exists ? current.filter(m => m !== maMay) : [...current, maMay];
    const nextMap = { ...dvktMachineMap };
    if (nextList.length === 0) delete nextMap[selectedDvktKey];
    else nextMap[selectedDvktKey] = nextList;
    updateMap(nextMap);
  };

  const selectAllFilteredMachinesForDvkt = () => {
    if (!selectedDvktKey || filteredCatalog.length === 0) return;
    const current = new Set(dvktMachineMap[selectedDvktKey] || []);
    for (const m of filteredCatalog) current.add(m.maMay);
    updateMap({ ...dvktMachineMap, [selectedDvktKey]: Array.from(current) });
  };

  const clearMachinesForDvkt = (dvktKey: string) => {
    const nextMap = { ...dvktMachineMap };
    delete nextMap[dvktKey];
    updateMap(nextMap);
  };

  const handleRunAutoSchedule = () => {
    if (rows.length === 0) {
      setStatusMsg({ ok: false, text: 'Vui lòng Import file Excel XML3 (hoặc lấy từ XML3 đang mở) trước!' });
      return;
    }
    if (mappedDvktCount === 0) {
      setStatusMsg({
        ok: false,
        text: '⚠️ Bạn chưa móc mã máy cho bất kỳ DVKT nào! Hãy vào tab "1. Móc DVKT ↔ Mã máy" để chọn mã máy cho các DVKT cần sắp xếp tự động.',
      });
      setActiveTab('MAPPING');
      return;
    }
    const res = autoAssignMachinesNoOverlap(rows, dvktMachineMap, catalog, {
      preserveValidExisting,
    });
    setRows(res.rows);
    setScheduleStats(res.stats);
    setActiveTab('PREVIEW');
    setPreviewFilter(res.stats.conflictCount > 0 ? 'CONFLICT' : 'ALL');
    setPreviewPage(1);
    const s = res.stats;
    setStatusMsg({
      ok: s.conflictCount === 0,
      text:
        s.conflictCount === 0
          ? `🎉 Sắp xếp hoàn tất! Đã đổi mã máy ${s.changedCount.toLocaleString()} dòng (giữ nguyên ${s.unchangedCount.toLocaleString()} dòng hợp lệ, bỏ qua ${s.unmappedRowsCount.toLocaleString()} dòng chưa móc máy). Trùng/chạm giờ máy: ${s.beforeOverlapCount} ➔ ${s.afterOverlapCount}!`
          : `⚠️ Đã đổi mã máy ${s.changedCount.toLocaleString()} dòng, nhưng còn ${s.conflictCount.toLocaleString()} dòng KHÔNG ĐỦ MÁY TRỐNG trong cùng khung giờ (kết thúc dịch vụ này không được chạm phút bắt đầu dịch vụ khác). Hãy bổ sung thêm máy cho DVKT.`,
    });
  };

  const handleExport3176 = () => {
    if (!source || rows.length === 0) return;
    const { fileName } = exportScheduledXml3For3176(source, rows, exportStandard);
    setStatusMsg({
      ok: true,
      text: `✅ Đã xuất "${fileName}" (chuẩn XML3 ${exportStandard}). Bạn có thể dùng nút "Import Excel → Sửa XML ${exportStandard}" để cập nhật thẳng vào XML!`,
    });
  };

  const handleExportMau09 = () => {
    if (!source || rows.length === 0) return;
    const { fileName, exportedRowCount } = exportScheduledXml3ForMau09(source, rows, {
      defaultReason: mau09Reason.trim() || 'Cập nhật mã máy',
    });
    setStatusMsg({
      ok: true,
      text: `✅ Đã xuất "${fileName}" (${exportedRowCount.toLocaleString()} dòng, chuẩn Mẫu 09/BH). Chuyển sang tab "Hồ sơ 09/BH" bấm "Import Excel → Tạo 09/BH" để lập phiếu điều chỉnh!`,
    });
  };

  const handleApplyDirect = () => {
    if (!source || rows.length === 0 || !onApplyDirectToDoc) return;
    onApplyDirectToDoc(source, rows);
    onClose();
  };

  if (!isOpen) return null;

  const selectedDvktObj = dvktList.find(d => d.dvktKey === selectedDvktKey);
  const selectedDvktMachines = selectedDvktKey ? dvktMachineMap[selectedDvktKey] || [] : [];
  const changedRowsCount = rows.filter(r => r.assignedMaMay !== r.originalMaMay).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] h-[92vh] flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-indigo-700 via-blue-700 to-teal-700 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
              <Cpu className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight">
                ĐIỀU CHỈNH &amp; SẮP XẾP MÃ MÁY TỰ ĐỘNG (XML3 — QĐ {exportStandard})
              </h3>
              <p className="text-[11px] text-blue-100">
                Móc 1 DVKT với nhiều mã máy • Chia vòng lặp tự động không chồng chéo giờ thực hiện • Xuất lại Excel chuẩn 3176/3556 &amp; Mẫu 09/BH
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-full bg-white/15">
              XML3: {rows.length.toLocaleString()} dòng
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/15">
              Danh mục máy: {catalog.length.toLocaleString()} máy
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/15">
              DVKT đã móc: {mappedDvktCount}/{dvktList.length}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full ${
                currentOverlapAfter === 0
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-amber-400 text-slate-900'
              }`}
            >
              Trùng máy: {currentOverlapBefore} ➔ {currentOverlapAfter}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 p-1 rounded-lg hover:bg-white/20 text-white cursor-pointer"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* THANH TÁC VỤ CHÍNH */}
        <div className="shrink-0 px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
          <input
            ref={xml3ExcelInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleImportXml3Excel}
          />
          <input
            ref={machineCatalogInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleImportMachineCatalog}
          />

          <button
            type="button"
            onClick={() => xml3ExcelInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold flex items-center gap-1 shadow-2xs cursor-pointer"
            title="Chọn file Excel XML3 đã xuất để xem trước và sắp xếp mã máy"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel XML3
          </button>

          {doc && doc.tables.XML3.length > 0 && (
            <button
              type="button"
              onClick={handleLoadFromOpenDoc}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              title="Nạp trực tiếp dữ liệu XML3 từ hồ sơ XML 3176/3556 đang mở"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Lấy từ XML3 đang mở
            </button>
          )}

          <button
            type="button"
            onClick={() => machineCatalogInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold flex items-center gap-1 shadow-2xs cursor-pointer"
            title="Import file Excel Danh mục Mã máy theo chuẩn cột: STT, TEN_TB, KY_HIEU, ..., MA_MAY, TU_NGAY, DEN_NGAY"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Import Danh mục Mã máy ({catalog.length})
          </button>

          <label
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-[11px] font-bold text-emerald-900 cursor-pointer select-none"
            title="Mặc định BẬT: Nếu DVKT đã gán đúng máy (thuộc nhóm máy đã móc) và không trùng/chạm giờ với ai thì GIỮ NGUYÊN; chỉ bổ sung/đổi cho các dòng thiếu, sai máy hoặc bị trùng/chạm giờ."
          >
            <input
              type="checkbox"
              checked={preserveValidExisting}
              onChange={e => setPreserveValidExisting(e.target.checked)}
              className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
            />
            Giữ nguyên dòng đúng máy &amp; không trùng
          </label>

          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleRunAutoSchedule}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white text-[11.5px] font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
            title="Tự động chia vòng lặp mã máy theo từng DVKT đã móc, đảm bảo không chồng chéo thời gian"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Tự động sắp xếp Mã máy
          </button>

          <span className="text-slate-300 mx-0.5">|</span>

          <button
            type="button"
            disabled={!source || rows.length === 0}
            onClick={handleExport3176}
            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            title={`Xuất lại file Excel XML3 chuẩn ${exportStandard} để dùng với nút "Import Excel → Sửa XML ${exportStandard}"`}
          >
            <Download className="w-3.5 h-3.5" />
            Xuất XML3 (Chuẩn {exportStandard})
          </button>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={mau09Reason}
              onChange={e => setMau09Reason(e.target.value)}
              placeholder="Lý do ĐC 09/BH"
              className="px-2 py-1 rounded-lg border border-amber-300 bg-white text-[11px] text-slate-800 w-36 outline-none focus:ring-1 focus:ring-amber-500"
              title="Lý do điều chỉnh tự điền vào cột LYDO_DIEUCHINH khi xuất Excel mẫu 09/BH"
            />
            <button
              type="button"
              disabled={!source || rows.length === 0}
              onClick={handleExportMau09}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
              title='Xuất lại file Excel XML3 theo đúng mẫu bên tab "Hồ sơ 09/BH (Điều chỉnh)"'
            >
              <Download className="w-3.5 h-3.5" />
              Xuất XML3 (Mẫu 09/BH)
            </button>
          </div>

          {doc && onApplyDirectToDoc && changedRowsCount > 0 && (
            <button
              type="button"
              onClick={handleApplyDirect}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
              title={`Cập nhật thẳng ${changedRowsCount} dòng đổi mã máy vào XML ${exportStandard} đang mở mà không cần tải rồi import lại`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Áp dụng thẳng ({changedRowsCount})
            </button>
          )}
        </div>

        {/* THÔNG BÁO TRẠNG THÁI */}
        {statusMsg && (
          <div
            className={`shrink-0 px-4 py-1.5 text-xs font-bold border-b flex items-center justify-between gap-2 ${
              statusMsg.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* SUB-TABS */}
        <div className="shrink-0 px-3 pt-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-end gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('MAPPING')}
              className={`px-3.5 py-2 text-xs font-extrabold rounded-t-lg border-t border-x flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'MAPPING'
                  ? 'bg-white text-indigo-700 border-slate-300 -mb-px pb-2.5'
                  : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              1. Bàn móc DVKT ↔ Mã máy ({mappedDvktCount}/{dvktList.length} DVKT)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PREVIEW')}
              className={`px-3.5 py-2 text-xs font-extrabold rounded-t-lg border-t border-x flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'PREVIEW'
                  ? 'bg-white text-teal-700 border-slate-300 -mb-px pb-2.5'
                  : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              2. Xem trước &amp; Kết quả sắp xếp XML3 ({rows.length.toLocaleString()} dòng)
              {changedRowsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-600 text-white">
                  Đổi {changedRowsCount}
                </span>
              )}
              {scheduleStats && scheduleStats.conflictCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white">
                  Xung đột {scheduleStats.conflictCount}
                </span>
              )}
            </button>
          </div>

          {source && (
            <span className="text-[11px] font-semibold text-slate-500 pb-1.5 truncate max-w-md">
              Nguồn XML3: <b className="text-slate-700">{source.sourceName}</b>
            </span>
          )}
        </div>

        {/* NỘI DUNG TAB 1: MÓC DVKT <-> MÃ MÁY */}
        {activeTab === 'MAPPING' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* BÊN TRÁI: DANH SÁCH DVKT TỪ XML3 */}
            <div className="lg:col-span-6 border-r border-slate-200 flex flex-col min-h-0">
              <div className="shrink-0 p-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-800">
                  Danh sách DVKT trong XML3 ({filteredDvkts.length})
                </div>
                <div className="relative w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={dvktSearch}
                    onChange={e => setDvktSearch(e.target.value)}
                    placeholder="Tìm tên / mã DVKT..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {filteredDvkts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Chưa có danh sách DVKT. Hãy bấm <b>Import Excel XML3</b> hoặc <b>Lấy từ XML3 đang mở</b>.
                  </div>
                ) : (
                  filteredDvkts.map(d => {
                    const linked = dvktMachineMap[d.dvktKey] || [];
                    const isSelected = d.dvktKey === selectedDvktKey;
                    return (
                      <div
                        key={d.dvktKey}
                        onClick={() => setSelectedDvktKey(d.dvktKey)}
                        className={`p-2.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-50/90 border-l-4 border-l-indigo-600'
                            : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate" title={d.tenDichVu}>
                              {d.tenDichVu}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span className="font-mono font-semibold text-slate-700">{d.maDichVu || '(Không mã)'}</span>
                              <span>• {d.rowCount.toLocaleString()} lượt</span>
                              {d.missingMachineCount > 0 && (
                                <span className="text-amber-700 font-bold">
                                  • Thiếu máy: {d.missingMachineCount}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-1">
                            {linked.length > 0 ? (
                              <>
                                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  {linked.length} máy
                                </span>
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    clearMachinesForDvkt(d.dvktKey);
                                  }}
                                  className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                  title="Bỏ móc tất cả máy của DVKT này (giữ nguyên mã máy cũ khi sắp xếp)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                Giữ nguyên (không sắp)
                              </span>
                            )}
                          </div>
                        </div>

                        {linked.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {linked.map(code => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-[10px] font-mono font-bold text-indigo-800"
                                title={catalogByCode.get(code)?.tenTb || code}
                              >
                                {code}
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    const nextList = linked.filter(x => x !== code);
                                    const nextMap = { ...dvktMachineMap };
                                    if (nextList.length === 0) delete nextMap[d.dvktKey];
                                    else nextMap[d.dvktKey] = nextList;
                                    updateMap(nextMap);
                                  }}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* BÊN PHẢI: CHỌN NHIỀU MÃ MÁY CHO DVKT ĐANG CHỌN */}
            <div className="lg:col-span-6 flex flex-col min-h-0 bg-slate-50/40">
              <div className="shrink-0 p-2.5 bg-indigo-50/70 border-b border-indigo-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-indigo-950 truncate">
                    {selectedDvktObj ? (
                      <>
                        Chọn nhóm mã máy cho:{' '}
                        <span className="text-indigo-700">{selectedDvktObj.tenDichVu}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-600">
                          ({selectedDvktObj.maDichVu})
                        </span>
                      </>
                    ) : (
                      'Chọn 1 DVKT bên trái để gắn nhóm mã máy'
                    )}
                  </div>
                  {selectedDvktObj && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold">
                      Đã chọn: {selectedDvktMachines.length} máy
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={machineSearch}
                      onChange={e => setMachineSearch(e.target.value)}
                      placeholder="Lọc theo tên máy (VD: châm cứu, hồng ngoại, siêu âm), ký hiệu, mã máy..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!selectedDvktKey || filteredCatalog.length === 0}
                    onClick={selectAllFilteredMachinesForDvkt}
                    className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Chọn tất cả đang lọc ({filteredCatalog.length})
                  </button>
                  <button
                    type="button"
                    disabled={!selectedDvktKey || selectedDvktMachines.length === 0}
                    onClick={() => selectedDvktKey && clearMachinesForDvkt(selectedDvktKey)}
                    className="px-2 py-1 rounded-lg bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-700 border border-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    Bỏ chọn hết
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
                {catalog.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <div className="text-xs font-bold text-slate-700">
                      Chưa có Danh mục Mã máy
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                      Bấm nút <b>Import Danh mục Mã máy</b> ở thanh trên và chọn file Excel danh mục máy của bệnh viện (các cột <code>TEN_TB</code>, <code>KY_HIEU</code>, <code>MA_MAY</code>, <code>TU_NGAY</code>, <code>DEN_NGAY</code>...).
                    </p>
                  </div>
                ) : filteredCatalog.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Không tìm thấy mã máy phù hợp từ khóa "{machineSearch}".
                  </div>
                ) : (
                  filteredCatalog.map(m => {
                    const checked = selectedDvktMachines.includes(m.maMay);
                    return (
                      <label
                        key={m.maMay}
                        className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                          checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!selectedDvktKey}
                          checked={checked}
                          onChange={() => toggleMachineForSelectedDvkt(m.maMay)}
                          className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-extrabold text-indigo-800">
                              {m.maMay}
                            </span>
                            {m.kyHieu && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {m.kyHieu}
                              </span>
                            )}
                            {(m.tuNgay || m.denNgay) && (
                              <span className="text-[10px] text-slate-500 font-mono">
                                Hiệu lực: {m.tuNgay || '...'} – {m.denNgay || 'nay'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-700 truncate" title={m.tenTb}>
                            {m.tenTb}
                            {m.soLuuHanh ? ` • SLH: ${m.soLuuHanh}` : ''}
                          </div>
                        </div>
                        {checked && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : (
          /* NỘI DUNG TAB 2: XEM TRƯỚC & KẾT QUẢ SẮP XẾP XML3 */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Bộ lọc xem trước & thống kê phân bổ máy */}
            <div className="shrink-0 p-2.5 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'ALL', label: `Tất cả (${rows.length})` },
                      {
                        id: 'ASSIGNED',
                        label: `Đã đổi mã máy (${rows.filter(r => r.status === 'ASSIGNED').length})`,
                      },
                      {
                        id: 'CONFLICT',
                        label: `Xung đột / Thiếu máy (${rows.filter(r => r.status === 'CONFLICT').length})`,
                      },
                      {
                        id: 'UNCHANGED',
                        label: `Giữ nguyên hợp lệ (${rows.filter(r => r.status === 'UNCHANGED').length})`,
                      },
                      {
                        id: 'UNMAPPED',
                        label: `Chưa móc máy (${rows.filter(r => r.status === 'UNMAPPED').length})`,
                      },
                    ] as Array<{ id: PreviewStatusFilter; label: string }>
                  ).map(btn => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        setPreviewFilter(btn.id);
                        setPreviewPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        previewFilter === btn.id
                          ? btn.id === 'CONFLICT'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-teal-600 text-white border-teal-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={e => {
                      setPreviewSearch(e.target.value);
                      setPreviewPage(1);
                    }}
                    placeholder="Tìm MA_LK, Họ tên, DVKT, Mã máy..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {scheduleStats && Object.keys(scheduleStats.machineUsageCounts).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className="font-extrabold text-slate-600">Phân bổ lượt máy:</span>
                  {(Object.entries(scheduleStats.machineUsageCounts) as Array<[string, number]>)
                    .sort((a, b) => b[1] - a[1])
                    .map(([code, cnt]) => (
                      <span
                        key={code}
                        className="px-2 py-0.5 rounded bg-white border border-teal-200 font-mono text-teal-900 font-bold"
                        title={catalogByCode.get(code)?.tenTb || code}
                      >
                        {code}: <span className="text-emerald-700">{cnt}</span>
                      </span>
                    ))}
                </div>
              )}
            </div>

            {/* BẢNG XEM TRƯỚC */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-slate-700">
                  <tr>
                    <th className="px-2 py-2 font-extrabold w-12">STT</th>
                    <th className="px-2 py-2 font-extrabold">MA_LK</th>
                    <th className="px-2 py-2 font-extrabold">Họ tên</th>
                    <th className="px-2 py-2 font-extrabold">Mã DVKT</th>
                    <th className="px-2 py-2 font-extrabold">Tên DVKT</th>
                    <th className="px-2 py-2 font-extrabold">Ngày YL</th>
                    <th className="px-2 py-2 font-extrabold">Ngày TH</th>
                    <th className="px-2 py-2 font-extrabold">Ngày KQ</th>
                    <th className="px-2 py-2 font-extrabold">Mã máy cũ</th>
                    <th className="px-2 py-2 font-extrabold">Mã máy mới</th>
                    <th className="px-2 py-2 font-extrabold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPreviewRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-xs text-slate-500">
                        Không có dòng dữ liệu nào phù hợp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    pagedPreviewRows.map(r => (
                      <tr
                        key={`${r.index}-${r.rowId || r.maLk}-${r.stt}`}
                        className={
                          r.status === 'CONFLICT'
                            ? 'bg-rose-50/80'
                            : r.status === 'ASSIGNED'
                            ? 'bg-emerald-50/40'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-2 py-1.5 font-mono text-slate-600">{r.stt || r.index + 1}</td>
                        <td className="px-2 py-1.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {r.maLk}
                        </td>
                        <td className="px-2 py-1.5 text-slate-800 whitespace-nowrap">{r.hoTen}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-700 whitespace-nowrap">
                          {r.maDichVu}
                        </td>
                        <td className="px-2 py-1.5 text-slate-900 font-medium max-w-[240px] truncate" title={r.tenDichVu}>
                          {r.tenDichVu}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                          {r.ngayYl}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-blue-700 font-semibold whitespace-nowrap">
                          {r.ngayThYl}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-blue-700 font-semibold whitespace-nowrap">
                          {r.ngayKq}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-slate-500 whitespace-nowrap">
                          {r.originalMaMay || <span className="italic text-slate-400">(trống)</span>}
                        </td>
                        <td className="px-2 py-1.5 font-mono whitespace-nowrap">
                          {r.status === 'ASSIGNED' ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-extrabold border border-emerald-300">
                              {r.assignedMaMay}
                            </span>
                          ) : r.status === 'CONFLICT' ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-extrabold border border-rose-300">
                              {r.assignedMaMay || '(xung đột)'}
                            </span>
                          ) : (
                            <span className="text-slate-700">{r.assignedMaMay || '(trống)'}</span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          {r.status === 'ASSIGNED' ? (
                            <span
                              className="inline-flex items-center gap-1 text-emerald-700 font-bold"
                              title={r.statusNote}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              {r.statusNote || 'Đã đổi máy'}
                            </span>
                          ) : r.status === 'CONFLICT' ? (
                            <span
                              className="inline-flex items-center gap-1 text-rose-700 font-bold"
                              title={r.statusNote}
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {r.statusNote || 'Xung đột giờ máy'}
                            </span>
                          ) : r.status === 'UNCHANGED' ? (
                            <span className="text-teal-700 font-semibold">Hợp lệ (giữ nguyên)</span>
                          ) : (
                            <span className="text-slate-400">Chưa móc máy</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* PHÂN TRANG */}
            <div className="shrink-0 px-3 py-2 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-semibold">
                Hiển thị {pagedPreviewRows.length} / {filteredPreviewRows.length.toLocaleString()} dòng
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewPage <= 1}
                  onClick={() => setPreviewPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded bg-white border border-slate-300 disabled:opacity-40 font-bold cursor-pointer"
                >
                  Trước
                </button>
                <span className="font-bold text-slate-700">
                  Trang {Math.min(previewPage, totalPreviewPages)} / {totalPreviewPages}
                </span>
                <button
                  type="button"
                  disabled={previewPage >= totalPreviewPages}
                  onClick={() => setPreviewPage(p => Math.min(totalPreviewPages, p + 1))}
                  className="px-2.5 py-1 rounded bg-white border border-slate-300 disabled:opacity-40 font-bold cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

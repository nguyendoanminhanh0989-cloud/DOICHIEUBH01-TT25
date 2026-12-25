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
  clearPersistedMachineSchedulerStorage,
  countMachineOverlaps,
  exportScheduledXml3For3176,
  exportScheduledXml3ForMau09,
  extractDistinctDvkts,
  isLabAllowOverlapDvkt,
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

type ModalTab = 'MAPPING' | 'PREVIEW' | 'CATALOG';
type PreviewStatusFilter = 'ALL' | 'ASSIGNED' | 'CONFLICT' | 'UNMAPPED' | 'UNCHANGED';
type DvktSortMode = 'COUNT_DESC' | 'NAME_ASC' | 'NAME_DESC' | 'CODE_ASC' | 'CODE_DESC';
type MachineSortMode = 'DEFAULT' | 'CODE_ASC' | 'CODE_DESC' | 'NAME_ASC' | 'NAME_DESC';

const compareViNatural = (a: string, b: string) =>
  (a || '').localeCompare(b || '', 'vi', { numeric: true, sensitivity: 'base' });

const sortMachineItems = (items: MachineCatalogItem[], mode: MachineSortMode): MachineCatalogItem[] => {
  if (mode === 'DEFAULT') return items;
  const copy = [...items];
  copy.sort((a, b) => {
    if (mode === 'CODE_ASC') return compareViNatural(a.maMay, b.maMay);
    if (mode === 'CODE_DESC') return compareViNatural(b.maMay, a.maMay);
    if (mode === 'NAME_ASC') return compareViNatural(a.tenTb, b.tenTb) || compareViNatural(a.maMay, b.maMay);
    return compareViNatural(b.tenTb, a.tenTb) || compareViNatural(b.maMay, a.maMay);
  });
  return copy;
};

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

  // Danh mục Mã máy & bảng móc DVKT <-> nhiều Mã máy (CHỈ giữ tạm trên RAM trong phiên, F5/đóng trang tự xóa)
  const [catalog, setCatalog] = useState<MachineCatalogItem[]>([]);
  const [dvktMachineMap, setDvktMachineMap] = useState<Record<string, string[]>>({});

  // Dọn sạch dữ liệu cũ nếu từng được lưu trước đây trên trình duyệt
  useEffect(() => {
    clearPersistedMachineSchedulerStorage();
  }, []);

  // Tùy chọn
  const [preserveValidExisting, setPreserveValidExisting] = useState<boolean>(true);
  const [mau09Reason, setMau09Reason] = useState<string>('Cập nhật mã máy');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // State cho Tab 1 (Móc DVKT <-> Mã máy)
  const [selectedDvktKey, setSelectedDvktKey] = useState<string>('');
  const [dvktSearch, setDvktSearch] = useState<string>('');
  const [dvktSort, setDvktSort] = useState<DvktSortMode>('COUNT_DESC');
  const [machineSearch, setMachineSearch] = useState<string>('');
  const [machineSort, setMachineSort] = useState<MachineSortMode>('DEFAULT');

  // State cho Tab 2 (Xem trước & kết quả sắp xếp XML3)
  const [previewFilter, setPreviewFilter] = useState<PreviewStatusFilter>('ALL');
  const [previewSearch, setPreviewSearch] = useState<string>('');
  const [previewPage, setPreviewPage] = useState<number>(1);

  // State cho Tab 3 (Danh mục Mã máy đã import)
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [catalogSort, setCatalogSort] = useState<MachineSortMode>('DEFAULT');

  const xml3ExcelInputRef = useRef<HTMLInputElement>(null);
  const machineCatalogInputRef = useRef<HTMLInputElement>(null);

  // Khi xóa hồ sơ XML đang mở -> xóa luôn nguồn XML3 nạp từ doc cũ trong modal
  useEffect(() => {
    if (!doc) {
      setSource(null);
      setRows([]);
      setScheduleStats(null);
    }
  }, [doc]);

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
    const list = !q
      ? [...dvktList]
      : dvktList.filter(
          d =>
            d.tenDichVu.toLowerCase().includes(q) ||
            d.maDichVu.toLowerCase().includes(q) ||
            (dvktMachineMap[d.dvktKey] || []).some(m => m.toLowerCase().includes(q))
        );
    list.sort((a, b) => {
      if (dvktSort === 'NAME_ASC') return compareViNatural(a.tenDichVu, b.tenDichVu) || compareViNatural(a.maDichVu, b.maDichVu);
      if (dvktSort === 'NAME_DESC') return compareViNatural(b.tenDichVu, a.tenDichVu) || compareViNatural(b.maDichVu, a.maDichVu);
      if (dvktSort === 'CODE_ASC') return compareViNatural(a.maDichVu, b.maDichVu) || compareViNatural(a.tenDichVu, b.tenDichVu);
      if (dvktSort === 'CODE_DESC') return compareViNatural(b.maDichVu, a.maDichVu) || compareViNatural(b.tenDichVu, a.tenDichVu);
      return b.rowCount - a.rowCount || compareViNatural(a.tenDichVu, b.tenDichVu);
    });
    return list;
  }, [dvktList, dvktSearch, dvktSort, dvktMachineMap]);

  const filteredCatalog = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    const list = !q
      ? catalog
      : catalog.filter(
          m =>
            m.maMay.toLowerCase().includes(q) ||
            m.tenTb.toLowerCase().includes(q) ||
            m.kyHieu.toLowerCase().includes(q) ||
            (m.soLuuHanh || '').toLowerCase().includes(q)
        );
    return sortMachineItems(list, machineSort);
  }, [catalog, machineSearch, machineSort]);

  const catalogByCode = useMemo(() => {
    const map = new Map<string, MachineCatalogItem>();
    for (const c of catalog) map.set(c.maMay, c);
    return map;
  }, [catalog]);

  const filteredCatalogTable = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = !q
      ? catalog
      : catalog.filter(
          m =>
            m.maMay.toLowerCase().includes(q) ||
            m.tenTb.toLowerCase().includes(q) ||
            m.kyHieu.toLowerCase().includes(q) ||
            (m.congTySx || '').toLowerCase().includes(q) ||
            (m.nuocSx || '').toLowerCase().includes(q) ||
            (m.namSx || '').toLowerCase().includes(q) ||
            (m.namSd || '').toLowerCase().includes(q) ||
            (m.soLuuHanh || '').toLowerCase().includes(q)
        );
    return sortMachineItems(list, catalogSort);
  }, [catalog, catalogSearch, catalogSort]);

  const dvktsByMachineCode = useMemo(() => {
    const map = new Map<string, string[]>();
    const dvktNameByKey = new Map<string, string>();
    for (const d of dvktList) dvktNameByKey.set(d.dvktKey, d.tenDichVu || d.maDichVu || d.dvktKey);
    for (const [dvktKey, codes] of Object.entries(dvktMachineMap) as Array<[string, string[]]>) {
      const label = dvktNameByKey.get(dvktKey) || dvktKey;
      for (const code of codes || []) {
        const arr = map.get(code);
        if (arr) {
          if (!arr.includes(label)) arr.push(label);
        } else {
          map.set(code, [label]);
        }
      }
    }
    return map;
  }, [dvktMachineMap, dvktList]);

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
        text: `✅ Đã nạp Danh mục ${items.length.toLocaleString()} mã máy từ "${file.name}" (chỉ giữ tạm trên RAM trong phiên, F5/đóng trang tự xóa — không lưu vào trình duyệt). Hãy chọn DVKT bên trái rồi tích chọn các mã máy tương ứng bên phải!`,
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

  const handleDeleteSingleMachine = (maMay: string) => {
    const nextCatalog = catalog.filter(m => m.maMay !== maMay);
    setCatalog(nextCatalog);
    saveMachineCatalog(nextCatalog);

    let touched = false;
    const nextMap: Record<string, string[]> = {};
    for (const [dvktKey, codes] of Object.entries(dvktMachineMap) as Array<[string, string[]]>) {
      const filtered = (codes || []).filter(c => c !== maMay);
      if (filtered.length !== (codes || []).length) touched = true;
      if (filtered.length > 0) nextMap[dvktKey] = filtered;
    }
    if (touched) updateMap(nextMap);

    setStatusMsg({
      ok: true,
      text: `🗑️ Đã xóa mã máy "${maMay}" khỏi danh mục${touched ? ' và gỡ khỏi các liên kết DVKT liên quan' : ''}.`,
    });
  };

  const handleClearAllMachineCatalog = () => {
    if (catalog.length === 0) return;
    const ok = window.confirm(
      'Xóa toàn bộ bảng Danh mục Mã máy đã import để import bảng khác? (Các liên kết DVKT ↔ Mã máy cũ cũng sẽ được đặt lại về trống)'
    );
    if (!ok) return;
    setCatalog([]);
    saveMachineCatalog([]);
    updateMap({});
    setCatalogSearch('');
    setStatusMsg({
      ok: true,
      text: '🗑️ Đã xóa toàn bộ bảng Danh mục Mã máy và đặt lại liên kết DVKT ↔ Mã máy. Bạn có thể bấm "Import Danh mục Mã máy" để nạp bảng mới.',
    });
  };

  const handleRunAutoSchedule = () => {
    if (rows.length === 0) {
      setStatusMsg({ ok: false, text: 'Vui lòng Import file Excel XML3 (hoặc lấy từ XML3 đang mở) trước!' });
      return;
    }
    if (mappedDvktCount === 0) {
      setStatusMsg({
        ok: false,
        text: '⚠️ Bạn chưa móc mã máy cho bất kỳ DVKT nào! Hãy vào tab "1. Danh mục Map Mã Máy - Dịch vụ kỹ thuật" để chọn mã máy cho các DVKT cần sắp xếp tự động.',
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

  const handleExportXml3Standard = (std: XmlStandardVersion) => {
    if (!source || rows.length === 0) return;
    const { fileName } = exportScheduledXml3For3176(source, rows, std);
    setStatusMsg({
      ok: true,
      text: `✅ Đã xuất "${fileName}" (chuẩn XML3 ${std}). Bạn có thể dùng nút "Import Excel → Sửa XML ${std}" để cập nhật thẳng vào XML!`,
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
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-200/40 text-emerald-50">
              Chỉ lưu RAM • F5 tự xóa
            </span>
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

          {catalog.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllMachineCatalog}
              className="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              title="Xóa toàn bộ bảng Danh mục Mã máy đã import để nạp bảng khác"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa bảng máy
            </button>
          )}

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
            onClick={() => handleExportXml3Standard('3176')}
            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            title='Xuất file Excel XML3 chuẩn QĐ 3176 để dùng với nút "Import Excel → Sửa XML 3176"'
          >
            <Download className="w-3.5 h-3.5" />
            Xuất XML3 (3176)
          </button>

          <button
            type="button"
            disabled={!source || rows.length === 0}
            onClick={() => handleExportXml3Standard('3556')}
            className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            title='Xuất file Excel XML3 chuẩn QĐ 3556 để dùng với nút "Import Excel → Sửa XML 3556"'
          >
            <Download className="w-3.5 h-3.5" />
            Xuất XML3 (3556)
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

          {doc && onApplyDirectToDoc && (
            <button
              type="button"
              disabled={!source || rows.length === 0 || changedRowsCount === 0}
              onClick={handleApplyDirect}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${
                changedRowsCount > 0
                  ? 'bg-slate-900 hover:bg-black text-white ring-2 ring-emerald-400/70 shadow-sm'
                  : 'bg-slate-200 text-slate-500 disabled:opacity-60 disabled:cursor-not-allowed'
              }`}
              title={
                changedRowsCount > 0
                  ? `Tự động cập nhật thẳng ${changedRowsCount} dòng đổi mã máy sang XML gốc bên ngoài (chuẩn ${exportStandard}) để xuất lại XML mới ngay — không cần xuất Excel và import ngược!`
                  : "Hãy bấm 'Tự động sắp xếp Mã máy' trước, sau đó bấm nút này để tự động cập nhật mã máy mới sang XML gốc bên ngoài mà không cần xuất Excel và import ngược"
              }
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  changedRowsCount > 0 ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              {changedRowsCount > 0
                ? `Đồng bộ sang XML gốc (${changedRowsCount} dòng)`
                : 'Đồng bộ sang XML gốc'}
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
              1. Danh mục Map Mã Máy - Dịch vụ kỹ thuật ({mappedDvktCount}/{dvktList.length} DVKT)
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
            <button
              type="button"
              onClick={() => setActiveTab('CATALOG')}
              className={`px-3.5 py-2 text-xs font-extrabold rounded-t-lg border-t border-x flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'CATALOG'
                  ? 'bg-white text-indigo-700 border-slate-300 -mb-px pb-2.5'
                  : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              3. Danh mục Mã máy đã import ({catalog.length} máy)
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
              <div className="shrink-0 p-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-800 whitespace-nowrap">
                  Danh sách DVKT trong XML3 ({filteredDvkts.length})
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="relative w-52">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={dvktSearch}
                      onChange={e => setDvktSearch(e.target.value)}
                      placeholder="Tìm tên / mã DVKT..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <select
                    value={dvktSort}
                    onChange={e => setDvktSort(e.target.value as DvktSortMode)}
                    title="Sắp xếp danh sách DVKT"
                    className="px-2 py-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="COUNT_DESC">Sắp xếp: Lượt nhiều → ít</option>
                    <option value="NAME_ASC">Tên: A → Z</option>
                    <option value="NAME_DESC">Tên: Z → A</option>
                    <option value="CODE_ASC">Mã DVKT: A → Z</option>
                    <option value="CODE_DESC">Mã DVKT: Z → A</option>
                  </select>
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
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-mono font-semibold text-slate-700">{d.maDichVu || '(Không mã)'}</span>
                              <span>• {d.rowCount.toLocaleString()} lượt</span>
                              {isLabAllowOverlapDvkt(d.maDichVu) && (
                                <span
                                  className="px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 border border-sky-300 text-[9.5px] font-bold"
                                  title="Nhóm Xét nghiệm (22./23./24.) chạy được nhiều bệnh nhân cùng lúc — cho phép trùng/chồng giờ máy"
                                >
                                  XN • cho phép trùng giờ
                                </span>
                              )}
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
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={machineSearch}
                      onChange={e => setMachineSearch(e.target.value)}
                      placeholder="Lọc theo tên máy (VD: châm cứu, hồng ngoại, siêu âm), ký hiệu, mã máy..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <select
                    value={machineSort}
                    onChange={e => setMachineSort(e.target.value as MachineSortMode)}
                    title="Sắp xếp danh sách mã máy"
                    className="px-2 py-1 text-[11px] font-bold text-indigo-900 bg-white border border-indigo-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="DEFAULT">Sắp xếp: Theo file</option>
                    <option value="NAME_ASC">Tên máy: A → Z</option>
                    <option value="NAME_DESC">Tên máy: Z → A</option>
                    <option value="CODE_ASC">Mã máy: A → Z</option>
                    <option value="CODE_DESC">Mã máy: Z → A</option>
                  </select>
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
        ) : activeTab === 'PREVIEW' ? (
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

              <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 font-medium">
                <b>Nguyên tắc không trùng/chồng giờ (theo đủ ngày + giờ <code className="font-mono font-bold">YYYYMMDDHHmm</code>):</b>{' '}
                trong trọn khoảng <code className="font-mono font-bold">[NGAY_TH_YL → NGAY_KQ]</code> (VD ngày 01/12:{' '}
                <code className="font-mono font-bold">202612010700 → 202612010720</code>, gồm cả phút{' '}
                <code className="font-mono font-bold">07:00</code> và{' '}
                <code className="font-mono font-bold">07:20</code>), máy đó không được dùng cho dịch vụ khác — ca trước cùng ngày chậm nhất{' '}
                <code className="font-mono font-bold">202612010659</code>, ca sau cùng ngày từ{' '}
                <code className="font-mono font-bold">202612010721</code> trở đi.{' '}
                <b>Cùng giờ nhưng khác ngày</b> (VD{' '}
                <code className="font-mono font-bold">202612020700 → 202612020720</code>){' '}
                <b>KHÔNG bị tính là trùng</b>.{' '}
                <span className="text-sky-900">
                  <b>Ngoại lệ nhóm Xét nghiệm</b> (<code className="font-mono font-bold">22.xxxx.xxxx</code>,{' '}
                  <code className="font-mono font-bold">23.xxxx.xxxx</code>,{' '}
                  <code className="font-mono font-bold">24.xxxx.xxxx</code>): máy chạy nhiều bệnh nhân cùng lúc nên{' '}
                  <b>được phép trùng/chồng chéo giờ</b> và vẫn chia vòng lặp đều theo nhóm máy đã map.
                </span>
              </div>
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
        ) : (
          /* NỘI DUNG TAB 3: DANH MỤC MÃ MÁY ĐÃ IMPORT */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 p-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[260px]">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={e => setCatalogSearch(e.target.value)}
                    placeholder="Tìm mã máy, tên TB, ký hiệu, hãng SX, nước SX, số lưu hành..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <select
                  value={catalogSort}
                  onChange={e => setCatalogSort(e.target.value as MachineSortMode)}
                  title="Sắp xếp bảng danh mục mã máy"
                  className="px-2 py-1.5 text-[11px] font-bold text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="DEFAULT">Sắp xếp: Theo file</option>
                  <option value="NAME_ASC">Tên TB: A → Z</option>
                  <option value="NAME_DESC">Tên TB: Z → A</option>
                  <option value="CODE_ASC">Mã máy: A → Z</option>
                  <option value="CODE_DESC">Mã máy: Z → A</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 mr-1">
                  Hiển thị {filteredCatalogTable.length.toLocaleString()} / {catalog.length.toLocaleString()} máy
                </span>
                <button
                  type="button"
                  onClick={() => machineCatalogInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                  title="Chọn file Excel danh mục mã máy mới để thay thế bảng hiện tại"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import bảng Mã máy mới
                </button>
                <button
                  type="button"
                  disabled={catalog.length === 0}
                  onClick={handleClearAllMachineCatalog}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                  title="Xóa sạch toàn bộ danh mục mã máy đã import (đặt lại luôn liên kết DVKT ↔ Mã máy)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa toàn bộ bảng Mã máy
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              {catalog.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="inline-flex w-12 h-12 rounded-2xl bg-indigo-50 items-center justify-center text-indigo-600">
                    <Cpu className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-extrabold text-slate-800">
                    Chưa có Danh mục Mã máy nào được import
                  </div>
                  <p className="text-xs text-slate-500 max-w-lg mx-auto">
                    Bấm <b>Import bảng Mã máy mới</b> và chọn file Excel danh mục máy của bệnh viện theo các cột chuẩn:{' '}
                    <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
                      STT, TEN_TB, KY_HIEU, CONGTY_SX, NUOC_SX, NAM_SX, NAM_SD, MA_MAY, SO_LUU_HANH, HD_TU, HD_DEN, TU_NGAY, DEN_NGAY
                    </code>.
                  </p>
                  <button
                    type="button"
                    onClick={() => machineCatalogInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Import bảng Mã máy mới
                  </button>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-slate-700">
                    <tr>
                      <th className="px-2 py-2 font-extrabold w-12 text-center">STT</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap">MA_MAY</th>
                      <th className="px-2 py-2 font-extrabold">TEN_TB</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap">KY_HIEU</th>
                      <th className="px-2 py-2 font-extrabold">CONGTY_SX</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap">NUOC_SX</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap text-center">NAM_SX</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap text-center">NAM_SD</th>
                      <th className="px-2 py-2 font-extrabold whitespace-nowrap">SO_LUU_HANH</th>
                      <th className="px-2 py-2 font-extrabold">DVKT đang móc</th>
                      <th className="px-2 py-2 font-extrabold w-12 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredCatalogTable.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="p-8 text-center text-xs text-slate-500">
                          Không tìm thấy mã máy phù hợp từ khóa "{catalogSearch}".
                        </td>
                      </tr>
                    ) : (
                      filteredCatalogTable.map((m, idx) => {
                        const linkedDvkts = dvktsByMachineCode.get(m.maMay) || [];
                        return (
                          <tr key={m.maMay} className="hover:bg-indigo-50/40">
                            <td className="px-2 py-1.5 font-mono text-slate-500 text-center">{idx + 1}</td>
                            <td className="px-2 py-1.5 font-mono font-extrabold text-indigo-800 whitespace-nowrap">
                              {m.maMay}
                            </td>
                            <td className="px-2 py-1.5 text-slate-900 font-medium min-w-[180px]" title={m.tenTb}>
                              {m.tenTb}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-slate-700 whitespace-nowrap">{m.kyHieu}</td>
                            <td className="px-2 py-1.5 text-slate-700 max-w-[220px]" title={m.congTySx || ''}>
                              {m.congTySx || ''}
                            </td>
                            <td className="px-2 py-1.5 text-slate-700 whitespace-nowrap">{m.nuocSx || ''}</td>
                            <td className="px-2 py-1.5 font-mono text-slate-700 text-center whitespace-nowrap">
                              {m.namSx || ''}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-slate-700 text-center whitespace-nowrap">
                              {m.namSd || ''}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-slate-700 whitespace-nowrap">
                              {m.soLuuHanh || ''}
                            </td>
                            <td className="px-2 py-1.5 min-w-[160px]">
                              {linkedDvkts.length === 0 ? (
                                <span className="text-slate-400 italic">Chưa móc</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {linkedDvkts.map(name => (
                                    <span
                                      key={name}
                                      className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-semibold truncate max-w-[200px]"
                                      title={name}
                                    >
                                      {name}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteSingleMachine(m.maMay)}
                                className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title={`Xóa mã máy ${m.maMay}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileUp, Settings, Play, Download, CheckCircle2, AlertCircle, XCircle, Search, Home, Building2, FileCode2,
  Trash2, FileText, Send, User, Check, ShieldCheck, Cpu, FileSpreadsheet, Printer, KeyRound,
  History, RotateCcw, AlertTriangle, X
} from 'lucide-react';
import { cn } from '../lib/utils';
import { buildKskXml, parseKskXmlToRecords, signKskXmlByt2Steps } from '../lib/kskXmlBuilder';
import { createKskHoSoRecord, buildNormalKskDefaults } from '../lib/kskRecord';
import { buildKskExportAoa, buildKskClsExportAoa, KSK_EXCEL_TEMPLATES, CLS_EXCEL_TEMPLATE } from '../lib/kskExcelTemplates';
import type { KskType } from '../lib/kskSchemas';
import KskConfigModal, { KskConfig } from './KskConfigModal';
import ConfigModal from './ConfigModal';
import KySoModal from './KySoModal';
import KskDynamicForm from './forms/KskDynamicForm';
import { type HoSoRecord } from '../lib/signAndSubmitService';
import { loadLocalEmrhubConfig, loadLocalEmrhubConfigSync } from '../lib/emrhubService';
import { exportKskToWord, printKskPaper } from '../lib/kskWordExporter';
import { getSessionCache, getSessionSync, setSessionCache, setSessionSync } from '../lib/sessionCache';

const KSK_DELETED_HISTORY_KEY = 'ksk_deleted_history_v1';

interface KskDeletedBatch {
  id: string;
  deletedAt: string;
  reason: string;
  records: HoSoRecord[];
}

function loadKskDeletedHistory(): KskDeletedBatch[] {
  try {
    const raw = localStorage.getItem(KSK_DELETED_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveKskDeletedHistory(list: KskDeletedBatch[]) {
  let trimmed = list.slice(0, 15);
  while (trimmed.length >= 0) {
    try {
      localStorage.setItem(KSK_DELETED_HISTORY_KEY, JSON.stringify(trimmed));
      return;
    } catch {
      if (trimmed.length === 0) break;
      trimmed = trimmed.slice(0, -1);
    }
  }
}



export default function KhamSucKhoe({ onGoHome }: { onGoHome: () => void }) {
  const [records, setRecords] = useState<HoSoRecord[]>(() =>
    getSessionSync<HoSoRecord[]>('ksk_records_v1', [])
  );
  const [waitingRecords, setWaitingRecords] = useState<HoSoRecord[]>(() =>
    getSessionSync<HoSoRecord[]>('ksk_waiting_records_v1', [])
  );
  const [fileName, setFileName] = useState(() => getSessionSync('ksk_file_name_v1', ''));
  const [activeTab, setActiveTab] = useState<'upload' | 'preview'>(() =>
    getSessionSync<'upload' | 'preview'>('ksk_active_tab_v1', 'upload')
  );
  const [cacheHydrated, setCacheHydrated] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isSmartCaConfigOpen, setIsSmartCaConfigOpen] = useState(false);
  const [config, setConfig] = useState<KskConfig | null>(null);
  
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [kySoMode, setKySoMode] = useState<'sign' | 'submit' | 'sign_then_submit' | 'submit_unsigned' | null>(null);
  const [kySoCustomRecords, setKySoCustomRecords] = useState<HoSoRecord[] | null>(null);
  
  const [showKskForm, setShowKskForm] = useState<{
    type: KskType;
    recordId?: string;
    waitingId?: string;
    initialData?: any;
  } | null>(null);

  useEffect(() => {
    const syncCfg = loadLocalEmrhubConfigSync();
    if (syncCfg) {
      setConfig(syncCfg);
    }
    let mounted = true;
    loadLocalEmrhubConfig()
      .then(storedCfg => {
        if (mounted && storedCfg) setConfig(storedCfg);
      })
      .catch(() => {});
    Promise.all([
      getSessionCache<HoSoRecord[]>('ksk_records_v1'),
      getSessionCache<HoSoRecord[]>('ksk_waiting_records_v1'),
    ])
      .then(([cachedRecs, cachedWaiting]) => {
        if (!mounted) return;
        if (Array.isArray(cachedRecs) && cachedRecs.length > 0) setRecords(cachedRecs);
        if (Array.isArray(cachedWaiting) && cachedWaiting.length > 0) setWaitingRecords(cachedWaiting);
      })
      .finally(() => {
        if (mounted) setCacheHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!cacheHydrated) return;
    setSessionCache('ksk_records_v1', records).catch(() => {});
    setSessionCache('ksk_waiting_records_v1', waitingRecords).catch(() => {});
    setSessionSync('ksk_file_name_v1', fileName);
    setSessionSync('ksk_active_tab_v1', activeTab);
  }, [cacheHydrated, records, waitingRecords, fileName, activeTab]);
  
  const processExcelFile = (
    file: File,
    templateLabel: string = 'AUTO',
    opts?: { append?: boolean; openPaperAfterImport?: boolean; toWaitingList?: boolean }
  ) => {
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary' });

      // Đọc thêm sheet DM_CanLamSang / CLS Người lớn / CLS 6-18T (nếu có) để gắn kết quả CLS vào đúng bệnh nhân (theo cả MA_LK, SO_CCCD và HO_TEN)
      const clsByMaLk = new Map<string, any[]>();
      const clsByCccd = new Map<string, any[]>();
      const clsByName = new Map<string, any[]>();
      const clsSheetNames = wb.SheetNames.filter(n => {
        const l = n.toLowerCase();
        return l.includes('canlamsang') || l.startsWith('cls ') || l.includes('cls_');
      });
      clsSheetNames.forEach(clsSheetName => {
        const wsCls = wb.Sheets[clsSheetName];
        if (!wsCls) return;
        const clsRaw = XLSX.utils.sheet_to_json(wsCls, { header: 1, defval: '' }) as any[][];
        if (clsRaw.length < 2) return;

        // Tự động nhận diện cấu trúc cột sheet CLS (cả mẫu DM_CanLamSang 9 cột và mẫu CLS Người lớn / CLS 6-18T 18 cột của KSK_ToanDan.exe)
        let headerIdx = 0;
        for (let rIdx = 0; rIdx < Math.min(clsRaw.length, 6); rIdx++) {
          const rowStr = clsRaw[rIdx].map(c => String(c || '').toLowerCase()).join('|');
          if (rowStr.includes('mã dịch vụ') || rowStr.includes('ma_dich_vu') || rowStr.includes('dv cận lâm sàng')) {
            headerIdx = rIdx;
            break;
          }
        }
        const hRow = clsRaw[headerIdx].map(c => String(c || '').trim().toLowerCase());
        const is2062ClsFormat = hRow.some(h => h.includes('mã liên kết') || h.includes('ma_lk') || h.includes('stt dịch vụ'));

        const startRow = is2062ClsFormat ? headerIdx + 1 : Math.max(headerIdx + 1, 2);
        clsRaw.slice(startRow).forEach(cRow => {
          let maLk = '';
          let hoTen = '';
          let soCccd = '';
          let maDichVu = '';
          let maChiSo = '';
          let tenChiSo = '';
          let donViDo = '';
          let giaTri = '';
          let moTa = '';
          let ketLuan = '';
          let ckdt = '';

          if (is2062ClsFormat) {
            // Cấu trúc KSK_ToanDan.exe: [0]STT, [1]STT CLS, [2]Mã liên kết, [3]Họ và tên, [4]Ngày sinh, [5]Giới tính, [6]CCCD, [7]Ngày vào, [8]Trạng thái, [9]STT DV, [10]Mã DV, [11]Mã chỉ số, [12]Tên chỉ số, [13]Giá trị, [14]Đơn vị đo, [15]Mô tả, [16]Kết luận, [17]Người thực hiện
            maLk = String(cRow[2] ?? '').trim();
            hoTen = String(cRow[3] ?? '').trim();
            soCccd = String(cRow[6] ?? '').trim();
            maDichVu = String(cRow[10] ?? '').trim();
            maChiSo = String(cRow[11] ?? '').trim();
            tenChiSo = String(cRow[12] ?? '').trim();
            giaTri = String(cRow[13] ?? '').trim();
            donViDo = String(cRow[14] ?? '').trim();
            moTa = String(cRow[15] ?? '').trim();
            ketLuan = String(cRow[16] ?? '').trim();
            ckdt = String(cRow[17] ?? '').trim();
          } else {
            hoTen = String(cRow[1] ?? '').trim();
            soCccd = String(cRow[2] ?? '').trim();
            const col3 = String(cRow[3] ?? '').trim();
            const col4 = String(cRow[4] ?? '').trim();
            donViDo = String(cRow[5] ?? '').trim();
            giaTri = String(cRow[6] ?? '').trim();
            moTa = String(cRow[7] ?? '').trim();
            ketLuan = String(cRow[8] ?? '').trim();
            maDichVu = col4 || col3;
            maChiSo = col4 || col3;
            tenChiSo = col3;
          }

          if (maDichVu === '(Không có CLS)' || (!maLk && !hoTen && !soCccd) || (!giaTri && !moTa && !ketLuan && !maDichVu && !maChiSo)) {
            return;
          }
          const item = {
            MA_DICH_VU: maDichVu || maChiSo,
            MA_CHI_SO: maChiSo || maDichVu,
            TEN_CHI_SO: tenChiSo,
            DON_VI_DO: donViDo,
            GIA_TRI: giaTri,
            MO_TA: moTa,
            KET_LUAN: ketLuan,
            CKDT_KET_QUA_CLS: ckdt,
          };
          if (maLk) {
            const list = clsByMaLk.get(maLk) || [];
            list.push(item);
            clsByMaLk.set(maLk, list);
          }
          if (soCccd) {
            const list = clsByCccd.get(soCccd) || [];
            list.push(item);
            clsByCccd.set(soCccd, list);
          }
          if (hoTen) {
            const keyName = hoTen.toUpperCase();
            const list = clsByName.get(keyName) || [];
            list.push(item);
            clsByName.set(keyName, list);
          }
        });
      });

      // Hàm nhận diện loại KskType từ tên sheet hoặc các cột trong sheet (hỗ trợ cả mẫu Excel gốc và mẫu KSK_ToanDan.exe QĐ 2062/QĐ-BYT)
      const detectKskTypeFromSheet = (sheetName: string, keys: any[]): KskType => {
        if (templateLabel === 'Trên 18') return 'Adult';
        if (templateLabel === 'Từ 6-18') return 'Minor';
        if (templateLabel === 'Dưới 6') return 'ChildUnder';
        const lower = sheetName.toLowerCase();
        if (
          lower.includes('duoi 6') ||
          lower.includes('dưới 6') ||
          lower.includes('treduoi6') ||
          lower.includes('109 chỉ tiêu') ||
          lower.includes('109 ct') ||
          (lower.includes('duoi') && !lower.includes('18'))
        ) {
          return 'ChildUnder';
        }
        if (
          lower.includes('tu6denduoi18') ||
          lower.includes('87 ct') ||
          lower.includes('87 chỉ tiêu') ||
          (lower.includes('6') && (lower.includes('18') || lower.includes('duoi') || lower.includes('dưới')))
        ) {
          return 'Minor';
        }
        if (
          lower.includes('trên 18') ||
          lower.includes('tren 18') ||
          lower.includes('nguoilon') ||
          lower.includes('người lớn') ||
          lower.includes('123 chỉ tiêu')
        ) {
          return 'Adult';
        }
        const keySet = new Set(keys.map(k => String(k || '').trim()));
        if (keySet.has('SINH_NON') || keySet.has('VONG_DAU') || keySet.has('MOI_QUAN_HE_VOI_TRE')) return 'ChildUnder';
        if (keySet.has('NHI_KHOA_TUAN_HOAN') || keySet.has('SAN_KHOA') || keySet.has('HO_TEN_NGH') || keySet.has('NGUOI_GIAM_HO')) return 'Minor';
        return 'Adult';
      };

      // Tìm danh sách các sheet cần đọc
      let targetSheets: string[] = [];
      if (templateLabel !== 'AUTO') {
        const matched = wb.SheetNames.find(n => {
          const lower = n.toLowerCase();
          if (templateLabel === 'Trên 18') return lower.includes('trên 18') || lower.includes('tren 18') || lower.includes('nguoilon') || lower.includes('người lớn') || (n.includes('18') && !n.includes('Duoi') && !lower.includes('dưới'));
          if (templateLabel === 'Từ 6-18') return lower.includes('tu6denduoi18') || lower.includes('87 ct') || (n.includes('6') && (n.includes('18') || n.includes('Duoi') || lower.includes('dưới')));
          if (templateLabel === 'Dưới 6') return lower.includes('duoi 6') || lower.includes('dưới 6') || lower.includes('treduoi6') || lower.includes('109 chỉ tiêu') || (n.includes('Duoi') && !n.includes('18'));
          return false;
        });
        if (matched) targetSheets = [matched];
      }

      if (targetSheets.length === 0) {
        // Tự động tìm mọi sheet dữ liệu KSK hợp lệ trong file Excel
        targetSheets = wb.SheetNames.filter(n => {
          const lower = n.toLowerCase();
          if (lower.includes('canlamsang') || lower.startsWith('cls ') || lower.includes('cls_') || lower.includes('danhmuc') || lower.includes('dm_') || lower.includes('huongdan')) {
            return false;
          }
          return (
            lower.includes('18') ||
            lower.includes('duoi 6') ||
            lower.includes('dưới 6') ||
            lower.includes('nguoilon') ||
            lower.includes('người lớn') ||
            lower.includes('treduoi6') ||
            lower.includes('tu6denduoi18') ||
            lower.includes('chỉ tiêu') ||
            lower.includes('ksk') ||
            wb.SheetNames.length === 1
          );
        });
        if (targetSheets.length === 0 && wb.SheetNames.length > 0) {
          targetSheets = [wb.SheetNames[0]];
        }
      }

      const allParsedRecords: HoSoRecord[] = [];

      targetSheets.forEach(sheetName => {
        const ws = wb.Sheets[sheetName];
        if (!ws) return;
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
        if (rawData.length <= 1) return;

        // Tự động tìm dòng chứa mã trường (MA_CSKCB / HO_TEN / SO_CCCD) trong 5 dòng đầu (hỗ trợ cả file xuất từ KSK_ToanDan.exe có tiêu đề ở dòng 1-3)
        let keyRowIdx = 1;
        for (let rIdx = 0; rIdx < Math.min(rawData.length, 6); rIdx++) {
          const rowCells = (rawData[rIdx] || []).map((c: any) => String(c || '').trim().toUpperCase());
          const hasCode = rowCells.some((c: string) =>
            ['MA_CSKCB', 'HO_TEN', 'HOTEN', 'HO_VA_TEN', 'SO_CCCD', 'MA_LK'].includes(c) ||
            c.includes('(MÃ: HO_TEN)') ||
            c.includes('(MÃ: MA_CSKCB)')
          );
          if (hasCode) {
            keyRowIdx = rIdx;
            break;
          }
        }
        const keys = rawData[keyRowIdx] || [];
        const headerRow0 = rawData[Math.max(0, keyRowIdx - 1)] || rawData[0] || [];
        const hasValidKeys = keys.some((c: any) => {
          const s = String(c || '').trim().toUpperCase();
          return (
            ['MA_CSKCB', 'HO_TEN', 'HOTEN', 'HO_VA_TEN', 'SO_CCCD', 'NGAY_SINH', 'MA_LK', 'HỌ VÀ TÊN'].includes(s) ||
            s.includes('HO_TEN') ||
            s.includes('MA_CSKCB')
          );
        });
        if (!hasValidKeys) return;

        // Tìm cột Họ tên dự phòng từ dòng tiêu đề tiếng Việt nếu cột mã bị khuyết
        const fallbackHoTenColIdx = keys.findIndex((k: any, idx: number) => {
          const ks = String(k || '').trim().toUpperCase();
          const h0 = String(headerRow0[idx] || '').trim().toLowerCase();
          return (
            ks === 'HO_TEN' ||
            ks === 'HOTEN' ||
            ks === 'HO_VA_TEN' ||
            (h0.includes('họ và tên') && !h0.includes('giám hộ') && !h0.includes('kết luận')) ||
            (h0.includes('họ tên') && !h0.includes('giám hộ') && !h0.includes('kết luận'))
          );
        });

        const kskType = detectKskTypeFromSheet(sheetName, keys);

        const dataRows = rawData.slice(keyRowIdx + 1).filter(row => {
          if (!row.some(cell => cell !== '' && cell !== null && cell !== undefined)) return false;
          const c0 = String(row[0] ?? '').trim().toLowerCase();
          const c1 = String(row[1] ?? '').trim().toLowerCase();
          const c4 = String(row[4] ?? '').trim().toLowerCase();
          if (c0 === 'số thứ tự' || c1.includes('ghi mã cơ sở') || c4.includes('nhập họ tên')) return false;
          return true;
        });

        dataRows.forEach((row, index) => {
          const obj: any = {};
          let seenDienThoai = false;
          keys.forEach((rawKey: string, i: number) => {
            const k = String(rawKey || '').trim();
            if (!k) return;
            if (k === 'DIEN_THOAI') {
              if (!seenDienThoai) {
                seenDienThoai = true;
                obj['DIEN_THOAI'] = row[i];
              } else if (row[i] !== '' && row[i] !== undefined) {
                obj['DIEN_THOAI_NGH'] = row[i];
                if (!obj['DIEN_THOAI']) obj['DIEN_THOAI'] = row[i];
              }
              return;
            }
            obj[k] = row[i];
          });

          if (!obj.HO_TEN && fallbackHoTenColIdx >= 0 && row[fallbackHoTenColIdx]) {
            obj.HO_TEN = row[fallbackHoTenColIdx];
          }

          const maLkKey = String(obj.MA_LK || obj['Lượt khám'] || '').trim();
          const cccdKey = String(obj.SO_CCCD || obj['Mã định danh (CCCD)'] || obj['Mã định danh'] || '').trim();
          const nameKey = String(obj.HO_TEN || obj['Họ và tên'] || obj['Ho va ten'] || '').trim().toUpperCase();
          const matchedCls =
            (maLkKey && clsByMaLk.get(maLkKey)) ||
            (cccdKey && clsByCccd.get(cccdKey)) ||
            (nameKey && clsByName.get(nameKey));
          if (matchedCls && matchedCls.length > 0) {
            obj.CLS = matchedCls;
            obj.HAS_CLS = '1';
          }

          allParsedRecords.push(
            createKskHoSoRecord(obj, kskType, { id: `${Date.now()}_${sheetName}_${index}`, source: 'excel' })
          );
        });
      });

      if (allParsedRecords.length > 0) {
        if (opts?.toWaitingList) {
          setWaitingRecords(prev => (opts?.append ? [...prev, ...allParsedRecords] : allParsedRecords));
          const first = allParsedRecords[0];
          setShowKskForm({
            type: ((first as any).kskType || first.rawData?.TYPE || 'Adult') as KskType,
            waitingId: first.id,
            recordId: undefined,
            initialData: first.rawData,
          });
          return;
        }

        setRecords(prev => {
          const next = opts?.append ? [...prev, ...allParsedRecords] : allParsedRecords;
          setSelectedIds(new Set(next.map(r => r.id)));
          return next;
        });
        setActiveTab('preview');
        if (opts?.openPaperAfterImport) {
          const first = allParsedRecords[0];
          setShowKskForm({
            type: ((first as any).kskType || first.rawData?.TYPE || 'Adult') as KskType,
            recordId: first.id,
            initialData: first.rawData,
          });
        }
      } else {
        alert('Không tìm thấy dòng dữ liệu Khám sức khỏe hợp lệ trong file Excel đã chọn. Vui lòng kiểm tra file theo đúng mẫu Excel (.xlsm/.xlsx).');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleImportXmlFiles = async (e: React.ChangeEvent<HTMLInputElement>, append = true) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const imported: HoSoRecord[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const text = await f.text();
        const parsedList = parseKskXmlToRecords(text);
        parsedList.forEach((item, idx) => {
          const rec = createKskHoSoRecord(item.rawData, item.type, {
            id: `xml_${Date.now()}_${i}_${idx}`,
            source: 'excel',
          });
          if (item.rawData.CKS_NGUOI_KET_LUAN || item.rawData.CKS_BENH_VIEN) {
            rec.trangThai = 'SIGNED';
            rec.xmlContent = text;
            rec.signatureBase64 = item.rawData.CKS_BENH_VIEN || item.rawData.CKS_NGUOI_KET_LUAN;
          }
          imported.push(rec);
        });
      } catch {}
    }
    if (imported.length > 0) {
      setFileName(files.length === 1 ? files[0].name : `${files.length} file XML KSK`);
      setRecords(prev => {
        const next = append ? [...prev, ...imported] : imported;
        setSelectedIds(new Set(next.map(r => r.id)));
        return next;
      });
      setActiveTab('preview');
    } else {
      alert('Không tìm thấy hồ sơ Khám sức khỏe (<KHAMSUCKHOE>) hợp lệ trong file XML đã chọn.');
    }
    e.target.value = '';
  };

  /** Ký số 2 bước chuẩn QĐ 2062/QĐ-BYT (Bác sĩ kết luận + Cơ sở KCB) trực tiếp giống [F10] Ký số của KSK_ToanDan.exe */
  const handleQuickSign2StepsByt = async (signAll = false) => {
    if (records.length === 0) return;
    const targetIds = signAll
      ? new Set(records.map(r => r.id))
      : selectedIds.size > 0
      ? selectedIds
      : new Set(records.map(r => r.id));
    if (signAll) setSelectedIds(targetIds);

    const { getOrgConfig } = await import('../lib/signAndSubmitService');
    const org = getOrgConfig();
    const updated: HoSoRecord[] = [];

    for (const r of records) {
      if (!targetIds.has(r.id)) {
        updated.push(r);
        continue;
      }
      const kType = ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType;
      const freshXml = buildKskXml(
        [{ ...r.rawData, TYPE: kType }],
        r.rawData?.MA_CSKCB || r.rawData?.MA_GTIN_CSKCB || org.ma_cskcb || '00000'
      );
      const signed = await signKskXmlByt2Steps(freshXml, {
        doctorName: r.rawData?.NGUOI_KET_LUAN || r.nguoiKy || 'BS. Trưởng khoa Khám bệnh',
        orgName: org.ten_cskcb || r.rawData?.MA_CSKCB || org.ma_cskcb || 'CƠ SỞ KHÁM CHỮA BỆNH',
        maCskcb: r.rawData?.MA_CSKCB || org.ma_cskcb,
      });
      updated.push({
        ...r,
        trangThai: 'SIGNED',
        xmlContent: signed.signedXml,
        signatureBase64: signed.cksBenhVien,
        rawData: {
          ...r.rawData,
          CKS_NGUOI_KET_LUAN: signed.cksNguoiKetLuan,
          CKS_BENH_VIEN: signed.cksBenhVien,
        },
        errorMessage: undefined,
      });
    }
    setRecords(updated);
  };

  /** Đặt nhanh giá trị Bình thường (Chuẩn QĐ 2062/QĐ-BYT) cho các hồ sơ đang chọn */
  const handleBatchSetNormal = () => {
    if (records.length === 0) return;
    const targetIds = selectedIds.size > 0 ? selectedIds : new Set(records.map(r => r.id));
    setRecords(prev =>
      prev.map(r => {
        if (!targetIds.has(r.id)) return r;
        const kType = ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType;
        const filled = buildNormalKskDefaults(kType, r.rawData);
        return createKskHoSoRecord(filled, kType, { id: r.id, source: (r as any).kskSource || 'excel' });
      })
    );
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    templateLabel: string = 'AUTO',
    opts?: { append?: boolean; openPaperAfterImport?: boolean; toWaitingList?: boolean }
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processExcelFile(file, templateLabel, opts);
    e.target.value = '';
  };

  /** Bước 2: Chuyển danh sách Excel thành XML chuẩn 12 file con hàng loạt & cho phép tải về */
  const handleConvertBatchToXml = (alsoDownload: boolean = false) => {
    if (records.length === 0) return;
    const targetIds = selectedIds.size > 0 ? selectedIds : new Set(records.map(r => r.id));
    let convertedCount = 0;
    const updatedRecords = records.map(r => {
      if (!targetIds.has(r.id)) return r;
      convertedCount++;
      const kType = ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType;
      return createKskHoSoRecord(r.rawData, kType, { id: r.id, source: r.source || 'excel' });
    });
    setRecords(updatedRecords);
    setSelectedIds(targetIds);
    if (alsoDownload) {
      const selectedList = updatedRecords.filter(r => targetIds.has(r.id));
      const rawDataArray = selectedList.map(r => r.rawData);
      const xmlStr = buildKskXml(rawDataArray, rawDataArray[0]?.MA_GTIN_CSKCB || rawDataArray[0]?.MA_CSKCB || '00000');
      const blob = new Blob([xmlStr], { type: 'application/xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KSK_BATCH_${rawDataArray[0]?.MA_CSKCB || 'XML'}_${selectedList.length}HS_${new Date().getTime()}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      alert(`Đã chuyển đổi & chuẩn hóa thành công ${convertedCount} hồ sơ từ Excel sang cấu trúc XML 12 bảng chuẩn Bộ Y Tế! Bạn có thể bấm "Bước 3: Ký số hàng loạt" hoặc "Bước 4: Đẩy cổng API".`);
    }
  };

  const handleExportXML = () => {
    if (records.length === 0) return;
    const selectedRecords = records.filter(r => selectedIds.has(r.id));
    if (selectedRecords.length === 0) {
      alert('Vui lòng chọn ít nhất 1 bản ghi để xuất XML');
      return;
    }
    const rawDataArray = selectedRecords.map(r => r.rawData);
    const xmlStr =
      selectedRecords.length === 1 && selectedRecords[0].trangThai === 'SIGNED' && selectedRecords[0].xmlContent?.includes('<KHAMSUCKHOE')
        ? selectedRecords[0].xmlContent
        : buildKskXml(rawDataArray, rawDataArray[0]?.MA_GTIN_CSKCB || rawDataArray[0]?.MA_CSKCB || '00000');
    const blob = new Blob([xmlStr], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KSK_${rawDataArray[0]?.MA_CSKCB || 'XML'}_${new Date().getTime()}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadSingleXml = (r: HoSoRecord) => {
    const xmlStr =
      r.trangThai === 'SIGNED' && r.xmlContent?.includes('<KHAMSUCKHOE')
        ? r.xmlContent
        : buildKskXml([r.rawData], r.rawData?.MA_GTIN_CSKCB || r.rawData?.MA_CSKCB || '00000');
    const blob = new Blob([xmlStr], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KSK_${(r.rawData?.HO_TEN || r.hoTen || 'HOSO').replace(/\s+/g, '_')}_${r.rawData?.SO_CCCD || r.id}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const hasValidEmrhubConfig = (): boolean => {
    const cfg = loadLocalEmrhubConfigSync() || config;
    return Boolean(cfg?.senderId && cfg?.password && cfg?.privateKey);
  };

  const openPushUnsignedModal = (targets: HoSoRecord[]) => {
    if (targets.length === 0) {
      alert('Vui lòng chọn ít nhất 1 hồ sơ để đẩy XML qua API.');
      return;
    }
    if (!hasValidEmrhubConfig()) {
      alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
      setIsConfigOpen(true);
      return;
    }
    setKySoCustomRecords(targets);
    setKySoMode('submit_unsigned');
  };

  const handleExportExcel = () => {
    if (records.length === 0) return;
    const selectedRecords = records.filter(r => selectedIds.has(r.id));
    if (selectedRecords.length === 0) {
      alert('Vui lòng chọn ít nhất 1 bản ghi để xuất Excel');
      return;
    }

    const wb = XLSX.utils.book_new();

    const grouped = {
      'Adult': selectedRecords.filter(r => r.kskType === 'Adult'),
      'Minor': selectedRecords.filter(r => r.kskType === 'Minor'),
      'ChildUnder': selectedRecords.filter(r => r.kskType === 'ChildUnder'),
    };

    // Xuất đúng 100% cột của mẫu quy định, cột nào chưa có dữ liệu thì để trống (không bỏ cột)
    (['Adult', 'Minor', 'ChildUnder'] as const).forEach(tp => {
      const group = grouped[tp];
      if (group.length === 0) return;
      const aoa = buildKskExportAoa(tp, group.map(r => r.rawData || {}));
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, KSK_EXCEL_TEMPLATES[tp].sheetName);
    });

    const clsAoa = buildKskClsExportAoa(selectedRecords.map(r => r.rawData || {}));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(clsAoa), CLS_EXCEL_TEMPLATE.sheetName);

    XLSX.writeFile(wb, `Export_KSK_${new Date().getTime()}.xlsx`);
  };

  const handleKySoComplete = (updated: HoSoRecord[]) => {
    setRecords(prev => {
      const map = new Map(prev.map(r => [r.id, r]));
      updated.forEach(r => map.set(r.id, r));
      return Array.from(map.values());
    });
  };

  const [deletedHistory, setDeletedHistory] = useState<KskDeletedBatch[]>(() => loadKskDeletedHistory());
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'single' | 'selected' | 'all';
    ids: string[];
    label: string;
  } | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [undoToast, setUndoToast] = useState<{ batchId: string; count: number; reason: string } | null>(null);

  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 10000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  const totalDeletedCount = deletedHistory.reduce((acc, b) => acc + (b.records?.length || 0), 0);

  const updateDeletedHistory = (updater: (prev: KskDeletedBatch[]) => KskDeletedBatch[]) => {
    setDeletedHistory(prev => {
      const next = updater(prev);
      saveKskDeletedHistory(next);
      return next;
    });
  };

  const executeDeleteRecords = (idsToDelete: string[], reason: string, clearAll = false) => {
    if (!idsToDelete || idsToDelete.length === 0) return;
    const idSet = new Set(idsToDelete);
    const toRemove = records.filter(r => idSet.has(r.id));
    if (toRemove.length === 0) return;

    const batchId = `del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const batch: KskDeletedBatch = {
      id: batchId,
      deletedAt: new Date().toLocaleString('vi-VN'),
      reason,
      records: toRemove,
    };
    updateDeletedHistory(prev => [batch, ...prev].slice(0, 15));

    const remaining = records.filter(r => !idSet.has(r.id));
    setRecords(remaining);
    setSelectedIds(prev => {
      const next = new Set(prev);
      idsToDelete.forEach(id => next.delete(id));
      return next;
    });
    if (clearAll && remaining.length === 0) {
      setFileName('');
      setActiveTab('upload');
    }
    if (showKskForm?.recordId && idSet.has(showKskForm.recordId)) {
      if (remaining.length > 0) {
        const nextRec = remaining[0];
        setShowKskForm({
          type: ((nextRec as any).kskType || nextRec.rawData?.TYPE || showKskForm.type) as KskType,
          recordId: nextRec.id,
          initialData: nextRec.rawData,
        });
      } else {
        setShowKskForm({
          type: showKskForm.type,
          recordId: undefined,
          waitingId: undefined,
          initialData: {},
        });
      }
    }
    setUndoToast({ batchId, count: toRemove.length, reason });
  };

  const requestDeleteRecords = (
    idsToDelete: string[],
    kind: 'single' | 'selected' | 'all',
    label?: string
  ) => {
    if (!idsToDelete || idsToDelete.length === 0) return;
    const defaultLabel =
      kind === 'all'
        ? `TOÀN BỘ ${idsToDelete.length} hồ sơ trong danh sách`
        : kind === 'selected'
          ? `${idsToDelete.length} hồ sơ đang tích chọn`
          : label || 'hồ sơ này';
    setDeleteConfirm({
      kind,
      ids: idsToDelete,
      label: label || defaultLabel,
    });
  };

  const restoreBatch = (batchId: string, singleRecordId?: string) => {
    const batch = deletedHistory.find(b => b.id === batchId);
    if (!batch) return;
    const toRestore = singleRecordId
      ? batch.records.filter(r => r.id === singleRecordId)
      : batch.records;
    if (toRestore.length === 0) return;

    setRecords(prev => {
      const existingIds = new Set(prev.map(r => r.id));
      const additions = toRestore.filter(r => !existingIds.has(r.id));
      return [...prev, ...additions];
    });
    setSelectedIds(prev => new Set([...Array.from(prev), ...toRestore.map(r => r.id)]));
    setActiveTab('preview');

    updateDeletedHistory(prev =>
      prev
        .map(b =>
          b.id !== batchId
            ? b
            : {
                ...b,
                records: singleRecordId ? b.records.filter(r => r.id !== singleRecordId) : [],
              }
        )
        .filter(b => b.records.length > 0)
    );
    if (undoToast?.batchId === batchId && !singleRecordId) {
      setUndoToast(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === records.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(records.map(r => r.id)));
    }
  };

  const selectedRecords = records.filter(r => selectedIds.has(r.id));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-emerald-200">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <button 
              onClick={onGoHome}
              className="flex items-center gap-2 text-slate-500 hover:text-emerald-600 transition-colors font-semibold bg-slate-100 hover:bg-emerald-50 px-3 py-1.5 rounded-lg"
            >
              <Home className="w-4 h-4" />
              Trang Chủ
            </button>
            <div className="w-px h-6 bg-slate-200" />
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <FileCode2 className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-black text-slate-800 leading-tight">KHÁM SỨC KHỎE (EMRHUB)</h1>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Hỗ trợ 3 biểu mẫu XML</p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsSmartCaConfigOpen(true)}
              className="px-3.5 py-2 rounded-xl text-sm font-bold bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 flex items-center gap-2 cursor-pointer transition-colors"
              title="Cài đặt Chữ ký số VNPT SmartCA (Lấy CKS & Serial) và USB Token"
            >
              <KeyRound className="w-4 h-4" />
              Cài đặt Ký số (SmartCA / Token)
            </button>
            <button 
              onClick={() => setIsConfigOpen(true)}
              className="px-3.5 py-2 rounded-xl text-sm font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition-colors"
              title="Cấu hình tài khoản liên thông API EMRHUB (Mã GLN sender_id, mật khẩu, Private Key)"
            >
              <Settings className="w-4 h-4" />
              Cấu hình API EMRHUB
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6">
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('upload')}
            className={cn(
              'px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer',
              activeTab === 'upload'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            )}
          >
            Nhập file Excel (.xlsm/.xlsx)
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            disabled={records.length === 0}
            className={cn(
              'px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer',
              activeTab === 'preview'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200',
              records.length === 0 && 'opacity-50 cursor-not-allowed'
            )}
          >
            Dữ liệu & Xử lý ({records.length})
          </button>

          {/* Nút Import Excel nhanh luôn hiển thị ở mọi màn hình */}
          <label
            className="px-4 py-2 rounded-lg text-sm font-bold transition-all bg-teal-600 text-white hover:bg-teal-700 flex items-center gap-2 shadow-xs cursor-pointer"
            title="Chọn file Excel (.xlsm/.xlsx) theo mẫu để tự động nhận diện và nạp danh sách"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Import Excel (.xlsm/.xlsx)
            <input
              type="file"
              className="hidden"
              accept=".xlsx,.xlsm"
              onChange={(e) => handleFileUpload(e, 'AUTO')}
            />
          </label>

          {/* Nút Import XML KSK (đọc cả 3 mẫu Adult, ChildUnder, Minor từ KSK_ToanDan.exe hoặc hệ thống) */}
          <label
            className="px-4 py-2 rounded-lg text-sm font-bold transition-all bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-2 shadow-xs cursor-pointer"
            title="Đọc 1 hoặc nhiều file XML Khám sức khỏe (QĐ 2062/QĐ-BYT) vào danh sách"
          >
            <FileCode2 className="w-4 h-4" />
            Đọc File XML KSK
            <input
              type="file"
              className="hidden"
              accept=".xml"
              multiple
              onChange={(e) => handleImportXmlFiles(e, true)}
            />
          </label>

          <label
            className="px-4 py-2 rounded-lg text-sm font-bold transition-all bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-2 shadow-xs cursor-pointer"
            title="Import danh sách bệnh nhân đợi khám (chỉ cần thông tin hành chính theo mẫu Excel) vào cột bên trái để kích chọn khám từng ca"
          >
            <User className="w-4 h-4" />
            Import DS Đợi Khám (Cột trái)
            <input
              type="file"
              className="hidden"
              accept=".xlsx,.xlsm"
              onChange={(e) => handleFileUpload(e, 'AUTO', { toWaitingList: true })}
            />
          </label>

          <div className="flex-1" />

          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className={cn(
              'px-3 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer border',
              totalDeletedCount > 0
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 shadow-2xs'
                : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
            )}
            title="Xem lịch sử các ca KSK đã xóa và khôi phục lại nếu lỡ tay xóa"
          >
            <History className="w-4 h-4" />
            Lịch sử xóa / Khôi phục ({totalDeletedCount})
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowKskForm({ type: 'Adult' })}
              className="px-3.5 py-2 rounded-lg text-sm font-bold transition-all bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Mẫu 03 (Trên 18 tuổi)
            </button>
            <button
              onClick={() => setShowKskForm({ type: 'Minor' })}
              className="px-3.5 py-2 rounded-lg text-sm font-bold transition-all bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Mẫu 02 (6 - 18 tuổi)
            </button>
            <button
              onClick={() => setShowKskForm({ type: 'ChildUnder' })}
              className="px-3.5 py-2 rounded-lg text-sm font-bold transition-all bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Mẫu 01 (Dưới 6 tuổi)
            </button>
          </div>
        </div>

        {activeTab === 'upload' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm max-w-4xl mx-auto mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  Import dữ liệu Khám sức khỏe từ File Excel (.xlsm / .xlsx)
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Quy trình chuẩn: <b>1. Import Excel</b> ➔ <b>2. Chuyển thành XML (hoặc In hàng loạt theo Mẫu KSK)</b> ➔ <b>3. Ký số hàng loạt</b> ➔ <b>4. Đẩy cổng API EMRHUB</b>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-sm flex items-center gap-2 shadow-sm cursor-pointer">
                  <User className="w-4 h-4" />
                  Import DS Bệnh Nhân Đợi Khám (Cột Trái Mẫu KSK)
                  <input
                    type="file"
                    className="hidden"
                    accept=".xlsx,.xlsm"
                    onChange={(e) => handleFileUpload(e, 'AUTO', { toWaitingList: true })}
                  />
                </label>
                <label className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-sm flex items-center gap-2 shadow-sm cursor-pointer">
                  <FileSpreadsheet className="w-4 h-4" />
                  Import File Excel Đầy Đủ (.xlsm/.xlsx)
                  <input
                    type="file"
                    className="hidden"
                    accept=".xlsx,.xlsm"
                    onChange={(e) => handleFileUpload(e, 'AUTO')}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { label: 'Trên 18', sub: 'Mẫu số 03 (Từ đủ 18 tuổi trở lên)', file: 'Import_KSK_Tren 18.xlsm' },
                { label: 'Từ 6-18', sub: 'Mẫu số 02 (Từ 06 đến dưới 18 tuổi)', file: 'Import_KSK_6 den Duoi 18.xlsm' },
                { label: 'Dưới 6', sub: 'Mẫu số 01 (Trẻ em dưới 06 tuổi)', file: 'Import_KSK_Duoi 6.xlsm' }
              ].map((tpl, idx) => (
                <div key={idx} className="flex flex-col gap-2">
                  <label className="border-2 border-dashed border-slate-300 rounded-xl p-6 flex flex-col items-center justify-center text-slate-600 cursor-pointer hover:bg-emerald-50/40 hover:border-emerald-500 hover:text-emerald-700 transition-all text-center flex-1">
                    <FileUp className="w-9 h-9 mb-2 text-emerald-600" />
                    <span className="font-bold text-base">Import Excel Mẫu {tpl.label}</span>
                    <span className="text-xs mt-1 text-slate-500">{tpl.sub}</span>
                    <span className="mt-3 px-3 py-1 bg-slate-100 rounded-full text-xs font-semibold text-slate-700">
                      Chọn file .xlsm / .xlsx
                    </span>
                    <input type="file" className="hidden" accept=".xlsx,.xlsm" onChange={(e) => handleFileUpload(e, tpl.label)} />
                  </label>
                  <a href={`/templates/${tpl.file}`} download className="flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-200">
                    <Download className="w-4 h-4" /> Tải file Excel mẫu gốc {tpl.label}
                  </a>
                </div>
              ))}
            </div>
            {fileName && (
              <div className="mt-4 p-3 bg-emerald-50 text-emerald-700 rounded-lg font-medium text-sm flex items-center justify-between">
                <span>Đã nạp: <b>{fileName}</b></span>
                <span className="text-xs bg-emerald-100 px-2 py-1 rounded-md font-bold">{records.length} hồ sơ</span>
              </div>
            )}
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-180px)]">
            {/* THANH QUY TRÌNH 4 BƯỚC: IMPORT EXCEL -> CHUYỂN XML -> KÝ SỐ HÀNG LOẠT -> ĐẨY CỔNG API + IN HÀNG LOẠT */}
            <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                {/* Bước 1 */}
                <div className="bg-white border border-teal-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs">
                  <div>
                    <div className="text-[11px] font-black uppercase text-teal-600">Bước 1: Dữ liệu Excel</div>
                    <div className="text-xs font-bold text-slate-700">Đã nạp {records.length} hồ sơ</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <label className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer">
                      <FileUp className="w-3.5 h-3.5" /> Import mới
                      <input type="file" className="hidden" accept=".xlsx,.xlsm" onChange={(e) => handleFileUpload(e, 'AUTO')} />
                    </label>
                    <label
                      className="px-2 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-bold cursor-pointer"
                      title="Nạp nối tiếp thêm file Excel vào danh sách hiện tại"
                    >
                      + Thêm file
                      <input type="file" className="hidden" accept=".xlsx,.xlsm" onChange={(e) => handleFileUpload(e, 'AUTO', { append: true })} />
                    </label>
                  </div>
                </div>

                {/* Bước 2 */}
                <div className="bg-white border border-blue-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs">
                  <div>
                    <div className="text-[11px] font-black uppercase text-blue-600">Bước 2: Chuyển thành XML</div>
                    <div className="text-xs font-bold text-slate-700">Chuẩn 12 bảng BYT ({selectedIds.size} chọn)</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleConvertBatchToXml(false)}
                      disabled={selectedIds.size === 0}
                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Chuyển toàn bộ danh sách Excel đã chọn sang cấu trúc XML chuẩn Bộ Y Tế"
                    >
                      <FileCode2 className="w-3.5 h-3.5" /> Chuyển XML
                    </button>
                    <button
                      onClick={handleExportXML}
                      disabled={selectedIds.size === 0}
                      className="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Tải file XML của danh sách đã chọn về máy"
                    >
                      <Download className="w-3.5 h-3.5" /> Tải XML
                    </button>
                  </div>
                </div>

                {/* Bước 3 */}
                <div className="bg-white border border-indigo-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs">
                  <div>
                    <div className="text-[11px] font-black uppercase text-indigo-600">Bước 3: Ký số XML (Token / SmartCA)</div>
                    <div className="text-xs font-bold text-slate-700">
                      Đã ký XML: {records.filter(r => r.trangThai === 'SIGNED' || r.trangThai === 'SUBMITTED').length}/{records.length}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleQuickSign2StepsByt(false)}
                      disabled={selectedIds.size === 0}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Ký số 2 bước chuẩn QĐ 2062/QĐ-BYT (Bác sĩ kết luận + Cơ sở KCB) ngay lập tức giống [F10] Ký số của KSK_ToanDan.exe"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Ký 2 bước BYT ({selectedIds.size})
                    </button>
                    <button
                      onClick={() => {
                        if (selectedIds.size === 0) {
                          alert('Vui lòng chọn ít nhất 1 hồ sơ để ký số XML.');
                          return;
                        }
                        setKySoCustomRecords(null);
                        setKySoMode('sign');
                      }}
                      disabled={selectedIds.size === 0}
                      className="px-2 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                      title="Mở bảng chọn USB Token / VNPT SmartCA / Ký 2 bước BYT"
                    >
                      Token / SmartCA
                    </button>
                  </div>
                </div>

                {/* Bước 4 */}
                <div className="bg-white border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between gap-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-black uppercase text-emerald-600">Bước 4: Gửi XML qua API</div>
                    <div className="text-xs font-bold text-slate-700">
                      Đã gửi: {records.filter(r => r.trangThai === 'SUBMITTED').length}/{records.length}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => {
                        if (selectedIds.size === 0) {
                          alert('Vui lòng chọn hồ sơ đã ký ở Bước 3 để đẩy XML qua API.');
                          return;
                        }
                        if (!hasValidEmrhubConfig()) {
                          alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
                          setIsConfigOpen(true);
                          return;
                        }
                        const signedTargets = records.filter(r => selectedIds.has(r.id) && r.trangThai === 'SIGNED');
                        if (signedTargets.length === 0) {
                          alert('Các hồ sơ đang chọn chưa được ký số! Hãy ký trước ở Bước 3, hoặc dùng "Ký & Đẩy API" / "Đẩy không cần ký".');
                          return;
                        }
                        setKySoCustomRecords(signedTargets);
                        setKySoMode('submit');
                      }}
                      disabled={selectedIds.size === 0}
                      className="px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Đẩy XML các hồ sơ đã ký số ở Bước 3 qua API EMRHUB"
                    >
                      <Send className="w-3.5 h-3.5" /> Đẩy XML đã ký
                    </button>
                    <button
                      onClick={() => {
                        if (selectedIds.size === 0) {
                          alert('Vui lòng chọn ít nhất 1 hồ sơ để Ký & Đẩy API.');
                          return;
                        }
                        if (!hasValidEmrhubConfig()) {
                          alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
                          setIsConfigOpen(true);
                          return;
                        }
                        setKySoCustomRecords(null);
                        setKySoMode('sign_then_submit');
                      }}
                      disabled={selectedIds.size === 0}
                      className="px-2 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Ký số XML (USB Token / SmartCA / 2 bước BYT) rồi đẩy thẳng qua API EMRHUB"
                    >
                      <Play className="w-3 h-3" /> Ký &amp; Đẩy API
                    </button>
                    <button
                      onClick={() => openPushUnsignedModal(records.filter(r => selectedIds.has(r.id)))}
                      disabled={selectedIds.size === 0}
                      className="px-2 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      title="Đẩy thẳng XML hồ sơ KSK qua API EMRHUB mà không cần ký số XML trước"
                    >
                      <Send className="w-3.5 h-3.5" /> Đẩy không cần ký
                    </button>
                  </div>
                </div>
              </div>

              {/* Thanh công cụ Kiểm tra trên Mẫu KSK & In hàng loạt theo mẫu quy định */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-slate-800">Danh sách hồ sơ ({records.length})</h3>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md">
                    Đã chọn: {selectedIds.size} hồ sơ
                  </span>
                  {fileName && (
                    <span className="text-xs text-slate-500 font-medium">
                      File nguồn: <b>{fileName}</b>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleBatchSetNormal}
                    disabled={records.length === 0}
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-xs hover:bg-emerald-700 flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                    title="Điền nhanh các chỉ tiêu Khám lâm sàng / Thể lực / Tiền sử đang trống thành 'Bình thường' theo chuẩn QĐ 2062/QĐ-BYT"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Đặt Bình thường (Chuẩn 2062)
                  </button>

                  <button
                    onClick={() => {
                      const first = records.find(r => selectedIds.has(r.id)) || records[0];
                      if (!first) return;
                      setShowKskForm({
                        type: ((first as any).kskType || first.rawData?.TYPE || 'Adult') as KskType,
                        recordId: first.id,
                        initialData: first.rawData,
                      });
                    }}
                    disabled={records.length === 0}
                    className="px-3.5 py-1.5 bg-teal-600 text-white rounded-lg font-bold text-xs hover:bg-teal-700 flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                    title="Mở tờ giấy Mẫu KSK Phụ lục XXIV để kiểm tra và chỉnh sửa từng hồ sơ trong danh sách Excel"
                  >
                    <FileText className="w-4 h-4" />
                    Xem & Sửa trên Mẫu KSK ({records.length} hồ sơ)
                  </button>

                  <button
                    onClick={() => {
                      const targets = records.filter(r => selectedIds.has(r.id));
                      if (targets.length === 0) return;
                      printKskPaper(
                        targets.map(r => ({
                          rawData: r.rawData,
                          type: ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType,
                        }))
                      );
                    }}
                    disabled={selectedIds.size === 0}
                    className="px-3.5 py-1.5 bg-amber-600 text-white rounded-lg font-bold text-xs hover:bg-amber-700 flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                    title="In hàng loạt toàn bộ các hồ sơ đã chọn theo đúng Mẫu KSK quy định (Mẫu 01, 02, 03 - khổ A4)"
                  >
                    <Printer className="w-4 h-4" />
                    In Hàng Loạt theo Mẫu KSK ({selectedIds.size} phiếu A4)
                  </button>

                  <button
                    onClick={() => {
                      const targets = records.filter(r => selectedIds.has(r.id));
                      if (targets.length === 0) return;
                      exportKskToWord(
                        targets.map(r => ({
                          rawData: r.rawData,
                          type: ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType,
                        }))
                      );
                    }}
                    disabled={selectedIds.size === 0}
                    className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-lg font-bold text-xs hover:bg-indigo-700 flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                    title="Xuất các hồ sơ đã chọn ra file Word (.doc) đúng loại mẫu Phụ lục XXIV (Mẫu 01, 02, 03)"
                  >
                    <FileText className="w-4 h-4" />
                    Xuất Word Hàng Loạt ({selectedIds.size})
                  </button>

                  <button
                    onClick={handleExportExcel}
                    disabled={selectedIds.size === 0}
                    className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg font-bold text-xs hover:bg-emerald-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Xuất lại Excel
                  </button>

                  <button
                    onClick={() => {
                      if (selectedIds.size === 0) return;
                      requestDeleteRecords(Array.from(selectedIds), 'selected');
                    }}
                    disabled={selectedIds.size === 0}
                    className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold text-xs hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="Chỉ xóa các hồ sơ đang tích chọn"
                  >
                    <Trash2 className="w-4 h-4" />
                    Xóa đã chọn ({selectedIds.size})
                  </button>

                  <button
                    onClick={() => {
                      if (records.length === 0) return;
                      requestDeleteRecords(records.map(r => r.id), 'all');
                    }}
                    className="px-3 py-1.5 bg-rose-600 text-white border border-rose-700 rounded-lg font-bold text-xs hover:bg-rose-700 flex items-center gap-1.5 cursor-pointer"
                    title="Xóa toàn bộ tất cả hồ sơ trong danh sách hiện tại"
                  >
                    <Trash2 className="w-4 h-4" />
                    Xóa toàn bộ DS
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowHistoryModal(true)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer border',
                      totalDeletedCount > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    )}
                    title="Xem lịch sử các ca đã xóa để khôi phục lại"
                  >
                    <History className="w-4 h-4" />
                    Lịch sử ({totalDeletedCount})
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-0">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 shadow-sm">
                    <th className="p-3 border-b border-r w-10 text-center">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-300 w-4 h-4 text-emerald-600"
                        checked={selectedIds.size === records.length && records.length > 0}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="p-3 border-b border-r font-semibold w-12 text-center">STT</th>
                    <th className="p-3 border-b border-r font-semibold w-64">Thao tác (Mẫu / XML / Đẩy API)</th>
                    <th className="p-3 border-b border-r font-semibold">Trạng thái XML</th>
                    <th className="p-3 border-b border-r font-semibold">Họ tên</th>
                    <th className="p-3 border-b border-r font-semibold text-center">Năm sinh</th>
                    <th className="p-3 border-b border-r font-semibold">Mẫu KSK</th>
                    <th className="p-3 border-b border-r font-semibold">Mã CSKCB</th>
                    <th className="p-3 border-b border-r font-semibold">CCCD</th>
                    <th className="p-3 border-b border-r font-semibold">Giới tính</th>
                    <th className="p-3 border-b border-r font-semibold">Ngày vào</th>
                    <th className="p-3 border-b font-semibold w-48">Lỗi & Thông báo</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, idx) => {
                    const rowType = ((r as any).kskType || (r.rawData.TYPE as KskType) || 'Adult') as KskType;
                    const mauBadge =
                      rowType === 'ChildUnder'
                        ? 'Mẫu 01 (<6T)'
                        : rowType === 'Minor'
                        ? 'Mẫu 02 (6-18T)'
                        : 'Mẫu 03 (≥18T)';
                    const rawNs = String(r.rawData.NGAY_SINH || '').trim();
                    const namSinh = rawNs.match(/^(\d{4})/)?.[1] || rawNs.match(/(\d{4})$/)?.[1] || rawNs || '---';
                    return (
                    <tr 
                      key={r.id} 
                      className={cn("hover:bg-slate-50 cursor-pointer", selectedIds.has(r.id) && "bg-emerald-50/50", (r as any).kskErrors?.length > 0 && "bg-rose-50/30")}
                      onClick={() => toggleSelect(r.id)}
                    >
                      <td className="p-3 border-b border-r text-center" onClick={(e) => e.stopPropagation()}>
                        <input 
                          type="checkbox" 
                          className="rounded border-slate-300 w-4 h-4 text-emerald-600"
                          checked={selectedIds.has(r.id)}
                          onChange={() => toggleSelect(r.id)}
                        />
                      </td>
                      <td className="p-3 border-b border-r text-center font-mono font-bold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="p-3 border-b border-r text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setShowKskForm({ type: rowType, recordId: r.id, initialData: r.rawData })}
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded text-xs font-bold border border-emerald-200 transition-colors cursor-pointer"
                            title="Mở biểu mẫu Phụ lục XXIV để xem & chỉnh sửa trực tiếp"
                          >
                            Mẫu KSK / Sửa
                          </button>
                          <button
                            onClick={() => printKskPaper([{ rawData: r.rawData, type: rowType }])}
                            title="In phiếu Khám sức khỏe này (A4)"
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded text-xs font-semibold border border-amber-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" /> In
                          </button>
                          <button
                            onClick={() => exportKskToWord([{ rawData: r.rawData, type: rowType }])}
                            title="Xuất phiếu Khám sức khỏe ra Word (.doc) theo đúng mẫu Phụ lục XXIV"
                            className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-xs font-semibold border border-indigo-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" /> Word
                          </button>
                          <button
                            onClick={() => handleDownloadSingleXml(r)}
                            title="Tải XML của bản ghi này"
                            className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 hover:text-blue-700 rounded text-xs font-semibold border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" /> XML
                          </button>
                          <button
                            onClick={() => {
                              if (!hasValidEmrhubConfig()) {
                                alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
                                setIsConfigOpen(true);
                                return;
                              }
                              setKySoCustomRecords([r]);
                              setKySoMode('sign_then_submit');
                            }}
                            title="Ký số XML và đẩy hồ sơ này qua API EMRHUB"
                            className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-xs font-semibold border border-indigo-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" /> Ký &amp; Đẩy
                          </button>
                          <button
                            onClick={() => {
                              if (r.trangThai === 'SIGNED') {
                                if (!hasValidEmrhubConfig()) {
                                  alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
                                  setIsConfigOpen(true);
                                  return;
                                }
                                setKySoCustomRecords([r]);
                                setKySoMode('submit');
                              } else {
                                openPushUnsignedModal([r]);
                              }
                            }}
                            title={
                              r.trangThai === 'SIGNED'
                                ? 'Đẩy XML đã ký hồ sơ này qua API EMRHUB'
                                : 'Đẩy thẳng XML hồ sơ này qua API EMRHUB (không cần ký)'
                            }
                            className={cn(
                              'px-2 py-1 rounded text-xs font-semibold border transition-colors flex items-center gap-1 cursor-pointer',
                              r.trangThai === 'SIGNED'
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                            )}
                          >
                            <Send className="w-3 h-3" /> Đẩy API
                          </button>
                          <button
                            onClick={() => {
                              const name = r.rawData?.HO_TEN || r.hoTen || 'hồ sơ này';
                              requestDeleteRecords([r.id], 'single', name);
                            }}
                            title="Xóa hồ sơ này"
                            className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded text-xs font-semibold border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="p-3 border-b border-r">
                        {r.trangThai === 'SUBMITTED' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-teal-100 text-teal-800 text-xs font-bold border border-teal-300">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Đã gửi XML
                          </span>
                        ) : r.trangThai === 'SIGNED' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200">
                            <ShieldCheck className="w-3.5 h-3.5" /> Đã ký số XML
                          </span>
                        ) : r.trangThai === 'SIGN_FAILED' || r.trangThai === 'SUBMIT_FAILED' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200">
                            <XCircle className="w-3.5 h-3.5" /> Lỗi xử lý
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200">
                            <FileCode2 className="w-3.5 h-3.5" /> Chưa ký XML
                          </span>
                        )}
                      </td>
                      <td className="p-3 border-b border-r font-bold text-slate-900">{r.rawData.HO_TEN}</td>
                      <td className="p-3 border-b border-r text-center font-mono font-bold text-slate-700">{namSinh}</td>
                      <td className="p-3 border-b border-r text-xs font-bold text-slate-700">{mauBadge}</td>
                      <td className="p-3 border-b border-r">{r.rawData.MA_CSKCB}</td>
                      <td className="p-3 border-b border-r">{r.rawData.SO_CCCD}</td>
                      <td className="p-3 border-b border-r text-center">{r.rawData.GIOI_TINH === '1' ? 'Nam' : r.rawData.GIOI_TINH === '2' ? 'Nữ' : r.rawData.GIOI_TINH}</td>
                      <td className="p-3 border-b border-r font-mono text-xs">{r.rawData.NGAY_VAO}</td>
                      <td className="p-3 border-b text-xs">
                        {(r as any).kskErrors && (r as any).kskErrors.length > 0 ? (
                          <div className="flex flex-col gap-1 text-rose-600 font-medium">
                            {(r as any).kskErrors.map((err: string, eIdx: number) => (
                              <div key={eIdx} className="flex items-start gap-1"><AlertCircle className="w-3 h-3 mt-0.5 shrink-0"/> {err}</div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-emerald-600 font-medium flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Hợp lệ</span>
                        )}
                        {r.errorMessage && <div className="text-rose-600 font-bold mt-1">Lỗi: {r.errorMessage}</div>}
                        {r.trangThai === 'SUBMITTED' && <div className="text-emerald-600 font-bold mt-1">Đã đẩy EMRHUB</div>}
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <KskConfigModal 
        isOpen={isConfigOpen} 
        onClose={() => setIsConfigOpen(false)} 
        onSave={(newConfig) => setConfig(newConfig)} 
      />

      {isSmartCaConfigOpen && (
        <ConfigModal
          initialTab="smartca"
          onClose={() => setIsSmartCaConfigOpen(false)}
        />
      )}

      {kySoMode && (
        <KySoModal
          records={kySoCustomRecords || selectedRecords}
          mode={kySoMode}
          onClose={() => {
            setKySoMode(null);
            setKySoCustomRecords(null);
          }}
          onComplete={handleKySoComplete}
          onOpenEmrhubConfig={() => setIsConfigOpen(true)}
        />
      )}

      {showKskForm && (
        <KskDynamicForm
          type={showKskForm.type}
          initialData={showKskForm.initialData}
          waitingRecords={waitingRecords}
          currentWaitingId={showKskForm.waitingId}
          onImportWaitingExcelFile={(file) => {
            processExcelFile(file, 'AUTO', { toWaitingList: true });
          }}
          onSelectWaitingRecord={(waitingRec) => {
            const wType = ((waitingRec as any).kskType || waitingRec.rawData?.TYPE || showKskForm.type || 'Adult') as KskType;
            setShowKskForm({
              type: wType,
              waitingId: waitingRec.id,
              recordId: undefined,
              initialData: waitingRec.rawData,
            });
          }}
          allRecords={records}
          currentRecordId={showKskForm.recordId}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onToggleSelectAll={toggleSelectAll}
          onImportExcelFile={(file) => {
            processExcelFile(file, 'AUTO', { openPaperAfterImport: true });
          }}
          onStartNewCase={(preserveOrgData) => {
            setShowKskForm({
              type: showKskForm.type,
              recordId: undefined,
              waitingId: undefined,
              initialData: preserveOrgData || {},
            });
          }}
          onSaveCaseWithSignChoice={async (data, signXmlNow) => {
            let savedRecord = createKskHoSoRecord(data, showKskForm.type, {
              id: showKskForm.recordId,
              source: 'manual',
            });
            savedRecord = { ...savedRecord, trangThai: 'DRAFT' };

            // 1. Đẩy ca vừa hoàn tất sang Danh sách Đã hoàn thành bên phải
            setRecords(prev => {
              const exists = prev.some(r => r.id === savedRecord.id);
              return exists
                ? prev.map(r => (r.id === savedRecord.id ? savedRecord : r))
                : [...prev, savedRecord];
            });
            setSelectedIds(prev => new Set([...Array.from(prev), savedRecord.id]));

            // Nếu người dùng chọn "YES — Ký số XML", mở bảng KySoModal (USB Token / VNPT SmartCA) cho ca này
            if (signXmlNow) {
              setKySoCustomRecords([savedRecord]);
              setKySoMode('sign');
            }

            // 2. Nếu ca này lấy từ Danh sách Đợi khám (bên trái), rút khỏi danh sách bên trái và nạp ca đợi tiếp theo
            const finishedWaitingId = showKskForm.waitingId;
            const remainingWaiting = finishedWaitingId
              ? waitingRecords.filter(w => w.id !== finishedWaitingId)
              : waitingRecords;

            if (finishedWaitingId) {
              setWaitingRecords(remainingWaiting);
            }

            if (remainingWaiting.length > 0 && finishedWaitingId) {
              const nextWaiting = remainingWaiting[0];
              const nextType = ((nextWaiting as any).kskType || nextWaiting.rawData?.TYPE || showKskForm.type) as KskType;
              setShowKskForm({
                type: nextType,
                waitingId: nextWaiting.id,
                recordId: undefined,
                initialData: nextWaiting.rawData,
              });
            } else {
              setShowKskForm({
                type: showKskForm.type,
                waitingId: undefined,
                recordId: undefined,
                initialData: {
                  MA_CSKCB: data.MA_CSKCB,
                  MA_GTIN_CSKCB: data.MA_GTIN_CSKCB,
                  NGAY_VAO: data.NGAY_VAO,
                  NGUOI_KET_LUAN: data.NGUOI_KET_LUAN,
                  DIA_DANH_KET_LUAN: data.DIA_DANH_KET_LUAN,
                },
              });
            }
          }}
          onSignBatchFromSidebar={async (signAll) => {
            const targetIds = signAll ? new Set(records.map(r => r.id)) : selectedIds;
            if (targetIds.size === 0) {
              alert('Vui lòng chọn ít nhất 1 ca trong danh sách bên phải để ký số XML.');
              return;
            }
            if (signAll) {
              setSelectedIds(targetIds);
            }
            const toSign = records.filter(r => targetIds.has(r.id));
            setKySoCustomRecords(toSign);
            setKySoMode('sign');
          }}
          onSendXmlFromSidebar={async () => {
            if (!hasValidEmrhubConfig()) {
              alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
              setIsConfigOpen(true);
              return;
            }
            const signedTargets = records.filter(
              r => (selectedIds.size === 0 || selectedIds.has(r.id)) && r.trangThai === 'SIGNED'
            );
            if (signedTargets.length === 0) {
              alert('Chưa có hồ sơ nào ở trạng thái "Đã ký số XML". Vui lòng ký số trước, hoặc bấm "Ký & Đẩy API" / "Đẩy không cần ký".');
              return;
            }
            setKySoCustomRecords(signedTargets);
            setKySoMode('submit');
          }}
          onSignAndSendXmlFromSidebar={async () => {
            const targets = records.filter(r => selectedIds.size === 0 || selectedIds.has(r.id));
            if (targets.length === 0) {
              alert('Chưa có hồ sơ nào để Ký & Đẩy API.');
              return;
            }
            if (!hasValidEmrhubConfig()) {
              alert('Vui lòng nhập đầy đủ Cấu hình API EMRHUB (kskSenderId, kskPassword, kskPrivateKey) trước khi đẩy.');
              setIsConfigOpen(true);
              return;
            }
            setKySoCustomRecords(targets);
            setKySoMode('sign_then_submit');
          }}
          onSendUnsignedXmlFromSidebar={async () => {
            const targets = records.filter(r => selectedIds.size === 0 || selectedIds.has(r.id));
            openPushUnsignedModal(targets);
          }}
          onDownloadXmlFromSidebar={() => {
            handleExportXML();
          }}
          deletedHistoryCount={totalDeletedCount}
          onOpenDeleteHistory={() => setShowHistoryModal(true)}
          onDeleteRecords={(ids) =>
            requestDeleteRecords(ids, ids.length === 1 ? 'single' : 'selected')
          }
          onSelectRecord={(targetRecord, currentFormData) => {
            // Nếu đang sửa 1 ca đã có trong danh sách thì tự động cập nhật dữ liệu mới nhất trước khi chuyển ca
            if (showKskForm.recordId && currentFormData) {
              const existing = records.find(r => r.id === showKskForm.recordId);
              const savedCurrent = createKskHoSoRecord(currentFormData, showKskForm.type, {
                id: showKskForm.recordId,
                source: 'manual',
              });
              if (existing && (existing.trangThai === 'SIGNED' || existing.trangThai === 'SUBMITTED')) {
                savedCurrent.trangThai = existing.trangThai;
              }
              setRecords(prev => prev.map(r => (r.id === showKskForm.recordId ? savedCurrent : r)));
            }
            const nextType = ((targetRecord as any).kskType || targetRecord.rawData?.TYPE || 'Adult') as KskType;
            setShowKskForm({
              type: nextType,
              recordId: targetRecord.id,
              initialData: targetRecord.rawData,
            });
          }}
          onBatchPrintAll={(currentFormData) => {
            let latestRecords = records;
            if (showKskForm.recordId && currentFormData) {
              const existing = records.find(r => r.id === showKskForm.recordId);
              const savedCurrent = createKskHoSoRecord(currentFormData, showKskForm.type, {
                id: showKskForm.recordId,
                source: 'manual',
              });
              if (existing) savedCurrent.trangThai = existing.trangThai;
              latestRecords = records.map(r => (r.id === showKskForm.recordId ? savedCurrent : r));
              setRecords(latestRecords);
            }
            const targets = latestRecords.filter(r => selectedIds.has(r.id));
            const listToPrint = targets.length > 0 ? targets : latestRecords;
            printKskPaper(
              listToPrint.map(r => ({
                rawData: r.rawData,
                type: ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType,
              }))
            );
          }}
          onBatchExportWordAll={(currentFormData) => {
            let latestRecords = records;
            if (showKskForm.recordId && currentFormData) {
              const existing = records.find(r => r.id === showKskForm.recordId);
              const savedCurrent = createKskHoSoRecord(currentFormData, showKskForm.type, {
                id: showKskForm.recordId,
                source: 'manual',
              });
              if (existing) savedCurrent.trangThai = existing.trangThai;
              latestRecords = records.map(r => (r.id === showKskForm.recordId ? savedCurrent : r));
              setRecords(latestRecords);
            }
            const targets = latestRecords.filter(r => selectedIds.has(r.id));
            const listToExport = targets.length > 0 ? targets : latestRecords;
            exportKskToWord(
              listToExport.map(r => ({
                rawData: r.rawData,
                type: ((r as any).kskType || r.rawData?.TYPE || 'Adult') as KskType,
              }))
            );
          }}
          onClose={() => {
            setShowKskForm(null);
            if (records.length > 0) setActiveTab('preview');
          }}
          onSave={(data) => {
            if (showKskForm.recordId) {
              const updatedRecord = createKskHoSoRecord(data, showKskForm.type, { id: showKskForm.recordId, source: 'manual' });
              setRecords(prev => prev.map(r => r.id === showKskForm.recordId ? updatedRecord : r));
              setSelectedIds(prev => new Set([...Array.from(prev), updatedRecord.id]));
            } else {
              const newRecord = createKskHoSoRecord(data, showKskForm.type, { source: 'manual' });
              setRecords(prev => [...prev, newRecord]);
              setSelectedIds(prev => new Set([...Array.from(prev), newRecord.id]));
            }
            setShowKskForm(null);
            setActiveTab('preview');
          }}
        />
      )}

      {/* Hộp thoại Cảnh báo Xác nhận Xóa rõ ràng (chống bấm nhầm mất cả danh sách) */}
      {deleteConfirm && (() => {
        const previewTargets = records.filter(r => deleteConfirm.ids.includes(r.id));
        const hasPartialSelected =
          deleteConfirm.kind === 'all' && selectedIds.size > 0 && selectedIds.size < records.length;
        return (
          <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-rose-200 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-rose-800">
                  <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black">
                      {deleteConfirm.kind === 'all'
                        ? `Cảnh báo: Xóa TOÀN BỘ ${records.length} hồ sơ?`
                        : deleteConfirm.kind === 'selected'
                          ? `Xác nhận xóa ${deleteConfirm.ids.length} ca đã tích chọn?`
                          : `Xác nhận xóa ca "${deleteConfirm.label}"?`}
                    </h3>
                    <p className="text-xs text-rose-700 font-medium">
                      Hãy kiểm tra kỹ trước khi xóa để tránh mất dữ liệu vừa nhập
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="p-1.5 text-rose-500 hover:bg-rose-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-sm text-slate-700">
                {hasPartialSelected && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold leading-relaxed">
                    Bạn hiện chỉ đang tích chọn <b>{selectedIds.size}/{records.length}</b> hồ sơ, nhưng vừa bấm nút{' '}
                    <b>"Xóa toàn bộ DS"</b>. Nếu chỉ muốn xóa {selectedIds.size} ca vừa tích, hãy chọn nút màu vàng bên dưới!
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 max-h-40 overflow-y-auto text-xs">
                  <div className="font-bold text-slate-600 mb-1">
                    Danh sách sắp xóa ({previewTargets.length} ca):
                  </div>
                  {previewTargets.slice(0, 5).map((r, i) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 text-slate-800">
                      <span className="font-semibold truncate">
                        {i + 1}. {r.rawData?.HO_TEN || r.hoTen || '(Chưa nhập tên)'}
                      </span>
                      <span className="text-slate-500 font-mono shrink-0">
                        {r.rawData?.SO_CCCD || 'Chưa CCCD'}
                      </span>
                    </div>
                  ))}
                  {previewTargets.length > 5 && (
                    <div className="text-slate-500 italic pt-1">
                      ... và {previewTargets.length - 5} hồ sơ khác
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
                  <History className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>
                    Hồ sơ sau khi xóa vẫn được lưu tạm vào <b>Lịch sử xóa</b> trên trình duyệt máy này để bạn mở &amp; khôi phục lại nếu lỡ tay.
                  </span>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
                >
                  Hủy bỏ (Giữ nguyên)
                </button>
                {hasPartialSelected && (
                  <button
                    type="button"
                    onClick={() => {
                      const selIds = Array.from(selectedIds);
                      setDeleteConfirm(null);
                      executeDeleteRecords(selIds, `Xóa ${selIds.length} ca đang chọn`, false);
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl cursor-pointer"
                  >
                    Chỉ xóa {selectedIds.size} ca đã tích chọn
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const confirmObj = deleteConfirm;
                    setDeleteConfirm(null);
                    executeDeleteRecords(
                      confirmObj.ids,
                      confirmObj.kind === 'all'
                        ? `Xóa toàn bộ danh sách (${confirmObj.ids.length} ca)`
                        : confirmObj.kind === 'selected'
                          ? `Xóa ${confirmObj.ids.length} ca đã chọn`
                          : `Xóa ca ${confirmObj.label}`,
                      confirmObj.kind === 'all'
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deleteConfirm.kind === 'all'
                    ? `Xác nhận xóa toàn bộ (${deleteConfirm.ids.length})`
                    : `Xác nhận xóa (${deleteConfirm.ids.length})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Lịch sử đã xóa & Khôi phục hồ sơ */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">
                    Lịch sử các ca KSK đã xóa ({totalDeletedCount} hồ sơ)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Lưu cục bộ trên trình duyệt máy này • Bấm "Khôi phục" để mở lại vào danh sách làm việc
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {deletedHistory.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm space-y-2">
                  <History className="w-9 h-9 mx-auto text-slate-300" />
                  <div className="font-semibold text-slate-600">Chưa có lịch sử xóa nào</div>
                  <div className="text-xs">Khi bạn xóa từng ca hoặc xóa cả danh sách, bản sao sẽ tự lưu tại đây để phòng lỡ tay.</div>
                </div>
              ) : (
                deletedHistory.map(batch => (
                  <div key={batch.id} className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-800">
                          {batch.reason} ({batch.records.length} hồ sơ)
                        </div>
                        <div className="text-[11px] text-slate-500">Thời gian xóa: {batch.deletedAt}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => restoreBatch(batch.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Khôi phục cả nhóm
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDeletedHistory(prev => prev.filter(b => b.id !== batch.id))
                          }
                          className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-xs font-semibold cursor-pointer"
                          title="Xóa hẳn nhóm này khỏi lịch sử"
                        >
                          Xóa vĩnh viễn
                        </button>
                      </div>
                    </div>
                    <div className="p-2.5 space-y-1 max-h-48 overflow-y-auto">
                      {batch.records.map((rec, rIdx) => {
                        const name = rec.rawData?.HO_TEN || rec.hoTen || '(Chưa nhập tên)';
                        return (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0 flex-1 truncate">
                              <span className="font-mono text-slate-400 mr-1.5">#{rIdx + 1}</span>
                              <span className="font-bold text-slate-800">{name}</span>
                              {rec.rawData?.SO_CCCD && (
                                <span className="text-slate-500 font-mono ml-2">{rec.rawData.SO_CCCD}</span>
                              )}
                              {rec.rawData?.NGAY_VAO && (
                                <span className="text-slate-400 ml-2">({rec.rawData.NGAY_VAO})</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => restoreBatch(batch.id, rec.id)}
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Khôi phục
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              {deletedHistory.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Xóa sạch toàn bộ lịch sử các ca đã xóa?')) {
                      updateDeletedHistory(() => []);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-xl cursor-pointer"
                >
                  Dọn sạch lịch sử
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thanh hoàn tác nhanh ngay sau khi xóa */}
      {undoToast && (
        <div className="fixed bottom-5 right-5 z-[360] bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-4 duration-150">
          <div className="text-xs">
            <div className="font-bold">Đã xóa {undoToast.count} hồ sơ</div>
            <div className="text-slate-300 text-[11px]">{undoToast.reason}</div>
          </div>
          <button
            type="button"
            onClick={() => restoreBatch(undoToast.batchId)}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Hoàn tác
          </button>
          <button
            type="button"
            onClick={() => setUndoToast(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

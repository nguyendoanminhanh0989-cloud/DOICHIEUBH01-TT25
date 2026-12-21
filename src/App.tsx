/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, Suspense, lazy } from 'react';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileUp, 
  Settings, 
  Play, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  XCircle, 
  Search,
  FileSpreadsheet,
  ArrowRightLeft,
  Filter,
  BarChart3,
  ShieldCheck,
  LayoutGrid,
  FileCode2,
  Building2,
  Home,
  Users,
  LogOut,
  UserCheck,
  Lock,
  KeyRound,
  X,
  Edit3,
  Clock
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from './lib/utils';
import {
  mapExcelToRow,
  ensureSequentialStt,
  generateKey,
  smartMapHeaders,
  parseGiamDinhXml,
  normalizeNameForKey,
  extractBirthYear,
  normalizeLoaiKcb,
  normalizeBh01RawMoney,
} from './lib/data-utils';
import { compareBh01MoneyPair, getRowTongChi, matchBh01Records } from './lib/bh01Matcher';
import {
  buildStandardBh01Dataset,
  exportStandardBh01Workbook,
} from './lib/bh01StandardExport';
import { TT12_CONFIGS, normalizeAndEnrichRow } from './lib/tt12Service';
import { 
  TemplateRow, 
  ColumnMapping, 
  ComparisonResult, 
  AuditSummary 
} from './types';
const HoSoChungTu = lazy(() => import('./components/HoSoChungTu'));
const KhamSucKhoe = lazy(() => import('./components/KhamSucKhoe'));
const Xml3176Module = lazy(() => import('./components/Xml3176Module'));
const ChungTuTt12Module = lazy(() => import('./components/ChungTuTt12Module'));
const ChamCongModule = lazy(() => import('./components/ChamCongModule'));
import {
  clearAllSessionCache,
  getSessionCache,
  getSessionSync,
  removeSessionCache,
  setSessionCache,
  setSessionSync,
} from './lib/sessionCache';
import QuickLinksSidebar from './components/QuickLinksSidebar';
import AuthScreen from './components/AuthScreen';
import UserManagementModal from './components/UserManagementModal';
import {
  ALL_MODULES,
  AppUser,
  AppModuleId,
  canUserAccessModule,
  getCurrentSession,
  verifyActiveSession,
  logoutUser,
  subscribeAuthStateChanges,
} from './lib/authService';

// Default mappings
const DEFAULT_MAPPING: ColumnMapping = {
  STT: 'STT',
  MA_LK: 'MA_LK',
  HO_TEN: 'HO_TEN',
  NGAY_SINH: 'NGAY_SINH',
  GIOI_TINH: 'GIOI_TINH',
  MA_THE_BHYT: 'MA_THE_BHYT',
  MA_BENH_CHINH: 'MA_BENH_CHINH',
  NGAY_VAO: 'NGAY_VAO',
  NGAY_VAO_NOI_TRU: 'NGAY_VAO_NOI_TRU',
  NGAY_RA: 'NGAY_RA',
  SO_NGAY_DTRI: 'SO_NGAY_DTRI',
  MA_LOAI_KCB: 'MA_LOAI_KCB',
  T_TONGCHI_BV: 'T_TONGCHI_BV',
  T_TONGCHI_BH: 'T_TONGCHI_BH',
  T_BHTT: 'T_BHTT',
  T_BNCCT: 'T_BNCCT',
  T_BNTT: 'T_BNTT',
  T_NGUONKHAC: 'T_NGUONKHAC',
  MA_CSKCB: 'MA_CSKCB',
  NAM_QT: 'NAM_QT',
  THANG_QT: 'THANG_QT'
};

const formatDateForDisplay = (dateStr: string) => {
  if (!dateStr || dateStr.length !== 12) return dateStr;
  try {
    const year = dateStr.substring(0, 4);
    const month = dateStr.substring(4, 6);
    const day = dateStr.substring(6, 8);
    const hour = dateStr.substring(8, 10);
    const min = dateStr.substring(10, 12);
    return `${day}/${month}/${year} ${hour}:${min}`;
  } catch (e) {
    return dateStr;
  }
};

const normalizeSearchText = (str?: string | null): string =>
  String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();

const matchesTemplateRowSearch = (row: TemplateRow, query: string): boolean => {
  if (!query.trim()) return true;
  const q = normalizeSearchText(query);
  const candidates = [
    row.HO_TEN,
    row.MA_THE_BHYT,
    row.MA_LK,
    row.MA_BENH_CHINH,
    row.NGAY_SINH,
    row.NGAY_VAO,
    row.NGAY_RA,
    row.STT,
    row.MA_CSKCB,
  ];
  return candidates.some(v => normalizeSearchText(v).includes(q));
};

const parseEditedNumber = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  let clean = s.replace(/\s+/g, '');
  if (clean.includes('.') && clean.includes(',')) {
    const lastComma = clean.lastIndexOf(',');
    const lastDot = clean.lastIndexOf('.');
    if (lastComma > lastDot) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (clean.includes(',')) {
    const lastComma = clean.lastIndexOf(',');
    if (clean.split(',').length > 2 || clean.length - lastComma === 4) {
      clean = clean.replace(/,/g, '');
    } else {
      clean = clean.replace(',', '.');
    }
  } else if (clean.includes('.')) {
    if (clean.split('.').length > 2 || clean.length - clean.lastIndexOf('.') === 4) {
      clean = clean.replace(/\./g, '');
    }
  }
  const num = parseFloat(clean);
  return isNaN(num) ? null : num;
};

const formatBh01Amount = (val: number): string =>
  normalizeBh01RawMoney(val).toLocaleString('vi-VN', {
    maximumFractionDigits: 2,
  });

interface Bh01PaymentSummary {
  count: number;
  tongChiBv: number;
  tongChiBh: number;
  bnttRaw: number;
  bncct: number;
  bntt: number;
  bhtt: number;
  nguonKhac: number;
}

const computeBh01PaymentSummary = (rows: TemplateRow[]): Bh01PaymentSummary =>
  rows.reduce<Bh01PaymentSummary>(
    (acc, row) => {
      const chiBv =
        row.T_TONGCHI_BV !== null && row.T_TONGCHI_BV !== undefined
          ? row.T_TONGCHI_BV
          : (row.T_TONGCHI_BH ?? 0);
      const chiBh = row.T_TONGCHI_BH ?? 0;
      const bnttRaw = row.T_BNTT ?? 0;
      const bncct = row.T_BNCCT ?? 0;
      const bhtt = row.T_BHTT ?? 0;
      const nguonKhac = row.T_NGUONKHAC ?? 0;
      acc.count += 1;
      acc.tongChiBv += chiBv;
      acc.tongChiBh += chiBh;
      acc.bnttRaw += bnttRaw;
      acc.bncct += bncct;
      acc.bntt += bnttRaw + bncct;
      acc.bhtt += bhtt;
      acc.nguonKhac += nguonKhac;
      return acc;
    },
    { count: 0, tongChiBv: 0, tongChiBh: 0, bnttRaw: 0, bncct: 0, bntt: 0, bhtt: 0, nguonKhac: 0 }
  );

const Bh01PaymentSummaryBox = ({
  summary,
  totalCount,
  accent,
  title,
}: {
  summary: Bh01PaymentSummary;
  totalCount: number;
  accent: 'blue' | 'violet';
  title?: string;
}) => {
  const boxCls =
    accent === 'blue'
      ? 'bg-blue-50/50 border-blue-200/80'
      : 'bg-violet-50/50 border-violet-200/80';
  const countCls = accent === 'blue' ? 'text-blue-700' : 'text-violet-700';

  return (
    <div className={cn('mb-2 px-2.5 py-1.5 rounded-xl border text-xs', boxCls)}>
      {title && (
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
          {title}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">
            Tổng HS chọn:
          </span>
          <span
            className={cn(
              'bg-white border border-slate-300 rounded px-1.5 py-0.5 font-extrabold tabular-nums text-[11px] text-right min-w-[96px]',
              countCls
            )}
          >
            {summary.count.toLocaleString('vi-VN')}
            {summary.count !== totalCount && (
              <span className="text-[9.5px] font-semibold text-slate-400">
                /{totalCount.toLocaleString('vi-VN')}
              </span>
            )}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-2"
          title={`Tổng BN thanh toán = T_BNTT (${formatBh01Amount(summary.bnttRaw)}) + T_BNCCT (${formatBh01Amount(summary.bncct)}) | Nguồn khác: ${formatBh01Amount(summary.nguonKhac)}`}
        >
          <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">
            Tổng BNTT:
          </span>
          <span className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-extrabold tabular-nums text-[11px] text-amber-700 text-right min-w-[96px]">
            {formatBh01Amount(summary.bntt)}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-2"
          title={`Tổng chi BV (T_TONGCHI_BV): ${formatBh01Amount(summary.tongChiBv)} | Tổng chi BH (T_TONGCHI_BH): ${formatBh01Amount(summary.tongChiBh)}`}
        >
          <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">
            Tổng chi:
          </span>
          <span className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-extrabold tabular-nums text-[11px] text-slate-900 text-right min-w-[96px]">
            {formatBh01Amount(summary.tongChiBv)}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-2"
          title={`Tổng BHYT thanh toán (T_BHTT): ${formatBh01Amount(summary.bhtt)}`}
        >
          <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">
            Tổng BHTT:
          </span>
          <span className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-extrabold tabular-nums text-[11px] text-emerald-700 text-right min-w-[96px]">
            {formatBh01Amount(summary.bhtt)}
          </span>
        </div>
      </div>
    </div>
  );
};

const NumericEditableCell = ({
  value,
  onChange,
  className = '',
}: {
  value: number | null;
  onChange: (val: number | null) => void;
  className?: string;
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const formattedDisplay =
    value !== null && value !== undefined
      ? formatBh01Amount(value)
      : '';

  return (
    <input
      type="text"
      size={1}
      value={isFocused ? draft : formattedDisplay}
      title={formattedDisplay}
      placeholder="-"
      onFocus={() => {
        setIsFocused(true);
        setDraft(value !== null && value !== undefined ? String(value) : '');
      }}
      onChange={e => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') {
          onChange(null);
        } else {
          const parsed = parseEditedNumber(raw);
          if (parsed !== null) {
            onChange(parsed);
          }
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        if (draft.trim() !== '') {
          const parsed = parseEditedNumber(draft);
          if (parsed !== null) {
            onChange(normalizeBh01RawMoney(parsed));
          }
        }
      }}
      className={cn(
        'w-[74px] text-right bg-transparent focus:bg-amber-50 focus:outline-none focus:ring-1 focus:ring-indigo-500 rounded px-1 py-0.5 tabular-nums',
        className
      )}
    />
  );
};

export interface LoadedSheetInfo {
  name: string;
  count: number;
  enabled: boolean;
}

export interface LoadedFileInfo {
  name: string;
  count: number;
  sheets?: LoadedSheetInfo[];
}

export type SortConfig = { key: keyof TemplateRow, dir: 'asc' | 'desc' } | null;

const TableHeaders21 = ({
  sortConfig,
  onSort,
  compact = false,
}: {
  sortConfig?: SortConfig;
  onSort?: (key: keyof TemplateRow) => void;
  compact?: boolean;
}) => {
  const Header = ({
    title,
    columnKey,
    align = 'left',
    widthClass = '',
    tooltip,
  }: {
    title: string;
    columnKey: keyof TemplateRow;
    align?: 'left' | 'right' | 'center';
    widthClass?: string;
    tooltip?: string;
  }) => (
    <th
      title={tooltip || String(columnKey)}
      className={cn(
        compact
          ? 'px-1 py-1.5 font-bold text-slate-600 whitespace-nowrap cursor-pointer hover:bg-slate-200 transition-colors text-[9.5px]'
          : 'px-1.5 py-1.5 font-bold text-slate-600 whitespace-nowrap cursor-pointer hover:bg-slate-200 transition-colors text-[10px]',
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
        widthClass
      )}
      onClick={() => onSort && onSort(columnKey)}
    >
      <div
        className={cn(
          'flex items-center gap-0.5',
          align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : ''
        )}
      >
        {title}
        {sortConfig?.key === columnKey && (
          <span className="text-[9px] text-indigo-500">
            {sortConfig.dir === 'asc' ? '▲' : '▼'}
          </span>
        )}
      </div>
    </th>
  );

  return (
    <>
      <Header title="STT" columnKey="STT" align="center" widthClass={compact ? 'w-[32px]' : 'w-[38px]'} />
      <Header title="MA_LK" columnKey="MA_LK" widthClass={compact ? 'w-[68px]' : 'w-[86px]'} />
      <Header title="HO_TEN" columnKey="HO_TEN" widthClass={compact ? 'min-w-[120px]' : 'w-[152px]'} />
      <Header title="N.SINH" columnKey="NGAY_SINH" widthClass={compact ? 'w-[60px]' : 'w-[66px]'} tooltip="NGAY_SINH" />
      <Header title="GT" columnKey="GIOI_TINH" align="center" widthClass={compact ? 'w-[30px]' : 'w-[40px]'} tooltip="GIOI_TINH" />
      <Header title="MA_THE_BHYT" columnKey="MA_THE_BHYT" widthClass={compact ? 'w-[108px]' : 'w-[118px]'} />
      <Header title="MÃ BỆNH" columnKey="MA_BENH_CHINH" widthClass={compact ? 'w-[48px]' : 'w-[58px]'} tooltip="MA_BENH_CHINH" />
      <Header title="NGAY_VAO" columnKey="NGAY_VAO" widthClass={compact ? 'w-[80px]' : 'w-[88px]'} />
      <Header title="VAO_NT" columnKey="NGAY_VAO_NOI_TRU" widthClass={compact ? 'w-[80px]' : 'w-[88px]'} tooltip="NGAY_VAO_NOI_TRU" />
      <Header title="NGAY_RA" columnKey="NGAY_RA" widthClass={compact ? 'w-[80px]' : 'w-[88px]'} />
      <Header title="N_ĐT" columnKey="SO_NGAY_DTRI" align="center" widthClass={compact ? 'w-[34px]' : 'w-[44px]'} tooltip="SO_NGAY_DTRI" />
      <Header title="LOẠI" columnKey="MA_LOAI_KCB" align="center" widthClass={compact ? 'w-[34px]' : 'w-[42px]'} tooltip="MA_LOAI_KCB" />
      <Header title="T_CHI_BV" columnKey="T_TONGCHI_BV" align="right" widthClass={compact ? 'w-[68px]' : 'w-[78px]'} tooltip="T_TONGCHI_BV" />
      <Header title="T_CHI_BH" columnKey="T_TONGCHI_BH" align="right" widthClass={compact ? 'w-[68px]' : 'w-[78px]'} tooltip="T_TONGCHI_BH" />
      <Header title="T_BHTT" columnKey="T_BHTT" align="right" widthClass={compact ? 'w-[68px]' : 'w-[78px]'} />
      <Header title="T_BNCCT" columnKey="T_BNCCT" align="right" widthClass={compact ? 'w-[58px]' : 'w-[72px]'} />
      <Header title="T_BNTT" columnKey="T_BNTT" align="right" widthClass={compact ? 'w-[58px]' : 'w-[72px]'} />
      <Header title="N.KHÁC" columnKey="T_NGUONKHAC" align="right" widthClass={compact ? 'w-[48px]' : 'w-[64px]'} tooltip="T_NGUONKHAC" />
      <Header title="CSKCB" columnKey="MA_CSKCB" align="center" widthClass={compact ? 'w-[46px]' : 'w-[52px]'} tooltip="MA_CSKCB" />
      <Header title="NĂM" columnKey="NAM_QT" align="center" widthClass={compact ? 'w-[38px]' : 'w-[44px]'} tooltip="NAM_QT" />
      <Header title="THÁNG" columnKey="THANG_QT" align="center" widthClass={compact ? 'w-[38px]' : 'w-[44px]'} tooltip="THANG_QT" />
    </>
  );
};

const TableRow21 = ({
  row,
  onEdit,
  compact = false,
}: {
  row: TemplateRow;
  onEdit?: (field: keyof TemplateRow, value: string | number | null) => void;
  compact?: boolean;
}) => {
  if (!onEdit) {
    const tdBase = compact
      ? 'px-1 py-1 whitespace-nowrap text-[10px]'
      : 'px-1.5 py-1 whitespace-nowrap';
    return (
      <>
        <td className={cn(tdBase, 'font-mono text-center', compact ? 'w-[32px]' : 'w-[38px]')}>{row.STT}</td>
        <td className={cn(tdBase, 'font-mono text-slate-500 truncate', compact ? 'w-[68px]' : 'max-w-[86px]')} title={row.MA_LK || ''}>{row.MA_LK}</td>
        <td className={cn(tdBase, 'font-bold', compact ? 'min-w-[120px]' : 'w-[152px]')} title={row.HO_TEN || ''}>{row.HO_TEN}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[60px]' : 'w-[66px]')}>{row.NGAY_SINH}</td>
        <td className={cn(tdBase, 'text-center', compact ? 'w-[30px]' : 'w-[40px]')}>{row.GIOI_TINH}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[108px]' : 'w-[118px]')}>{row.MA_THE_BHYT}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[48px]' : 'w-[58px]')}>{row.MA_BENH_CHINH}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[80px]' : 'w-[88px]')}>{row.NGAY_VAO}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[80px]' : 'w-[88px]')}>{row.NGAY_VAO_NOI_TRU}</td>
        <td className={cn(tdBase, 'font-mono', compact ? 'w-[80px]' : 'w-[88px]')}>{row.NGAY_RA}</td>
        <td className={cn(tdBase, 'text-center', compact ? 'w-[34px]' : 'w-[44px]')}>{row.SO_NGAY_DTRI}</td>
        <td className={cn(tdBase, 'text-center', compact ? 'w-[34px]' : 'w-[42px]')}>{row.MA_LOAI_KCB}</td>
        <td className={cn(tdBase, 'text-right tabular-nums', compact ? 'w-[68px]' : 'w-[78px]')}>{row.T_TONGCHI_BV !== null ? formatBh01Amount(row.T_TONGCHI_BV) : '-'}</td>
        <td className={cn(tdBase, 'text-right tabular-nums font-bold text-indigo-600', compact ? 'w-[68px]' : 'w-[78px]')}>{row.T_TONGCHI_BH !== null ? formatBh01Amount(row.T_TONGCHI_BH) : '-'}</td>
        <td className={cn(tdBase, 'text-right tabular-nums font-bold text-emerald-600', compact ? 'w-[68px]' : 'w-[78px]')}>{row.T_BHTT !== null ? formatBh01Amount(row.T_BHTT) : '-'}</td>
        <td className={cn(tdBase, 'text-right tabular-nums', compact ? 'w-[58px]' : 'w-[72px]')}>{row.T_BNCCT !== null ? formatBh01Amount(row.T_BNCCT) : '-'}</td>
        <td className={cn(tdBase, 'text-right tabular-nums', compact ? 'w-[58px]' : 'w-[72px]')}>{row.T_BNTT !== null ? formatBh01Amount(row.T_BNTT) : '-'}</td>
        <td className={cn(tdBase, 'text-right tabular-nums', compact ? 'w-[48px]' : 'w-[64px]')}>{row.T_NGUONKHAC !== null ? formatBh01Amount(row.T_NGUONKHAC) : '-'}</td>
        <td className={cn(tdBase, 'text-center font-mono', compact ? 'w-[46px]' : 'w-[52px]')}>{row.MA_CSKCB}</td>
        <td className={cn(tdBase, 'text-center', compact ? 'w-[38px]' : 'w-[44px]')}>{row.NAM_QT}</td>
        <td className={cn(tdBase, 'text-center', compact ? 'w-[38px]' : 'w-[44px]')}>{row.THANG_QT}</td>
      </>
    );
  }

  const strInputClass =
    'bg-transparent focus:bg-amber-50 focus:outline-none focus:ring-1 focus:ring-indigo-500 rounded px-1 py-0.5 text-[10.5px]';

  return (
    <>
      <td className="px-0.5 py-0.5 whitespace-nowrap font-mono">
        <input type="text" size={1} value={row.STT ?? ''} title={row.STT ?? ''} onChange={e => onEdit('STT', e.target.value)} className={cn(strInputClass, 'w-[38px] text-center font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap font-mono text-slate-600">
        <input type="text" size={1} value={row.MA_LK ?? ''} title={row.MA_LK ?? ''} onChange={e => onEdit('MA_LK', e.target.value)} className={cn(strInputClass, 'w-[86px] font-mono text-slate-600')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.HO_TEN ?? ''} title={row.HO_TEN ?? ''} onChange={e => onEdit('HO_TEN', e.target.value)} className={cn(strInputClass, 'w-[152px] font-bold text-slate-900')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.NGAY_SINH ?? ''} title={row.NGAY_SINH ?? ''} onChange={e => onEdit('NGAY_SINH', e.target.value)} className={cn(strInputClass, 'w-[66px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.GIOI_TINH ?? ''} title={row.GIOI_TINH ?? ''} onChange={e => onEdit('GIOI_TINH', e.target.value)} className={cn(strInputClass, 'w-[40px] text-center')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.MA_THE_BHYT ?? ''} title={row.MA_THE_BHYT ?? ''} onChange={e => onEdit('MA_THE_BHYT', e.target.value)} className={cn(strInputClass, 'w-[118px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.MA_BENH_CHINH ?? ''} title={row.MA_BENH_CHINH ?? ''} onChange={e => onEdit('MA_BENH_CHINH', e.target.value)} className={cn(strInputClass, 'w-[58px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.NGAY_VAO ?? ''} title={row.NGAY_VAO ?? ''} onChange={e => onEdit('NGAY_VAO', e.target.value)} className={cn(strInputClass, 'w-[88px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.NGAY_VAO_NOI_TRU ?? ''} title={row.NGAY_VAO_NOI_TRU ?? ''} onChange={e => onEdit('NGAY_VAO_NOI_TRU', e.target.value)} className={cn(strInputClass, 'w-[88px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.NGAY_RA ?? ''} title={row.NGAY_RA ?? ''} onChange={e => onEdit('NGAY_RA', e.target.value)} className={cn(strInputClass, 'w-[88px] font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.SO_NGAY_DTRI ?? ''} title={row.SO_NGAY_DTRI ?? ''} onChange={e => onEdit('SO_NGAY_DTRI', e.target.value)} className={cn(strInputClass, 'w-[44px] text-center')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.MA_LOAI_KCB ?? ''} title={row.MA_LOAI_KCB ?? ''} onChange={e => onEdit('MA_LOAI_KCB', e.target.value)} className={cn(strInputClass, 'w-[42px] text-center')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_TONGCHI_BV} onChange={v => onEdit('T_TONGCHI_BV', v)} className="w-[78px] text-[10.5px]" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_TONGCHI_BH} onChange={v => onEdit('T_TONGCHI_BH', v)} className="w-[78px] text-[10.5px] font-bold text-indigo-600" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_BHTT} onChange={v => onEdit('T_BHTT', v)} className="w-[78px] text-[10.5px] font-bold text-emerald-600" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_BNCCT} onChange={v => onEdit('T_BNCCT', v)} className="w-[72px] text-[10.5px]" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_BNTT} onChange={v => onEdit('T_BNTT', v)} className="w-[72px] text-[10.5px]" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <NumericEditableCell value={row.T_NGUONKHAC} onChange={v => onEdit('T_NGUONKHAC', v)} className="w-[64px] text-[10.5px]" />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.MA_CSKCB ?? ''} title={row.MA_CSKCB ?? ''} onChange={e => onEdit('MA_CSKCB', e.target.value)} className={cn(strInputClass, 'w-[52px] text-center font-mono')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.NAM_QT ?? ''} title={row.NAM_QT ?? ''} onChange={e => onEdit('NAM_QT', e.target.value)} className={cn(strInputClass, 'w-[44px] text-center')} />
      </td>
      <td className="px-0.5 py-0.5 whitespace-nowrap">
        <input type="text" size={1} value={row.THANG_QT ?? ''} title={row.THANG_QT ?? ''} onChange={e => onEdit('THANG_QT', e.target.value)} className={cn(strInputClass, 'w-[44px] text-center')} />
      </td>
    </>
  );
};

const TablePaginationBar = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  accent = 'blue',
  compact = false,
}: {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  accent?: 'blue' | 'violet' | 'indigo';
  compact?: boolean;
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const [jumpValue, setJumpValue] = useState(String(safePage));

  useEffect(() => {
    setJumpValue(String(safePage));
  }, [safePage]);

  if (totalItems <= 0) return null;

  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  const commitJump = () => {
    const parsed = parseInt(jumpValue, 10);
    if (!isNaN(parsed)) {
      const target = Math.min(Math.max(1, parsed), totalPages);
      setJumpValue(String(target));
      if (target !== safePage) {
        onPageChange(target);
      }
    } else {
      setJumpValue(String(safePage));
    }
  };

  const pageNumbers: (number | '...')[] = [];
  if (totalPages <= 5) {
    for (let p = 1; p <= totalPages; p++) pageNumbers.push(p);
  } else {
    pageNumbers.push(1);
    const windowStart = Math.max(2, safePage - 1);
    const windowEnd = Math.min(totalPages - 1, safePage + 1);
    if (windowStart > 2) pageNumbers.push('...');
    for (let p = windowStart; p <= windowEnd; p++) pageNumbers.push(p);
    if (windowEnd < totalPages - 1) pageNumbers.push('...');
    pageNumbers.push(totalPages);
  }

  const activeBtnClass =
    accent === 'violet'
      ? 'bg-violet-600 text-white border-violet-600'
      : accent === 'indigo'
        ? 'bg-indigo-600 text-white border-indigo-600'
        : 'bg-blue-600 text-white border-blue-600';

  const navBtnBase =
    'px-2 py-0.5 rounded-md border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition';

  return (
    <div
      className={cn(
        'px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]',
        compact ? 'mt-2' : ''
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-slate-600">
        <span>
          Hiển thị <strong className="text-slate-800">{startItem}–{endItem}</strong> /{' '}
          <strong className="text-slate-800">{totalItems}</strong> HS
        </span>
        <select
          value={pageSize}
          onChange={e => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="px-1.5 py-0.5 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 focus:outline-none cursor-pointer"
          aria-label="Số dòng mỗi trang"
        >
          {[50, 100, 200, 300, 500].map(size => (
            <option key={size} value={size}>
              {size} / trang
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={safePage <= 1}
          className={navBtnBase}
          title="Trang đầu"
        >
          «
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className={navBtnBase}
          title="Trang trước"
        >
          ‹
        </button>

        {pageNumbers.map((p, idx) =>
          p === '...' ? (
            <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 select-none">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={cn(
                'min-w-[24px] px-1.5 py-0.5 rounded-md border font-bold cursor-pointer transition',
                p === safePage
                  ? activeBtnClass
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              )}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className={navBtnBase}
          title="Trang sau"
        >
          ›
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={safePage >= totalPages}
          className={navBtnBase}
          title="Trang cuối"
        >
          »
        </button>

        <form
          onSubmit={e => {
            e.preventDefault();
            commitJump();
          }}
          className="inline-flex items-center gap-1 ml-1 text-slate-600"
        >
          <span>Trang</span>
          <input
            type="number"
            min={1}
            max={totalPages}
            value={jumpValue}
            onChange={e => setJumpValue(e.target.value)}
            onBlur={commitJump}
            className="w-12 px-1.5 py-0.5 text-center rounded border border-slate-300 bg-white text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <span>/ {totalPages}</span>
        </form>
      </div>
    </div>
  );
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    return getCurrentSession()?.user || null;
  });
  const [showUserManagementModal, setShowUserManagementModal] = useState(false);
  const [forcedLogoutMessage, setForcedLogoutMessage] = useState<string | null>(null);
  const [permissionAlert, setPermissionAlert] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<'HOME' | 'DOI_SOAT' | 'CHUNG_TU' | 'KHAM_SUC_KHOE' | 'XML_3176' | 'TT12_BH01_BH02' | 'CHAM_CONG'>(() =>
    getSessionSync('app_main_tab', 'HOME')
  );
  const [bhxhData, setBhxhData] = useState<any[]>([]);
  const [hisData, setHisData] = useState<any[]>([]);
  const [showBh01StandardModal, setShowBh01StandardModal] = useState(false);
  const [includeMissingBhxhInBh01, setIncludeMissingBhxhInBh01] = useState(false);

  useEffect(() => {
    setSessionSync('app_main_tab', mainTab);
  }, [mainTab]);

  const applyForcedLogout = (reason?: string) => {
    logoutUser();
    resetDoiSoatData();
    clearAllSessionCache().catch(() => {});
    setShowUserManagementModal(false);
    setMainTab('HOME');
    setPermissionAlert(null);
    setCurrentUser(null);
    setForcedLogoutMessage(
      reason || '⛔ Phiên làm việc của bạn đã kết thúc. Vui lòng đăng nhập lại!'
    );
  };

  // Kiểm tra trạng thái & quyền hạn tài khoản theo thời gian thực từ Cloud (tức thì qua Realtime/BroadcastChannel/focus và định kỳ mỗi 4 giây)
  useEffect(() => {
    if (!currentUser) return;
    let mounted = true;
    const checkSessionStatus = async () => {
      try {
        const res = await verifyActiveSession();
        if (!mounted) return;
        if (!res.valid) {
          applyForcedLogout(res.reason);
        } else if (res.user) {
          setCurrentUser(res.user);
        }
      } catch {}
    };

    checkSessionStatus();
    const timer = setInterval(checkSessionStatus, 4000);
    const unsubRealtime = subscribeAuthStateChanges(currentUser.username, () => {
      checkSessionStatus();
    });
    const onFocus = () => checkSessionStatus();
    const onVisibility = () => {
      if (!document.hidden) checkSessionStatus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mounted = false;
      clearInterval(timer);
      unsubRealtime();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser?.id, currentUser?.username]);

  // Cưỡng chế ngay lập tức khi tài khoản bị Tạm ngưng hoặc bị tắt quyền phân hệ đang mở
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.status !== 'ACTIVE') {
      applyForcedLogout(
        currentUser.status === 'PENDING'
          ? '⏳ Tài khoản của bạn đang ở trạng thái CHỜ QUẢN TRỊ VIÊN PHÊ DUYỆT!'
          : '⛔ Tài khoản của bạn đã bị Quản trị viên TẠM NGƯNG HOẠT ĐỘNG!'
      );
      return;
    }
    if (mainTab !== 'HOME' && !canUserAccessModule(currentUser, mainTab)) {
      const label = ALL_MODULES.find(m => m.id === mainTab)?.label || mainTab;
      setMainTab('HOME');
      setPermissionAlert(
        `⛔ Quản trị viên vừa tắt quyền truy cập phân hệ "${label}" đối với tài khoản của bạn!`
      );
    }
  }, [currentUser, mainTab]);

  const resetDoiSoatData = () => {
    setBhxhData([]);
    setHisData([]);
    setBhxhConverted([]);
    setHisConverted([]);
    setBhxhFiles([]);
    setHisFiles([]);
    setResults([]);
    setSummary(null);
    setMatchKeyInfo(null);
    setActiveTab('upload');
    setFilterType('ALL');
    setBhxhSearch('');
    setHisSearch('');
    setResultsSearch('');
    setBhxhPage(1);
    setHisPage(1);
    setResultsPage(1);
    setHasPendingEdits(false);
    setEditedBhxhRows(new Set());
    setEditedHisRows(new Set());
    removeSessionCache('doi_soat_state_v1').catch(() => {});
  };

  const handleSelectModuleTab = (tab: 'HOME' | AppModuleId) => {
    if (tab === 'HOME') {
      setMainTab('HOME');
      return;
    }
    if (!canUserAccessModule(currentUser, tab)) {
      const label = ALL_MODULES.find(m => m.id === tab)?.label || tab;
      const msg = `⛔ Tài khoản của bạn đã bị tắt quyền sử dụng phân hệ "${label}". Vui lòng liên hệ Quản trị viên để được cấp lại!`;
      setPermissionAlert(msg);
      alert(msg);
      return;
    }
    setPermissionAlert(null);
    setMainTab(tab);

    // Xác thực lại ngầm ngay lập tức với Cloud khi người dùng mở module
    verifyActiveSession()
      .then(res => {
        if (!res.valid) {
          applyForcedLogout(res.reason);
        } else if (res.user) {
          setCurrentUser(res.user);
        }
      })
      .catch(() => {});
  };

  const handleLogout = () => {
    logoutUser();
    resetDoiSoatData();
    clearAllSessionCache().catch(() => {});
    setCurrentUser(null);
    setForcedLogoutMessage(null);
    setPermissionAlert(null);
    setMainTab('HOME');
  };
  
  const [bhxhConverted, setBhxhConverted] = useState<TemplateRow[]>([]);
  const [hisConverted, setHisConverted] = useState<TemplateRow[]>([]);

  const [bhxhMapping, setBhxhMapping] = useState<ColumnMapping>({ ...DEFAULT_MAPPING });
  const [hisMapping, setHisMapping] = useState<ColumnMapping>({ ...DEFAULT_MAPPING });
  
  const [results, setResults] = useState<ComparisonResult[]>([]);
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [matchKeyInfo, setMatchKeyInfo] = useState<{
    activeKeyLabels: string[];
    omittedKeyReasons: string[];
  } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'upload' | 'mapping' | 'results'>('upload');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [doiSoatCacheLoaded, setDoiSoatCacheLoaded] = useState(false);

  const [bhxhSort, setBhxhSort] = useState<SortConfig>(null);
  const [hisSort, setHisSort] = useState<SortConfig>(null);
  const [bhxhSearch, setBhxhSearch] = useState('');
  const [hisSearch, setHisSearch] = useState('');
  const [resultsSearch, setResultsSearch] = useState('');
  const [bhxhPage, setBhxhPage] = useState(1);
  const [bhxhPageSize, setBhxhPageSize] = useState(100);
  const [hisPage, setHisPage] = useState(1);
  const [hisPageSize, setHisPageSize] = useState(100);
  const [resultsPage, setResultsPage] = useState(1);
  const [resultsPageSize, setResultsPageSize] = useState(100);
  const [hasPendingEdits, setHasPendingEdits] = useState(false);
  const [editedBhxhRows, setEditedBhxhRows] = useState<Set<number>>(new Set());
  const [editedHisRows, setEditedHisRows] = useState<Set<number>>(new Set());

  useEffect(() => {
    setBhxhPage(1);
  }, [bhxhSearch, bhxhSort, bhxhConverted.length]);

  useEffect(() => {
    setHisPage(1);
  }, [hisSearch, hisSort, hisConverted.length]);

  useEffect(() => {
    setResultsPage(1);
  }, [filterType, resultsSearch, results]);

  const handleSort = (key: keyof TemplateRow, currentSort: SortConfig, setSort: (s: SortConfig) => void) => {
    if (currentSort?.key === key) {
      if (currentSort.dir === 'asc') setSort({ key, dir: 'desc' });
      else setSort(null);
    } else {
      setSort({ key, dir: 'asc' });
    }
  };

  const handleEditConvertedRow = (
    source: 'BHXH' | 'HIS',
    origIdx: number,
    field: keyof TemplateRow,
    value: string | number | null
  ) => {
    if (source === 'BHXH') {
      setBhxhConverted(prev =>
        prev.map((row, idx) => (idx === origIdx ? { ...row, [field]: value } : row))
      );
      setEditedBhxhRows(prev => {
        const next = new Set(prev);
        next.add(origIdx);
        return next;
      });
    } else {
      setHisConverted(prev =>
        prev.map((row, idx) => (idx === origIdx ? { ...row, [field]: value } : row))
      );
      setEditedHisRows(prev => {
        const next = new Set(prev);
        next.add(origIdx);
        return next;
      });
    }
    setHasPendingEdits(true);
  };

  const buildDisplayMeta = (
    data: TemplateRow[],
    query: string,
    sortConfig: SortConfig,
    page: number,
    pageSize: number
  ) => {
    const indexed = data.map((row, origIdx) => ({ row, origIdx }));
    const filtered = query.trim()
      ? indexed.filter(item => matchesTemplateRowSearch(item.row, query))
      : indexed;
    const sorted = !sortConfig
      ? filtered
      : [...filtered].sort((a, b) => {
          let aVal: any = a.row[sortConfig.key];
          let bVal: any = b.row[sortConfig.key];

          if (aVal === null || aVal === undefined) aVal = '';
          if (bVal === null || bVal === undefined) bVal = '';

          if (typeof aVal === 'string' && !isNaN(Number(aVal)) && aVal !== '') aVal = Number(aVal);
          if (typeof bVal === 'string' && !isNaN(Number(bVal)) && bVal !== '') bVal = Number(bVal);

          if (aVal < bVal) return sortConfig.dir === 'asc' ? -1 : 1;
          if (aVal > bVal) return sortConfig.dir === 'asc' ? 1 : -1;
          return 0;
        });

    const totalFiltered = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    const paymentSummary = computeBh01PaymentSummary(sorted.map(item => item.row));

    return {
      items: sorted.slice(start, start + pageSize),
      totalFiltered,
      safePage,
      totalPages,
      paymentSummary,
    };
  };

  const bhxhDisplayMeta = useMemo(
    () => buildDisplayMeta(bhxhConverted, bhxhSearch, bhxhSort, bhxhPage, bhxhPageSize),
    [bhxhConverted, bhxhSearch, bhxhSort, bhxhPage, bhxhPageSize]
  );
  const hisDisplayMeta = useMemo(
    () => buildDisplayMeta(hisConverted, hisSearch, hisSort, hisPage, hisPageSize),
    [hisConverted, hisSearch, hisSort, hisPage, hisPageSize]
  );
  const bhxhTotalPayment = useMemo(
    () => computeBh01PaymentSummary(bhxhConverted),
    [bhxhConverted]
  );
  const hisTotalPayment = useMemo(
    () => computeBh01PaymentSummary(hisConverted),
    [hisConverted]
  );

  const [bhxhFiles, setBhxhFiles] = useState<LoadedFileInfo[]>([]);
  const [hisFiles, setHisFiles] = useState<LoadedFileInfo[]>([]);
  const [appendBhxhOnUpload, setAppendBhxhOnUpload] = useState(false);
  const [appendHisOnUpload, setAppendHisOnUpload] = useState(false);

  // Khôi phục dữ liệu Đối chiếu BH01 khi bấm F5 (cùng phiên trình duyệt)
  useEffect(() => {
    let mounted = true;
    getSessionCache<{
      bhxhData: any[];
      hisData: any[];
      bhxhConverted: TemplateRow[];
      hisConverted: TemplateRow[];
      bhxhMapping: ColumnMapping;
      hisMapping: ColumnMapping;
      bhxhFiles: LoadedFileInfo[];
      hisFiles: LoadedFileInfo[];
      results: ComparisonResult[];
      summary: AuditSummary | null;
      activeTab: 'upload' | 'mapping' | 'results';
      filterType: string;
    }>('doi_soat_state_v1')
      .then(cached => {
        if (!mounted) return;
        if (cached) {
          const healLegacyBh01Row = (r: TemplateRow): TemplateRow => {
            if (r.T_TONGCHI_BV === null || r.T_TONGCHI_BV === undefined) return r;
            const derivedFromBv = normalizeBh01RawMoney(
              r.T_TONGCHI_BV - (r.T_BNTT ?? 0) - (r.T_NGUONKHAC ?? 0)
            );
            const sumBh = normalizeBh01RawMoney((r.T_BHTT ?? 0) + (r.T_BNCCT ?? 0));
            const curBh = r.T_TONGCHI_BH ?? 0;
            if (
              derivedFromBv >= 0 &&
              curBh !== derivedFromBv &&
              Math.abs(curBh - sumBh) < 0.01 &&
              Math.abs(curBh - derivedFromBv) <= 1.01
            ) {
              return { ...r, T_TONGCHI_BH: derivedFromBv };
            }
            return r;
          };

          if (Array.isArray(cached.bhxhData)) setBhxhData(cached.bhxhData);
          if (Array.isArray(cached.hisData)) setHisData(cached.hisData);
          if (Array.isArray(cached.bhxhConverted)) {
            setBhxhConverted(ensureSequentialStt(cached.bhxhConverted.map(healLegacyBh01Row)));
          }
          if (Array.isArray(cached.hisConverted)) {
            setHisConverted(ensureSequentialStt(cached.hisConverted.map(healLegacyBh01Row)));
          }
          if (cached.bhxhMapping) setBhxhMapping(cached.bhxhMapping);
          if (cached.hisMapping) setHisMapping(cached.hisMapping);
          if (Array.isArray(cached.bhxhFiles)) setBhxhFiles(cached.bhxhFiles);
          if (Array.isArray(cached.hisFiles)) setHisFiles(cached.hisFiles);
          if (Array.isArray(cached.results)) {
            setResults(
              cached.results.map(r => ({
                ...r,
                hisItem: r.hisItem ? healLegacyBh01Row(r.hisItem) : undefined,
                bhxhItem: r.bhxhItem ? healLegacyBh01Row(r.bhxhItem) : undefined,
              }))
            );
          }
          if (cached.summary) setSummary(cached.summary);
          if (cached.activeTab) setActiveTab(cached.activeTab);
          if (cached.filterType) setFilterType(cached.filterType);
        }
      })
      .finally(() => {
        if (mounted) setDoiSoatCacheLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Lưu tự động dữ liệu Đối chiếu BH01 vào cache phiên trình duyệt (giữ qua F5, tắt trình duyệt tự xóa)
  useEffect(() => {
    if (!doiSoatCacheLoaded) return;
    setSessionCache('doi_soat_state_v1', {
      bhxhData,
      hisData,
      bhxhConverted,
      hisConverted,
      bhxhMapping,
      hisMapping,
      bhxhFiles,
      hisFiles,
      results,
      summary,
      activeTab,
      filterType,
    }).catch(() => {});
  }, [
    doiSoatCacheLoaded,
    bhxhData,
    hisData,
    bhxhConverted,
    hisConverted,
    bhxhMapping,
    hisMapping,
    bhxhFiles,
    hisFiles,
    results,
    summary,
    activeTab,
    filterType,
  ]);

  const isValidRawDataRow = (row: Record<string, any>, mapping: Partial<ColumnMapping>): boolean => {
    const readField = (mappedCol: string | undefined, fallbacks: string[]): string => {
      if (mappedCol && row[mappedCol] !== undefined && row[mappedCol] !== null && String(row[mappedCol]).trim() !== '') {
        return String(row[mappedCol]).trim();
      }
      for (const fb of fallbacks) {
        if (row[fb] !== undefined && row[fb] !== null && String(row[fb]).trim() !== '') {
          return String(row[fb]).trim();
        }
      }
      return '';
    };

    const hoTen = readField(mapping.HO_TEN, ['HO_TEN', 'HOTEN', 'Họ tên', 'TEN_BENH_NHAN']);
    const maThe = readField(mapping.MA_THE_BHYT, ['MA_THE_BHYT', 'MA_THE', 'Mã thẻ']);
    const maLk = readField(mapping.MA_LK, ['MA_LK', 'MALK', 'Mã LK']);
    const ngayVao = readField(mapping.NGAY_VAO, ['NGAY_VAO', 'Ngày vào']);
    const ngayRa = readField(mapping.NGAY_RA, ['NGAY_RA', 'Ngày ra']);

    if (!hoTen && !maThe && !maLk && !ngayVao && !ngayRa) {
      return false;
    }
    if (!maThe && !maLk && /^(tổng\s*cộng|tổng|cộng|total)\b/i.test(hoTen)) {
      return false;
    }
    return true;
  };

  const isIgnoredAuditSheet = (sheetName: string, allSheetNames: string[]): boolean => {
    const cur = sheetName.trim().toLowerCase();
    const normAll = allSheetNames.map(s => s.trim().toLowerCase());
    if (normAll.includes('mau_01bh') && cur === 'canh_bao_dieu_chinh') {
      return true;
    }
    if (
      normAll.includes('tổng hợp') &&
      (cur === 'sai lệch' ||
        cur === 'thiếu bhxh' ||
        cur === 'thiếu his' ||
        cur === 'bhxh thiếu (chỉ có his)' ||
        cur === 'his thiếu (bhxh dư)' ||
        cur === 'trùng khớp')
    ) {
      return true;
    }
    return false;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'BHXH' | 'HIS') => {
    const inputEl = e.target;
    const files = Array.from(inputEl.files || []);
    inputEl.value = '';
    if (files.length === 0) return;

    const shouldAppend = type === 'BHXH' ? appendBhxhOnUpload : appendHisOnUpload;
    const newFilesInfo: LoadedFileInfo[] = [];
    let combinedData: any[] = [];

    let currentBhxhMapping = shouldAppend ? { ...bhxhMapping } : { ...DEFAULT_MAPPING };
    let currentHisMapping = shouldAppend ? { ...hisMapping } : { ...DEFAULT_MAPPING };

    setIsProcessing(true);

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const parsed = await new Promise<{ rows: any[]; sheets: LoadedSheetInfo[] }>((resolve) => {
          const reader = new FileReader();
          reader.onload = (evt) => {
            const result = evt.target?.result;
            const fileRows: any[] = [];
            const fileSheets: LoadedSheetInfo[] = [];

            if (file.name.toLowerCase().endsWith('.xml')) {
              const xmlRows = parseGiamDinhXml(result as string);
              if (xmlRows.length > 0) {
                const headers = Object.keys(xmlRows[0] as object);
                const smartMapping = smartMapHeaders(headers);
                if (type === 'BHXH') {
                  currentBhxhMapping = { ...currentBhxhMapping, ...smartMapping };
                } else {
                  currentHisMapping = { ...currentHisMapping, ...smartMapping };
                }
                xmlRows.forEach(r => {
                  fileRows.push({
                    ...r,
                    __sourceFile: file.name,
                    __sheetName: 'XML1',
                    __rowMapping: smartMapping,
                  });
                });
                fileSheets.push({ name: 'XML1', count: xmlRows.length, enabled: true });
              }
            } else {
              const wb = XLSX.read(result, { type: 'binary' });
              for (const wsname of wb.SheetNames) {
                if (isIgnoredAuditSheet(wsname, wb.SheetNames)) continue;
                const ws = wb.Sheets[wsname];
                if (!ws) continue;
                // Mở rộng !ref nếu file Excel từ HIS bị giới hạn vùng <dimension ref="A1:T4999"/>
                const cellRefRegex = /^[A-Za-z]{1,3}\d+$/;
                let maxR = -1;
                let maxC = -1;
                let minR = Number.MAX_SAFE_INTEGER;
                let minC = Number.MAX_SAFE_INTEGER;
                if (ws['!ref']) {
                  try {
                    const cur = XLSX.utils.decode_range(ws['!ref']);
                    minR = cur.s.r;
                    minC = cur.s.c;
                    maxR = cur.e.r;
                    maxC = cur.e.c;
                  } catch {
                    // ignore
                  }
                }
                for (const k of Object.keys(ws)) {
                  if (k.startsWith('!') || !cellRefRegex.test(k)) continue;
                  const addr = XLSX.utils.decode_cell(k);
                  if (addr.r < minR) minR = addr.r;
                  if (addr.c < minC) minC = addr.c;
                  if (addr.r > maxR) maxR = addr.r;
                  if (addr.c > maxC) maxC = addr.c;
                }
                if (maxR >= 0 && maxC >= 0) {
                  ws['!ref'] = XLSX.utils.encode_range({
                    s: { r: Math.min(minR, 0), c: Math.min(minC, 0) },
                    e: { r: maxR, c: maxC },
                  });
                }
                const sheetRows = XLSX.utils.sheet_to_json(ws, { defval: "" }) as Record<string, any>[];
                if (sheetRows.length === 0) continue;

                const headers = Object.keys(sheetRows[0] as object);
                const smartMapping = smartMapHeaders(headers);
                if (type === 'BHXH') {
                  currentBhxhMapping = { ...currentBhxhMapping, ...smartMapping };
                } else {
                  currentHisMapping = { ...currentHisMapping, ...smartMapping };
                }

                const validRows = sheetRows.filter(r => isValidRawDataRow(r, smartMapping));
                if (validRows.length === 0) continue;

                validRows.forEach(r => {
                  fileRows.push({
                    ...r,
                    __sourceFile: file.name,
                    __sheetName: wsname,
                    __rowMapping: smartMapping,
                  });
                });
                fileSheets.push({ name: wsname, count: validRows.length, enabled: true });
              }
            }

            resolve({ rows: fileRows, sheets: fileSheets });
          };

          if (file.name.toLowerCase().endsWith('.xml')) {
            reader.readAsText(file);
          } else {
            reader.readAsBinaryString(file);
          }
        });

        combinedData = [...combinedData, ...parsed.rows];
        newFilesInfo.push({ name: file.name, count: parsed.rows.length, sheets: parsed.sheets });
      }

      if (type === 'BHXH') {
        setBhxhMapping(currentBhxhMapping);
        const newRaw = shouldAppend ? [...bhxhData, ...combinedData] : combinedData;
        const nextFiles = shouldAppend ? [...bhxhFiles, ...newFilesInfo] : newFilesInfo;
        setBhxhData(newRaw);
        setBhxhFiles(nextFiles);
        setBhxhConverted(mapExcelToRow(newRaw, currentBhxhMapping, 'BHXH'));
        setEditedBhxhRows(new Set());
      } else {
        setHisMapping(currentHisMapping);
        const newRaw = shouldAppend ? [...hisData, ...combinedData] : combinedData;
        const nextFiles = shouldAppend ? [...hisFiles, ...newFilesInfo] : newFilesInfo;
        setHisData(newRaw);
        setHisFiles(nextFiles);
        setHisConverted(mapExcelToRow(newRaw, currentHisMapping, 'HIS'));
        setEditedHisRows(new Set());
      }
      if (results.length > 0) {
        setHasPendingEdits(true);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleSheet = (type: 'BHXH' | 'HIS', fileIndex: number, sheetName: string) => {
    const sourceFiles = type === 'BHXH' ? bhxhFiles : hisFiles;
    const rawData = type === 'BHXH' ? bhxhData : hisData;
    const mapping = type === 'BHXH' ? bhxhMapping : hisMapping;

    const updatedFiles = sourceFiles.map((f, idx) => {
      if (idx !== fileIndex || !f.sheets) return f;
      const updatedSheets = f.sheets.map(s =>
        s.name === sheetName ? { ...s, enabled: !s.enabled } : s
      );
      const enabledCount = updatedSheets.reduce((sum, s) => sum + (s.enabled ? s.count : 0), 0);
      return { ...f, count: enabledCount, sheets: updatedSheets };
    });

    const enabledSheetKeys = new Set<string>();
    updatedFiles.forEach(f => {
      (f.sheets || []).forEach(s => {
        if (s.enabled) enabledSheetKeys.add(`${f.name}::${s.name}`);
      });
    });

    const filteredRaw = rawData.filter(row => {
      if (!row.__sheetName || !row.__sourceFile) return true;
      return enabledSheetKeys.has(`${row.__sourceFile}::${row.__sheetName}`);
    });

    if (type === 'BHXH') {
      setBhxhFiles(updatedFiles);
      setBhxhConverted(mapExcelToRow(filteredRaw, mapping, 'BHXH'));
      setEditedBhxhRows(new Set());
    } else {
      setHisFiles(updatedFiles);
      setHisConverted(mapExcelToRow(filteredRaw, mapping, 'HIS'));
      setEditedHisRows(new Set());
    }
    if (results.length > 0) {
      setHasPendingEdits(true);
    }
  };

  const handleRemoveFile = (type: 'BHXH' | 'HIS', fileIdx: number) => {
    const sourceFiles = type === 'BHXH' ? bhxhFiles : hisFiles;
    const targetFile = sourceFiles[fileIdx];
    if (!targetFile) return;

    const remainingFiles = sourceFiles.filter((_, idx) => idx !== fileIdx);
    if (remainingFiles.length === 0) {
      clearData(type);
      return;
    }

    const rawData = type === 'BHXH' ? bhxhData : hisData;
    const mapping = type === 'BHXH' ? bhxhMapping : hisMapping;

    const remainingRaw = rawData.filter(row => row.__sourceFile !== targetFile.name);
    const enabledSheetKeys = new Set<string>();
    remainingFiles.forEach(f => {
      (f.sheets || []).forEach(s => {
        if (s.enabled) enabledSheetKeys.add(`${f.name}::${s.name}`);
      });
    });

    const filteredRaw = remainingRaw.filter(row => {
      if (!row.__sheetName || !row.__sourceFile) return true;
      return enabledSheetKeys.has(`${row.__sourceFile}::${row.__sheetName}`);
    });

    if (type === 'BHXH') {
      setBhxhFiles(remainingFiles);
      setBhxhData(remainingRaw);
      setBhxhConverted(mapExcelToRow(filteredRaw, mapping, 'BHXH'));
      setEditedBhxhRows(new Set());
    } else {
      setHisFiles(remainingFiles);
      setHisData(remainingRaw);
      setHisConverted(mapExcelToRow(filteredRaw, mapping, 'HIS'));
      setEditedHisRows(new Set());
    }
    if (results.length > 0) {
      setHasPendingEdits(true);
    }
  };

  const applyMappingUpdate = (type: 'BHXH' | 'HIS') => {
    if (type === 'BHXH' && bhxhData.length > 0) {
      setBhxhConverted(mapExcelToRow(bhxhData, bhxhMapping, 'BHXH'));
      setEditedBhxhRows(new Set());
      setHasPendingEdits(true);
    }
    if (type === 'HIS' && hisData.length > 0) {
      setHisConverted(mapExcelToRow(hisData, hisMapping, 'HIS'));
      setEditedHisRows(new Set());
      setHasPendingEdits(true);
    }
  };

  const clearData = (type: 'BHXH' | 'HIS') => {
    if (type === 'BHXH') {
      setBhxhData([]);
      setBhxhConverted([]);
      setBhxhFiles([]);
      setBhxhSearch('');
      setBhxhPage(1);
      setEditedBhxhRows(new Set());
    } else {
      setHisData([]);
      setHisConverted([]);
      setHisFiles([]);
      setHisSearch('');
      setHisPage(1);
      setEditedHisRows(new Set());
    }
    setHasPendingEdits(false);
  };

  const runComparison = () => {
    setIsProcessing(true);
    setActiveTab('results');

    setTimeout(() => {
      // Bước 1: Ghép cặp hồ sơ theo khóa LK tự tạo (Tên + Năm sinh + Ngày ra + Mã loại KCB + Tổng chi, tự trừ trường thiếu)
      // rồi mới xét MA_LK khi cả 2 bên đều có, bảo đảm không ghép nhầm Ngoại trú (01) <-> Nội trú (03)
      const {
        pairedBhxhForHis,
        usedBhxhIndices,
        hisMetas,
        bhxhMetas,
        activeKeyLabels,
        omittedKeyReasons,
      } = matchBh01Records(hisConverted, bhxhConverted);
      setMatchKeyInfo({ activeKeyLabels, omittedKeyReasons });

      // Chỉ mục Mã loại KCB theo (Họ tên + Năm sinh + Ngày ra) để giải thích rõ khi thiếu hồ sơ cùng ngày khác loại KCB
      const bhxhLoaiByPatientDay = new Map<string, Set<string>>();
      bhxhMetas.forEach(m => {
        if (!m.hoTen || !m.ngayRaDay) return;
        const k = `${m.hoTen}|${m.namSinh}|${m.ngayRaDay}`;
        const s = bhxhLoaiByPatientDay.get(k) || new Set<string>();
        if (m.loaiKcb) s.add(m.loaiKcb);
        bhxhLoaiByPatientDay.set(k, s);
      });

      const hisLoaiByPatientDay = new Map<string, Set<string>>();
      hisMetas.forEach(m => {
        if (!m.hoTen || !m.ngayRaDay) return;
        const k = `${m.hoTen}|${m.namSinh}|${m.ngayRaDay}`;
        const s = hisLoaiByPatientDay.get(k) || new Set<string>();
        if (m.loaiKcb) s.add(m.loaiKcb);
        hisLoaiByPatientDay.set(k, s);
      });

      const comparePair = (hisRow: TemplateRow, bhxhRow: TemplateRow): ComparisonResult => {
        const discrepancies: string[] = [];

        const compareStr = (
          a: string | null | undefined,
          b: string | null | undefined,
          label: string,
          requireBoth = false
        ) => {
          const aTrim = (a ?? '').toString().trim();
          const bTrim = (b ?? '').toString().trim();
          if (aTrim !== '' && bTrim !== '') {
            if (aTrim.toUpperCase() !== bTrim.toUpperCase()) {
              discrepancies.push(`${label} lệch: HIS(${aTrim}) vs BHXH(${bTrim})`);
            }
          } else if (requireBoth && (aTrim !== '' || bTrim !== '')) {
            discrepancies.push(`${label} lệch: HIS(${aTrim || 'trống'}) vs BHXH(${bTrim || 'trống'})`);
          }
        };

        const compareDate = (
          a: string | null | undefined,
          b: string | null | undefined,
          label: string,
          requireBoth = false
        ) => {
          const aTrim = (a ?? '').toString().trim();
          const bTrim = (b ?? '').toString().trim();
          if (aTrim !== '' && bTrim !== '') {
            if (aTrim !== bTrim) {
              discrepancies.push(
                `${label} lệch thời gian: HIS(${formatDateForDisplay(aTrim)}) vs BHXH(${formatDateForDisplay(bTrim)})`
              );
            }
          } else if (requireBoth && (aTrim !== '' || bTrim !== '')) {
            discrepancies.push(
              `${label} lệch thời gian: HIS(${aTrim ? formatDateForDisplay(aTrim) : 'trống'}) vs BHXH(${bTrim ? formatDateForDisplay(bTrim) : 'trống'})`
            );
          }
        };

        const compareGender = (a: string | null | undefined, b: string | null | undefined) => {
          if (!a || !b || a.trim() === '' || b.trim() === '') return;

          const normalize = (val: string) => {
            const v = val.toString().trim().toUpperCase();
            if (v === '1' || v === 'NAM') return 'NAM';
            if (v === '2' || v === 'NỮ' || v === 'NU') return 'NỮ';
            return v;
          };

          if (normalize(a) !== normalize(b)) {
            discrepancies.push(`Giới tính lệch: HIS(${a}) vs BHXH(${b})`);
          }
        };

        const compareDob = (a: string | null | undefined, b: string | null | undefined) => {
          if (a && b && a.trim() !== '' && b.trim() !== '') {
            let aVal = a.toString().trim().toUpperCase();
            let bVal = b.toString().trim().toUpperCase();

            // Xử lý logic yyyy0000 = yyyy0101 (nếu chỉ có năm sinh)
            if (aVal.length === 8 && aVal.endsWith('0000')) aVal = aVal.substring(0, 4) + '0101';
            if (bVal.length === 8 && bVal.endsWith('0000')) bVal = bVal.substring(0, 4) + '0101';

            if (aVal !== bVal) {
              discrepancies.push(`Ngày sinh lệch: HIS(${a}) vs BHXH(${b})`);
            }
          }
        };

        // Đối chiếu Hành chính
        compareStr(hisRow.HO_TEN, bhxhRow.HO_TEN, 'Họ tên', true);
        compareDob(hisRow.NGAY_SINH, bhxhRow.NGAY_SINH);
        compareGender(hisRow.GIOI_TINH, bhxhRow.GIOI_TINH);
        compareStr(hisRow.MA_THE_BHYT, bhxhRow.MA_THE_BHYT, 'Mã thẻ BHYT', true);

        // Đối chiếu Thời gian & Lâm sàng
        compareStr(hisRow.MA_BENH_CHINH, bhxhRow.MA_BENH_CHINH, 'Mã bệnh chính', true);
        compareDate(hisRow.NGAY_VAO, bhxhRow.NGAY_VAO, 'Ngày vào', true);
        compareDate(hisRow.NGAY_VAO_NOI_TRU, bhxhRow.NGAY_VAO_NOI_TRU, 'Ngày vào nội trú');
        compareDate(hisRow.NGAY_RA, bhxhRow.NGAY_RA, 'Ngày ra', true);
        compareStr(hisRow.SO_NGAY_DTRI, bhxhRow.SO_NGAY_DTRI, 'Số ngày ĐTrị');

        const hLoai = normalizeLoaiKcb(hisRow.MA_LOAI_KCB);
        const bLoai = normalizeLoaiKcb(bhxhRow.MA_LOAI_KCB);
        if (hLoai !== '' && bLoai !== '' && hLoai !== bLoai) {
          discrepancies.push(`Loại KCB lệch: HIS(${hLoai}) vs BHXH(${bLoai})`);
        }

        // Đối chiếu Tài chính (giữ nguyên số thập phân, không báo lỗi giả cho chênh lệch làm tròn <= 1đ)
        const moneyCheck = compareBh01MoneyPair(hisRow, bhxhRow);
        if (moneyCheck.discrepancies.length > 0) {
          discrepancies.push(...moneyCheck.discrepancies);
        }

        // Đối chiếu Khác
        compareStr(hisRow.MA_CSKCB, bhxhRow.MA_CSKCB, 'Mã CSKCB');
        compareStr(hisRow.NAM_QT, bhxhRow.NAM_QT, 'Năm QT');
        compareStr(hisRow.THANG_QT, bhxhRow.THANG_QT, 'Tháng QT');

        if (discrepancies.length > 0) {
          return {
            match: false,
            type: 'DISCREPANCY',
            details: discrepancies,
            hisItem: hisRow,
            bhxhItem: bhxhRow,
          };
        }
        return {
          match: true,
          type: 'MATCH',
          details:
            moneyCheck.roundingNotes.length > 0
              ? [`Khớp (lệch làm tròn số lẻ HIS ↔ BHXH ≤ 1đ: ${moneyCheck.roundingNotes.join('; ')})`]
              : ['Khớp dữ liệu'],
          hisItem: hisRow,
          bhxhItem: bhxhRow,
        };
      };

      // Bước 1: Thu thập Thiếu BHXH & Thiếu HIS trước
      const missingBhxhResults: ComparisonResult[] = [];
      const missingHisResults: ComparisonResult[] = [];
      // Bước 2: Thu thập Sai lệch chi tiết & Khớp sau
      const discrepancyResults: ComparisonResult[] = [];
      const matchResults: ComparisonResult[] = [];

      hisConverted.forEach((hisRow, hIdx) => {
        const bIdx = pairedBhxhForHis.get(hIdx);
        if (bIdx === undefined) {
          const m = hisMetas[hIdx];
          const dayKey = m.hoTen && m.ngayRaDay ? `${m.hoTen}|${m.namSinh}|${m.ngayRaDay}` : '';
          const otherTypes = dayKey
            ? [...(bhxhLoaiByPatientDay.get(dayKey) || [])].filter(t => t !== m.loaiKcb)
            : [];
          const baseMsg = `Bên BHXH thiếu hồ sơ này (chỉ có trên HIS) — ${hisRow.HO_TEN || '—'} | Thẻ: ${hisRow.MA_THE_BHYT || '—'} | Loại KCB: ${m.loaiKcb || '—'} | Ngày ra: ${formatDateForDisplay(hisRow.NGAY_RA || hisRow.NGAY_VAO)} | Tổng chi: ${formatBh01Amount(getRowTongChi(hisRow))}`;
          const msg =
            otherTypes.length > 0
              ? `${baseMsg} (Lưu ý: trên BHXH cùng ngày có Loại KCB: ${otherTypes.join(', ')})`
              : baseMsg;
          missingBhxhResults.push({
            match: false,
            type: 'MISSING_BHXH',
            details: [msg],
            hisItem: hisRow,
          });
        } else {
          const pairRes = comparePair(hisRow, bhxhConverted[bIdx]);
          if (pairRes.type === 'DISCREPANCY') discrepancyResults.push(pairRes);
          else matchResults.push(pairRes);
        }
      });

      bhxhConverted.forEach((bhxhRow, bIdx) => {
        if (!usedBhxhIndices.has(bIdx)) {
          const m = bhxhMetas[bIdx];
          const dayKey = m.hoTen && m.ngayRaDay ? `${m.hoTen}|${m.namSinh}|${m.ngayRaDay}` : '';
          const otherTypes = dayKey
            ? [...(hisLoaiByPatientDay.get(dayKey) || [])].filter(t => t !== m.loaiKcb)
            : [];
          const baseMsg = `Bên HIS thiếu hồ sơ này (bên BHXH đang dư) — ${bhxhRow.HO_TEN || '—'} | Thẻ: ${bhxhRow.MA_THE_BHYT || '—'} | Loại KCB: ${m.loaiKcb || '—'} | Ngày ra: ${formatDateForDisplay(bhxhRow.NGAY_RA || bhxhRow.NGAY_VAO)} | Tổng chi: ${formatBh01Amount(getRowTongChi(bhxhRow))}`;
          const msg =
            otherTypes.length > 0
              ? `${baseMsg} (Lưu ý: trên HIS cùng ngày có Loại KCB: ${otherTypes.join(', ')})`
              : baseMsg;
          missingHisResults.push({
            match: false,
            type: 'MISSING_HIS',
            details: [msg],
            bhxhItem: bhxhRow,
          });
        }
      });

      const finalResults: ComparisonResult[] = [
        ...missingBhxhResults,
        ...missingHisResults,
        ...discrepancyResults,
        ...matchResults,
      ];

      setResults(finalResults);
      setSummary({
        totalBHXH: bhxhConverted.length,
        totalHIS: hisConverted.length,
        totalMatch: matchResults.length,
        missingBHXH: missingBhxhResults.length,
        missingHIS: missingHisResults.length,
        discrepancies: discrepancyResults.length,
        warnings: finalResults.filter(r => r.type === 'WARNING').length,
      });
      setHasPendingEdits(false);
      setIsProcessing(false);
    }, 500);
  };

  const exportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    
    const createSheet = (sheetName: string, dataToExport: ComparisonResult[]) => {
      const sheet = workbook.addWorksheet(sheetName);
      
      sheet.columns = [
        { header: 'STT', key: 'STT', width: 10 },
        { header: 'TRẠNG THÁI ĐỐI CHIẾU', key: 'TRANG_THAI', width: 28 },
        { header: 'NGUỒN HỒ SƠ', key: 'NGUON_HOSO', width: 24 },
        { header: 'MA_LK', key: 'MA_LK', width: 20 },
        { header: 'HO_TEN', key: 'HO_TEN', width: 25 },
        { header: 'NGAY_SINH', key: 'NGAY_SINH', width: 15 },
        { header: 'GIOI_TINH', key: 'GIOI_TINH', width: 10 },
        { header: 'MA_THE_BHYT', key: 'MA_THE_BHYT', width: 20 },
        { header: 'MA_BENH_CHINH', key: 'MA_BENH_CHINH', width: 15 },
        { header: 'NGAY_VAO', key: 'NGAY_VAO', width: 15 },
        { header: 'NGAY_VAO_NOI_TRU', key: 'NGAY_VAO_NOI_TRU', width: 15 },
        { header: 'NGAY_RA', key: 'NGAY_RA', width: 15 },
        { header: 'SO_NGAY_DTRI', key: 'SO_NGAY_DTRI', width: 10 },
        { header: 'MA_LOAI_KCB', key: 'MA_LOAI_KCB', width: 10 },
        { header: 'T_TONGCHI_BV', key: 'T_TONGCHI_BV', width: 15 },
        { header: 'T_TONGCHI_BH', key: 'T_TONGCHI_BH', width: 15 },
        { header: 'T_BHTT', key: 'T_BHTT', width: 15 },
        { header: 'T_BNCCT', key: 'T_BNCCT', width: 15 },
        { header: 'T_BNTT', key: 'T_BNTT', width: 15 },
        { header: 'T_NGUONKHAC', key: 'T_NGUONKHAC', width: 15 },
        { header: 'MA_CSKCB', key: 'MA_CSKCB', width: 15 },
        { header: 'NAM_QT', key: 'NAM_QT', width: 10 },
        { header: 'THANG_QT', key: 'THANG_QT', width: 10 },
        { header: 'KẾT QUẢ ĐỐI CHIẾU', key: 'KET_QUA', width: 42 }
      ];

      const pushTemplateRow = (
        item: TemplateRow,
        idx: number,
        trangThai: string,
        nguonHoSo: string,
        ketQua: string
      ) => {
        const addedRow = sheet.addRow({
          STT: item.STT || idx + 1,
          TRANG_THAI: trangThai,
          NGUON_HOSO: nguonHoSo,
          MA_LK: item.MA_LK,
          HO_TEN: item.HO_TEN,
          NGAY_SINH: item.NGAY_SINH,
          GIOI_TINH: item.GIOI_TINH,
          MA_THE_BHYT: item.MA_THE_BHYT,
          MA_BENH_CHINH: item.MA_BENH_CHINH,
          NGAY_VAO: item.NGAY_VAO,
          NGAY_VAO_NOI_TRU: item.NGAY_VAO_NOI_TRU,
          NGAY_RA: item.NGAY_RA,
          SO_NGAY_DTRI: item.SO_NGAY_DTRI,
          MA_LOAI_KCB: item.MA_LOAI_KCB,
          T_TONGCHI_BV: item.T_TONGCHI_BV,
          T_TONGCHI_BH: item.T_TONGCHI_BH,
          T_BHTT: item.T_BHTT,
          T_BNCCT: item.T_BNCCT,
          T_BNTT: item.T_BNTT,
          T_NGUONKHAC: item.T_NGUONKHAC,
          MA_CSKCB: item.MA_CSKCB,
          NAM_QT: item.NAM_QT,
          THANG_QT: item.THANG_QT,
          KET_QUA: ketQua,
        });
        const moneyColKeys = ['T_TONGCHI_BV', 'T_TONGCHI_BH', 'T_BHTT', 'T_BNCCT', 'T_BNTT', 'T_NGUONKHAC'] as const;
        for (const mk of moneyColKeys) {
          const v = item[mk];
          if (typeof v === 'number' && Number.isFinite(v)) {
            addedRow.getCell(mk).numFmt = Math.abs(v - Math.round(v)) >= 1e-6 ? '#,##0.0#' : '#,##0';
          }
        }
      };

      dataToExport.forEach((r, idx) => {
        if (r.type === 'MISSING_BHXH' && r.hisItem) {
          pushTemplateRow(
            r.hisItem,
            idx,
            'BHXH THIẾU (Chỉ có trên HIS)',
            'Chỉ có ở HIS',
            r.details.join('; ')
          );
        } else if (r.type === 'MISSING_HIS' && r.bhxhItem) {
          pushTemplateRow(
            r.bhxhItem,
            idx,
            'HIS THIẾU (Bên BHXH dư)',
            'Chỉ có ở BHXH (BHXH dư)',
            r.details.join('; ')
          );
        } else if (r.type === 'DISCREPANCY') {
          if (r.hisItem) {
            pushTemplateRow(
              r.hisItem,
              idx,
              'SAI LỆCH DỮ LIỆU',
              'HIS',
              r.details.join('; ')
            );
          }
          if (r.bhxhItem) {
            pushTemplateRow(
              r.bhxhItem,
              idx,
              'DÒNG ĐỐI CHIẾU BHXH',
              'BHXH (Đối chiếu)',
              'Đối chiếu với dòng HIS phía trên'
            );
          }
        } else {
          const item = r.hisItem || r.bhxhItem;
          if (item) {
            pushTemplateRow(
              item,
              idx,
              r.type === 'MATCH' ? 'KHỚP 100%' : 'CẢNH BÁO',
              'HIS & BHXH',
              r.type !== 'MATCH' ? r.details.join('; ') : 'Khớp'
            );
          }
        }
      });
    };

    const missingBhxhRows = results.filter(r => r.type === 'MISSING_BHXH');
    const missingHisRows = results.filter(r => r.type === 'MISSING_HIS');
    const discrepancyRows = results.filter(r => r.type === 'DISCREPANCY');
    const matchRows = results.filter(r => r.type === 'MATCH');

    createSheet('Tổng hợp', results);
    if (missingBhxhRows.length > 0) createSheet('BHXH thiếu (chỉ có HIS)', missingBhxhRows);
    if (missingHisRows.length > 0) createSheet('HIS thiếu (BHXH dư)', missingHisRows);
    if (discrepancyRows.length > 0) createSheet('Sai lệch', discrepancyRows);
    createSheet('Trùng khớp', matchRows);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Xuat_21_Cot_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`;
    a.click();
  };

  const step2Breakdown = useMemo(() => {
    let moneyCount = 0;
    let dateCount = 0;
    let clinicalAdminCount = 0;
    for (const res of results) {
      if (res.type !== 'DISCREPANCY') continue;
      let hasMoney = false;
      let hasDate = false;
      let hasOther = false;
      for (const d of res.details) {
        if (/^(T_TONGCHI_BV|T_TONGCHI_BH|T_BHTT|T_BNCCT|T_BNTT|T_NGUONKHAC)\b/.test(d)) {
          hasMoney = true;
        } else if (/(lệch thời gian|Ngày sinh lệch|Số ngày ĐTrị|Năm QT|Tháng QT)/.test(d)) {
          hasDate = true;
        } else {
          hasOther = true;
        }
      }
      if (hasMoney) moneyCount++;
      if (hasDate) dateCount++;
      if (hasOther) clinicalAdminCount++;
    }
    return { moneyCount, dateCount, clinicalAdminCount };
  }, [results]);

  const filteredResults = useMemo(() => {
    const byType = filterType === 'ALL' ? results : results.filter(r => r.type === filterType);
    if (!resultsSearch.trim()) return byType;
    const q = normalizeSearchText(resultsSearch);
    return byType.filter(res => {
      if (res.hisItem && matchesTemplateRowSearch(res.hisItem, resultsSearch)) return true;
      if (res.bhxhItem && matchesTemplateRowSearch(res.bhxhItem, resultsSearch)) return true;
      return normalizeSearchText(res.details.join(' ')).includes(q);
    });
  }, [results, filterType, resultsSearch]);

  const resultsDisplayMeta = useMemo(() => {
    const totalFiltered = filteredResults.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / resultsPageSize));
    const safePage = Math.min(Math.max(1, resultsPage), totalPages);
    const start = (safePage - 1) * resultsPageSize;
    return {
      items: filteredResults.slice(start, start + resultsPageSize),
      totalFiltered,
      safePage,
      totalPages,
      start,
    };
  }, [filteredResults, resultsPage, resultsPageSize]);

  const bh01StandardDataset = useMemo(() => {
    if (!showBh01StandardModal || results.length === 0) return null;
    return buildStandardBh01Dataset(results, includeMissingBhxhInBh01);
  }, [showBh01StandardModal, results, includeMissingBhxhInBh01]);

  const handlePushStandardBh01ToTt12 = async () => {
    if (!bh01StandardDataset || bh01StandardDataset.rows.length === 0) return;
    try {
      const existing = await getSessionCache<Record<string, Record<string, string>[]>>('tt12_rows_by_table_v1');
      const config01Bh = TT12_CONFIGS.find(c => c.tableCode === 'MAU_01BH');
      const nextRows = bh01StandardDataset.rows.map((row, idx) => {
        const strRow: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          strRow[k] = String(v ?? '');
        });
        return config01Bh ? normalizeAndEnrichRow(strRow, config01Bh, idx + 1) : strRow;
      });
      await setSessionCache('tt12_rows_by_table_v1', {
        ...(existing || {}),
        MAU_01BH: nextRows,
      });
      setSessionSync('tt12_sub_tab', 'XML_TT12_01BH');
      setSessionSync('tt12_selected_table_code', 'MAU_01BH');
      setShowBh01StandardModal(false);
      handleSelectModuleTab('TT12_BH01_BH02');
    } catch (err: any) {
      alert('Không thể chuyển dữ liệu sang Chứng từ TT12: ' + (err?.message || err));
    }
  };

  if (!currentUser) {
    return (
      <AuthScreen
        onLoginSuccess={user => {
          setCurrentUser(user);
          setForcedLogoutMessage(null);
        }}
        forcedLogoutMessage={forcedLogoutMessage}
      />
    );
  }

  return (
    <div 
      className={cn(
        "min-h-screen text-slate-900 font-sans selection:bg-lime-300 selection:text-lime-900 bg-cover bg-center bg-fixed relative",
        mainTab === 'TT12_BH01_BH02' || mainTab === 'XML_3176'
          ? "h-screen pb-[38px] overflow-hidden flex flex-col"
          : "pb-12"
      )}
      style={{ 
        backgroundImage: "url('/hinh_nen.png')",
        backgroundColor: "rgba(57, 255, 20, 0.15)", // Neon green overlay
        backgroundBlendMode: "overlay"
      }}
    >
      {/* Sidebar liên kết nhanh - chỉ hiện trên trang HOME */}
      {mainTab === 'HOME' && <QuickLinksSidebar />}

      <header className="bg-white/95 backdrop-blur-md border-b border-slate-300 sticky top-0 z-50 shadow-xs">
        <div className="w-full px-3 py-1.5 min-h-11 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto">
          {/* Logo + Home button */}
          <button
            onClick={() => setMainTab('HOME')}
            className={cn(
              "flex items-center gap-1.5 group transition-all rounded-lg px-2.5 py-1 border shrink-0 cursor-pointer whitespace-nowrap",
              mainTab === 'HOME'
                ? "bg-blue-50 border-blue-300 shadow-2xs"
                : "bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300"
            )}
            title="Về Trang chủ"
          >
            <div className={cn(
              "w-6 h-6 rounded-md flex items-center justify-center text-white transition-all shrink-0",
              mainTab === 'HOME' ? "bg-blue-700" : "bg-blue-600 group-hover:bg-blue-700"
            )}>
              <Home className="w-3.5 h-3.5" />
            </div>
            <h1 className="text-[11.5px] font-extrabold tracking-tight text-slate-800 flex items-center gap-1 whitespace-nowrap">
              <span>TRANG CHỦ</span>
              {mainTab === 'HOME' && (
                <span className="bg-blue-100 text-[9px] px-1.5 py-px rounded text-blue-700 font-bold border border-blue-200">
                  ĐỐI CHIẾU & CHỨNG TỪ
                </span>
              )}
            </h1>
          </button>

          {mainTab !== 'HOME' && (
          <nav className="flex items-center justify-center gap-1.5 flex-nowrap shrink-0">
            {(
              [
                {
                  id: 'DOI_SOAT' as AppModuleId,
                  label: 'ĐỐI CHIẾU BH01',
                  activeCls: 'bg-slate-800 text-white border-slate-800 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50 hover:border-slate-400',
                  icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  id: 'TT12_BH01_BH02' as AppModuleId,
                  label: 'CHỨNG TỪ TT12',
                  badge: 'BH01 • BH02',
                  activeCls: 'bg-purple-600 text-white border-purple-600 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-purple-50 hover:border-purple-300',
                  badgeIdleCls: 'bg-purple-50 text-purple-800 border-purple-200',
                  icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  id: 'CHUNG_TU' as AppModuleId,
                  label: 'HỒ SƠ CHỨNG TỪ',
                  badge: 'TT25',
                  activeCls: 'bg-blue-600 text-white border-blue-600 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-blue-50 hover:border-blue-300',
                  badgeIdleCls: 'bg-blue-50 text-blue-700 border-blue-200',
                  icon: <FileCode2 className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  id: 'XML_3176' as AppModuleId,
                  label: 'ĐỌC VÀ KÝ XML 3176 - 3556',
                  badge: '15 BẢNG',
                  activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-amber-50 hover:border-amber-300',
                  badgeIdleCls: 'bg-amber-50 text-amber-800 border-amber-200',
                  icon: <FileCode2 className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  id: 'KHAM_SUC_KHOE' as AppModuleId,
                  label: 'KHÁM SỨC KHỎE',
                  badge: 'EMRHUB',
                  activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-emerald-50 hover:border-emerald-300',
                  badgeIdleCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                  icon: <FileCode2 className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  id: 'CHAM_CONG' as AppModuleId,
                  label: 'CHẤM CÔNG VÀ DOANH THU',
                  badge: 'XML 2 + XML 3',
                  activeCls: 'bg-teal-600 text-white border-teal-600 shadow-xs',
                  idleCls: 'bg-white text-slate-600 border-slate-300 hover:bg-teal-50 hover:border-teal-300',
                  badgeIdleCls: 'bg-teal-50 text-teal-700 border-teal-200',
                  icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
                },
              ]
            ).map(item => {
              const allowed = canUserAccessModule(currentUser, item.id);
              const isActive = mainTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectModuleTab(item.id)}
                  title={allowed ? item.label : `Đã tắt quyền truy cập phân hệ ${item.label}`}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 border whitespace-nowrap cursor-pointer shrink-0",
                    !allowed
                      ? "bg-slate-100 text-slate-400 border-slate-200 opacity-55"
                      : isActive
                        ? item.activeCls
                        : item.idleCls
                  )}
                >
                  {allowed ? item.icon : <Lock className="w-3.5 h-3.5 shrink-0 text-rose-500" />}
                  <span className={!allowed ? "line-through" : undefined}>{item.label}</span>
                  {item.badge && (
                    <span
                      className={cn(
                        "text-[9px] px-1 py-px rounded border",
                        !allowed
                          ? "bg-rose-50 text-rose-600 border-rose-200"
                          : isActive
                            ? "bg-white/20 text-white border-white/30"
                            : item.badgeIdleCls
                      )}
                    >
                      {allowed ? item.badge : 'KHÓA'}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          )}

          <div className="flex items-center gap-1.5 text-[10px] font-semibold shrink-0">
            <a
              href="/HUONG_DAN_SU_DUNG_6_PHAN.txt"
              download="HUONG_DAN_SU_DUNG_6_PHAN.txt"
              className="px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all cursor-pointer whitespace-nowrap"
              title="Tải file Hướng dẫn sử dụng chi tiết đầy đủ 7 phần (File Note .txt)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>HDSD (.txt)</span>
            </a>

            {/* Badge Thông tin tài khoản đang đăng nhập */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-300 text-slate-700">
              <div className={cn(
                "w-4 h-4 rounded flex items-center justify-center text-[9px] font-black text-white shrink-0",
                currentUser.role === 'ADMIN' ? "bg-indigo-600" : "bg-blue-600"
              )}>
                {(currentUser.fullName || currentUser.username || 'U').charAt(0).toUpperCase()}
              </div>
              <span className="font-bold text-slate-800 max-w-[130px] truncate" title={currentUser.fullName || currentUser.username}>
                {currentUser.fullName || currentUser.username}
              </span>
              <span className={cn(
                "text-[9px] px-1 py-px rounded font-extrabold border",
                currentUser.role === 'ADMIN'
                  ? "bg-indigo-100 text-indigo-700 border-indigo-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              )}>
                {currentUser.role === 'ADMIN' ? 'ADMIN' : `@${currentUser.username}`}
              </span>
            </div>

            {/* Nút Quản lý Người dùng (Admin) / Đổi mật khẩu (User) */}
            <button
              onClick={() => setShowUserManagementModal(true)}
              className={cn(
                "px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 border transition-all cursor-pointer",
                currentUser.role === 'ADMIN'
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700 shadow-xs"
                  : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
              )}
              title={currentUser.role === 'ADMIN' ? "Mở Bảng Quản Trị Người Dùng (Duyệt, Tạo TK, Reset MK, Tạm ngưng, Xóa)" : "Cài đặt tài khoản & Đổi mật khẩu"}
            >
              {currentUser.role === 'ADMIN' ? (
                <>
                  <Users className="w-3.5 h-3.5" />
                  <span>Quản lý User</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                  <span>Đổi MK</span>
                </>
              )}
            </button>

            {/* Nút Đăng xuất */}
            <button
              onClick={handleLogout}
              className="px-2 py-1 rounded-lg font-bold flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-all cursor-pointer"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
          </div>
        </div>
      </header>

      {mainTab === 'HOME' || !canUserAccessModule(currentUser, mainTab) ? (
        <motion.div
          key="home"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 flex flex-col items-center justify-center z-40"
          style={{
            backgroundImage: "url('/hinh_nen.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        >
          {/* Overlay tối nhẹ để text dễ đọc */}
          <div className="absolute inset-0 bg-black/20" />
          {/* Nội dung trung tâm */}
          <div className="relative z-10 flex flex-col items-center gap-6 text-center px-6 max-w-[1440px]">
            <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-6 py-3 rounded-2xl border border-white/20 shadow-2xl">
              <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <div className="text-left">
                <h1 className="text-3xl font-black text-white tracking-tight drop-shadow-lg">ĐỐI CHIẾU VÀ CHỨNG TỪ</h1>
                <p className="text-white/70 text-sm font-semibold tracking-widest">BHYT · TT25 · ENTERPRISE</p>
              </div>
            </div>

            {permissionAlert && (
              <div className="max-w-2xl w-full bg-rose-950/90 border border-rose-400/60 text-rose-100 px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-between gap-3 text-xs font-bold backdrop-blur-md">
                <div className="flex items-center gap-2 text-left">
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>{permissionAlert}</span>
                </div>
                <button
                  onClick={() => setPermissionAlert(null)}
                  className="text-rose-200 hover:text-white cursor-pointer shrink-0"
                  title="Đóng thông báo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {currentUser.role !== 'ADMIN' && (!currentUser.allowedModules || currentUser.allowedModules.length === 0) && (
              <div className="max-w-2xl w-full bg-amber-950/90 border border-amber-400/60 text-amber-100 px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-center gap-2 text-xs font-bold backdrop-blur-md">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Tài khoản của bạn hiện đang bị tắt tất cả phân hệ sử dụng. Vui lòng liên hệ Admin để được cấp quyền!</span>
              </div>
            )}

            <div className="flex flex-wrap items-stretch justify-center gap-3.5 mt-2">
              <button
                onClick={() => handleSelectModuleTab('DOI_SOAT')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-3 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-sm",
                  canUserAccessModule(currentUser, 'DOI_SOAT')
                    ? "bg-white/95 hover:bg-white text-slate-800 hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'DOI_SOAT') ? (
                  <BarChart3 className="w-5 h-5 text-indigo-600 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span className={!canUserAccessModule(currentUser, 'DOI_SOAT') ? 'line-through' : undefined}>ĐỐI CHIẾU BH01</span>
                {!canUserAccessModule(currentUser, 'DOI_SOAT') && (
                  <span className="bg-rose-500/80 text-white text-[10px] px-1.5 py-0.5 rounded font-bold">Khóa quyền</span>
                )}
              </button>
              <button
                onClick={() => handleSelectModuleTab('TT12_BH01_BH02')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-2 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-left",
                  canUserAccessModule(currentUser, 'TT12_BH01_BH02')
                    ? "bg-purple-600/95 hover:bg-purple-600 text-white hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'TT12_BH01_BH02') ? (
                  <ShieldCheck className="w-5 h-5 shrink-0 text-purple-100" />
                ) : (
                  <Lock className="w-5 h-5 shrink-0 text-rose-400" />
                )}
                <div className="flex flex-col leading-tight">
                  <span className={cn("text-[13px] font-black tracking-tight", !canUserAccessModule(currentUser, 'TT12_BH01_BH02') && "line-through")}>CHỨNG TỪ TT12 - BH01 - BH02</span>
                  <span className="text-[10px] font-bold text-purple-100/90 mt-0.5">
                    {canUserAccessModule(currentUser, 'TT12_BH01_BH02') ? 'Bảng 1–6 • Mẫu 01/BH • Ký PDF 02/BH' : 'Đã tắt quyền sử dụng'}
                  </span>
                </div>
              </button>
              <button
                onClick={() => handleSelectModuleTab('CHUNG_TU')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-3 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-sm",
                  canUserAccessModule(currentUser, 'CHUNG_TU')
                    ? "bg-blue-600/95 hover:bg-blue-600 text-white hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'CHUNG_TU') ? (
                  <FileCode2 className="w-5 h-5 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span className={!canUserAccessModule(currentUser, 'CHUNG_TU') ? 'line-through' : undefined}>HỒ SƠ CHỨNG TỪ</span>
                <span className={cn("text-[10px] px-2 py-0.5 rounded font-bold", canUserAccessModule(currentUser, 'CHUNG_TU') ? "bg-white/20" : "bg-rose-500/80 text-white")}>
                  {canUserAccessModule(currentUser, 'CHUNG_TU') ? 'TT25' : 'Khóa quyền'}
                </span>
              </button>
              <button
                onClick={() => handleSelectModuleTab('XML_3176')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-3 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-sm",
                  canUserAccessModule(currentUser, 'XML_3176')
                    ? "bg-amber-600/95 hover:bg-amber-600 text-white hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'XML_3176') ? (
                  <FileCode2 className="w-5 h-5 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span className={!canUserAccessModule(currentUser, 'XML_3176') ? 'line-through' : undefined}>ĐỌC VÀ KÝ XML 3176 - 3556</span>
                <span className={cn("text-[10px] px-2 py-0.5 rounded font-bold", canUserAccessModule(currentUser, 'XML_3176') ? "bg-white/20" : "bg-rose-500/80 text-white")}>
                  {canUserAccessModule(currentUser, 'XML_3176') ? '15 BẢNG' : 'Khóa quyền'}
                </span>
              </button>
              <button
                onClick={() => handleSelectModuleTab('KHAM_SUC_KHOE')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-3 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-sm",
                  canUserAccessModule(currentUser, 'KHAM_SUC_KHOE')
                    ? "bg-emerald-600/95 hover:bg-emerald-600 text-white hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'KHAM_SUC_KHOE') ? (
                  <FileCode2 className="w-5 h-5 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span className={!canUserAccessModule(currentUser, 'KHAM_SUC_KHOE') ? 'line-through' : undefined}>KHÁM SỨC KHỎE</span>
                <span className={cn("text-[10px] px-2 py-0.5 rounded font-bold", canUserAccessModule(currentUser, 'KHAM_SUC_KHOE') ? "bg-white/20" : "bg-rose-500/80 text-white")}>
                  {canUserAccessModule(currentUser, 'KHAM_SUC_KHOE') ? 'API' : 'Khóa quyền'}
                </span>
              </button>
              <button
                onClick={() => handleSelectModuleTab('CHAM_CONG')}
                className={cn(
                  "flex items-center gap-2.5 font-extrabold px-5 py-3 rounded-xl shadow-lg transition-all backdrop-blur-sm cursor-pointer text-sm",
                  canUserAccessModule(currentUser, 'CHAM_CONG')
                    ? "bg-teal-600/95 hover:bg-teal-600 text-white hover:shadow-xl hover:scale-105"
                    : "bg-slate-800/70 text-slate-300 border border-white/15 opacity-60 grayscale"
                )}
              >
                {canUserAccessModule(currentUser, 'CHAM_CONG') ? (
                  <Clock className="w-5 h-5 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span className={!canUserAccessModule(currentUser, 'CHAM_CONG') ? 'line-through' : undefined}>CHẤM CÔNG VÀ DOANH THU</span>
                <span className={cn("text-[10px] px-2 py-0.5 rounded font-bold", canUserAccessModule(currentUser, 'CHAM_CONG') ? "bg-white/20" : "bg-rose-500/80 text-white")}>
                  {canUserAccessModule(currentUser, 'CHAM_CONG') ? 'XML 2 + XML 3' : 'Khóa quyền'}
                </span>
              </button>
            </div>
            <div className="flex items-center gap-2 mt-1 bg-slate-900/60 backdrop-blur-md px-4 py-2 rounded-xl border border-white/15 text-xs text-white/90">
              <span>Xin chào, <strong className="text-amber-300">{currentUser.fullName}</strong> ({currentUser.role === 'ADMIN' ? 'Quản trị viên' : `@${currentUser.username}`})</span>
              <span className="text-white/30">|</span>
              <button
                onClick={() => setShowUserManagementModal(true)}
                className="text-blue-300 hover:text-blue-200 font-bold underline underline-offset-2 flex items-center gap-1 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                {currentUser.role === 'ADMIN' ? 'Quản lý Người dùng' : 'Đổi mật khẩu'}
              </button>
              <span className="text-white/30">|</span>
              <a
                href="/HUONG_DAN_SU_DUNG_6_PHAN.txt"
                download="HUONG_DAN_SU_DUNG_6_PHAN.txt"
                className="text-emerald-300 hover:text-emerald-200 font-bold underline underline-offset-2 flex items-center gap-1 cursor-pointer"
                title="Tải file Hướng dẫn sử dụng chi tiết đầy đủ 7 phần (File Note .txt)"
              >
                <Download className="w-3.5 h-3.5" />
                Tải HDSD đầy đủ (.txt)
              </a>
              <span className="text-white/30">|</span>
              <button
                onClick={handleLogout}
                className="text-rose-300 hover:text-rose-200 font-bold underline underline-offset-2 flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          </div>
        </motion.div>
      ) : mainTab === 'CHUNG_TU' ? (
        <Suspense fallback={<div className="flex-1 flex items-center justify-center p-10 text-sm font-semibold text-slate-600">Đang tải phân hệ...</div>}>
          <HoSoChungTu onGoHome={() => setMainTab('HOME')} />
        </Suspense>
      ) : mainTab === 'KHAM_SUC_KHOE' ? (
        <Suspense fallback={<div className="flex-1 flex items-center justify-center p-10 text-sm font-semibold text-slate-600">Đang tải phân hệ...</div>}>
          <KhamSucKhoe onGoHome={() => setMainTab('HOME')} />
        </Suspense>
      ) : mainTab === 'XML_3176' ? (
        <main className="max-w-[1600px] w-full mx-auto px-4 py-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <Suspense fallback={<div className="flex-1 flex items-center justify-center p-10 text-sm font-semibold text-slate-600">Đang tải phân hệ...</div>}>
            <Xml3176Module />
          </Suspense>
        </main>
      ) : mainTab === 'TT12_BH01_BH02' ? (
        <main className="max-w-full w-full mx-auto px-0.5 py-1 flex-1 min-h-0 flex flex-col overflow-hidden">
          <Suspense fallback={<div className="flex-1 flex items-center justify-center p-10 text-sm font-semibold text-slate-600">Đang tải phân hệ...</div>}>
            <ChungTuTt12Module />
          </Suspense>
        </main>
      ) : mainTab === 'CHAM_CONG' ? (
        <main className="max-w-full w-full mx-auto px-4 py-3 flex-1 min-h-0">
          <Suspense fallback={<div className="flex-1 flex items-center justify-center p-10 text-sm font-semibold text-slate-600">Đang tải phân hệ...</div>}>
            <ChamCongModule />
          </Suspense>
        </main>
      ) : (
        <main className="max-w-full px-4 py-4 mx-auto">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('upload')}
                className={cn(
                  "px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 cursor-pointer",
                  activeTab === 'upload' ? "bg-indigo-50 text-indigo-700 shadow-sm" : "hover:bg-slate-50 text-slate-500 bg-white"
                )}
              >
                <FileUp className="w-4 h-4" />
                Nhập File Dữ Liệu
              </button>
              <button
                onClick={() => setActiveTab('mapping')}
                className={cn(
                  "px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 cursor-pointer",
                  activeTab === 'mapping' ? "bg-indigo-50 text-indigo-700 shadow-sm" : "hover:bg-slate-50 text-slate-500 bg-white"
                )}
              >
                <Settings className="w-4 h-4" />
                Cấu hình cột
              </button>
            </div>
            <button
              onClick={() => {
                if (bhxhConverted.length > 0 && hisConverted.length > 0) runComparison();
              }}
              disabled={bhxhConverted.length === 0 || hisConverted.length === 0}
              className={cn(
                "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 shadow-sm cursor-pointer",
                bhxhConverted.length === 0 || hisConverted.length === 0
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                  : hasPendingEdits && results.length > 0
                    ? "bg-amber-600 text-white hover:bg-amber-700 shadow-amber-200 animate-pulse"
                    : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200"
              )}
            >
              <Play className="w-4 h-4" />
              {hasPendingEdits && results.length > 0 ? 'Chạy đối soát lại (có chỉnh sửa)' : 'Chạy đối soát'}
            </button>
          </div>
          {hasPendingEdits && activeTab === 'upload' && (
            <div className="mb-4 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-medium flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Bạn đã chỉnh sửa dữ liệu trực tiếp trên bảng (<b>BHXH: {editedBhxhRows.size} dòng</b>, <b>HIS: {editedHisRows.size} dòng</b>). Bấm <b>&quot;{results.length > 0 ? 'Chạy đối soát lại (có chỉnh sửa)' : 'Chạy đối soát'}&quot;</b> ở góc trên phải để cập nhật kết quả và xuất File Chuẩn BH01 theo dữ liệu mới.
                </span>
              </div>
            </div>
          )}
          <AnimatePresence mode="wait">
            {activeTab === 'upload' && (
            <motion.div 
              key="upload"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 xl:grid-cols-2 gap-4"
            >
              {/* BHXH Upload */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex flex-col h-full overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold">File BHXH (Từ Cổng/Excel thô)</h2>
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-slate-500">Sẽ tự trích xuất vào mẫu chuẩn 20 cột</p>
                        <a href="/templates/Template_01BH_Mau_Chuan_BHXH.xlsx" download className="text-[11px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded font-bold hover:bg-indigo-100 transition">Tải mẫu chuẩn 01BH</a>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {bhxhConverted.length > 0 && (
                      <>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none" title="Khi bỏ tích, lần nạp file mới sẽ thay thế file cũ tránh cộng dồn">
                          <input
                            type="checkbox"
                            checked={appendBhxhOnUpload}
                            onChange={e => setAppendBhxhOnUpload(e.target.checked)}
                            className="accent-indigo-600"
                          />
                          Gộp thêm file
                        </label>
                        <button onClick={() => clearData('BHXH')} className="text-xs font-bold text-rose-500 hover:text-rose-600 uppercase tracking-wider cursor-pointer">
                          Xóa tất cả
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className={cn("relative group", bhxhConverted.length > 0 ? "mb-2" : "mb-6")}>
                  <input type="file" multiple accept=".xlsx,.xls,.xml" className="absolute inset-0 opacity-0 cursor-pointer z-10" onChange={(e) => handleFileUpload(e, 'BHXH')} />
                  <div className={cn(
                    "border-2 border-dashed border-slate-200 group-hover:border-indigo-300 group-hover:bg-indigo-50/50 rounded-2xl flex items-center justify-center text-center transition-all",
                    bhxhConverted.length > 0 ? "p-2.5 gap-2 flex-row" : "p-8 flex-col"
                  )}>
                    <FileUp className={cn("text-slate-400 group-hover:text-indigo-500 transition-transform", bhxhConverted.length > 0 ? "w-4 h-4" : "w-10 h-10 mb-3 group-hover:scale-110")} />
                    <p className={cn("font-semibold", bhxhConverted.length > 0 ? "text-xs text-slate-600" : "text-sm")}>
                      {bhxhConverted.length > 0 && !appendBhxhOnUpload
                        ? 'Chọn file Excel/XML BHXH mới (thay thế file cũ)'
                        : 'Thêm file Excel/XML BHXH (File Cổng)'}
                    </p>
                  </div>
                </div>

                {bhxhFiles.length > 0 && (
                  <div className="mb-2.5 space-y-1">
                    {bhxhFiles.map((f, fIdx) => (
                      <div key={`${f.name}-${fIdx}`} className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-[11px]">
                        <span className="font-bold text-blue-900 truncate max-w-[200px]" title={f.name}>📄 {f.name}</span>
                        <span className="font-extrabold text-blue-700">({f.count} HS)</span>
                        {f.sheets && f.sheets.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-1.5 ml-1">
                            {f.sheets.map(s => (
                              <label
                                key={s.name}
                                className={cn(
                                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer select-none transition",
                                  s.enabled
                                    ? "bg-white border-blue-300 text-blue-900 shadow-2xs"
                                    : "bg-slate-100 border-slate-200 text-slate-400 line-through"
                                )}
                                title={`Bỏ tích nếu không muốn đối chiếu sheet "${s.name}"`}
                              >
                                <input
                                  type="checkbox"
                                  checked={s.enabled}
                                  onChange={() => handleToggleSheet('BHXH', fIdx, s.name)}
                                  className="accent-blue-600"
                                />
                                {s.name} ({s.count})
                              </label>
                            ))}
                          </div>
                        ) : f.sheets && f.sheets.length === 1 ? (
                          <span className="text-[10.5px] text-slate-500">• Sheet: {f.sheets[0].name} ({f.sheets[0].count} HS)</span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile('BHXH', fIdx)}
                          className="ml-auto p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Xóa riêng file này"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {bhxhConverted.length > 0 && (
                  <div className="mt-1 flex-1 flex flex-col min-h-[360px]">
                    <Bh01PaymentSummaryBox
                      summary={bhxhDisplayMeta.paymentSummary}
                      totalCount={bhxhConverted.length}
                      accent="blue"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                          <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                          BHXH ({bhxhDisplayMeta.totalFiltered}/{bhxhConverted.length} HS)
                        </h3>
                        {editedBhxhRows.size > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Đã sửa {editedBhxhRows.size} dòng
                          </span>
                        )}
                        <span className="text-[10.5px] text-slate-400 italic">Click ô để sửa trực tiếp</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={bhxhSearch}
                            onChange={e => setBhxhSearch(e.target.value)}
                            placeholder="Tìm họ tên, mã thẻ, MA_LK, mã bệnh..."
                            className="pl-7 pr-6 py-1 rounded-lg border border-slate-300 bg-white text-xs w-56 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {bhxhSearch && (
                            <button
                              type="button"
                              onClick={() => setBhxhSearch('')}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Xóa tìm kiếm"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {bhxhSearch && (
                          <button
                            type="button"
                            onClick={() => setHisSearch(bhxhSearch)}
                            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                            title="Áp dụng từ khóa này sang bảng HIS để so sánh và sửa 2 bên"
                          >
                            Tìm cả 2 bên
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-auto max-h-[500px]">
                      <table className="w-full text-left text-[10px] border-collapse min-w-max">
                        <thead className="bg-slate-100 sticky top-0 shadow-sm z-10">
                          <tr>
                            <TableHeaders21 sortConfig={bhxhSort} onSort={(k) => handleSort(k, bhxhSort, setBhxhSort)} />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {bhxhDisplayMeta.items.map(({ row, origIdx }) => (
                            <tr
                              key={origIdx}
                              className={cn(
                                "hover:bg-blue-50/40",
                                editedBhxhRows.has(origIdx) && "bg-amber-50/60"
                              )}
                            >
                              <TableRow21
                                row={row}
                                onEdit={(field, val) => handleEditConvertedRow('BHXH', origIdx, field, val)}
                              />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <TablePaginationBar
                      currentPage={bhxhDisplayMeta.safePage}
                      totalItems={bhxhDisplayMeta.totalFiltered}
                      pageSize={bhxhPageSize}
                      onPageChange={setBhxhPage}
                      onPageSizeChange={setBhxhPageSize}
                      accent="blue"
                      compact
                    />
                  </div>
                )}
              </div>

              {/* HIS Upload */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex flex-col h-full overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-violet-50 flex items-center justify-center text-violet-600 shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold">File HIS (Bệnh viện)</h2>
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-slate-500">Sẽ tự trích xuất vào mẫu chuẩn 20 cột</p>
                        <a href="/templates/Template_01BH_Mau_Chuan_BHXH.xlsx" download className="text-[11px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded font-bold hover:bg-indigo-100 transition">Tải mẫu chuẩn 01BH</a>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {hisConverted.length > 0 && (
                      <>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none" title="Khi bỏ tích, lần nạp file mới sẽ thay thế file cũ tránh cộng dồn">
                          <input
                            type="checkbox"
                            checked={appendHisOnUpload}
                            onChange={e => setAppendHisOnUpload(e.target.checked)}
                            className="accent-violet-600"
                          />
                          Gộp thêm file
                        </label>
                        <button onClick={() => clearData('HIS')} className="text-xs font-bold text-rose-500 hover:text-rose-600 uppercase tracking-wider cursor-pointer">
                          Xóa tất cả
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className={cn("relative group", hisConverted.length > 0 ? "mb-2" : "mb-6")}>
                  <input type="file" multiple accept=".xlsx,.xls,.xml" className="absolute inset-0 opacity-0 cursor-pointer z-10" onChange={(e) => handleFileUpload(e, 'HIS')} />
                  <div className={cn(
                    "border-2 border-dashed border-slate-200 group-hover:border-violet-300 group-hover:bg-violet-50/50 rounded-2xl flex items-center justify-center text-center transition-all",
                    hisConverted.length > 0 ? "p-2.5 gap-2 flex-row" : "p-8 flex-col"
                  )}>
                    <FileUp className={cn("text-slate-400 group-hover:text-violet-500 transition-transform", hisConverted.length > 0 ? "w-4 h-4" : "w-10 h-10 mb-3 group-hover:scale-110")} />
                    <p className={cn("font-semibold", hisConverted.length > 0 ? "text-xs text-slate-600" : "text-sm")}>
                      {hisConverted.length > 0 && !appendHisOnUpload
                        ? 'Chọn file Excel hoặc XML HIS mới (thay thế file cũ)'
                        : 'Thêm file Excel hoặc XML HIS'}
                    </p>
                  </div>
                </div>

                {hisFiles.length > 0 && (
                  <div className="mb-2.5 space-y-1">
                    {hisFiles.map((f, fIdx) => (
                      <div key={`${f.name}-${fIdx}`} className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-violet-50/70 border border-violet-200/80 text-[11px]">
                        <span className="font-bold text-violet-900 truncate max-w-[200px]" title={f.name}>📄 {f.name}</span>
                        <span className="font-extrabold text-violet-700">({f.count} HS)</span>
                        {f.sheets && f.sheets.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-1.5 ml-1">
                            {f.sheets.map(s => (
                              <label
                                key={s.name}
                                className={cn(
                                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer select-none transition",
                                  s.enabled
                                    ? "bg-white border-violet-300 text-violet-900 shadow-2xs"
                                    : "bg-slate-100 border-slate-200 text-slate-400 line-through"
                                )}
                                title={`Bỏ tích nếu không muốn đối chiếu sheet "${s.name}"`}
                              >
                                <input
                                  type="checkbox"
                                  checked={s.enabled}
                                  onChange={() => handleToggleSheet('HIS', fIdx, s.name)}
                                  className="accent-violet-600"
                                />
                                {s.name} ({s.count})
                              </label>
                            ))}
                          </div>
                        ) : f.sheets && f.sheets.length === 1 ? (
                          <span className="text-[10.5px] text-slate-500">• Sheet: {f.sheets[0].name} ({f.sheets[0].count} HS)</span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile('HIS', fIdx)}
                          className="ml-auto p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Xóa riêng file này"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {hisConverted.length > 0 && (
                  <div className="mt-1 flex-1 flex flex-col min-h-[360px]">
                    <Bh01PaymentSummaryBox
                      summary={hisDisplayMeta.paymentSummary}
                      totalCount={hisConverted.length}
                      accent="violet"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                          <LayoutGrid className="w-3.5 h-3.5 text-violet-600" />
                          HIS ({hisDisplayMeta.totalFiltered}/{hisConverted.length} HS)
                        </h3>
                        {editedHisRows.size > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Đã sửa {editedHisRows.size} dòng
                          </span>
                        )}
                        <span className="text-[10.5px] text-slate-400 italic">Click ô để sửa trực tiếp</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={hisSearch}
                            onChange={e => setHisSearch(e.target.value)}
                            placeholder="Tìm họ tên, mã thẻ, MA_LK, mã bệnh..."
                            className="pl-7 pr-6 py-1 rounded-lg border border-slate-300 bg-white text-xs w-56 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />
                          {hisSearch && (
                            <button
                              type="button"
                              onClick={() => setHisSearch('')}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Xóa tìm kiếm"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {hisSearch && (
                          <button
                            type="button"
                            onClick={() => setBhxhSearch(hisSearch)}
                            className="px-2 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                            title="Áp dụng từ khóa này sang bảng BHXH để so sánh và sửa 2 bên"
                          >
                            Tìm cả 2 bên
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-auto max-h-[500px]">
                      <table className="w-full text-left text-[10px] border-collapse min-w-max">
                        <thead className="bg-slate-100 sticky top-0 shadow-sm z-10">
                          <tr>
                            <TableHeaders21 sortConfig={hisSort} onSort={(k) => handleSort(k, hisSort, setHisSort)} />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {hisDisplayMeta.items.map(({ row, origIdx }) => (
                            <tr
                              key={origIdx}
                              className={cn(
                                "hover:bg-violet-50/40",
                                editedHisRows.has(origIdx) && "bg-amber-50/60"
                              )}
                            >
                              <TableRow21
                                row={row}
                                onEdit={(field, val) => handleEditConvertedRow('HIS', origIdx, field, val)}
                              />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <TablePaginationBar
                      currentPage={hisDisplayMeta.safePage}
                      totalItems={hisDisplayMeta.totalFiltered}
                      pageSize={hisPageSize}
                      onPageChange={setHisPage}
                      onPageSizeChange={setHisPageSize}
                      accent="violet"
                      compact
                    />
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'mapping' && (
            <motion.div 
              key="mapping"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-indigo-50/50">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Settings className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-bold">Cấu hình ánh xạ vào 21 Cột Chuẩn</h2>
                  </div>
                  <div className="text-xs text-slate-500 max-w-2xl">
                    Lưu ý: Các cột được cấu hình bên dưới sẽ tự động lấy từ file Excel gốc gán vào 21 cột. Nếu cột nào không có trong file gốc, hãy XÓA TRỐNG.
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => {
                      applyMappingUpdate('BHXH');
                      applyMappingUpdate('HIS');
                      setActiveTab('upload');
                    }}
                    className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-md hover:bg-indigo-700 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Lưu & Thoát
                  </button>
                  <button 
                    onClick={() => setActiveTab('upload')}
                    className="flex items-center gap-2 px-4 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl text-sm font-bold shadow-sm hover:bg-slate-50 transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                    Đóng
                  </button>
                </div>
              </div>
              <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
                {/* BHXH Mapping */}
                <div>
                  <h3 className="text-sm font-bold text-indigo-600 uppercase tracking-widest mb-6 flex justify-between items-center">
                    Cột từ File BHXH
                    <button onClick={() => applyMappingUpdate('BHXH')} className="text-[10px] bg-indigo-100 px-3 py-1 rounded text-indigo-700">Lưu & Áp dụng</button>
                  </h3>
                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-4">
                    {Object.keys(DEFAULT_MAPPING).map((key) => (
                      <div key={key} className="flex items-center gap-4">
                        <label className="w-40 text-[11px] font-bold text-slate-600 tracking-tight">{key}</label>
                        <input 
                          type="text" 
                          value={(bhxhMapping as any)[key]}
                          placeholder={`Cột trong file Excel (Để trống nếu ko có)`}
                          onChange={(e) => setBhxhMapping(prev => ({ ...prev, [key]: e.target.value }))}
                          onBlur={() => applyMappingUpdate('BHXH')}
                          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* HIS Mapping */}
                <div>
                  <h3 className="text-sm font-bold text-violet-600 uppercase tracking-widest mb-6 flex justify-between items-center">
                    Cột từ File HIS
                    <button onClick={() => applyMappingUpdate('HIS')} className="text-[10px] bg-violet-100 px-3 py-1 rounded text-violet-700">Lưu & Áp dụng</button>
                  </h3>
                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-4">
                    {Object.keys(DEFAULT_MAPPING).map((key) => (
                      <div key={key} className="flex items-center gap-4">
                        <label className="w-40 text-[11px] font-bold text-slate-600 tracking-tight">{key}</label>
                        <input 
                          type="text" 
                          value={(hisMapping as any)[key]}
                          placeholder={`Cột trong file Excel (Để trống nếu ko có)`}
                          onChange={(e) => setHisMapping(prev => ({ ...prev, [key]: e.target.value }))}
                          onBlur={() => applyMappingUpdate('HIS')}
                          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-violet-500 outline-none font-mono"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'results' && summary && (
            <motion.div 
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-2.5"
            >
              {/* Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {[
                  { label: 'Tổng BHXH', value: summary.totalBHXH, sub: 'dòng', icon: FileSpreadsheet, color: 'indigo' },
                  { label: 'Tổng HIS', value: summary.totalHIS, sub: 'dòng', icon: FileSpreadsheet, color: 'violet' },
                  { label: 'Trùng khớp', value: summary.totalMatch, sub: 'dòng', icon: CheckCircle2, color: 'emerald' },
                  { label: 'Sai lệch', value: summary.discrepancies, sub: 'lỗi', icon: ArrowRightLeft, color: 'blue' },
                  { label: 'BHXH thiếu (chỉ có HIS)', value: summary.missingBHXH, sub: 'dòng', icon: XCircle, color: 'rose' },
                  { label: 'HIS thiếu (BHXH dư)', value: summary.missingHIS, sub: 'dòng', icon: AlertCircle, color: 'amber' },
                ].map((stat, i) => (
                  <div 
                    key={i} 
                    className={cn(
                      "px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 shadow-xs transition-all",
                      stat.color === 'emerald' && summary.totalMatch === (summary.totalBHXH + summary.totalHIS) / 2 && "bg-emerald-50 border-emerald-200"
                    )}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5 text-slate-400">
                      <stat.icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[9.5px] font-bold uppercase tracking-wider truncate" title={stat.label}>{stat.label}</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <div className="text-lg font-black leading-tight tabular-nums">{stat.value.toLocaleString()}</div>
                      <div className="text-[9.5px] text-slate-400 font-bold">{stat.sub}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Payment Summary Comparison (BHXH vs HIS) */}
              {(bhxhConverted.length > 0 || hisConverted.length > 0) && (() => {
                const diffChi = normalizeBh01RawMoney(bhxhTotalPayment.tongChiBv - hisTotalPayment.tongChiBv);
                const diffBntt = normalizeBh01RawMoney(bhxhTotalPayment.bntt - hisTotalPayment.bntt);
                const diffBhtt = normalizeBh01RawMoney(bhxhTotalPayment.bhtt - hisTotalPayment.bhtt);
                const hasDiff = diffChi !== 0 || diffBntt !== 0 || diffBhtt !== 0;
                const isOnlyRoundingDiff =
                  hasDiff &&
                  summary !== null &&
                  summary.discrepancies === 0 &&
                  summary.missingBHXH === 0 &&
                  summary.missingHIS === 0;
                return (
                  <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        Tổng hợp thanh toán BHXH vs HIS
                      </span>
                      {hasDiff ? (
                        <div
                          className={cn(
                            'flex flex-wrap items-center gap-2 text-[10.5px] font-bold border px-2 py-0.5 rounded-lg tabular-nums',
                            isOnlyRoundingDiff
                              ? 'text-amber-800 bg-amber-50 border-amber-200'
                              : 'text-rose-700 bg-rose-50 border-rose-200'
                          )}
                        >
                          <span>
                            {isOnlyRoundingDiff
                              ? 'Chênh làm tròn số lẻ file HIS (BHXH - HIS):'
                              : 'Chênh lệch (BHXH - HIS):'}
                          </span>
                          {diffChi !== 0 && (
                            <span>Tổng chi: {diffChi > 0 ? '+' : ''}{formatBh01Amount(diffChi)}</span>
                          )}
                          {diffBntt !== 0 && (
                            <span>BNTT: {diffBntt > 0 ? '+' : ''}{formatBh01Amount(diffBntt)}</span>
                          )}
                          {diffBhtt !== 0 && (
                            <span>BHTT: {diffBhtt > 0 ? '+' : ''}{formatBh01Amount(diffBhtt)}</span>
                          )}
                          {isOnlyRoundingDiff && (
                            <span className="text-emerald-700">• 100% HS khớp (giữ số thập phân Cổng BHXH)</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                          Tổng chi / BNTT / BHTT khớp 100%
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 [&>*]:mb-0">
                      <Bh01PaymentSummaryBox
                        summary={bhxhTotalPayment}
                        totalCount={bhxhConverted.length}
                        accent="blue"
                        title="Bên BHXH (Cổng)"
                      />
                      <Bh01PaymentSummaryBox
                        summary={hisTotalPayment}
                        totalCount={hisConverted.length}
                        accent="violet"
                        title="Bên HIS (Bệnh viện)"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* 2-Step Comparison Overview Banner */}
              <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs space-y-1.5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  {/* Bước 1 */}
                  <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                        Bước 1 — Đối chiếu Thiếu / Đủ hồ sơ (HIS ↔ BHXH)
                      </span>
                      {summary.missingBHXH === 0 && summary.missingHIS === 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Đủ 100% hồ sơ 2 bên
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          {summary.totalBHXH > summary.totalHIS
                            ? `Bên BHXH nhiều hơn HIS ${summary.totalBHXH - summary.totalHIS} HS (BHXH: ${summary.totalBHXH} vs HIS: ${summary.totalHIS})`
                            : summary.totalHIS > summary.totalBHXH
                            ? `Bên HIS nhiều hơn BHXH ${summary.totalHIS - summary.totalBHXH} HS (HIS: ${summary.totalHIS} vs BHXH: ${summary.totalBHXH})`
                            : `Số lượng 2 bên bằng nhau (${summary.totalBHXH} HS)`}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFilterType('MISSING_BHXH')}
                        className={cn(
                          'px-2 py-0.5 rounded-md font-bold border transition cursor-pointer',
                          filterType === 'MISSING_BHXH'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        )}
                      >
                        BHXH thiếu (chỉ có HIS) ({summary.missingBHXH.toLocaleString('vi-VN')})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterType('MISSING_HIS')}
                        className={cn(
                          'px-2 py-0.5 rounded-md font-bold border transition cursor-pointer',
                          filterType === 'MISSING_HIS'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        )}
                      >
                        HIS thiếu (BHXH dư) ({summary.missingHIS.toLocaleString('vi-VN')})
                      </button>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-bold">
                        Đã ghép đủ cặp ({(summary.totalMatch + summary.discrepancies).toLocaleString('vi-VN')})
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 leading-snug">
                      Khóa đối chiếu tự tạo:{' '}
                      <span className="font-semibold text-slate-700">
                        {matchKeyInfo && matchKeyInfo.activeKeyLabels.length > 0
                          ? matchKeyInfo.activeKeyLabels.join(' + ')
                          : 'Họ tên + Năm sinh + Ngày ra + Mã loại KCB + Tổng chi phí'}
                      </span>
                      {matchKeyInfo && matchKeyInfo.omittedKeyReasons.length > 0 && (
                        <span className="text-slate-500">
                          {' '}
                          (Đã tự trừ trường thiếu: {matchKeyInfo.omittedKeyReasons.join(', ')})
                        </span>
                      )}
                      .
                    </p>
                  </div>

                  {/* Bước 2 */}
                  <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                        Bước 2 — Đối chiếu Sai lệch chi tiết
                      </span>
                      {summary.discrepancies === 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Không có sai lệch
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                          {summary.discrepancies.toLocaleString('vi-VN')} cặp sai lệch
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFilterType('DISCREPANCY')}
                        className={cn(
                          'px-2 py-0.5 rounded-md font-bold border transition cursor-pointer',
                          filterType === 'DISCREPANCY'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                        )}
                      >
                        Sai lệch ({summary.discrepancies.toLocaleString('vi-VN')})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterType('MATCH')}
                        className={cn(
                          'px-2 py-0.5 rounded-md font-bold border transition cursor-pointer',
                          filterType === 'MATCH'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        )}
                      >
                        Khớp 100% ({summary.totalMatch.toLocaleString('vi-VN')})
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-600">
                      <span>Phân nhóm lệch:</span>
                      <span className="font-semibold text-rose-700">
                        Lệch tiền: {step2Breakdown.moneyCount}
                      </span>
                      <span className="font-semibold text-amber-700">
                        Lệch ngày/thời gian: {step2Breakdown.dateCount}
                      </span>
                      <span className="font-semibold text-indigo-700">
                        Lệch hành chính/KCB: {step2Breakdown.clinicalAdminCount}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Chi tiết hồ sơ thiếu từng bên */}
                {(summary.missingBHXH > 0 || summary.missingHIS > 0) && (() => {
                  const missingBhxhList = results.filter(r => r.type === 'MISSING_BHXH');
                  const missingHisList = results.filter(r => r.type === 'MISSING_HIS');
                  const renderMissingItem = (res: ComparisonResult, idx: number, accent: 'rose' | 'amber') => {
                    const row = res.hisItem || res.bhxhItem;
                    if (!row) return null;
                    const tongChi = normalizeBh01RawMoney(
                      row.T_TONGCHI_BV !== null && row.T_TONGCHI_BV !== undefined
                        ? row.T_TONGCHI_BV
                        : (row.T_TONGCHI_BH ?? 0)
                    );
                    return (
                      <div
                        key={idx}
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2',
                          accent === 'rose'
                            ? 'bg-white border-rose-200 text-rose-950'
                            : 'bg-white border-amber-200 text-amber-950'
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold">{idx + 1}. {row.HO_TEN || '—'}</span>
                          <span className="font-mono text-[10.5px] text-slate-600">Thẻ: {row.MA_THE_BHYT || '—'}</span>
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 font-semibold text-slate-700">
                            Loại KCB: {normalizeLoaiKcb(row.MA_LOAI_KCB) || '—'}
                          </span>
                          <span className="text-slate-600">
                            Ngày ra: {formatDateForDisplay(row.NGAY_RA || row.NGAY_VAO) || '—'}
                          </span>
                          <span className="font-bold tabular-nums">
                            Tổng chi: {formatBh01Amount(tongChi)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const query = row.HO_TEN || row.MA_THE_BHYT || '';
                            setResultsSearch(query);
                            setFilterType(res.type);
                          }}
                          className="text-[10.5px] font-bold text-indigo-700 hover:underline cursor-pointer shrink-0"
                        >
                          Xem dòng
                        </button>
                      </div>
                    );
                  };

                  return (
                    <div className="pt-2 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {missingBhxhList.length > 0 && (
                        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-extrabold text-rose-800">
                              Bên BHXH đang thiếu {missingBhxhList.length} HS (chỉ có trên HIS):
                            </span>
                            {missingBhxhList.length > 10 && (
                              <button
                                type="button"
                                onClick={() => setFilterType('MISSING_BHXH')}
                                className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                              >
                                Lọc tất cả ({missingBhxhList.length})
                              </button>
                            )}
                          </div>
                          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                            {missingBhxhList.slice(0, 10).map((r, idx) => renderMissingItem(r, idx, 'rose'))}
                          </div>
                        </div>
                      )}
                      {missingHisList.length > 0 && (
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-extrabold text-amber-900">
                              Bên HIS đang thiếu {missingHisList.length} HS (bên BHXH đang dư):
                            </span>
                            {missingHisList.length > 10 && (
                              <button
                                type="button"
                                onClick={() => setFilterType('MISSING_HIS')}
                                className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                              >
                                Lọc tất cả ({missingHisList.length})
                              </button>
                            )}
                          </div>
                          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                            {missingHisList.slice(0, 10).map((r, idx) => renderMissingItem(r, idx, 'amber'))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Toolbar */}
              <div className="flex flex-col md:flex-row items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto scrollbar-hide">
                  {[
                    { label: `Tất cả (${results.length.toLocaleString('vi-VN')})`, type: 'ALL' },
                    { label: `BHXH thiếu (chỉ có HIS) (${summary.missingBHXH.toLocaleString('vi-VN')})`, type: 'MISSING_BHXH' },
                    { label: `HIS thiếu (BHXH dư) (${summary.missingHIS.toLocaleString('vi-VN')})`, type: 'MISSING_HIS' },
                    { label: `Sai lệch (${summary.discrepancies.toLocaleString('vi-VN')})`, type: 'DISCREPANCY' },
                    { label: `Trùng khớp (${summary.totalMatch.toLocaleString('vi-VN')})`, type: 'MATCH' },
                  ].map((filter) => (
                    <button
                      key={filter.type}
                      onClick={() => setFilterType(filter.type)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer",
                        filterType === filter.type 
                          ? "bg-slate-900 text-white shadow-xs" 
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      )}
                    >
                      {filter.label}
                    </button>
                  ))}
                  <div className="relative ml-0.5">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={resultsSearch}
                      onChange={e => setResultsSearch(e.target.value)}
                      placeholder="Tìm tên, mã thẻ, lỗi..."
                      className="pl-7 pr-6 py-1 rounded-full border border-slate-300 bg-white text-[11px] w-44 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {resultsSearch && (
                      <button
                        type="button"
                        onClick={() => setResultsSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setShowBh01StandardModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg font-bold text-xs shadow-sm transition-all hover:bg-indigo-700 cursor-pointer"
                    title="Lấy BHXH làm gốc, trường nào BHXH thiếu sẽ lấy từ HIS bù qua, và tự động loại bỏ hồ sơ dư bên HIS để xuất file chuẩn 20 cột đẩy cổng"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Xuất File Chuẩn BH01
                  </button>
                  <button 
                    onClick={exportExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-xs shadow-sm transition-all hover:bg-emerald-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất File 21 Cột
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-full text-[10px] text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th
                          title="Trạng thái đối chiếu & Nút sửa"
                          className="w-[92px] px-1.5 py-1.5 font-bold text-slate-600 uppercase text-[9.5px] sticky left-0 bg-slate-50 z-20 whitespace-nowrap"
                        >
                          Trạng thái
                        </th>
                        <th
                          title="Chi tiết đối chiếu (Dòng 1: HIS | Dòng 2: BHXH)"
                          className="min-w-[100px] px-1.5 py-1.5 font-bold text-slate-600 uppercase text-[9.5px] whitespace-nowrap"
                        >
                          Chi tiết
                        </th>
                        <TableHeaders21 compact />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resultsDisplayMeta.items.map((res, i) => {
                        const item = res.hisItem || res.bhxhItem;
                        const statusFullLabel =
                          res.type === 'MATCH'
                            ? 'KHỚP DỮ LIỆU'
                            : res.type === 'MISSING_BHXH'
                            ? 'BHXH THIẾU (CHỈ CÓ HIS)'
                            : res.type === 'MISSING_HIS'
                            ? 'HIS THIẾU (BHXH DƯ)'
                            : res.type === 'DISCREPANCY'
                            ? 'SAI LỆCH'
                            : 'CẢNH BÁO';
                        return (
                          <React.Fragment key={resultsDisplayMeta.start + i}>
                            <tr className="hover:bg-slate-50/50 transition-colors bg-white">
                              <td className="w-[92px] whitespace-nowrap px-1.5 py-1 sticky left-0 bg-white z-10 shadow-[1px_0_0_0_#f1f5f9]">
                                <div className="flex items-center gap-1">
                                  <span
                                    title={statusFullLabel}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-normal whitespace-nowrap",
                                      res.type === 'MATCH' && "bg-emerald-50 text-emerald-700",
                                      res.type === 'MISSING_BHXH' && "bg-rose-50 text-rose-700",
                                      res.type === 'MISSING_HIS' && "bg-amber-50 text-amber-700",
                                      res.type === 'DISCREPANCY' && "bg-blue-50 text-blue-700",
                                    )}
                                  >
                                    {res.type === 'MATCH' && <CheckCircle2 className="w-2.5 h-2.5" />}
                                    {res.type === 'MISSING_BHXH' && <XCircle className="w-2.5 h-2.5" />}
                                    {res.type === 'MISSING_HIS' && <AlertCircle className="w-2.5 h-2.5" />}
                                    {res.type === 'MATCH' && 'KHỚP'}
                                    {res.type === 'MISSING_BHXH' && 'THIẾU BHXH'}
                                    {res.type === 'MISSING_HIS' && 'THIẾU HIS'}
                                    {res.type === 'DISCREPANCY' && 'SAI LỆCH'}
                                    {res.type === 'WARNING' && 'CẢNH BÁO'}
                                  </span>
                                  {item && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const query = item.HO_TEN || item.MA_THE_BHYT || '';
                                        setBhxhSearch(query);
                                        setHisSearch(query);
                                        setActiveTab('upload');
                                      }}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[9.5px] font-bold whitespace-nowrap cursor-pointer"
                                      title="Chuyển về tab Nhập File Dữ Liệu và lọc đúng bệnh nhân này để chỉnh sửa"
                                    >
                                      <Edit3 className="w-2.5 h-2.5" />
                                      Sửa
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="min-w-[100px] px-1.5 py-1 text-[10px] leading-tight align-middle">
                                {res.type === 'MATCH' ? (
                                  <span className="text-emerald-700 font-medium italic">
                                    {res.details.join(', ')}
                                  </span>
                                ) : (
                                  <div className="flex flex-col gap-0.5">
                                    {res.details.map((d, dIdx) => (
                                      <span
                                        key={dIdx}
                                        className={cn(
                                          'inline-block px-1.5 py-0.5 rounded border text-[9.5px] font-medium leading-tight',
                                          res.type === 'MISSING_BHXH'
                                            ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                                            : res.type === 'MISSING_HIS'
                                            ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                                            : 'bg-blue-50/80 border-blue-200 text-blue-900'
                                        )}
                                      >
                                        {d}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              {item && <TableRow21 row={item} compact />}
                            </tr>
                            
                            {/* Nếu là sai lệch, in thêm dòng thứ 2 cho rõ */}
                            {res.type === 'DISCREPANCY' && res.hisItem && res.bhxhItem && (
                              <tr className="bg-red-50/30 hover:bg-red-50/50 transition-colors">
                                <td className="w-[92px] px-1.5 py-1 sticky left-0 bg-red-50/30 z-10 shadow-[1px_0_0_0_#f1f5f9] text-[9.5px] text-slate-400 italic text-right border-t border-dashed border-red-100 whitespace-nowrap">
                                  Dòng BHXH ↳
                                </td>
                                <td className="min-w-[100px] px-1.5 py-1 text-[9.5px] text-slate-400 italic border-t border-dashed border-red-100 whitespace-nowrap">
                                  Đối chiếu BHXH
                                </td>
                                <TableRow21 row={res.bhxhItem} compact />
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="p-3 border-t border-slate-100 bg-slate-50/70">
                  <TablePaginationBar
                    currentPage={resultsDisplayMeta.safePage}
                    totalItems={resultsDisplayMeta.totalFiltered}
                    pageSize={resultsPageSize}
                    onPageChange={setResultsPage}
                    onPageSizeChange={setResultsPageSize}
                    accent="indigo"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </main>
      )}

      {/* Footer - Hàng chân trang nền lon bia Tiger Bạc xếp ngang, cố định sát mép dưới cùng */}
      <footer 
        className="fixed bottom-0 left-0 right-0 z-50 h-[38px] border-t border-slate-300 shadow-lg flex items-center justify-between px-4 text-[10.5px] select-none overflow-hidden"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 50
        }}
      >
        {/* Lớp nền hàng lon bia Tiger Crystal bạc xếp ngang liên tục */}
        <div 
          className="absolute inset-0"
          style={{
            backgroundImage: "url('/tiger_crystal.png')",
            backgroundRepeat: 'repeat-x',
            backgroundSize: 'auto 100%',
            backgroundPosition: 'left center',
            backgroundColor: '#ffffff',
            zIndex: 0
          }}
          title="Tiger Crystal Bạc"
        />

        {/* Lớp phủ mỏng nhẹ để lon bia nổi bật nhưng chữ luôn sắc nét */}
        <div className="absolute inset-0 bg-white/10 backdrop-blur-[0.3px]" style={{ zIndex: 1 }} />

        {/* Giữ nguyên các nội dung chữ trên hàng */}
        <div className="relative flex items-center justify-between w-full" style={{ zIndex: 2 }}>
          <span className="font-semibold text-slate-800 bg-white/90 backdrop-blur-md px-2.5 py-0.5 rounded shadow-xs border border-slate-300/80 tracking-tight">
            ĐỐI CHIẾU 01 VÀ CHỨNG TỪ TT25
          </span>
          <span className="font-extrabold text-blue-900 bg-white/95 backdrop-blur-md px-3 py-0.5 rounded shadow-xs border border-blue-300/80 tracking-wide">
            NGUYỄN ĐOÀN MINH ÁNH - IT Y TẾ - ĐÀ NẴNG
          </span>
          <span className="font-semibold text-slate-700 bg-white/90 backdrop-blur-md px-2.5 py-0.5 rounded shadow-xs border border-slate-300/80">
            v2.0 · egw.baohiemxahoi.gov.vn
          </span>
        </div>
      </footer>

      {/* Modal Xuất File Chuẩn BH01 (Lấy BHXH làm gốc khi sai lệch, giữ đủ hồ sơ HIS & cảnh báo thiếu) */}
      {showBh01StandardModal && bh01StandardDataset && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-indigo-50/70 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    XUẤT FILE CHUẨN BH01 (MẪU 01/BH - 20 CỘT ĐẨY CỔNG)
                  </h3>
                  <p className="text-xs text-slate-600 font-medium">
                    Nguyên tắc: Lấy BHXH làm gốc (đủ số lượng hồ sơ BHXH) • HIS sai → lấy BHXH • BHXH thiếu trường → lấy HIS bù qua • Hồ sơ dư bên HIS (BHXH không có) → tự động loại bỏ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBh01StandardModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Thống kê tổng quan */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500">Tổng hồ sơ xuất chuẩn</div>
                  <div className="text-xl font-black text-slate-900 mt-0.5">
                    {bh01StandardDataset.stats.totalOutputRows.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700">Khớp 2 bên</div>
                  <div className="text-xl font-black text-emerald-800 mt-0.5">
                    {bh01StandardDataset.stats.matchCount.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-bold text-blue-700">Đã sửa theo BHXH</div>
                  <div className="text-xl font-black text-blue-800 mt-0.5">
                    {bh01StandardDataset.stats.adjustedCount.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] font-bold text-amber-700">
                    {includeMissingBhxhInBh01 ? 'Gộp thêm (HIS dư)' : 'Đã bỏ (HIS dư)'}
                  </div>
                  <div className="text-xl font-black text-amber-800 mt-0.5">
                    {bh01StandardDataset.stats.missingBhxhCount.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[11px] font-bold text-rose-700">Thiếu cột / Chỉ có BHXH</div>
                  <div className="text-xl font-black text-rose-800 mt-0.5">
                    {bh01StandardDataset.stats.incompleteRowCount} / {bh01StandardDataset.stats.missingHisCount}
                  </div>
                </div>
              </div>

              {/* Cảnh báo rõ ràng để người dùng kiểm tra & bổ sung */}
              {(bh01StandardDataset.stats.missingBhxhCount > 0 ||
                bh01StandardDataset.stats.missingHisCount > 0 ||
                bh01StandardDataset.stats.incompleteRowCount > 0) && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
                  <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    CẢNH BÁO KIỂM TRA &amp; BỔ SUNG DỮ LIỆU:
                  </div>
                  {bh01StandardDataset.stats.missingBhxhCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {includeMissingBhxhInBh01 ? (
                          <>
                            • Có <b>{bh01StandardDataset.stats.missingBhxhCount}</b> hồ sơ dư bên HIS (không có trên file BHXH) → <b>Đã chọn gộp thêm</b> vào file xuất chuẩn.
                          </>
                        ) : (
                          <>
                            • Có <b>{bh01StandardDataset.stats.missingBhxhCount}</b> hồ sơ dư bên HIS (không có trên file BHXH) → <b>Đã tự động loại bỏ</b> khỏi file xuất chuẩn để tránh dư khi đẩy cổng.
                          </>
                        )}
                      </span>
                      <label className="inline-flex items-center gap-1.5 font-bold text-indigo-800 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-amber-300">
                        <input
                          type="checkbox"
                          checked={includeMissingBhxhInBh01}
                          onChange={e => setIncludeMissingBhxhInBh01(e.target.checked)}
                          className="accent-indigo-600"
                        />
                        Gộp thêm {bh01StandardDataset.stats.missingBhxhCount} hồ sơ dư bên HIS vào file chuẩn
                      </label>
                    </div>
                  )}
                  {bh01StandardDataset.stats.missingHisCount > 0 && (
                    <div>
                      • Có <b>{bh01StandardDataset.stats.missingHisCount}</b> hồ sơ chỉ có trên file BHXH (thiếu bên HIS) → Đã giữ vào file chuẩn theo gốc BHXH (kiểm tra bổ sung cột thiếu nếu có).
                    </div>
                  )}
                  {bh01StandardDataset.stats.incompleteRowCount > 0 && (
                    <div className="text-rose-800 font-semibold">
                      • Có <b>{bh01StandardDataset.stats.incompleteRowCount}</b> hồ sơ đang <b>thiếu thông tin cột bắt buộc</b> (xem cột &quot;Cảnh báo thiếu cột&quot; bên dưới để bổ sung trước khi đẩy cổng).
                    </div>
                  )}
                </div>
              )}

              {/* Bảng chi tiết các hồ sơ đã sửa theo BHXH hoặc có cảnh báo */}
              {(() => {
                const attentionItems = [
                  ...bh01StandardDataset.logs.filter(
                    l => l.status !== 'MATCH' || l.missingRequiredFields.length > 0
                  ),
                  ...bh01StandardDataset.excludedHisLogs,
                ];

                if (attentionItems.length === 0) {
                  return (
                    <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-sm font-bold text-emerald-800">
                      ✅ Toàn bộ {bh01StandardDataset.stats.totalOutputRows} hồ sơ đều khớp hoàn toàn và đầy đủ thông tin bắt buộc!
                    </div>
                  );
                }

                return (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>
                        Danh sách hồ sơ đã điều chỉnh theo BHXH / có cảnh báo ({attentionItems.length} dòng)
                      </span>
                      <span className="text-[11px] font-normal text-slate-500">
                        (Hiển thị tối đa 150 dòng đầu; toàn bộ nhật ký nằm ở Sheet 2 &quot;Canh_Bao_Dieu_Chinh&quot; khi tải Excel)
                      </span>
                    </div>
                    <div className="max-h-72 overflow-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] text-slate-600">
                          <tr>
                            <th className="px-2.5 py-2 w-12">STT</th>
                            <th className="px-2.5 py-2">Họ và tên</th>
                            <th className="px-2.5 py-2">Mã thẻ BHYT</th>
                            <th className="px-2.5 py-2">Xử lý</th>
                            <th className="px-2.5 py-2">Chi tiết điều chỉnh theo BHXH / Lưu ý</th>
                            <th className="px-2.5 py-2">Cảnh báo thiếu cột</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {attentionItems.slice(0, 150).map((item, i) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="px-2.5 py-1.5 font-mono text-slate-500">{item.stt}</td>
                              <td className="px-2.5 py-1.5 font-semibold text-slate-800">{item.hoTen || '—'}</td>
                              <td className="px-2.5 py-1.5 font-mono text-slate-700">{item.maTheBhyt || '—'}</td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {item.status === 'ADJUSTED_FROM_BHXH' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                    Sửa theo BHXH
                                  </span>
                                )}
                                {item.status === 'MISSING_BHXH_EXCLUDED' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                    Đã bỏ (HIS dư)
                                  </span>
                                )}
                                {item.status === 'MISSING_BHXH_KEEP_HIS' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                    HIS dư (gộp thêm)
                                  </span>
                                )}
                                {item.status === 'MISSING_HIS_ONLY' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                    Chỉ có BHXH
                                  </span>
                                )}
                                {item.status === 'MATCH' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    Khớp
                                  </span>
                                )}
                              </td>
                              <td className="px-2.5 py-1.5 text-[11px] text-slate-700">
                                {item.adjustedFields.length > 0 ? item.adjustedFields.join(' | ') : '—'}
                              </td>
                              <td className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">
                                {item.missingRequiredFields.length > 0
                                  ? `Thiếu: ${item.missingRequiredFields.join(', ')}`
                                  : 'Đủ'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowBh01StandardModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Đóng
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePushStandardBh01ToTt12}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                  title="Nạp thẳng dữ liệu chuẩn 20 cột sang tab CHỨNG TỪ TT12 (Mẫu 01/BH) để ký số và xuất XML"
                >
                  <FileCode2 className="w-4 h-4" />
                  Đẩy thẳng sang Chứng từ TT12 (Mẫu 01/BH)
                </button>
                <button
                  type="button"
                  onClick={() => exportStandardBh01Workbook(bh01StandardDataset)}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Tải Excel Chuẩn BH01 (20 cột)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Quản trị người dùng (Admin) & Đổi mật khẩu (User) */}
      <UserManagementModal
        isOpen={showUserManagementModal}
        onClose={() => setShowUserManagementModal(false)}
        currentUser={currentUser}
        onCurrentUserUpdated={updated => setCurrentUser(updated)}
      />
    </div>
  );
}

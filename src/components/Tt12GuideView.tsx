import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, Search, X } from 'lucide-react';
import { cn } from '../lib/utils';
import {
  TT12_FIELD_GUIDES,
  Tt12GuideId,
  downloadTt12GuideExcelTemplate,
} from '../data/tt12FieldGuides';

interface Tt12GuideViewProps {
  initialGuideId?: Tt12GuideId;
  onDownloadTemplate?: (guideId: Tt12GuideId) => void;
}

type FieldFilterMode = 'ALL' | 'REQUIRED' | 'UNIQUE';

export default function Tt12GuideView({
  initialGuideId,
  onDownloadTemplate,
}: Tt12GuideViewProps) {
  const [selectedId, setSelectedId] = useState<Tt12GuideId>(initialGuideId || 'BANG_1');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<FieldFilterMode>('ALL');

  useEffect(() => {
    if (initialGuideId) {
      setSelectedId(initialGuideId);
      setSearchTerm('');
      setFilterMode('ALL');
    }
  }, [initialGuideId]);

  const activeSpec = useMemo(
    () => TT12_FIELD_GUIDES.find(g => g.id === selectedId) || TT12_FIELD_GUIDES[0],
    [selectedId]
  );

  const dmGuides = useMemo(
    () => TT12_FIELD_GUIDES.filter(g => g.group === 'DM_TT12'),
    []
  );
  const bh01Guides = useMemo(
    () => TT12_FIELD_GUIDES.filter(g => g.group === 'MAU_01BH'),
    []
  );

  const stats = useMemo(() => {
    const requiredCount = activeSpec.fields.filter(f => f.required === 'REQUIRED').length;
    const uniqueCount = activeSpec.fields.filter(f => f.isUniqueKey).length;
    return {
      total: activeSpec.fields.length,
      requiredCount,
      uniqueCount,
    };
  }, [activeSpec]);

  const filteredFields = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeSpec.fields.filter(f => {
      if (filterMode === 'REQUIRED' && f.required !== 'REQUIRED') return false;
      if (filterMode === 'UNIQUE' && !f.isUniqueKey) return false;
      if (!q) return true;
      return (
        f.field.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        (f.extraNote || '').toLowerCase().includes(q) ||
        (f.required !== 'REQUIRED' && f.required !== 'OPTIONAL'
          ? f.required.toLowerCase().includes(q)
          : false)
      );
    });
  }, [activeSpec, searchTerm, filterMode]);

  const handleDownload = () => {
    if (onDownloadTemplate) {
      onDownloadTemplate(activeSpec.id);
    } else {
      downloadTt12GuideExcelTemplate(activeSpec.id);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-2 overflow-hidden">
      {/* SIDEBAR TRÁI: CHỌN MẪU 01/DM → 06/DM & MẪU 01/BH */}
      <aside className="w-full md:w-60 shrink-0 bg-white rounded-xl border border-slate-200 shadow-2xs p-2.5 flex flex-col gap-3 overflow-y-auto">
        <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-2 space-y-1.5">
          <div className="flex items-center gap-1.5 px-1 pb-1">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-sky-100 text-sky-800 text-[10px] font-black">
              01
            </span>
            <span className="text-xs font-black text-slate-800">Danh mục TT12</span>
          </div>
          {dmGuides.map(g => {
            const active = g.id === selectedId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedId(g.id);
                  setFilterMode('ALL');
                }}
                className={cn(
                  'w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer',
                  active
                    ? 'bg-[#1b6080] text-white border-[#134861] shadow-xs ring-1 ring-sky-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-50 hover:border-sky-300'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold">{g.sidebarLabel}</span>
                  <span
                    className={cn(
                      'text-[9.5px] font-bold px-1.5 py-0.2 rounded-full',
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    )}
                  >
                    {g.fields.length}
                  </span>
                </div>
                <div
                  className={cn(
                    'text-[10px] mt-0.5 truncate',
                    active ? 'text-sky-100' : 'text-slate-500'
                  )}
                >
                  {g.shortSubtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="bg-amber-50/40 rounded-xl border border-amber-200/80 p-2 space-y-1.5">
          <div className="flex items-center gap-1.5 px-1 pb-1">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-black">
              02
            </span>
            <span className="text-xs font-black text-slate-800">Biểu mẫu 01/BH</span>
          </div>
          {bh01Guides.map(g => {
            const active = g.id === selectedId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedId(g.id);
                  setFilterMode('ALL');
                }}
                className={cn(
                  'w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer',
                  active
                    ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs ring-1 ring-emerald-200'
                    : 'bg-white text-slate-700 border-amber-200/80 hover:bg-emerald-50 hover:border-emerald-300'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold">{g.sidebarLabel}</span>
                  <span
                    className={cn(
                      'text-[9.5px] font-bold px-1.5 py-0.2 rounded-full',
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    )}
                  >
                    {g.fields.length}
                  </span>
                </div>
                <div
                  className={cn(
                    'text-[10px] mt-0.5 truncate',
                    active ? 'text-emerald-100' : 'text-slate-500'
                  )}
                >
                  {g.shortSubtitle}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* KHUNG CHÍNH BÊN PHẢI: BẢNG DIỄN GIẢI TỪNG TRƯỜNG */}
      <section className="flex-1 min-w-0 min-h-0 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col overflow-hidden">
        {/* Header & nút tải mẫu Excel 2 sheet */}
        <div className="shrink-0 px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5 truncate">
              <BookOpen className="w-4 h-4 text-[#1b6080] shrink-0" />
              <span className="truncate">{activeSpec.title}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-[10.5px] font-bold">
              <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                Tổng: {stats.total} chỉ tiêu
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                Bắt buộc: {stats.requiredCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Khóa kiểm tra trùng: {stats.uniqueCount}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="px-3 py-1.5 rounded-lg bg-[#1b6080] hover:bg-[#134861] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            title={`Tải file ${activeSpec.fileName} gồm 2 sheet: Mau_Nhap_Lieu + Huong_Dan`}
          >
            <Download className="w-3.5 h-3.5" />
            Tải Mẫu Excel (2 sheet)
          </button>
        </div>

        {/* Thanh tìm kiếm & bộ lọc */}
        <div className="shrink-0 px-3.5 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[240px] max-w-xl">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm nội dung, mã chỉ tiêu, diễn giải, ghi chú BS..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: `Tất cả (${stats.total})` },
                { id: 'REQUIRED', label: `Bắt buộc (${stats.requiredCount})` },
                { id: 'UNIQUE', label: `Trùng (${stats.uniqueCount})` },
              ] as Array<{ id: FieldFilterMode; label: string }>
            ).map(btn => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilterMode(btn.id)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition',
                  filterMode === btn.id
                    ? btn.id === 'REQUIRED'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : btn.id === 'UNIQUE'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-[#1b6080] text-white border-[#1b6080]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                )}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bảng diễn giải 8 cột giống giao diện mẫu */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-slate-700">
              <tr>
                <th className="px-2.5 py-2.5 font-extrabold w-12 text-center border-r border-slate-200">
                  STT
                </th>
                <th className="px-3 py-2.5 font-extrabold w-44 border-r border-slate-200">
                  Chỉ tiêu
                </th>
                <th className="px-2.5 py-2.5 font-extrabold w-20 text-center border-r border-slate-200">
                  Định dạng
                </th>
                <th className="px-2.5 py-2.5 font-extrabold w-20 text-center border-r border-slate-200">
                  Kích thước
                </th>
                <th className="px-3 py-2.5 font-extrabold min-w-[280px] border-r border-slate-200">
                  Diễn giải
                </th>
                <th className="px-2.5 py-2.5 font-extrabold w-44 border-r border-slate-200">
                  Bắt buộc
                </th>
                <th className="px-2 py-2.5 font-extrabold w-20 text-center border-r border-slate-200">
                  Trùng
                </th>
                <th className="px-3 py-2.5 font-extrabold min-w-[240px]">
                  Ghi chú BS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredFields.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500 font-semibold">
                    Không tìm thấy chỉ tiêu nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredFields.map(item => (
                  <tr
                    key={`${activeSpec.id}-${item.stt}-${item.field}`}
                    className="align-top hover:bg-sky-50/40 transition-colors"
                  >
                    <td className="px-2.5 py-2.5 text-center font-semibold text-slate-600 border-r border-slate-100">
                      {item.stt}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-extrabold text-slate-900 border-r border-slate-100 break-all">
                      {item.field}
                    </td>
                    <td className="px-2.5 py-2.5 text-center text-slate-700 font-medium border-r border-slate-100">
                      {item.dataType}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-slate-700 border-r border-slate-100">
                      {item.maxLength}
                    </td>
                    <td className="px-3 py-2.5 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-100">
                      {item.description}
                    </td>
                    <td className="px-2.5 py-2.5 border-r border-slate-100">
                      {item.required === 'REQUIRED' ? (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-300 text-[10px] font-black tracking-wide">
                          BẮT BUỘC
                        </span>
                      ) : item.required === 'OPTIONAL' ? null : (
                        <span className="text-[11px] italic text-slate-600 leading-snug block">
                          {item.required}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center border-r border-slate-100">
                      {item.isUniqueKey && (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-black tracking-wide">
                          TRÙNG
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[#0b66c3] text-[11.5px] whitespace-pre-line leading-relaxed font-medium">
                      {item.extraNote || ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

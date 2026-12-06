import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { cn } from '../lib/utils';

interface Option {
  label: string;
  value: string;
}

interface Props {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

function normalizeViSearch(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export default function SearchableSelect({ options, value, onChange, placeholder = '-- Chọn --', className }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  const strVal = String(value ?? '').trim();
  const selectedOption = options.find(o => String(o.value) === strVal);

  const filteredOptions = useMemo(() => {
    const q = normalizeViSearch(searchTerm);
    if (!q) return options;
    return options.filter(
      o =>
        normalizeViSearch(o.label).includes(q) ||
        normalizeViSearch(o.value).includes(q)
    );
  }, [options, searchTerm]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [searchTerm, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[highlightIdx]?.scrollIntoView({ block: 'nearest' });
  }, [highlightIdx, isOpen]);

  return (
    <div className={cn("relative w-full", className)} ref={wrapperRef}>
      <div 
        className="w-full border border-slate-300 rounded-lg px-3 py-[7px] text-sm bg-white cursor-pointer flex justify-between items-center h-[38px]"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) {
            setSearchTerm('');
            setHighlightIdx(0);
          }
        }}
      >
        <span className={cn("truncate", selectedOption ? 'text-slate-900' : 'text-slate-500')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform flex-shrink-0", isOpen && "rotate-180")} />
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-slate-100 flex items-center gap-2 bg-slate-50/50">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              autoFocus
              className="w-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 text-sm p-0 m-0"
              placeholder="Tìm kiếm (không cần dấu)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlightIdx(prev => Math.min(prev + 1, Math.max(filteredOptions.length - 1, 0)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightIdx(prev => Math.max(prev - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const picked = filteredOptions[highlightIdx] || filteredOptions[0];
                  if (picked) {
                    onChange(picked.value);
                    setIsOpen(false);
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsOpen(false);
                }
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  searchInputRef.current?.focus();
                }}
                className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-500 text-center">Không tìm thấy kết quả</div>
            ) : (
              filteredOptions.map((opt, idx) => (
                <div
                  key={`${opt.value}_${idx}`}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  className={cn(
                    "px-3 py-2 text-sm cursor-pointer transition-colors",
                    String(opt.value) === strVal
                      ? "bg-blue-100 text-blue-800 font-semibold"
                      : idx === highlightIdx
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  )}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                >
                  {opt.label}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

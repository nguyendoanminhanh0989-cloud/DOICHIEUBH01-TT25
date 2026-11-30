import { TemplateRow } from '../types';
import {
  extractBirthYear,
  normalizeBh01RawMoney,
  normalizeLoaiKcb,
  normalizeMaLk,
  normalizeNameForKey,
  roundBh01Money,
} from './data-utils';

export const BH01_MONEY_COMPARE_KEYS = [
  'T_TONGCHI_BV',
  'T_TONGCHI_BH',
  'T_BHTT',
  'T_BNCCT',
  'T_BNTT',
  'T_NGUONKHAC',
] as const;

const fmtExactBh01Money = (val: number): string =>
  normalizeBh01RawMoney(val).toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/**
 * Đối chiếu 6 cột tiền giữa 2 dòng HIS ↔ BHXH theo đúng số thực (giữ nguyên số thập phân, không ép làm tròn):
 * - Nếu chỉ 1 bên có số thập phân (thường là file Cổng BHXH) và bên kia đã làm tròn về số nguyên (file HIS):
 *   + Chênh < 1đ trên từng cột: nhận diện là chênh làm tròn số lẻ (đưa vào roundingNotes, không báo lỗi sai lệch).
 *   + Chênh <= 1.01đ trên cột tổng hợp (T_TONGCHI_BH / T_TONGCHI_BV) khi toàn bộ cột thành phần đều khớp trong biên độ < 1đ:
 *     nhận diện là chênh do cộng tổng các thành phần đã làm tròn.
 */
export function compareBh01MoneyPair(
  hisRow: TemplateRow,
  bhxhRow: TemplateRow
): { discrepancies: string[]; roundingNotes: string[] } {
  const discrepancies: string[] = [];
  const roundingNotes: string[] = [];

  const hasFraction = (v: number | null | undefined): boolean =>
    v !== null && v !== undefined && Math.abs(v - Math.round(v)) >= 0.01;

  const hisHasDecimal = BH01_MONEY_COMPARE_KEYS.some(k => hasFraction(hisRow[k]));
  const bhxhHasDecimal = BH01_MONEY_COMPARE_KEYS.some(k => hasFraction(bhxhRow[k]));
  const oneSideDecimalOnly = hisHasDecimal !== bhxhHasDecimal;

  const componentsMatchWithinRounding = (
    ['T_BHTT', 'T_BNCCT', 'T_BNTT', 'T_NGUONKHAC'] as const
  ).every(k => {
    const hv = hisRow[k];
    const bv = bhxhRow[k];
    if (hv === null && bv === null) return true;
    if (hv === null || bv === null) return false;
    return Math.abs(hv - bv) < 1;
  });

  for (const key of BH01_MONEY_COMPARE_KEYS) {
    const a = hisRow[key];
    const b = bhxhRow[key];
    if (a === null && b === null) continue;

    if (a !== null && b !== null) {
      const absDiff = Math.abs(a - b);
      if (absDiff < 0.01) continue;

      if (oneSideDecimalOnly) {
        const isTotalCol = key === 'T_TONGCHI_BH' || key === 'T_TONGCHI_BV';
        if (absDiff < 1 || (isTotalCol && absDiff <= 1.01 && componentsMatchWithinRounding)) {
          roundingNotes.push(`${key}: HIS(${fmtExactBh01Money(a)}) vs BHXH(${fmtExactBh01Money(b)})`);
          continue;
        }
      }
    }

    const diff = normalizeBh01RawMoney((a ?? 0) - (b ?? 0));
    if (Math.abs(diff) >= 0.01) {
      const sign = diff > 0 ? '+' : '-';
      discrepancies.push(
        `${key} lệch: HIS(${a !== null ? fmtExactBh01Money(a) : 'trống'}) vs BHXH(${b !== null ? fmtExactBh01Money(b) : 'trống'}) (Lệch: ${sign}${fmtExactBh01Money(Math.abs(diff))})`
      );
    }
  }

  return { discrepancies, roundingNotes };
}

export interface Bh01RowMeta {
  maLk: string;
  hoTen: string;
  namSinh: string;
  ngayRaFull: string;
  ngayRaDay: string;
  ngayVaoDay: string;
  loaiKcb: string;
  tongChi: number;
  maThe: string;
}

export const getRowTongChi = (row: TemplateRow): number =>
  row.T_TONGCHI_BV !== null && row.T_TONGCHI_BV !== undefined
    ? row.T_TONGCHI_BV
    : (row.T_TONGCHI_BH ?? 0);

export const getBh01RowMeta = (row: TemplateRow): Bh01RowMeta => {
  const maLk = normalizeMaLk(row.MA_LK);
  const hoTen = normalizeNameForKey(row.HO_TEN);
  const namSinh = extractBirthYear(row.NGAY_SINH);
  const ngayRaFull = (row.NGAY_RA || row.NGAY_VAO || '').replace(/\D/g, '');
  const ngayRaDay = ngayRaFull.substring(0, 8);
  const ngayVaoDay = (row.NGAY_VAO || '').replace(/\D/g, '').substring(0, 8);
  const loaiKcb = normalizeLoaiKcb(row.MA_LOAI_KCB);
  const tongChi = roundBh01Money(getRowTongChi(row));
  const maThe = (row.MA_THE_BHYT || '').trim().toUpperCase();
  return {
    maLk,
    hoTen,
    namSinh,
    ngayRaFull,
    ngayRaDay,
    ngayVaoDay,
    loaiKcb,
    tongChi,
    maThe,
  };
};

/**
 * Tương thích Mã loại KCB:
 * - Nếu cả 2 bên đều có MA_LOAI_KCB: bắt buộc phải giống nhau (tuyệt đối không ghép chéo 01 <-> 03)
 * - Nếu 1 trong 2 bên trống (ví dụ file Cổng BHXH không xuất cột LOAI_KCB): cho phép ghép theo khóa gộp tự tạo
 */
export const isLoaiKcbCompatible = (a: string, b: string): boolean => {
  if (a !== '' && b !== '') return a === b;
  return true;
};

type ScoreTuple = [number, number, number, number, number, number];

const compareScoreTuples = (a: ScoreTuple, b: ScoreTuple): number => {
  for (let i = 0; i < 6; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
};

export interface Bh01MatchOutput {
  pairedBhxhForHis: Map<number, number>;
  usedBhxhIndices: Set<number>;
  hisMetas: Bh01RowMeta[];
  bhxhMetas: Bh01RowMeta[];
  activeKeyLabels: string[];
  omittedKeyReasons: string[];
}

export function matchBh01Records(
  hisConverted: TemplateRow[],
  bhxhConverted: TemplateRow[]
): Bh01MatchOutput {
  const pairedBhxhForHis = new Map<number, number>();
  const usedBhxhIndices = new Set<number>();

  const hisMetas = hisConverted.map(getBh01RowMeta);
  const bhxhMetas = bhxhConverted.map(getBh01RowMeta);

  // Phát hiện trường nào có mặt ở cả 2 bên để tự động ghép khóa LK (thiếu trường nào trừ trường đó)
  const hasHisMaLk = hisMetas.some(m => m.maLk !== '');
  const hasBhxhMaLk = bhxhMetas.some(m => m.maLk !== '');
  const hasHisHoTen = hisMetas.some(m => m.hoTen !== '');
  const hasBhxhHoTen = bhxhMetas.some(m => m.hoTen !== '');
  const hasHisNamSinh = hisMetas.some(m => m.namSinh !== '');
  const hasBhxhNamSinh = bhxhMetas.some(m => m.namSinh !== '');
  const hasHisNgayRa = hisMetas.some(m => m.ngayRaDay !== '');
  const hasBhxhNgayRa = bhxhMetas.some(m => m.ngayRaDay !== '');
  const hasHisLoaiKcb = hisMetas.some(m => m.loaiKcb !== '');
  const hasBhxhLoaiKcb = bhxhMetas.some(m => m.loaiKcb !== '');
  const hasHisTongChi = hisConverted.some(r => getRowTongChi(r) > 0);
  const hasBhxhTongChi = bhxhConverted.some(r => getRowTongChi(r) > 0);

  const useMaLk = hasHisMaLk && hasBhxhMaLk;
  const useHoTen = hasHisHoTen && hasBhxhHoTen;
  const useNamSinh = hasHisNamSinh && hasBhxhNamSinh;
  const useNgayRa = hasHisNgayRa && hasBhxhNgayRa;
  const useLoaiKcb = hasHisLoaiKcb && hasBhxhLoaiKcb;
  const useTongChi = hasHisTongChi && hasBhxhTongChi;

  const activeKeyLabels: string[] = [];
  const omittedKeyReasons: string[] = [];

  const recordField = (
    use: boolean,
    hisHas: boolean,
    bhxhHas: boolean,
    label: string,
    includeInActive = true
  ) => {
    if (use) {
      if (includeInActive) activeKeyLabels.push(label);
    } else {
      if (!hisHas && !bhxhHas) omittedKeyReasons.push(`${label} (2 bên trống)`);
      else if (!hisHas) omittedKeyReasons.push(`${label} (HIS trống)`);
      else if (!bhxhHas) omittedKeyReasons.push(`${label} (BHXH trống)`);
    }
  };

  recordField(useHoTen, hasHisHoTen, hasBhxhHoTen, 'Họ tên');
  recordField(useNamSinh, hasHisNamSinh, hasBhxhNamSinh, 'Năm sinh');
  recordField(useNgayRa, hasHisNgayRa, hasBhxhNgayRa, 'Ngày ra');
  recordField(useLoaiKcb, hasHisLoaiKcb, hasBhxhLoaiKcb, 'Mã loại KCB');
  recordField(useTongChi, hasHisTongChi, hasBhxhTongChi, 'Tổng chi phí');
  recordField(useMaLk, hasHisMaLk, hasBhxhMaLk, 'MA_LK', false);

  const buildAdaptiveCompositeKey = (
    meta: Bh01RowMeta,
    opts: { dateMode: 'full' | 'day'; includeTongChi: boolean }
  ): string | null => {
    const parts: string[] = [];
    if (useHoTen) {
      if (!meta.hoTen) return null;
      parts.push(meta.hoTen);
    }
    if (useNamSinh) {
      parts.push(meta.namSinh);
    }
    if (useNgayRa) {
      const dateVal = opts.dateMode === 'full' ? meta.ngayRaFull : meta.ngayRaDay;
      if (!dateVal) return null;
      parts.push(dateVal);
    }
    if (useLoaiKcb) {
      parts.push(meta.loaiKcb);
    }
    if (opts.includeTongChi && useTongChi) {
      parts.push(String(meta.tongChi));
    }
    const nonEmptyCount = parts.filter(p => p !== '').length;
    if (nonEmptyCount < 2) return null;
    return `ADAPTIVE:${opts.dateMode}:${opts.includeTongChi ? 'C' : 'NC'}:${parts.join('|')}`;
  };

  const scorePair = (hIdx: number, bIdx: number): ScoreTuple => {
    const h = hisMetas[hIdx];
    const b = bhxhMetas[bIdx];
    const hChi = getRowTongChi(hisConverted[hIdx]);
    const bChi = getRowTongChi(bhxhConverted[bIdx]);
    const diffChi = Math.abs(hChi - bChi);
    return [
      h.loaiKcb !== '' && h.loaiKcb === b.loaiKcb ? 0 : 1,
      diffChi <= 1 ? 0 : 1,
      h.ngayRaFull !== '' && h.ngayRaFull === b.ngayRaFull ? 0 : 1,
      h.ngayRaDay !== '' && h.ngayRaDay === b.ngayRaDay ? 0 : 1,
      h.ngayVaoDay !== '' && h.ngayVaoDay === b.ngayVaoDay ? 0 : 1,
      diffChi,
    ];
  };

  const runPass = (
    keyFn: (meta: Bh01RowMeta) => string | null,
    filterFn?: (hIdx: number, bIdx: number) => boolean
  ) => {
    const bhxhBuckets = new Map<string, number[]>();
    bhxhMetas.forEach((bMeta, bIdx) => {
      if (usedBhxhIndices.has(bIdx)) return;
      const k = keyFn(bMeta);
      if (!k) return;
      const arr = bhxhBuckets.get(k);
      if (arr) arr.push(bIdx);
      else bhxhBuckets.set(k, [bIdx]);
    });

    const hisBuckets = new Map<string, number[]>();
    hisMetas.forEach((hMeta, hIdx) => {
      if (pairedBhxhForHis.has(hIdx)) return;
      const k = keyFn(hMeta);
      if (!k) return;
      const arr = hisBuckets.get(k);
      if (arr) arr.push(hIdx);
      else hisBuckets.set(k, [hIdx]);
    });

    for (const [k, hList] of hisBuckets.entries()) {
      const bList = bhxhBuckets.get(k);
      if (!bList || bList.length === 0) continue;

      if (hList.length === 1 && bList.length === 1) {
        const hIdx = hList[0];
        const bIdx = bList[0];
        if (!filterFn || filterFn(hIdx, bIdx)) {
          pairedBhxhForHis.set(hIdx, bIdx);
          usedBhxhIndices.add(bIdx);
        }
        continue;
      }

      const candidates: Array<{ hIdx: number; bIdx: number; score: ScoreTuple }> = [];
      for (const hIdx of hList) {
        for (const bIdx of bList) {
          if (filterFn && !filterFn(hIdx, bIdx)) continue;
          candidates.push({ hIdx, bIdx, score: scorePair(hIdx, bIdx) });
        }
      }

      candidates.sort((a, b) => compareScoreTuples(a.score, b.score));
      for (const c of candidates) {
        if (pairedBhxhForHis.has(c.hIdx) || usedBhxhIndices.has(c.bIdx)) continue;
        pairedBhxhForHis.set(c.hIdx, c.bIdx);
        usedBhxhIndices.add(c.bIdx);
      }
    }
  };

  const compatibleLoai = (hIdx: number, bIdx: number) =>
    isLoaiKcbCompatible(hisMetas[hIdx].loaiKcb, bhxhMetas[bIdx].loaiKcb);

  // Pass 1 (Ưu tiên #1 — Khóa gộp tự tạo khớp phút): Tên + Năm sinh + Ngày ra (12 số) + Mã loại KCB + Tổng chi (tự trừ trường thiếu)
  runPass(
    m => buildAdaptiveCompositeKey(m, { dateMode: 'full', includeTongChi: true }),
    compatibleLoai
  );
  // Pass 2 (Ưu tiên #2 — Khóa gộp tự tạo khớp ngày): Tên + Năm sinh + Ngày ra (8 số) + Mã loại KCB + Tổng chi (tự trừ trường thiếu)
  runPass(
    m => buildAdaptiveCompositeKey(m, { dateMode: 'day', includeTongChi: true }),
    compatibleLoai
  );
  // Pass 3: Khóa MA_LK + Tổng chi (chỉ chạy khi cả 2 bên đều có MA_LK)
  if (useMaLk) {
    runPass(m => (m.maLk ? `P3:${m.maLk}|${m.tongChi}` : null), compatibleLoai);
  }
  // Pass 4: Mã thẻ BHYT + Ngày ra (8 số) + Tổng chi
  runPass(
    m => (m.maThe && m.ngayRaDay ? `P4:${m.maThe}|${m.ngayRaDay}|${m.tongChi}` : null),
    compatibleLoai
  );
  // Pass 5 (Khóa gộp tự tạo bỏ Tổng chi — đối chiếu cặp bị LỆCH TIỀN, chọn cặp khớp sát nhất trong bucket)
  runPass(
    m => buildAdaptiveCompositeKey(m, { dateMode: 'day', includeTongChi: false }),
    compatibleLoai
  );
  // Pass 6: MA_LK khi lệch tiền/ngày (chỉ chạy khi cả 2 bên đều có MA_LK)
  if (useMaLk) {
    runPass(m => (m.maLk ? `P6:${m.maLk}` : null), compatibleLoai);
  }
  // Pass 7: Mã thẻ BHYT + Ngày ra (8 số) khi lệch tên/tiền
  runPass(
    m => (m.maThe && m.ngayRaDay ? `P7:${m.maThe}|${m.ngayRaDay}` : null),
    compatibleLoai
  );
  // Pass 8: Ngày vào (8 số) + Tổng chi khi lệch Ngày ra
  runPass(
    m =>
      m.hoTen && m.ngayVaoDay
        ? `P8A:${m.hoTen}|${useNamSinh ? m.namSinh : ''}|${m.ngayVaoDay}|${m.tongChi}`
        : null,
    compatibleLoai
  );
  runPass(
    m => (m.maThe && m.ngayVaoDay ? `P8B:${m.maThe}|${m.ngayVaoDay}|${m.tongChi}` : null),
    compatibleLoai
  );
  // Pass 9: MA_LK + Họ tên khi lệch Mã loại KCB trên đúng cùng 1 hồ sơ (chênh <= 10đ, chỉ khi 2 bên có MA_LK)
  if (useMaLk) {
    runPass(
      m => (m.maLk && m.hoTen ? `P9:${m.maLk}|${m.hoTen}` : null),
      (hIdx, bIdx) =>
        Math.abs(getRowTongChi(hisConverted[hIdx]) - getRowTongChi(bhxhConverted[bIdx])) <= 10
    );
  }

  return {
    pairedBhxhForHis,
    usedBhxhIndices,
    hisMetas,
    bhxhMetas,
    activeKeyLabels,
    omittedKeyReasons,
  };
}

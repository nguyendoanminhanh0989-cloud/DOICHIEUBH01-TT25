/**
 * Bộ tạo file PDF Mẫu số 09/BH trực tiếp trên trình duyệt (0 dependency, tải thẳng .pdf, KHÔNG mở hộp thoại in).
 * - Vẽ đúng biểu mẫu A4 ngang (841.89 x 595.28 pt), font Times New Roman chuẩn tiếng Việt Unicode
 * - Tự động xuống dòng trong từng ô (kể cả chuỗi dài không dấu cách), tự lặp tiêu đề bảng khi sang trang mới
 * - Đóng gói thành file PDF 1.4 chuẩn (DCTDecode JPEG XObjects + xref byte offsets chính xác tuyệt đối)
 */

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
}

export interface Mau09PdfDocumentData {
  tenDonVi: string;
  maDonVi: string;
  ngayThangNamText: string;
  nguoiLap: string;
  thuTruong: string;
  rows: string[][];
}

const A4_LANDSCAPE_W_PT = 841.89;
const A4_LANDSCAPE_H_PT = 595.28;

const MAU09_HEADERS = [
  'XML1_ID',
  'ID chi phí',
  'Số bảng XML',
  'Mã liên kết',
  'STT trong bảng XML',
  'Mã bệnh nhân',
  'Họ tên',
  'Mã thẻ',
  'Ngày vào',
  'Ngày ra',
  'Ngày y lệnh',
  'Trường thông tin gốc',
  'Thông tin gốc',
  'Lý do',
  'Từ chối',
  'Trường thông tin điều chỉnh',
  'Thông tin điều chỉnh',
  'Lý do điều chỉnh',
  'Trạng thái',
];

const MAU09_COL_CODES = [
  '(A)', '(B)', '(C)', '(D)', '(E)', '(G)', '(H)', '(I)', '(K)', '(L)',
  '(M)', '(N)', '(O)', '(P)', '(Q)', '(R)', '(S)', '(T)', '(1)',
];

// Tổng = 100.0%
const MAU09_COL_WEIGHTS = [
  4.5, 4.2, 3.8, 6.2, 4.2, 5.5, 6.5, 6.8, 5.6, 5.6,
  5.6, 5.5, 6.0, 5.4, 3.2, 5.6, 6.4, 5.4, 4.0,
];

function asciiBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    out[i] = s.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatUint8(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const ch of chunks) total += ch.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}

/**
 * Đóng gói mảng ảnh JPEG từng trang thành file PDF 1.4 chuẩn (không phụ thuộc DOM — có thể kiểm thử trực tiếp trong Node)
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Không có trang nào để tạo file PDF.');
  }

  // Object 1: Catalog
  // Object 2: Pages
  // For each page i (0-based):
  //   imgObjId = 3 + i * 3
  //   cntObjId = 4 + i * 3
  //   pgObjId  = 5 + i * 3
  const totalObjects = 2 + pages.length * 3;
  const parts: Uint8Array[] = [];
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  let cursor = 0;

  const pushBytes = (b: Uint8Array) => {
    parts.push(b);
    cursor += b.length;
  };
  const pushStr = (s: string) => pushBytes(asciiBytes(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const writeObj = (objNum: number, bodyChunks: Uint8Array[]) => {
    offsets[objNum] = cursor;
    pushStr(`${objNum} 0 obj\n`);
    for (const ch of bodyChunks) pushBytes(ch);
    pushStr('\nendobj\n');
  };

  const kidsRefs = pages.map((_, i) => `${5 + i * 3} 0 R`).join(' ');
  writeObj(1, [asciiBytes('<< /Type /Catalog /Pages 2 0 R >>')]);
  writeObj(2, [asciiBytes(`<< /Type /Pages /Kids [${kidsRefs}] /Count ${pages.length} >>`)]);

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const imgObjId = 3 + i * 3;
    const cntObjId = 4 + i * 3;
    const pgObjId = 5 + i * 3;

    const wPt = Number(p.widthPt).toFixed(2);
    const hPt = Number(p.heightPt).toFixed(2);

    writeObj(imgObjId, [
      asciiBytes(
        `<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
      ),
      p.jpegBytes,
      asciiBytes('\nendstream'),
    ]);

    const contentStream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im1 Do\nQ\n`;
    const contentBytes = asciiBytes(contentStream);
    writeObj(cntObjId, [
      asciiBytes(`<< /Length ${contentBytes.length} >>\nstream\n`),
      contentBytes,
      asciiBytes('endstream'),
    ]);

    writeObj(pgObjId, [
      asciiBytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
          `/Resources << /XObject << /Im1 ${imgObjId} 0 R >> >> /Contents ${cntObjId} 0 R >>`
      ),
    ]);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let n = 1; n <= totalObjects; n++) {
    const offStr = String(offsets[n]).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`
  );

  return concatUint8(parts);
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Xuống dòng thông minh trong ô hẹp: ưu tiên tách theo khoảng trắng, nếu 1 từ quá dài (mã thẻ, mã máy...) thì tách theo ký tự
 */
function wrapText(ctx: CanvasRenderingContext2D, rawText: string, maxWidth: number): string[] {
  const text = String(rawText ?? '');
  if (!text) return [''];
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Cắt theo ký tự cho chuỗi dài không có khoảng trắng (vd: GN.3[tumua].3021610274)
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (chunk && ctx.measureText(next).width > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * Vẽ toàn bộ Mẫu số 09/BH lên Canvas A4 ngang độ phân giải cao và xuất thành bytes file PDF 1.4
 */
export function renderMau09PdfBytes(data: Mau09PdfDocumentData): Uint8Array {
  if (typeof document === 'undefined') {
    throw new Error('Không thể tạo file PDF ngoài môi trường trình duyệt.');
  }

  const SCALE = 2.5; // ~2105 x 1488 px (sắc nét khi in A4 ngang)
  const pageW = Math.round(A4_LANDSCAPE_W_PT * SCALE);
  const pageH = Math.round(A4_LANDSCAPE_H_PT * SCALE);
  const marginX = Math.round(26 * SCALE);
  const marginTop = Math.round(28 * SCALE);
  const marginBottom = Math.round(24 * SCALE);
  const tableW = pageW - marginX * 2;
  const FONT_FAMILY = '"Times New Roman", "Liberation Serif", Georgia, serif';

  const colWidths = MAU09_COL_WEIGHTS.map(w => (w / 100) * tableW);
  // Điều chỉnh cột cuối cho tổng rộng khớp đúng tableW
  const usedW = colWidths.slice(0, -1).reduce((s, x) => s + x, 0);
  colWidths[colWidths.length - 1] = tableW - usedW;

  const colX: number[] = [];
  let accX = marginX;
  for (const w of colWidths) {
    colX.push(accX);
    accX += w;
  }

  const padX = 4 * SCALE;
  const padY = 4.5 * SCALE;
  const bodyFontPx = 8.4 * SCALE;
  const bodyLineH = 10.9 * SCALE;
  const hdrFontPx = 8.4 * SCALE;
  const hdrLineH = 10.6 * SCALE;
  const codeFontPx = 8.2 * SCALE;
  const codeRowH = 17 * SCALE;

  // Tạo canvas tạm để đo trước chiều cao từng dòng
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 16;
  measureCanvas.height = 16;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D để xuất PDF.');
  }

  mCtx.font = `bold ${hdrFontPx}px ${FONT_FAMILY}`;
  const headerWrapped = MAU09_HEADERS.map((h, i) =>
    wrapText(mCtx, h, Math.max(8, colWidths[i] - padX * 2))
  );
  const maxHeaderLines = Math.max(1, ...headerWrapped.map(l => l.length));
  const headerRowH = maxHeaderLines * hdrLineH + padY * 2;

  mCtx.font = `normal ${bodyFontPx}px ${FONT_FAMILY}`;
  const preparedRows = data.rows.map(rowCells => {
    const wrapped = MAU09_HEADERS.map((_, i) =>
      wrapText(mCtx, rowCells[i] ?? '', Math.max(8, colWidths[i] - padX * 2))
    );
    const maxLines = Math.max(1, ...wrapped.map(l => l.length));
    const height = Math.max(20 * SCALE, maxLines * bodyLineH + padY * 2);
    return { wrapped, height };
  });

  const makePageCanvas = () => {
    const c = document.createElement('canvas');
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1, 0.7 * SCALE);
    ctx.textBaseline = 'top';
    return { c, ctx };
  };

  const drawDocHeader = (ctx: CanvasRenderingContext2D): number => {
    let y = marginTop;

    // Góc phải trên: Mẫu số 09/BH
    ctx.font = `bold ${12.5 * SCALE}px ${FONT_FAMILY}`;
    ctx.textAlign = 'right';
    ctx.fillText('Mẫu số 09/BH', pageW - marginX - 36 * SCALE, y);
    y += 20 * SCALE;

    // Bên trái: TÊN ĐƠN VỊ / MÃ ĐƠN VỊ
    ctx.font = `bold ${11 * SCALE}px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`TÊN ĐƠN VỊ: ${data.tenDonVi}`, marginX, y);
    ctx.fillText(`MÃ ĐƠN VỊ: ${data.maDonVi}`, marginX, y + 17 * SCALE);

    // Bên phải: Quốc hiệu tiêu ngữ
    const rightCenterX = marginX + tableW * 0.74;
    ctx.textAlign = 'center';
    ctx.fillText('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', rightCenterX, y + 4 * SCALE);
    ctx.fillText('Độc lập - Tự do - Hạnh phúc', rightCenterX, y + 22 * SCALE);

    y += 62 * SCALE;

    // Tiêu đề chính
    ctx.font = `bold ${15.5 * SCALE}px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText('BẢNG KÊ CHI TIẾT ĐIỀU CHỈNH', pageW / 2, y);
    ctx.textAlign = 'left';

    return y + 32 * SCALE;
  };

  const drawTableHeader = (ctx: CanvasRenderingContext2D, startY: number): number => {
    // Hàng tiêu đề chính
    ctx.font = `bold ${hdrFontPx}px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
    for (let i = 0; i < MAU09_HEADERS.length; i++) {
      ctx.strokeRect(colX[i], startY, colWidths[i], headerRowH);
      const lines = headerWrapped[i];
      for (let li = 0; li < lines.length; li++) {
        ctx.fillText(lines[li], colX[i] + padX, startY + padY + li * hdrLineH);
      }
    }

    // Hàng ký hiệu cột (A)..(T), (1)
    const codeY = startY + headerRowH;
    ctx.font = `bold ${codeFontPx}px ${FONT_FAMILY}`;
    for (let i = 0; i < MAU09_COL_CODES.length; i++) {
      ctx.strokeRect(colX[i], codeY, colWidths[i], codeRowH);
      ctx.fillText(MAU09_COL_CODES[i], colX[i] + padX, codeY + 4 * SCALE);
    }

    return codeY + codeRowH;
  };

  const drawDataRow = (
    ctx: CanvasRenderingContext2D,
    startY: number,
    row: { wrapped: string[][]; height: number }
  ): number => {
    ctx.font = `normal ${bodyFontPx}px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
    for (let i = 0; i < MAU09_HEADERS.length; i++) {
      ctx.strokeRect(colX[i], startY, colWidths[i], row.height);
      const lines = row.wrapped[i];
      for (let li = 0; li < lines.length; li++) {
        ctx.fillText(lines[li], colX[i] + padX, startY + padY + li * bodyLineH);
      }
    }
    return startY + row.height;
  };

  const footerHeight = (data.nguoiLap || data.thuTruong ? 102 : 76) * SCALE;
  const drawFooter = (ctx: CanvasRenderingContext2D, startY: number) => {
    const leftCenterX = marginX + tableW * 0.23;
    const rightCenterX = marginX + tableW * 0.77;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.font = `normal ${11 * SCALE}px ${FONT_FAMILY}`;
    ctx.fillText(data.ngayThangNamText, rightCenterX, startY + 8 * SCALE);

    ctx.font = `bold ${11 * SCALE}px ${FONT_FAMILY}`;
    ctx.fillText('NGƯỜI LẬP BIỂU', leftCenterX, startY + 26 * SCALE);
    ctx.fillText('THỦ TRƯỞNG ĐƠN VỊ', rightCenterX, startY + 26 * SCALE);

    ctx.font = `normal ${10.5 * SCALE}px ${FONT_FAMILY}`;
    ctx.fillText('(Ký, họ tên)', leftCenterX, startY + 42 * SCALE);
    ctx.fillText('(Ký, họ tên, đóng dấu)', rightCenterX, startY + 42 * SCALE);

    ctx.font = `bold ${11 * SCALE}px ${FONT_FAMILY}`;
    if (data.nguoiLap) {
      ctx.fillText(data.nguoiLap, leftCenterX, startY + 88 * SCALE);
    }
    if (data.thuTruong) {
      ctx.fillText(data.thuTruong, rightCenterX, startY + 88 * SCALE);
    }
    ctx.textAlign = 'left';
  };

  const pages: PdfJpegPage[] = [];
  let { c: curCanvas, ctx: curCtx } = makePageCanvas();
  let curY = drawDocHeader(curCtx);
  curY = drawTableHeader(curCtx, curY);

  const flushPage = () => {
    const jpegBytes = dataUrlToUint8Array(curCanvas.toDataURL('image/jpeg', 0.92));
    pages.push({
      jpegBytes,
      widthPx: pageW,
      heightPx: pageH,
      widthPt: A4_LANDSCAPE_W_PT,
      heightPt: A4_LANDSCAPE_H_PT,
    });
  };

  const maxY = pageH - marginBottom;
  for (let i = 0; i < preparedRows.length; i++) {
    const row = preparedRows[i];
    if (curY + row.height > maxY && curY > marginTop + headerRowH + codeRowH) {
      flushPage();
      ({ c: curCanvas, ctx: curCtx } = makePageCanvas());
      curY = drawTableHeader(curCtx, marginTop);
    }
    curY = drawDataRow(curCtx, curY, row);
  }

  // Nếu không đủ chỗ cho khối chữ ký ở trang hiện tại thì sang trang mới
  if (curY + footerHeight > maxY) {
    flushPage();
    ({ c: curCanvas, ctx: curCtx } = makePageCanvas());
    curY = marginTop + 12 * SCALE;
  }
  drawFooter(curCtx, curY);
  flushPage();

  return buildPdfFromJpegPages(pages);
}

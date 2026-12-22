/**
 * Bộ đóng gói file ZIP thuần JavaScript (0 dependency), tương thích trình duyệt & Node 18+.
 * - Hỗ trợ nén DEFLATE (method 8) qua CompressionStream('deflate-raw') nếu khả dụng,
 *   tự động fallback về STORE (method 0) khi dữ liệu nhỏ hoặc môi trường không hỗ trợ.
 * - Hỗ trợ tên file UTF-8 (flag 0x0800), tính chuẩn CRC-32 trên dữ liệu gốc, tự chống trùng tên entry.
 */

export interface ZipFileEntry {
  name: string;
  content: string | Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

function sanitizeZipEntryName(raw: string): string {
  const cleaned = String(raw || 'file.xml')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.\.\//g, '')
    .trim();
  return cleaned || 'file.xml';
}

function makeUniqueEntryName(rawName: string, usedNames: Set<string>): string {
  const safe = sanitizeZipEntryName(rawName);
  const key = safe.toLowerCase();
  if (!usedNames.has(key)) {
    usedNames.add(key);
    return safe;
  }
  const dotIdx = safe.lastIndexOf('.');
  const base = dotIdx > 0 ? safe.slice(0, dotIdx) : safe;
  const ext = dotIdx > 0 ? safe.slice(dotIdx) : '';
  let n = 2;
  while (n < 100000) {
    const candidate = `${base}_${n}${ext}`;
    const cKey = candidate.toLowerCase();
    if (!usedNames.has(cKey)) {
      usedNames.add(cKey);
      return candidate;
    }
    n++;
  }
  const fallback = `${base}_${Date.now()}${ext}`;
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

async function tryDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (bytes.length < 128) return null;
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const writePromise = writer.write(copy).then(() => writer.close());
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.length > 0) {
        chunks.push(value);
        total += value.length;
      }
    }
    await writePromise;
    if (total >= bytes.length) return null;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const ch of chunks) {
      out.set(ch, offset);
      offset += ch.length;
    }
    return out;
  } catch {
    return null;
  }
}

interface PreparedZipRecord {
  nameBytes: Uint8Array;
  dataBytes: Uint8Array;
  method: number;
  crc: number;
  uncompressedSize: number;
  compressedSize: number;
  localHeaderOffset: number;
}

export async function createZipUint8Array(entries: ZipFileEntry[]): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const { dosTime, dosDate } = getDosDateTime(new Date());

  const records: PreparedZipRecord[] = [];
  let offset = 0;

  for (const entry of entries) {
    const uniqueName = makeUniqueEntryName(entry.name, usedNames);
    const nameBytes = encoder.encode(uniqueName);
    const rawBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const checksum = crc32(rawBytes);
    const compressed = await tryDeflateRaw(rawBytes);
    const useDeflate = compressed !== null;
    const dataBytes = useDeflate ? compressed! : rawBytes;

    records.push({
      nameBytes,
      dataBytes,
      method: useDeflate ? 8 : 0,
      crc: checksum,
      uncompressedSize: rawBytes.length,
      compressedSize: dataBytes.length,
      localHeaderOffset: offset,
    });

    offset += 30 + nameBytes.length + dataBytes.length;
  }

  let cdSize = 0;
  for (const r of records) {
    cdSize += 46 + r.nameBytes.length;
  }
  const cdOffset = offset;
  const totalSize = cdOffset + cdSize + 22;
  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  let pos = 0;
  // Write local file headers + data
  for (const r of records) {
    view.setUint32(pos, 0x04034b50, true);          // Local file header signature
    view.setUint16(pos + 4, 20, true);              // Version needed to extract (2.0)
    view.setUint16(pos + 6, 0x0800, true);          // General purpose bit flag (UTF-8)
    view.setUint16(pos + 8, r.method, true);        // Compression method
    view.setUint16(pos + 10, dosTime, true);        // File mod time
    view.setUint16(pos + 12, dosDate, true);        // File mod date
    view.setUint32(pos + 14, r.crc, true);          // CRC-32 (uncompressed)
    view.setUint32(pos + 18, r.compressedSize, true);
    view.setUint32(pos + 22, r.uncompressedSize, true);
    view.setUint16(pos + 26, r.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true);              // Extra field length
    pos += 30;
    output.set(r.nameBytes, pos);
    pos += r.nameBytes.length;
    output.set(r.dataBytes, pos);
    pos += r.dataBytes.length;
  }

  // Write central directory headers
  for (const r of records) {
    view.setUint32(pos, 0x02014b50, true);          // Central directory signature
    view.setUint16(pos + 4, 20, true);              // Version made by
    view.setUint16(pos + 6, 20, true);              // Version needed to extract
    view.setUint16(pos + 8, 0x0800, true);          // General purpose bit flag (UTF-8)
    view.setUint16(pos + 10, r.method, true);       // Compression method
    view.setUint16(pos + 12, dosTime, true);
    view.setUint16(pos + 14, dosDate, true);
    view.setUint32(pos + 16, r.crc, true);
    view.setUint32(pos + 20, r.compressedSize, true);
    view.setUint32(pos + 24, r.uncompressedSize, true);
    view.setUint16(pos + 28, r.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);              // Extra length
    view.setUint16(pos + 32, 0, true);              // Comment length
    view.setUint16(pos + 34, 0, true);              // Disk number start
    view.setUint16(pos + 36, 0, true);              // Internal file attrs
    view.setUint32(pos + 38, 0, true);              // External file attrs
    view.setUint32(pos + 42, r.localHeaderOffset, true);
    pos += 46;
    output.set(r.nameBytes, pos);
    pos += r.nameBytes.length;
  }

  // Write End of Central Directory Record (EOCD)
  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);                 // Number of this disk
  view.setUint16(pos + 6, 0, true);                 // Disk where CD starts
  view.setUint16(pos + 8, records.length, true);    // Total entries on this disk
  view.setUint16(pos + 10, records.length, true);   // Total entries in CD
  view.setUint32(pos + 12, cdSize, true);           // Size of CD
  view.setUint32(pos + 16, cdOffset, true);         // Offset of CD
  view.setUint16(pos + 20, 0, true);                // Comment length

  return output;
}

export async function createZipBlob(entries: ZipFileEntry[]): Promise<Blob> {
  const bytes = await createZipUint8Array(entries);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/zip' });
}

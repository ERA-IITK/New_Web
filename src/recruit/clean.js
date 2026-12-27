import { listZip, problemWith } from '../../supabase/functions/files/check.js';

// Runs in the recruit's browser before a file is sent, so what is removed never leaves their computer.
const join = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const says = (b, at, word) => [...word].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Which way up the photo is (1 to 8), from its camera details. */
function turned(exif) {
  const v = new DataView(exif.buffer, exif.byteOffset, exif.byteLength), t = 10; // marker, size, "Exif\0\0"
  if (exif.length < t + 8) return 1;
  const little = v.getUint16(t) === 0x4949, dir = t + v.getUint32(t + 4, little);
  if (dir + 2 > exif.length) return 1;
  for (let i = 0, n = v.getUint16(dir, little); i < n; i += 1) {
    const e = dir + 2 + i * 12;
    if (e + 12 > exif.length) break;
    if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little);
  }
  return 1;
}

/** Drops place, camera, date, hidden previews and anything after the picture. Keeps the pixels, colours and which way is up. */
export function cleanJpeg(file) {
  const b = join([file, new Uint8Array(2)]); // so the last mark can be read like the others
  const parts = [b.subarray(0, 2)];
  let p = 2, up = 1;
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return null;
    const kind = b[p + 1];
    if (kind === 0xff) { p += 1; continue; }
    if (kind === 0xd9) {
      parts.push(b.subarray(p, p + 2));
      if (up > 1 && up < 9) parts.splice(1, 0, new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, up, 0, 0, 0, 0, 0, 0]));
      return join(parts);
    }
    let end = p + 2 + b[p + 2] * 256 + b[p + 3];
    if (end > b.length) return null;
    const extra = (kind >= 0xe0 && kind <= 0xef) || kind === 0xfe;
    if (kind === 0xe1 && says(b, p + 4, 'Exif\0\0')) up = turned(b.subarray(p, end));
    const keep = !extra || (kind === 0xe0 && says(b, p + 4, 'JFIF\0')) || (kind === 0xe2 && says(b, p + 4, 'ICC_PROFILE\0')) || (kind === 0xee && says(b, p + 4, 'Adobe'));
    if (kind === 0xda) while (end + 1 < b.length && (b[end] !== 0xff || b[end + 1] === 0 || (b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end += 1; // the picture itself
    if (keep) parts.push(b.subarray(p, end));
    p = end;
  }
  return null;
}

const NEEDED = /^([A-Z][A-Za-z]{3}|tRNS|gAMA|cHRM|sRGB|iCCP|cICP|sBIT|bKGD|pHYs|acTL|fcTL|fdAT)$/;

/** Drops texts, dates, camera details and anything after the picture. */
export function cleanPng(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [b.subarray(0, 8)];
  for (let p = 8; p + 12 <= b.length;) {
    const end = p + 12 + v.getUint32(p), kind = String.fromCharCode(...b.subarray(p + 4, p + 8));
    if (end > b.length) return null;
    if (NEEDED.test(kind)) parts.push(b.subarray(p, end));
    if (kind === 'IEND') return join(parts);
    p = end;
  }
  return null;
}

const JUNK = /(^|\/)(__MACOSX|node_modules|__pycache__)\/|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

/** Drops files that computers add or can make again. The others are copied as they are, not packed again. */
export function cleanZip(b) {
  const zip = listZip(b);
  if (!zip || !zip.files.some((f) => JUNK.test(f.name)) || zip.files.every((f) => JUNK.test(f.name))) return null;
  const order = [...zip.files].sort((x, y) => x.offset - y.offset), parts = [], table = [];
  let at = 0;
  order.forEach((f, i) => {
    if (JUNK.test(f.name)) return;
    const data = b.subarray(f.offset, order[i + 1]?.offset ?? zip.at), entry = b.slice(...f.entry);
    new DataView(entry.buffer).setUint32(42, at, true);
    parts.push(data);
    table.push(entry);
    at += data.length;
  });
  const end = b.slice(zip.end, zip.end + 22), v = new DataView(end.buffer);
  v.setUint16(8, table.length, true);
  v.setUint16(10, table.length, true);
  v.setUint32(12, table.reduce((n, e) => n + e.length, 0), true);
  v.setUint32(16, at, true);
  v.setUint16(20, 0, true);
  return join([...parts, ...table, end]);
}

const CLEAN = { jpg: cleanJpeg, jpeg: cleanJpeg, png: cleanPng, zip: cleanZip };

/** The file to send. Throws if it is not what its name says. */
export async function prepare(file, ext, max) {
  if (file.size > max * 3) return file; // refused for its size next
  const bytes = new Uint8Array(await file.arrayBuffer());
  const clean = CLEAN[ext]?.(bytes) ?? bytes; // a picture we cannot read safely goes as it is
  const problem = problemWith(ext, clean);
  if (problem) throw new Error(`${problem}.`);
  return clean === bytes ? file : new File([clean], file.name, { type: file.type });
}

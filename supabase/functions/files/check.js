// Is a file really what its name says? Used by the portal before sending and by the server after it has arrived.
const text = (b) => String.fromCharCode(...b);
const starts = (b, ...bytes) => bytes.every((x, i) => b[i] === x);
const REAL = {
  pdf: (b) => text(b.subarray(0, 1024)).includes('%PDF-'), // the PDF standard allows a little before the mark
  png: (b) => starts(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  jpg: (b) => starts(b, 0xff, 0xd8, 0xff),
  zip: (b) => starts(b, 0x50, 0x4b, 0x03, 0x04),
};
REAL.jpeg = REAL.jpg;

const PROGRAM = /\.(exe|msi|msix|scr|com|pif|cpl|lnk|hta|vbs|vbe|wsf)$/i; // Windows runs these on a double click
const UNPACKED = 1024 * 1024 * 1024;

/** The files in a ZIP, from its table of contents. Null if it is damaged or in the rare 64-bit form. */
export function listZip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && end >= b.length - 65557 && !(v.getUint32(end, true) === 0x06054b50 && end + 22 + v.getUint16(end + 20, true) <= b.length)) end -= 1;
  if (end < 0 || end < b.length - 65557) return null;
  const count = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true);
  const files = [];
  let p = at;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > end || v.getUint32(p, true) !== 0x02014b50) return null;
    const n = v.getUint16(p + 28, true), size = 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (p + size > end) return null;
    files.push({
      name: new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)).replaceAll('\\', '/'),
      locked: Boolean(v.getUint16(p + 8, true) & 1), unpacked: v.getUint32(p + 24, true),
      offset: v.getUint32(p + 42, true), entry: [p, p + size],
    });
    p += size;
  }
  return p === end ? { files, at, end } : null;
}

/** What is wrong with a file, in plain words, or null. For PDFs and pictures the first 1024 bytes are enough. */
export function problemWith(ext, bytes) {
  if (!Object.hasOwn(REAL, ext) || !REAL[ext](bytes)) return `This is not a real ${ext.toUpperCase()} file. Export it again, or paste a link instead`;
  if (ext !== 'zip') return null;
  const zip = listZip(bytes);
  if (!zip) return 'This ZIP is damaged. Make it again';
  if (zip.files.some((f) => f.locked)) return 'This ZIP has a password. Make it again without one';
  if (zip.files.some((f) => f.name.startsWith('/') || /^[a-z]:/i.test(f.name) || f.name.split('/').includes('..'))) return 'This ZIP has unsafe file names. Make it again';
  if (zip.files.reduce((sum, f) => sum + f.unpacked, 0) > UNPACKED) return 'This ZIP unpacks to over 1 GB. Put it on Drive and paste the link instead';
  const program = zip.files.find((f) => PROGRAM.test(f.name));
  return program ? `Take the program ${program.name.split('/').pop().slice(0, 60)} out of the ZIP. We only open source files` : null;
}

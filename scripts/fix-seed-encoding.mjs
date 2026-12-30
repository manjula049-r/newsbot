/**
 * One-off repair for the two seed files after a Windows PowerShell 5.1
 * Get-Content/Set-Content round-trip decoded their UTF-8 text as code page 1252.
 * It reverses that transform: each character is mapped back to its CP1252 byte,
 * the byte stream is decoded as UTF-8, and the BOM is stripped.
 */
import { readFile, writeFile } from 'node:fs/promises';

const CP1252_TO_BYTE = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87],
  [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91],
  [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97], [0x02dc, 0x98],
  [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f],
]);

function repair(text) {
  const clean = text.replace(/^\uFEFF/, '');
  // Already-correct UTF-8 text (proper curly quotes) has no C1/CP1252 markers such as â€™.
  if (!/[\u00c2-\u00f4][\u0080-\u00bf\u20ac\u201a-\u2122]/.test(clean)) return clean;
  const bytes = [];
  for (const ch of clean) {
    const code = ch.codePointAt(0);
    if (code <= 0xff) bytes.push(code);
    else if (CP1252_TO_BYTE.has(code)) bytes.push(CP1252_TO_BYTE.get(code));
    else throw new Error(`Cannot map U+${code.toString(16)} back to CP1252`);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
}

const files = process.argv.slice(2);
for (const file of files) {
  const before = await readFile(file, 'utf8');
  const after = repair(before);
  await writeFile(file, after, 'utf8');
  const weird = (after.match(/\u00e2\u20ac|\u00c3[\u0080-\u00bf]/g) ?? []).length;
  console.log(`${file}: repaired=${before !== after} remainingMojibake=${weird} curlyQuotes=${(after.match(/[\u2018\u2019\u201c\u201d]/g) ?? []).length}`);
}

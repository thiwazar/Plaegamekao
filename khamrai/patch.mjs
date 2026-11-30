const sectorSize = 2352;
const recordSize = sectorSize + 4;
const discSize = 535566864;
const sectorCount = 2190;
const sourceHash = '87e29ce6c8ef857ac1d694f932b362d02f68fabe0f5ef911d96c1ea0c10f938b';
const resultHash = '10048b1ca7948f8a4e430a5fd16452829841b601a8ea2f95e1712b4c72003f2b';

async function sha256(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function applyThai(file, loadSectors, onVerified = () => {}) {
  const wrongDisc = 'กรุณาเลือก BIN ของ Khamrai ฉบับ English v1.0 Standard ที่ตรงกับแพตช์';
  if (file.size !== discSize) throw new Error(wrongDisc);
  const buffer = await file.arrayBuffer();
  if (await sha256(buffer) !== sourceHash) throw new Error(wrongDisc);
  onVerified();
  const records = await loadSectors();
  if (records.byteLength !== sectorCount * recordSize) throw new Error('ข้อมูลแพตช์ไม่สมบูรณ์');
  const view = new DataView(records);
  const target = new Uint8Array(buffer);
  let previous = -1;
  let cursor = 0;
  const parts = [];
  for (let offset = 0; offset < records.byteLength; offset += recordSize) {
    const sector = view.getUint32(offset, true);
    if (sector <= previous || sector >= discSize / sectorSize) throw new Error('ตำแหน่งข้อมูลแพตช์ไม่ถูกต้อง');
    const start = sector * sectorSize;
    const replacement = new Uint8Array(records, offset + 4, sectorSize);
    target.set(replacement, start);
    if (cursor < start) parts.push(file.slice(cursor, start));
    parts.push(replacement);
    cursor = start + sectorSize;
    previous = sector;
  }
  if (await sha256(buffer) !== resultHash) throw new Error('ผลตรวจไฟล์ภาษาไทยไม่ตรงกับไฟล์ที่เผยแพร่');
  if (cursor < discSize) parts.push(file.slice(cursor));
  return new Blob(parts, {type: 'application/octet-stream'});
}


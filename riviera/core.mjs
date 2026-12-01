const SOURCE = '69cd887f9eb0d9223dbc21eff79e0479df255505eeaf22a0ea19eae3a799fb7e';
const TARGET = 'c1b4dc19709c0f89230ec8aa8cbd23c69def3ae886bd64b878869b8c0aad1fe7';
const SIZE = 33554432;

async function sha256(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function patchRom(file) {
  if (file.size !== SIZE) throw new Error('ขนาดไฟล์ไม่ตรงกับ ROM Riviera USA Undub ที่รองรับ');
  const output = new Uint8Array(await file.arrayBuffer());
  if (await sha256(output) !== SOURCE) throw new Error('ไฟล์นี้ไม่ตรงกับ SHA-256 ของ ROM Riviera USA Undub ที่รองรับ');
  const response = await fetch(new URL('./payload.dat', import.meta.url));
  if (!response.ok) throw new Error('โหลดข้อมูลสำหรับแปะแพตช์ไม่สำเร็จ กรุณาลองอีกครั้ง');
  const payload = new DataView(await response.arrayBuffer());
  let cursor = 0;
  let end = 0;
  while (cursor < payload.byteLength) {
    if (payload.byteLength - cursor < 8) throw new Error('ข้อมูลแพตช์ไม่ครบ');
    const offset = payload.getUint32(cursor, true);
    const length = payload.getUint32(cursor + 4, true);
    cursor += 8;
    if (!length || offset < end || offset + length > SIZE || cursor + length > payload.byteLength) {
      throw new Error('ตำแหน่งข้อมูลแพตช์ไม่ถูกต้อง');
    }
    output.set(new Uint8Array(payload.buffer, cursor, length), offset);
    end = offset + length;
    cursor += length;
  }
  if (await sha256(output) !== TARGET) throw new Error('ผลลัพธ์ไม่ตรงกับ SHA-256 ของภาษาไทย v1.0');
  return new Blob([output], {type: 'application/octet-stream'});
}

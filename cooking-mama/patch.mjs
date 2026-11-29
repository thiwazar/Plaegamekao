export async function applyCookingMama(file, game, setProgress, logLine) {
  async function load(name) {
    const response = await fetch(new URL(name, import.meta.url));
    if (!response.ok) throw new Error(`โหลดข้อมูลแพตช์ไม่สำเร็จ (${response.status})`);
    return response;
  }
  async function hash(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  if (file.size !== game.sourceSize) throw new Error("ขนาดรอมต้นฉบับไม่ตรง");
  const source = new Uint8Array(await file.arrayBuffer());
  if (await hash(source) !== game.sourceSha256) throw new Error("SHA-256 รอมต้นฉบับไม่ตรง");
  setProgress(30);
  const [manifest, payload] = await Promise.all([
    load("delta-draft.json").then(response => response.json()),
    load("delta-draft.bin").then(async response => new Uint8Array(await response.arrayBuffer()))
  ]);
  if (manifest.sourceSha256 !== game.sourceSha256 || manifest.targetSha256 !== game.targetSha256 ||
      manifest.targetSize !== game.targetSize || !Array.isArray(manifest.parts)) {
    throw new Error("ข้อมูลแพตช์ไม่ตรงกับรุ่นเกม");
  }
  const target = new Uint8Array(game.targetSize);
  target.set(source.subarray(0, target.length));
  let cursor = 0;
  for (const part of manifest.parts) {
    const fromSource = part.sourceOffset !== undefined;
    const input = fromSource ? source : payload;
    const start = fromSource ? part.sourceOffset : part.payloadOffset;
    const {offset, length} = part;
    if (![start, offset, length].every(Number.isSafeInteger) || start < 0 || length < 1 ||
        offset < cursor || length > target.length - offset || length > input.length - start) {
      throw new Error("ช่วงข้อมูลแพตช์ไม่ถูกต้อง");
    }
    target.set(input.subarray(start, start + length), offset);
    cursor = offset + length;
  }
  setProgress(85);
  if (await hash(target) !== game.targetSha256) throw new Error("SHA-256 ผลลัพธ์ไม่ตรง");
  logLine("SHA-256 ผลลัพธ์ตรงกัน — แปะแพตช์สำเร็จ ✓", "ok");
  setProgress(100);
  return new Blob([target], {type: "application/octet-stream"});
}

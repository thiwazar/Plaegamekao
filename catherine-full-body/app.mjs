const archiveHash = "d3f85f0e0e04886f49be9fdd61cfbb43b2a3c6d9fd8b584aedb037cfb2972184";
const mailHash = "069da421101ef2105a2d1fdd8cd305755a0712d48001410b39669ada2e2a99f4";
const mailBase = [61, 161448093, 192099888, "b1ead14eac98310b0778055d865173eba8e885d6acb8fbb2769e96d834ac27ca"];
const status = document.querySelector("#status");
const submit = document.querySelector("#apply");

async function verify(stream, digest, path, writer) {
  const hash = await hashwasm.createSHA256();
  const reader = stream.getReader();
  const buffer = writer ? new Uint8Array(2 * 1024 * 1024) : null;
  let used = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      if (writer) {
        for (let offset = 0; offset < value.length;) {
          const count = Math.min(value.length - offset, buffer.length - used);
          buffer.set(value.subarray(offset, offset + count), used);
          used += count;
          offset += count;
          if (used === buffer.length) {
            await writer.write(buffer);
            used = 0;
          }
        }
      }
    }
    const actual = hash.digest();
    if (!(Array.isArray(digest) ? digest.includes(actual) : actual === digest)) {
      throw Error("SHA-256 ไม่ตรงกับรุ่นที่รองรับ · " + path);
    }
    if (writer) {
      if (used) await writer.write(buffer.subarray(0, used));
      await writer.close();
    }
    return actual;
  } catch (error) {
    if (writer) await writer.abort().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

async function destination(root, path) {
  const parts = path.split("/");
  const name = parts.pop();
  for (const part of parts) root = await root.getDirectoryHandle(part, { create: true });
  return (await root.getFileHandle(name, { create: true })).createWritable();
}

export async function applyPatch(files, archive, root, report, mailArchive) {
  for await (const _ of root.keys()) throw Error("กรุณาเลือกโฟลเดอร์ปลายทางที่ว่าง");
  const response = await fetch(new URL("./manifest.json", import.meta.url));
  if (!response.ok) throw Error("โหลดรายการไฟล์รุ่น v1.0 ไม่สำเร็จ");
  const { sources, updates, installedModules } = await response.json();
  const paths = Object.keys(sources);
  const inputs = new Map(Array.from(files, file => [
    file.webkitRelativePath.split("/").slice(1).join("/"), file
  ]));
  for (const path of paths) if (!inputs.has(path)) throw Error("ไม่พบไฟล์ต้นฉบับ · " + path);
  if (archive.size !== 2140711109) throw Error("ขนาด ZIP ไม่ตรงกับ rePatch v1.0");
  report("กำลังตรวจ SHA-256 ของ ZIP rePatch");
  await verify(archive.stream(), archiveHash, archive.name);
  report("กำลังตรวจ ZIP อัปเดตเมล");
  if (!mailArchive || mailArchive.size !== 161448253) throw Error("กรุณาเลือก ZIP อัปเดตเมลที่ดาวน์โหลดจากหน้านี้");
  await verify(mailArchive.stream(), mailHash, mailArchive.name);
  const verified = new Map();
  for (const [index, path] of paths.entries()) {
    report(`ตรวจต้นฉบับ ${index + 1}/${paths.length} · ${path}`);
    const accepted = [sources[path], updates[path]?.[3], installedModules[path]];
    if (path === "data/Base.cpk") accepted.push(mailBase[3]);
    verified.set(path, await verify(inputs.get(path).stream(), accepted, path));
  }
  for (const [index, path] of paths.entries()) {
    report(`สร้างโฟลเดอร์เกมไทย ${index + 1}/${paths.length} · ${path}`);
    const isMail = path === "data/Base.cpk";
    const update = isMail ? mailBase : updates[path];
    const stream = update
      ? (isMail ? mailArchive : archive).slice(update[0], update[0] + update[1]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
      : inputs.get(path).stream();
    await verify(stream, update ? update[3] : verified.get(path), path, await destination(root, path));
  }
}

submit.disabled = !window.showDirectoryPicker;
if (!window.showDirectoryPicker) {
  submit.disabled = true;
  status.textContent = "เบราว์เซอร์นี้ไม่รองรับการเลือกโฟลเดอร์ปลายทาง ใช้ Chrome หรือ Edge บนคอมพิวเตอร์ หรือดาวน์โหลด rePatch ด้านบน";
}
document.querySelector("form").addEventListener("submit", async event => {
  event.preventDefault();
  submit.disabled = true;
  try {
    const root = await window.showDirectoryPicker({ mode: "readwrite" });
    await applyPatch(document.querySelector("#source").files, document.querySelector("#archive").files[0],
      root, text => { status.textContent = text; }, document.querySelector("#mail-archive").files[0]);
    status.textContent = "สร้างโฟลเดอร์เกมไทย v1.0 สำเร็จ ตรวจ SHA-256 ครบ 518 ไฟล์แล้ว";
  } catch (error) {
    status.textContent = error.name === "AbortError" ? "ยกเลิกแล้ว" :
      error.message + " · หากเริ่มเขียนไฟล์แล้ว ให้เลือกโฟลเดอร์ว่างใหม่เมื่อลองอีกครั้ง";
  } finally {
    submit.disabled = false;
  }
});

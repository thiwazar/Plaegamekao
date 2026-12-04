const archiveHash = "45ae0533bb3991ad33c6642f70d7a63971f9f9f81c8a3039e872ffa099d96cc2";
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

export async function applyPatch(files, archive, root, report) {
  for await (const _ of root.keys()) throw Error("กรุณาเลือกโฟลเดอร์ปลายทางที่ว่าง");
  const response = await fetch(new URL("./manifest.json?v=45ae0533", import.meta.url));
  if (!response.ok) throw Error("โหลดรายการไฟล์รุ่น v1.0 ไม่สำเร็จ");
  const { sources, updates, installedModules } = await response.json();
  const paths = Object.keys(sources);
  const inputs = new Map(Array.from(files, file => [
    file.webkitRelativePath.split("/").slice(1).join("/"), file
  ]));
  for (const path of paths) if (!inputs.has(path)) throw Error("ไม่พบไฟล์ต้นฉบับ · " + path);
  if (archive.size !== 2144533882) throw Error("กรุณาเลือก ZIP ชุดหลัก v1.0 รวมอัปเดตเมล");
  report("กำลังตรวจ SHA-256 ของ ZIP rePatch");
  await verify(archive.stream(), archiveHash, archive.name);
  const verified = new Map();
  for (const [index, path] of paths.entries()) {
    report(`ตรวจต้นฉบับ ${index + 1}/${paths.length} · ${path}`);
    const accepted = [sources[path], updates[path]?.[3], installedModules[path]];
    if (path === "data/Base.cpk") accepted.push("ab42053915640ecdafbbe979ff20670a6387ba2eeaad0bcdc906f9316800fcdc");
    verified.set(path, await verify(inputs.get(path).stream(), accepted, path));
  }
  for (const [index, path] of paths.entries()) {
    report(`สร้างโฟลเดอร์เกมไทย ${index + 1}/${paths.length} · ${path}`);
    const update = updates[path];
    const stream = update
      ? archive.slice(update[0], update[0] + update[1]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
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
      root, text => { status.textContent = text; });
    status.textContent = "สร้างโฟลเดอร์เกมไทย v1.0 สำเร็จ ตรวจ SHA-256 ครบ 518 ไฟล์แล้ว";
  } catch (error) {
    status.textContent = error.name === "AbortError" ? "ยกเลิกแล้ว" :
      error.message + " · หากเริ่มเขียนไฟล์แล้ว ให้เลือกโฟลเดอร์ว่างใหม่เมื่อลองอีกครั้ง";
  } finally {
    submit.disabled = false;
  }
});

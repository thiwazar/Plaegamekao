import { applyThai } from './patch.mjs';

const input = document.querySelector('#disc');
const button = document.querySelector('#apply');
const status = document.querySelector('#status');
const download = document.querySelector('#download');
let objectUrl;

function clearDownload() {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = undefined;
  download.hidden = true;
  download.removeAttribute('href');
}

async function loadSectors() {
  const response = await fetch(new URL('sectors.gz', import.meta.url));
  if (!response.ok || !response.body) throw new Error('โหลดข้อมูลแพตช์ไม่สำเร็จ');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

input.addEventListener('change', () => {
  clearDownload();
  status.textContent = '';
});

button.addEventListener('click', async () => {
  clearDownload();
  const file = input.files[0];
  if (!file) {
    status.textContent = 'เลือกไฟล์ BIN ก่อนเริ่มแพตช์';
    return;
  }
  input.disabled = button.disabled = true;
  status.textContent = 'กำลังตรวจไฟล์ฐาน…';
  try {
    const result = await applyThai(file, loadSectors, () => {
      status.textContent = 'ไฟล์ฐานตรงรุ่น กำลังสร้างและตรวจไฟล์ภาษาไทย…';
    });
    objectUrl = URL.createObjectURL(new Blob([result], {type: 'application/octet-stream'}));
    download.href = objectUrl;
    download.hidden = false;
    status.textContent = 'สร้างไฟล์ภาษาไทยเรียบร้อย';
  } catch (error) {
    status.textContent = error.message || 'แพตช์ไม่สำเร็จ';
  } finally {
    input.disabled = button.disabled = false;
  }
});

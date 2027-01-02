import './style.css';
import { readArchive } from './studio/personal/records';

const password = document.querySelector<HTMLInputElement>('#password')!;
const button = document.querySelector<HTMLButtonElement>('#download')!;
const status = document.getElementById('status')!;
let generation = 0;

window.addEventListener('pagehide', () => {
  generation++;
  password.value = '';
  status.textContent = '';
  password.disabled = false;
  button.disabled = false;
});
button.disabled = false;
button.addEventListener('click', async () => {
  const request = ++generation;
  password.disabled = true;
  button.disabled = true;
  status.textContent = '이 기기에서 기록을 확인하고 있습니다.';
  try {
    const pending = readArchive(password.value);
    password.value = '';
    const archive = await pending;
    if (request !== generation) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([archive], { type: 'application/json' }));
    link.href = url;
    link.download = 'personal-records.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    status.textContent = '다운로드 목록에서 파일을 확인하세요.';
  } catch (error) {
    if (request === generation) status.textContent = error instanceof Error ? error.message : '기록을 열지 못했습니다.';
  } finally {
    if (request === generation) {
      password.disabled = false;
      button.disabled = false;
    }
  }
});

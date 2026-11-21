const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-action]')];
const availability = {
  prepare: ['idle', 'ended'], 'prepare-public': ['idle', 'ended'], offer: ['public'], select: ['offered'], accept: ['pending'], start: ['ready', 'paused'],
  'preorder-create': ['idle', 'ready'], 'preorder-ready': ['pending', 'accepted'],
  pause: ['running'], privacy: ['ready', 'paused', 'arrived'], end: ['ready', 'paused', 'arrived'],
};
let state, pending = false, polling = false, lastChecks = '';
function showError(message) {
  const target = byId('error');
  target.textContent = message;
  target.hidden = !message;
}
function render(next) {
  state = next;
  byId('accounts').textContent = `${next.accountCount} tài khoản đã sao chép từ danh sách của bạn${next.unavailable.length ? ' · Chưa có bản ghi hoạt động: ' + next.unavailable.join(', ') : ''}`;
  const phase = byId('phase');
  if (phase.textContent !== next.phase) phase.textContent = next.phase;
  phase.dataset.status = next.status;
  byId('updates').textContent = next.updates;
  const amount = next.estimate?.priceFrom;
  const end = next.estimate?.priceTo;
  const money = value => value.toLocaleString('vi-VN') + 'đ';
  byId('estimate').textContent = amount == null ? '—' : end != null && end !== amount ? money(amount) + ' – ' + money(end) : money(amount);
  for (const [key, url] of Object.entries(next.links)) byId(key).href = url;
  const preorderLabel = { idle: 'Chưa đặt trái cây', pending: 'Chờ tiệm xác nhận', accepted: 'Tiệm đang soạn', ready: 'Tiệm đã soạn xong' };
  const preorderStatus = byId('preorder-status');
  if (preorderStatus.textContent !== preorderLabel[next.preorder.status]) preorderStatus.textContent = preorderLabel[next.preorder.status];
  for (const button of buttons) {
    const action = button.dataset.action;
    const status = action.startsWith('preorder-') ? next.preorder.status : next.status;
    const available = availability[action].includes(status);
    button.hidden = !available;
    button.disabled = pending || next.busy || !available;
  }
  buttons.find(button => button.dataset.action === 'start').textContent = next.status === 'paused' ? 'Tiếp tục' : 'Chạy giao hàng';
  if (next.error) showError(next.error);
  const signature = JSON.stringify(next.checks);
  if (signature === lastChecks) return;
  lastChecks = signature;
  byId('results').hidden = next.checks.length === 0;
  byId('result-summary').textContent = `Kiểm tra quyền và tiến độ (${next.checks.filter(item => item.pass).length}/${next.checks.length} đạt)`;
  byId('checks').replaceChildren(...next.checks.map(item => {
    const li = document.createElement('li');
    li.dataset.pass = item.pass;
    li.textContent = `${item.pass ? 'Đạt' : 'Chưa đạt'} · ${item.name}${item.status ? ' · HTTP ' + item.status : ''}`;
    return li;
  }));
}
async function readState() {
  if (pending || polling) return;
  polling = true;
  try {
    const response = await fetch('/api/report');
    if (!response.ok) throw Error();
    const next = await response.json();
    if (!pending) render(next);
  } catch {
    showError('Chưa kết nối được bảng điều khiển demo.');
  } finally { polling = false; }
}
for (const button of buttons) button.addEventListener('click', async () => {
  if (pending || !state) return;
  pending = true;
  render(state);
  showError('');
  try {
    const response = await fetch('/api/report', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Control-Token': state.csrfToken },
      body: JSON.stringify({ action: button.dataset.action }),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    state = result;
  } catch (error) {
    showError(error.message);
  } finally {
    pending = false;
    render(state);
  }
});
await readState();
setInterval(readState, 700);

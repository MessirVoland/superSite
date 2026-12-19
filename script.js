// ============================================================
//  БАЗА ДАННЫХ (IndexedDB) — безопасная версия
// ============================================================
const DB_NAME = 'finance-tracker';
const STORE = 'transactions';
let db = null;
let dbReady = null;

function openDB() {
  if (dbReady) return dbReady;

  dbReady = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE)) {
        const store = d.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('user', 'user');
        store.createIndex('date', 'date');
      }
      if (!d.objectStoreNames.contains('users')) {
        d.createObjectStore('users', { keyPath: 'name' });
      }
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = e => reject(e.target.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });

  return dbReady;
}

async function ensureDB() {
  if (db) return db;
  await openDB();
  return db;
}

async function dbGetAll(store, indexName, value) {
  await ensureDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = indexName
      ? tx.objectStore(store).index(indexName).getAll(value)
      : tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = e => reject(e.target.error);
  });
}

async function dbPut(store, value) {
  await ensureDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = e => reject(e.target.error);
  });
}

async function dbDelete(store, key) {
  await ensureDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = e => reject(e.target.error);
  });
}

// ============================================================
//  СОСТОЯНИЕ
// ============================================================
const DEFAULT_CATEGORIES = {
  expense: ['Еда 🍔', 'Транспорт 🚌', 'Жильё 🏠', 'Развлечения 🎮', 'Здоровье 💊', 'Одежда 👕', 'Другое 📦'],
  income: ['Зарплата 💰', 'Фриланс 💻', 'Подарок 🎁', 'Кэшбэк 🔄', 'Другое ✨']
};

let currentUser = null;
let transactions = [];
let customCategories = { expense: [], income: [] };
let charts = { donut: null, bars: null, line: null };
let currentType = 'expense';

// ============================================================
//  ЭЛЕМЕНТЫ
// ============================================================
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const authForm = document.getElementById('auth-form');
const authName = document.getElementById('auth-name');
const authPin = document.getElementById('auth-pin');
const authError = document.getElementById('auth-error');
const userNameEl = document.getElementById('user-name');
const logoutBtn = document.getElementById('logout-btn');

const txForm = document.getElementById('tx-form');
const amountInput = document.getElementById('amount');
const descInput = document.getElementById('desc');
const categorySelect = document.getElementById('category');
const tbody = document.getElementById('tx-body');
const empty = document.getElementById('empty');
const balanceEl = document.getElementById('balance');
const totalIncomeEl = document.getElementById('total-income');
const totalExpenseEl = document.getElementById('total-expense');

const statAvgEl = document.getElementById('stat-avg');
const statTopEl = document.getElementById('stat-top');
const statMaxEl = document.getElementById('stat-max');

const donateBtn = document.getElementById('donate-btn');
const donateToast = document.getElementById('donate-toast');
const mascot = document.getElementById('mascot');
const clockEl = document.getElementById('clock');

// ============================================================
//  УТИЛИТЫ
// ============================================================
const fmt = n => n.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function tickClock() {
  if (clockEl) clockEl.textContent = new Date().toLocaleTimeString('ru-RU');
}
tickClock();
setInterval(tickClock, 1000);

// ============================================================
//  КАТЕГОРИИ
// ============================================================
function getAllCategories(type) {
  return [...DEFAULT_CATEGORIES[type], ...customCategories[type]];
}

function fillCategorySelect(preserveValue = false) {
  const prev = categorySelect.value;
  const cats = getAllCategories(currentType);
  categorySelect.innerHTML = cats
    .map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join('');
  categorySelect.dataset.type = currentType;

  if (preserveValue && cats.includes(prev)) {
    categorySelect.value = prev;
  }
}

function injectAddCategoryButton() {
  if (document.getElementById('add-category-btn')) return;
  const wrap = document.createElement('div');
  wrap.className = 'cat-add-wrap';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'add-category-btn';
  btn.className = 'add-cat-btn';
  btn.textContent = '+ Своя категория';
  btn.addEventListener('click', addCustomCategory);

  wrap.appendChild(btn);
  categorySelect.parentNode.insertBefore(wrap, categorySelect.nextSibling);
}

async function addCustomCategory() {
  const label = currentType === 'income' ? 'дохода' : 'расхода';
  const name = prompt(`Название новой категории ${label}:`);
  if (name === null) return;
  const trimmed = name.trim();
  if (!trimmed) return;

  const all = getAllCategories(currentType);
  if (all.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
    alert('Такая категория уже есть');
    return;
  }

  customCategories[currentType].push(trimmed);
  await saveUserCategories();
  fillCategorySelect();
  categorySelect.value = trimmed;
}

async function saveUserCategories() {
  const users = await dbGetAll('users');
  const user = users.find(u => u.name === currentUser);
  if (user) {
    user.categories = customCategories;
    await dbPut('users', user);
  }
}

// ============================================================
//  АУТЕНТИФИКАЦИЯ
// ============================================================
async function handleAuth(mode) {
  try {
    const name = authName.value.trim();
    const pin = authPin.value.trim();

    if (!name) { authError.textContent = 'Введи имя профиля'; return; }
    if (!/^\d{4}$/.test(pin)) { authError.textContent = 'Пин-код — ровно 4 цифры'; return; }

    authError.textContent = '';

    const users = await dbGetAll('users');
    const existing = users.find(u => u.name === name);

    if (mode === 'login') {
      if (!existing) { authError.textContent = 'Профиль не найден. Создай новый.'; return; }
      if (existing.pin !== pin) { authError.textContent = 'Неверный пин-код'; return; }
    } else {
      if (existing) { authError.textContent = 'Такой профиль уже есть. Войди.'; return; }
      await dbPut('users', { name, pin, categories: { expense: [], income: [] } });
    }

    currentUser = name;
    localStorage.setItem('currentUser', name);
    await enterApp();
  } catch (err) {
    console.error('Auth error:', err);
    authError.textContent = 'Ошибка базы данных. Попробуй ещё раз.';
  }
}

async function enterApp() {
  if (typeof fadeOutRetroMusic === 'function') fadeOutRetroMusic();

  authScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  userNameEl.textContent = currentUser;

  const users = await dbGetAll('users');
  const user = users.find(u => u.name === currentUser);
  customCategories = user?.categories || { expense: [], income: [] };
  if (!customCategories.expense) customCategories.expense = [];
  if (!customCategories.income) customCategories.income = [];

  currentType = 'expense';
  fillCategorySelect();
  injectAddCategoryButton();

  transactions = await dbGetAll(STORE, 'user', currentUser);
  render(true);
}

function logout() {
  currentUser = null;
  localStorage.removeItem('currentUser');
  appScreen.classList.add('hidden');
  authScreen.classList.remove('hidden');
  authName.value = '';
  authPin.value = '';
  authError.textContent = '';
  transactions = [];
  charts = { donut: null, bars: null, line: null };

  if (typeof retroWanted !== 'undefined' && retroWanted && typeof startRetroMusic === 'function') {
    startRetroMusic();
  }
}

authForm.addEventListener('submit', e => {
  e.preventDefault();
  const mode = e.submitter ? e.submitter.value : 'login';
  handleAuth(mode);
});

logoutBtn.addEventListener('click', logout);

// ============================================================
//  РЕНДЕР
// ============================================================
function render(pulse = false) {
  const income = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;

  balanceEl.textContent = fmt(balance);
  balanceEl.classList.toggle('positive', balance > 0);
  if (pulse) {
    balanceEl.classList.remove('pulse');
    void balanceEl.offsetWidth;
    balanceEl.classList.add('pulse');
  }

  totalIncomeEl.textContent = fmt(income);
  totalExpenseEl.textContent = fmt(expense);

  if (transactions.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
    tbody.innerHTML = transactions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(t => `
        <tr>
          <td>
            <span class="type-badge ${t.type === 'income' ? 'type-income' : 'type-expense'}">
              ${t.type === 'income' ? 'Доход' : 'Расход'}
            </span>
          </td>
          <td class="${t.type === 'income' ? 'amount-income' : 'amount-expense'}">
            ${t.type === 'income' ? '+' : '−'}${fmt(t.amount)}
          </td>
          <td>${escapeHtml(t.desc)}</td>
          <td><span class="cat-badge">${escapeHtml(t.category || '—')}</span></td>
          <td><button class="delete-btn" data-id="${t.id}">Удалить</button></td>
        </tr>
      `)
      .join('');
  }

  renderStats();
  renderCharts();
}

function renderStats() {
  const expenses = transactions.filter(t => t.type === 'expense');
  const days = new Set(transactions.map(t => t.date.slice(0, 10)));
  const avg = expenses.length && days.size ? expenses.reduce((s, t) => s + t.amount, 0) / days.size : 0;
  statAvgEl.textContent = fmt(avg);

  const byCat = {};
  expenses.forEach(t => { byCat[t.category || '—'] = (byCat[t.category || '—'] || 0) + t.amount; });
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  statTopEl.textContent = top ? `${top[0]} (${fmt(top[1])})` : '—';

  const maxExp = expenses.length ? Math.max(...expenses.map(t => t.amount)) : 0;
  statMaxEl.textContent = fmt(maxExp);
}

// ============================================================
//  ГРАФИКИ
// ============================================================
const NEON_COLORS = ['#ff2bd6', '#00f0ff', '#39ff88', '#a6ff00', '#ff2e5b', '#b26bff', '#ffb300', '#00ffd5'];

function renderCharts() {
  if (typeof Chart === 'undefined') return;
  renderDonut();
  renderBars();
  renderLine();
}

function renderDonut() {
  const expenses = transactions.filter(t => t.type === 'expense');
  const byCat = {};
  expenses.forEach(t => { byCat[t.category || '—'] = (byCat[t.category || '—'] || 0) + t.amount; });

  const labels = Object.keys(byCat);
  const data = Object.values(byCat);

  const ctxD = document.getElementById('chart-donut');
  if (charts.donut) charts.donut.destroy();

  charts.donut = new Chart(ctxD, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: NEON_COLORS.slice(0, labels.length),
        borderColor: '#07070d',
        borderWidth: 2,
        hoverOffset: 12
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#e8e8ff', font: { size: 11 }, padding: 12, usePointStyle: true }
        },
        tooltip: {
          callbacks: {
            label: c => {
              const total = c.dataset.data.reduce((s, v) => s + v, 0);
              const pct = total ? ((c.parsed / total) * 100).toFixed(1) : 0;
              return `${c.label}: ${fmt(c.parsed)} (${pct}%)`;
            }
          }
        }
      },
      cutout: '65%'
    }
  });
}

function renderBars() {
  const byMonth = {};
  transactions.forEach(t => {
    const m = t.date.slice(0, 7);
    if (!byMonth[m]) byMonth[m] = { income: 0, expense: 0 };
    byMonth[m][t.type] += t.amount;
  });

  const months = Object.keys(byMonth).sort();
  const labels = months.map(m => {
    const [y, mo] = m.split('-');
    return new Date(y, mo - 1).toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' });
  });
  const incomeData = months.map(m => byMonth[m].income);
  const expenseData = months.map(m => byMonth[m].expense);

  const ctxB = document.getElementById('chart-bars');
  if (charts.bars) charts.bars.destroy();

  charts.bars = new Chart(ctxB, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Доходы',
          data: incomeData,
          backgroundColor: 'rgba(57, 255, 136, 0.7)',
          borderColor: '#39ff88',
          borderWidth: 1,
          borderRadius: 6
        },
        {
          label: 'Расходы',
          data: expenseData,
          backgroundColor: 'rgba(255, 46, 91, 0.7)',
          borderColor: '#ff2e5b',
          borderWidth: 1,
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#e8e8ff', font: { size: 11 } } },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmt(c.parsed.y)}` } }
      },
      scales: {
        x: { ticks: { color: '#7a7a9e' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: '#7a7a9e', callback: v => fmt(v) }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });
}

function renderLine() {
  const sorted = transactions.slice().sort((a, b) => a.date.localeCompare(b.date));
  let balance = 0;
  const points = sorted.map(t => {
    balance += t.type === 'income' ? t.amount : -t.amount;
    return { date: t.date, balance };
  });

  const labels = points.map(p => new Date(p.date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }));
  const data = points.map(p => p.balance);

  const ctxL = document.getElementById('chart-line');
  if (charts.line) charts.line.destroy();

  charts.line = new Chart(ctxL, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Баланс',
        data,
        borderColor: '#00f0ff',
        backgroundColor: 'rgba(0, 240, 255, 0.15)',
        borderWidth: 2,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#ff2bd6',
        pointBorderColor: '#00f0ff',
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => `Баланс: ${fmt(c.parsed.y)}` } }
      },
      scales: {
        x: { ticks: { color: '#7a7a9e', maxTicksLimit: 8 }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: '#7a7a9e', callback: v => fmt(v) }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });
}

// ============================================================
//  ОБРАБОТЧИКИ
// ============================================================
txForm.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const submitter = e.submitter;
    const type = submitter ? submitter.value : currentType;

    if (categorySelect.dataset.type !== type) {
      currentType = type;
      fillCategorySelect();
    }

    const amount = parseFloat(amountInput.value);
    const desc = descInput.value.trim();
    const category = categorySelect.value;

    if (!desc || isNaN(amount) || amount <= 0) return;

    const tx = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      user: currentUser,
      amount,
      desc,
      category,
      type,
      date: new Date().toISOString()
    };

    await dbPut(STORE, tx);
    transactions.push(tx);
    render(true);

    const rect = submitter.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    if (type === 'income' && typeof fireIncome === 'function') fireIncome(x, y);
    else if (typeof fireExpense === 'function') fireExpense(x, y);

    txForm.reset();
    currentType = 'expense';
    fillCategorySelect();
    amountInput.focus();
  } catch (err) {
    console.error('Submit error:', err);
  }
});

tbody.addEventListener('click', async e => {
  if (e.target.classList.contains('delete-btn')) {
    try {
      const id = e.target.dataset.id;
      await dbDelete(STORE, id);
      transactions = transactions.filter(t => t.id !== id);
      render(true);
    } catch (err) {
      console.error('Delete error:', err);
    }
  }
});

txForm.querySelectorAll('button[type="submit"]').forEach(btn => {
  btn.addEventListener('mousedown', () => {
    if (currentType !== btn.value) {
      currentType = btn.value;
      fillCategorySelect();
    }
  });
});

donateBtn.addEventListener('click', () => {
  if (typeof fireMegaDonate === 'function') fireMegaDonate();
  donateToast.classList.remove('hidden');
  donateToast.style.animation = 'none';
  void donateToast.offsetWidth;
  donateToast.style.animation = 'toastIn 0.4s ease';
  clearTimeout(donateBtn._toastTimer);
  donateBtn._toastTimer = setTimeout(() => {
    donateToast.classList.add('hidden');
  }, 3000);
});

mascot.addEventListener('click', () => {
  mascot.style.transform = 'scale(1.4) rotate(12deg)';
  setTimeout(() => { mascot.style.transform = ''; }, 300);
  if (typeof fireMegaDonate === 'function') fireMegaDonate();
});

// ============================================================
//  СТАРТ
// ============================================================
(async function init() {
  try {
    await openDB();
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
      const users = await dbGetAll('users');
      if (users.find(u => u.name === savedUser)) {
        currentUser = savedUser;
        await enterApp();
        return;
      }
    }
    fillCategorySelect();
  } catch (err) {
    console.error('Init error:', err);
  }
})();
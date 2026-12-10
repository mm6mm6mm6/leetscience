"""Графики для демонстрационных статей. Всё считается по простым моделям, а не измеряется.
Запуск: python3 seed-data/make_figures.py  →  seed-data/figures/*.png"""
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

OUT = Path(__file__).parent / 'figures'
OUT.mkdir(exist_ok=True)
ACCENT, GRAY = '#3b63ff', '#8a8a8a'

# Прозрачный фон и серый текст читаются и в светлой, и в тёмной теме
plt.rcParams.update({
    'font.family': 'DejaVu Sans Mono', 'font.size': 10, 'text.color': GRAY,
    'axes.labelcolor': GRAY, 'axes.edgecolor': GRAY, 'xtick.color': GRAY, 'ytick.color': GRAY,
    'axes.spines.top': False, 'axes.spines.right': False, 'axes.grid': True,
    'grid.color': GRAY, 'grid.alpha': 0.2, 'legend.frameon': False,
    'savefig.transparent': True, 'savefig.dpi': 200, 'savefig.bbox': 'tight', 'figure.figsize': (7, 3.4)
})

def save(name):
    plt.savefig(OUT / f'{name}.png'); plt.close()

# 1. Сколько раз пакет должен сходить туда-обратно, прежде чем уйдёт первый байт запроса
setups = ['TCP + TLS 1.2', 'TCP + TLS 1.3', 'QUIC', 'QUIC, 0-RTT']
rtt = [3, 2, 1, 0]
bars = plt.barh(setups[::-1], rtt[::-1], color=[ACCENT, ACCENT, GRAY, GRAY])
for b, v in zip(bars, rtt[::-1]):
    plt.text(v + 0.05, b.get_y() + b.get_height() / 2, f'{v} RTT · {v * 80} мс при RTT 80 мс', va='center')
plt.xlim(0, 4.6); plt.xlabel('RTT до отправки запроса'); plt.grid(axis='y', visible=False); save('http3-rtt')

# 2. Блокировка начала очереди: доля потоков, которые ждут из-за одной потери
p = np.linspace(0, 0.05, 200)       # вероятность потери пакета
n, k = 10, 30                        # 10 потоков по 3 пакета в окне
tcp = 1 - (1 - p) ** (n * k)         # TCP: любая потеря стопорит все потоки
quic = 1 - (1 - p) ** k              # QUIC: стоит только поток с потерей
plt.plot(p * 100, tcp * 100, color=GRAY, label='HTTP/2 поверх TCP')
plt.plot(p * 100, quic * 100, color=ACCENT, lw=2, label='HTTP/3 поверх QUIC')
plt.xlabel('потери пакетов, %'); plt.ylabel('потоков ждут, %'); plt.legend(); save('http3-hol')

# 3. Ограничение частоты: фиксированное окно пропускает двойной лимит на стыке окон, скользящее – нет
LIMIT = 10
times = sorted(list(np.arange(0.05, 4, 0.25)) + list(np.linspace(0.90, 0.99, 10)) + list(np.linspace(1.01, 1.10, 10)))
fixed_ok, sliding_ok, used = [], [], {}
for ti in times:
    w = int(ti)
    if used.get(w, 0) < LIMIT:
        used[w] = used.get(w, 0) + 1; fixed_ok.append(ti)
    if sum(1 for x in sliding_ok if x > ti - 1) < LIMIT:
        sliding_ok.append(ti)
grid = np.arange(0, 4, 0.005)
trailing = lambda ok: [sum(1 for x in ok if g - 1 < x <= g) for g in grid]
plt.plot(grid, trailing(fixed_ok), color=GRAY, label='фиксированное окно')
plt.plot(grid, trailing(sliding_ok), color=ACCENT, lw=2, label='скользящее окно')
plt.axhline(LIMIT, color=GRAY, ls=':', lw=1); plt.text(3.0, LIMIT + 0.4, f'лимит {LIMIT}/с')
plt.xlabel('время, с'); plt.ylabel('пропущено за последнюю секунду'); plt.legend(loc='upper right'); save('ratelimit')

# 4. Сколько байт занимает один кадр Doom в разных форматах
fmt = ['320×200, 8 бит палитра', '320×200, RGB565', '640×400, RGBA32']
size = [320 * 200 * 1, 320 * 200 * 2, 640 * 400 * 4]
bars = plt.barh(fmt[::-1], [s / 1024 for s in size[::-1]], color=[GRAY, GRAY, ACCENT])
for b, s in zip(bars, size[::-1]):
    plt.text(b.get_width() + 15, b.get_y() + b.get_height() / 2, f'{s / 1024:.1f} КБ', va='center')
plt.xlim(0, 1250); plt.xlabel('размер кадра, КБ'); plt.grid(axis='y', visible=False); save('doom-frame')

# 5. Размер образа Node.js-сервиса в зависимости от базового образа (порядок величин)
names = ['node:22', 'node:22-slim', 'node:22-alpine', 'distroless/nodejs22']
size = [1100, 240, 160, 130]
bars = plt.barh(names[::-1], size[::-1], color=[ACCENT, GRAY, GRAY, GRAY])
for b, v in zip(bars, size[::-1]):
    plt.text(v + 15, b.get_y() + b.get_height() / 2, f'≈{v} МБ', va='center')
plt.xlim(0, 1350); plt.xlabel('размер образа, МБ'); plt.grid(axis='y', visible=False); save('docker-size')
print('ok', len(list(OUT.glob('*.png'))))

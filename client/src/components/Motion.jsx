import { useEffect, useState } from 'react';
import { reducedMotion } from '../lib/motion';

// Общий «тик» анимации: номер кадра растёт с заданным шагом, при reduced motion стоит на месте
function useFrame(ms) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const id = setInterval(() => setFrame((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return frame;
}

const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export function Spinner() {
  const frame = useFrame(80);
  return <span className="spinner" aria-hidden="true">{SPIN[frame % SPIN.length]}</span>;
}

// Загрузка: на месте будущего списка «дышат» строки из ░▒▓
const SHADES = ' ░▒▓';
const WIDTHS = [46, 31, 52, 27, 40];
export function Loading({ rows = 3 }) {
  const frame = useFrame(70);
  return (
    <div className="dither" role="status" aria-label="Загрузка">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} aria-hidden="true">
          {Array.from({ length: WIDTHS[r % WIDTHS.length] }, (_, c) => {
            const v = Math.sin((c - frame * 1.4) / 5 + r) * 0.5 + 0.5;
            return SHADES[1 + Math.floor(v * 2.99)];
          }).join('')}
        </div>
      ))}
    </div>
  );
}

// Заголовок печатается по символу
export function Typed({ text, as: Tag = 'h1', className }) {
  const [n, setN] = useState(() => (reducedMotion() ? text.length : 0));
  useEffect(() => {
    if (reducedMotion()) return undefined;
    setN(0);
    const id = setInterval(() => setN((k) => {
      if (k + 1 >= text.length) clearInterval(id);
      return Math.min(text.length, k + 1);
    }), 16);
    return () => clearInterval(id);
  }, [text]);
  return (
    <Tag className={className} aria-label={text}>
      <span aria-hidden="true">{text.slice(0, n)}</span>
    </Tag>
  );
}

// Шкала [████████··] заполняется посимвольно при появлении
export function AsciiBar({ value, max = 10, width = 10 }) {
  const target = Math.round((value / max) * width);
  const [n, setN] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion() || n >= target) return undefined;
    const id = setTimeout(() => setN((k) => k + 1), 45);
    return () => clearTimeout(id);
  }, [n, target]);
  return (
    <span className="ascii-bar" aria-label={`${value} из ${max}`}>
      [<span className="ascii-bar__fill">{'█'.repeat(Math.min(n, target))}</span>{'·'.repeat(width - Math.min(n, target))}]
    </span>
  );
}

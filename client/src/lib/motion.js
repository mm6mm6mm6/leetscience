// Пользователь просил систему уменьшить движение: анимации выключаются
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

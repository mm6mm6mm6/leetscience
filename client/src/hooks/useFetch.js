import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../api';

// Загрузка данных с повтором: прежние данные остаются на экране, пока идёт новый запрос
export function useFetch(load, deps) {
  const [state, setState] = useState({ data: null, error: null, status: null, loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    load()
      .then((data) => alive && setState({ data, error: null, status: 200, loading: false }))
      .catch((err) => alive && setState({ data: null, error: errorMessage(err), status: err.response?.status ?? null, loading: false }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((next) =>
    setState((s) => ({ ...s, data: typeof next === 'function' ? next(s.data) : next })), []);

  return { ...state, reload, setData };
}

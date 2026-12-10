import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import CodeMirror from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Decoration, drawSelection, EditorView, keymap, MatchDecorator, ViewPlugin } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { errorMessage, fieldErrors, papersApi, uploadImage } from '../api';
import Article from '../components/Article';
import { Loading } from '../components/Motion';
import { ErrorNote, Status } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks/useTitle';
import { countWords, fmtTime, readingMinutes, splitList, STATUS } from '../lib/format';

const MAX_BODY = 200000;
const TEMPLATE = `## Введение

О чём статья и кому она пригодится.

## Как это работает

Формула в строке: $a^2 + b^2 = c^2$. Отдельной строкой:

$$
\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i
$$

\`\`\`js
console.log('пример кода');
\`\`\`

| Вариант | Время, мс |
|---|---:|
| до | 120 |
| после | 45 |

## Итог

Главный вывод[^1].

[^1]: Текст сноски.
`;

// ── Оформление редактора под интерфейс: моноширинный шрифт, курсор не мигает ──

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '14px', backgroundColor: 'transparent', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font)', lineHeight: '1.75' },
  '.cm-content': { padding: '1.25rem 0 40vh', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 2ch 0 1ch' },
  '.cm-gutters': { background: 'transparent', border: 'none', color: 'var(--line)', minWidth: '4ch' },
  // Полупрозрачный фон строки, чтобы под ним было видно выделение
  '.cm-activeLine': { background: 'color-mix(in srgb, var(--ink) 5%, transparent)' },
  // Общее правило ::selection красит текст в цвет фона; в редакторе выделение рисует CodeMirror
  '.cm-content ::selection, .cm-line::selection': { color: 'inherit', background: 'transparent' },
  '.cm-activeLineGutter': { background: 'transparent', color: 'var(--muted)' },
  '.cm-cursor': { borderLeft: '2px solid var(--accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { background: 'color-mix(in srgb, var(--accent) 38%, transparent) !important' },
  '.cm-math': { color: 'var(--accent)' },
  '.cm-placeholder': { color: 'var(--muted)' }
});

const highlight = HighlightStyle.define([
  { tag: t.heading, fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.monospace, color: 'var(--accent)' },
  { tag: [t.link, t.url], color: 'var(--muted)', textDecoration: 'underline' },
  { tag: [t.processingInstruction, t.contentSeparator, t.labelName], color: 'var(--muted)' },
  { tag: t.quote, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: [t.keyword, t.number, t.bool], color: 'var(--accent)' },
  { tag: t.string, color: 'light-dark(#3d6b2f, #a8cf8e)' },
  { tag: t.comment, color: 'var(--muted)', fontStyle: 'italic' }
]);

// Формулы $…$ подсвечиваются цветом акцента
const mathMatcher = new MatchDecorator({ regexp: /\$\$|\$[^$\n]+\$/g, decoration: Decoration.mark({ class: 'cm-math' }) });
const mathHighlight = ViewPlugin.define((view) => ({
  decorations: mathMatcher.createDeco(view),
  update(u) { this.decorations = mathMatcher.updateDeco(u, this.decorations); }
}), { decorations: (v) => v.decorations });

// ── Вставка разметки ──

// Обернуть выделение: **текст**; без выделения вставляется заготовка и выделяется
const wrap = (before, after, placeholder) => (view) => {
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to) || placeholder;
  view.dispatch({
    changes: { from, to, insert: before + text + after },
    selection: { anchor: from + before.length, head: from + before.length + text.length }
  });
  view.focus();
};

// Вставить блок отдельным абзацем: пустая строка до и после, чтобы Markdown не склеил его с соседями.
// select – какую часть заготовки выделить, чтобы сразу набрать своё
const block = (text, select) => (view) => {
  const { doc } = view.state;
  const { from, to } = view.state.selection.main;
  const first = doc.lineAt(from);
  const last = doc.lineAt(to);
  const prevLine = first.number > 1 ? doc.line(first.number - 1).text : '';
  const nextLine = last.number < doc.lines ? doc.line(last.number + 1).text : '';
  const before = doc.sliceString(first.from, from).trim() ? '\n\n' : prevLine.trim() ? '\n' : '';
  const after = doc.sliceString(to, last.to).trim() ? '\n\n' : nextLine.trim() ? '\n' : '';
  const base = from + before.length;
  view.dispatch({
    changes: { from, to, insert: before + text + after },
    selection: select ? { anchor: base + select[0], head: base + select[1] } : { anchor: base + text.length },
    scrollIntoView: true
  });
  view.focus();
};

// Сноска: метка у курсора, текст – в конце документа
const footnote = (view) => {
  const doc = view.state.doc.toString();
  const n = (doc.match(/^\[\^\d+\]:/gm) ?? []).length + 1;
  const { to } = view.state.selection.main;
  const mark = `[^${n}]`;
  const tail = `${doc.endsWith('\n') ? '' : '\n'}\n${mark}: текст сноски`;
  const end = doc.length + mark.length + tail.length;
  view.dispatch({
    changes: [{ from: to, insert: mark }, { from: doc.length, insert: tail }],
    selection: { anchor: end - 'текст сноски'.length, head: end }
  });
  view.focus();
};

const TOOLS = [
  ['##', 'Заголовок раздела', block('## Раздел', [3, 9])],
  ['B', 'Полужирный · Ctrl+B', wrap('**', '**', 'текст')],
  ['I', 'Курсив · Ctrl+I', wrap('*', '*', 'текст')],
  ['`к`', 'Код в строке', wrap('`', '`', 'код')],
  ['[ссылка]', 'Ссылка', wrap('[', '](https://)', 'текст')],
  null,
  ['$x$', 'Формула в строке', wrap('$', '$', 'x^2')],
  ['$$', 'Формула отдельной строкой', block('$$\nE = mc^2\n$$', [3, 11])],
  ['таблица', 'Таблица', block('| Столбец | Значение |\n|---|---:|\n| строка | 1 |', [2, 9])],
  ['```', 'Блок кода', block('```js\n\n```', [6, 6])],
  ['[^1]', 'Сноска', footnote],
  ['>', 'Цитата', block('> цитата', [2, 8])],
  ['- список', 'Список', block('- пункт\n- пункт', [2, 7])]
];

const toForm = (p) => ({
  title: p.title, authors: p.authors.join(', '), keywords: p.keywords.join(', '), abstract: p.abstract ?? ''
});

export default function PaperEditor() {
  const { id } = useParams();
  const { user, is } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  useTitle(id ? 'Редактор' : 'Новая работа');

  const [paper, setPaper] = useState(id ? null : { status: 'draft', round: 1 });
  const [meta, setMeta] = useState(id ? null : { title: '', authors: user.name, keywords: '', abstract: '' });
  const [body, setBody] = useState(id ? '' : TEMPLATE);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [save, setSave] = useState({ state: id ? 'saved' : 'new', at: null });
  const [mode, setMode] = useState(() => (window.innerWidth < 900 ? 'source' : 'split'));
  const [uploading, setUploading] = useState(false);
  const viewRef = useRef(null);
  const previewRef = useRef(null);
  const fileRef = useRef(null);
  // Последнее сохранённое состояние: от него считается, есть ли несохранённые правки
  const [saved, setSaved] = useState(id ? null : JSON.stringify([{ title: '', authors: user.name, keywords: '', abstract: '' }, TEMPLATE]));
  const busyRef = useRef(false);
  const preview = useDeferredValue(body);

  useEffect(() => {
    if (!id) return;
    papersApi.get(id)
      .then((p) => {
        setSaved(JSON.stringify([toForm(p), p.body ?? '']));
        setPaper(p);
        setMeta(toForm(p));
        setBody(p.body ?? '');
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, [id]);

  const dirty = Boolean(meta) && JSON.stringify([meta, body]) !== saved;

  // Сохранение: новая работа создаётся, как только у неё есть название
  const persist = useCallback(async ({ manual = false } = {}) => {
    if (!meta || busyRef.current) return;
    const payload = {
      title: meta.title.trim(), authors: splitList(meta.authors), keywords: splitList(meta.keywords),
      abstract: meta.abstract.trim(), body
    };
    const local = {};
    if (payload.title.length < 3) local.title = 'название не короче 3 символов';
    if (!payload.authors.length) local.authors = 'укажите хотя бы одного автора';
    if (payload.keywords.length > 10) local.keywords = 'не больше 10 ключевых слов';
    setErrors(local);
    if (Object.keys(local).length) {
      if (manual) notify('Не сохранено: проверьте поля сверху', 'error');
      else setSave((s) => ({ ...s, state: id ? 'dirty' : 'new' }));
      return;
    }
    busyRef.current = true;
    setSave((s) => ({ ...s, state: 'saving' }));
    const snapshot = JSON.stringify([meta, body]);
    try {
      const result = id ? await papersApi.update(id, payload) : await papersApi.create(payload);
      setSaved(snapshot);
      setPaper(result);
      setSave({ state: 'saved', at: new Date() });
      if (!id) navigate(`/papers/${result.id}/edit`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setSave({ state: 'error', at: null, message: errorMessage(err) });
      if (manual) notify(errorMessage(err), 'error');
    } finally {
      busyRef.current = false;
    }
  }, [meta, body, id, navigate, notify]);

  // Автосохранение через 1,5 с после последней правки
  useEffect(() => {
    if (!dirty) return undefined;
    setSave((s) => (s.state === 'saving' ? s : { ...s, state: 'dirty' }));
    const timer = setTimeout(() => persist(), 1500);
    return () => clearTimeout(timer);
  }, [dirty, persist]);

  // Ctrl+S вне редактора и предупреждение при уходе с несохранённым текстом
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        persist({ manual: true });
      }
    };
    const onLeave = (e) => { if (dirty) e.preventDefault(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [persist, dirty]);

  // Рисунок: загрузка на сервер и вставка ![подпись](адрес) с выделенной подписью
  const insertImage = useCallback(async (file, view, pos) => {
    if (!file?.type.startsWith('image/') || !view) return;
    setUploading(true);
    try {
      const { url } = await uploadImage(file);
      if (pos != null) view.dispatch({ selection: { anchor: pos } });
      block(`![Подпись рисунка](${url})`, [2, 17])(view);
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  }, [notify]);

  const insertRef = useRef(insertImage);
  const persistRef = useRef(persist);
  useEffect(() => {
    insertRef.current = insertImage;
    persistRef.current = persist;
  });

  const extensions = useMemo(() => [
    markdown({ base: markdownLanguage, codeLanguages: languages }),
    syntaxHighlighting(highlight),
    drawSelection({ cursorBlinkRate: 0 }),
    mathHighlight,
    theme,
    EditorView.lineWrapping,
    keymap.of([
      { key: 'Mod-b', run: (v) => { wrap('**', '**', 'текст')(v); return true; } },
      { key: 'Mod-i', run: (v) => { wrap('*', '*', 'текст')(v); return true; } },
      { key: 'Mod-s', run: () => { persistRef.current({ manual: true }); return true; } }
    ]),
    EditorView.domEventHandlers({
      paste: (e, view) => {
        const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
        if (!file) return false;
        e.preventDefault();
        insertRef.current(file, view);
        return true;
      },
      drop: (e, view) => {
        const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'));
        if (!file) return false;
        e.preventDefault();
        insertRef.current(file, view, view.posAtCoords({ x: e.clientX, y: e.clientY }));
        return true;
      }
    })
  ], []);

  // Предпросмотр прокручивается вместе с исходником, пропорционально
  const onCreate = useCallback((view) => {
    viewRef.current = view;
    view.scrollDOM.addEventListener('scroll', () => {
      const src = view.scrollDOM;
      const dst = previewRef.current;
      if (!dst) return;
      const share = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight);
      dst.scrollTop = share * (dst.scrollHeight - dst.clientHeight);
    }, { passive: true });
  }, []);

  if (loadError) return <ErrorNote>{loadError}</ErrorNote>;
  if (!meta || !paper) return <Loading />;

  if (!is('admin') && !['draft', 'revision'].includes(paper.status)) {
    return (
      <ErrorNote>
        работу в статусе «{STATUS[paper.status]?.label}» менять нельзя: рецензенты оценивают поданную версию.{' '}
        <Link to={`/papers/${id}`}>вернуться к работе</Link>
      </ErrorNote>
    );
  }

  const setField = (key) => (e) => setMeta({ ...meta, [key]: e.target.value });
  const words = countWords(body);
  const saveLabel = {
    new: 'не сохранено',
    dirty: 'есть изменения',
    saving: 'сохранение…',
    saved: save.at ? `сохранено ${fmtTime(save.at)}` : 'сохранено',
    error: 'ошибка сохранения'
  }[save.state];

  return (
    <div className={`editor editor--${mode}`}>
      <header className="editor__bar">
        <Link to={id ? `/papers/${id}` : '/desk'} className="btn btn--text">← {id ? 'к работе' : 'кабинет'}</Link>
        {id && <Status status={paper.status} />}
        <span className={`editor__save is-${save.state}`} role="status" title={save.message}>{saveLabel}</span>
        <span className="editor__modes" role="group" aria-label="Вид">
          {[['source', 'исходник'], ['split', 'рядом'], ['preview', 'просмотр']].map(([key, label]) => (
            <button key={key} type="button" className={`tag ${mode === key ? 'is-on' : ''} ${key === 'split' ? 'hide-sm' : ''}`}
              aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
          ))}
        </span>
        <button type="button" className="btn btn--primary" disabled={save.state === 'saving'} onClick={() => persist({ manual: true })}>
          сохранить
        </button>
      </header>

      <section className="editor__meta">
        <label className="editor__title">
          <span className="sr-only">Название</span>
          <textarea rows={1} value={meta.title} onChange={setField('title')} maxLength={300} placeholder="Название статьи"
            aria-invalid={Boolean(errors.title)} />
        </label>
        {errors.title && <p className="error small">! {errors.title}</p>}
        <div className="editor__fields">
          <label>
            <span>авторы</span>
            <input value={meta.authors} onChange={setField('authors')} spellCheck={false} aria-invalid={Boolean(errors.authors)} />
            {errors.authors && <em className="error">! {errors.authors}</em>}
          </label>
          <label>
            <span>теги</span>
            <input value={meta.keywords} onChange={setField('keywords')} placeholder="через запятую, до 10" spellCheck={false} />
            {errors.keywords && <em className="error">! {errors.keywords}</em>}
          </label>
        </div>
        <label className="editor__abstract">
          <span>лид · {meta.abstract.length}/5000</span>
          <textarea rows={2} value={meta.abstract} onChange={setField('abstract')} maxLength={5000}
            placeholder="2–3 предложения: о чём статья и что читатель из неё вынесет" />
        </label>
      </section>

      <div className="editor__tools" role="toolbar" aria-label="Разметка">
        {TOOLS.map((tool, i) => (tool ? (
          <button key={tool[0]} type="button" className="tool" title={tool[1]} aria-label={tool[1]}
            onMouseDown={(e) => e.preventDefault()} onClick={() => viewRef.current && tool[2](viewRef.current)}>
            {tool[0]}
          </button>
        ) : <span key={i} className="tool__sep" aria-hidden="true" />))}
        <span className="tool__sep" aria-hidden="true" />
        <button type="button" className="tool" title="Рисунок: кнопкой, вставкой из буфера или перетаскиванием в текст"
          disabled={uploading} onMouseDown={(e) => e.preventDefault()} onClick={() => fileRef.current?.click()}>
          {uploading ? 'загрузка…' : '+ рисунок'}
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden
          onChange={(e) => { insertImage(e.target.files[0], viewRef.current); e.target.value = ''; }} />
      </div>

      <div className="editor__panes">
        <div className="editor__source" aria-label="Исходный текст">
          <CodeMirror value={body} onChange={setBody} extensions={extensions} onCreateEditor={onCreate} theme="none"
            placeholder="Текст статьи в Markdown…" height="100%"
            basicSetup={{ foldGutter: false, highlightActiveLine: true, drawSelection: false, autocompletion: false, bracketMatching: false }} />
        </div>
        <div ref={previewRef} className="editor__preview" aria-label="Предпросмотр">
          <h1 className="editor__preview-title">{meta.title || 'Без названия'}</h1>
          {meta.abstract && <p className="paper__lead">{meta.abstract}</p>}
          <Article source={preview} />
        </div>
      </div>

      <footer className="editor__status">
        <span>{words} сл. · ~{readingMinutes(body)} мин</span>
        <span className={body.length > MAX_BODY ? 'error' : ''}>{body.length.toLocaleString('ru-RU')}/{MAX_BODY.toLocaleString('ru-RU')}</span>
        <span className="hide-sm">markdown · $формулы$ · ctrl+s сохранить · рисунок можно вставить из буфера</span>
      </footer>
    </div>
  );
}

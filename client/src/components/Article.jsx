import { memo, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import rehypeSlug from 'rehype-slug';
import 'katex/dist/katex.min.css';
import '@fontsource-variable/source-serif-4';
import { reducedMotion } from '../lib/motion';

// Текст статьи: Markdown + формулы LaTeX (KaTeX) + таблицы, сноски и код (GFM).
// Сырой HTML не отображается, поэтому текст автора не может внедрить скрипт на страницу.
const REMARK = [remarkGfm, remarkMath];
const REHYPE = [[rehypeKatex, { throwOnError: false, strict: false }], [rehypeHighlight, { detect: false }], rehypeSlug];
const REHYPE_OPTIONS = { footnoteLabel: 'Примечания', footnoteBackLabel: 'вернуться к тексту', footnoteLabelTagName: 'h2' };

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join(''));

// Блок кода с языком в углу и кнопкой копирования
function Code({ node, children }) {
  const [copied, setCopied] = useState(false);
  const code = node?.children?.[0];
  const lang = code?.properties?.className?.find((c) => c.startsWith('language-'))?.slice(9);
  const copy = async () => {
    await navigator.clipboard?.writeText(textOf(code ?? node));
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <div className="code">
      <div className="code__bar">
        <span>{lang ?? 'текст'}</span>
        <button type="button" className="code__copy" onClick={copy}>{copied ? 'скопировано' : 'копировать'}</button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

// Заголовок со ссылкой-якорем, которая появляется при наведении
const heading = (Tag) => function Heading({ id, children }) {
  return (
    <Tag id={id}>
      {children}
      {id && <a className="anchor" href={`#${id}`} aria-label="Ссылка на раздел">#</a>}
    </Tag>
  );
};

// Сноска всплывает рядом со ссылкой при наведении и фокусе, как на полях книги
function useFootnotePopover(ref) {
  const [note, setNote] = useState(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const show = (e) => {
      const link = e.target.closest?.('a[data-footnote-ref]');
      if (!link) return;
      const target = root.querySelector(`[id="${decodeURIComponent(link.hash.slice(1))}"]`);
      if (!target) return;
      const copy = target.cloneNode(true);
      copy.querySelectorAll('[data-footnote-backref]').forEach((a) => a.remove());
      const box = link.getBoundingClientRect();
      const host = root.getBoundingClientRect();
      setNote({ html: copy.innerHTML, top: box.bottom - host.top + 6, left: Math.min(box.left - host.left, host.width - 300) });
    };
    const hide = (e) => {
      if (e.target.closest?.('a[data-footnote-ref]')) setNote(null);
    };
    root.addEventListener('mouseover', show);
    root.addEventListener('focusin', show);
    root.addEventListener('mouseout', hide);
    root.addEventListener('focusout', hide);
    return () => {
      root.removeEventListener('mouseover', show);
      root.removeEventListener('focusin', show);
      root.removeEventListener('mouseout', hide);
      root.removeEventListener('focusout', hide);
    };
  }, [ref]);
  return note;
}

function Article({ source, className = '' }) {
  const ref = useRef(null);
  const note = useFootnotePopover(ref);

  // Номер рисунка – по числу картинок в тексте до него: не зависит от того, сколько раз React вызвал компонент
  const figureNumber = (node) => (source.slice(0, node?.position?.start.offset ?? 0).match(/!\[/g) ?? []).length + 1;
  const components = {
    // Абзац из одной картинки становится рисунком, а не <p><figure> (так нельзя по HTML)
    p: ({ node, children }) => {
      const only = node.children.length === 1 && node.children[0].tagName === 'img';
      return only ? children : <p>{children}</p>;
    },
    img: ({ node, src, alt }) => {
      const n = figureNumber(node);
      return (
        <figure className="fig" id={`fig-${n}`}>
          <img src={src} alt={alt ?? ''} loading="lazy" />
          {alt && <figcaption><b>Рис. {n}.</b> {alt}</figcaption>}
        </figure>
      );
    },
    // Широкая таблица прокручивается сама, а не растягивает страницу
    table: ({ children }) => (
      <div className="prose__table" role="region" aria-label="Таблица" tabIndex={0}>
        <table>{children}</table>
      </div>
    ),
    pre: Code,
    h2: heading('h2'),
    h3: heading('h3'),
    a: ({ href, children, ...rest }) => {
      const external = href && /^https?:/.test(href);
      return <a href={href} {...rest} {...(external && { target: '_blank', rel: 'noreferrer' })}>{children}</a>;
    }
  };

  return (
    <div ref={ref} className={`prose ${className}`}>
      <Markdown remarkPlugins={REMARK} rehypePlugins={REHYPE} remarkRehypeOptions={REHYPE_OPTIONS} components={components}>
        {source}
      </Markdown>
      {note && (
        <aside className="footnote-pop" style={{ top: note.top, left: Math.max(0, note.left) }} role="tooltip"
          dangerouslySetInnerHTML={{ __html: note.html }} />
      )}
    </div>
  );
}

// Перерисовка только при смене текста: в редакторе это экономит время на каждом нажатии клавиши
export default memo(Article);

// Оглавление по заголовкам h2/h3 отрисованной статьи.
// Отметка «>» одна на всё оглавление и плавно едет к текущему разделу;
// по клику страница прокручивается плавно, и отметка сразу идёт к выбранному пункту, не задевая промежуточные
export function Toc({ rootRef, deps }) {
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(null);
  const [marker, setMarker] = useState(null);
  const listRef = useRef(null);
  const lockRef = useRef(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const headings = [...root.querySelectorAll('.prose h2[id], .prose h3[id]')].filter((h) => h.id !== 'footnote-label');
    setItems(headings.map((h) => ({ id: h.id, level: h.tagName === 'H3' ? 3 : 2, text: h.firstChild?.textContent ?? h.textContent })));

    // Текущий раздел – последний заголовок, который поднялся выше трети окна
    let frame = 0;
    const update = () => {
      frame = 0;
      if (lockRef.current || !headings.length) return;
      const line = window.innerHeight / 3;
      let current = headings[0].id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= line) current = h.id;
        else break;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [rootRef, deps]);

  // Положение отметки – по пункту оглавления; пересчёт при смене раздела и размера окна
  useEffect(() => {
    const place = () => {
      const li = listRef.current?.querySelector(`[data-id="${CSS.escape(active ?? '')}"]`);
      setMarker(li ? { top: li.offsetTop, height: li.offsetHeight, indent: li.dataset.level === '3' ? 2 : 0 } : null);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [active, items]);

  const go = (e, id) => {
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    setActive(id);
    lockRef.current = true;
    const unlock = () => { lockRef.current = false; };
    window.addEventListener('scrollend', unlock, { once: true });
    setTimeout(unlock, 1200);   // браузеры без события scrollend
    target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', `#${id}`);
  };

  if (items.length < 2) return null;
  return (
    <nav className="toc" aria-label="Содержание">
      <p className="toc__head">содержание</p>
      <ol ref={listRef}>
        {marker && (
          <span className="toc__marker" aria-hidden="true"
            style={{ transform: `translate(${marker.indent}ch, ${marker.top}px)`, height: marker.height }}>&gt;</span>
        )}
        {items.map((item) => (
          <li key={item.id} data-id={item.id} data-level={item.level}
            className={`toc__item toc__item--${item.level} ${active === item.id ? 'is-active' : ''}`}>
            <a href={`#${item.id}`} onClick={(e) => go(e, item.id)} aria-current={active === item.id ? 'location' : undefined}>
              {item.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Тонкая полоса вверху окна: сколько статьи уже прочитано
export function ReadingProgress({ targetRef }) {
  const bar = useRef(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = targetRef.current;
      if (!el || !bar.current) return;
      const { top, height } = el.getBoundingClientRect();
      const share = Math.min(1, Math.max(0, -top / Math.max(1, height - window.innerHeight)));
      bar.current.style.transform = `scaleX(${share})`;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [targetRef]);
  return <div className="progress" aria-hidden="true"><div ref={bar} className="progress__bar" /></div>;
}

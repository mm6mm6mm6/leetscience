import { useEffect, useRef, useState } from 'react';
import { Spinner } from '../components/Motion';
import { ErrorNote, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../hooks/useChat';
import { useTitle } from '../hooks/useTitle';
import { fmtTime } from '../lib/format';

const STATUS_TEXT = { connecting: 'подключение', online: 'в сети', reconnecting: 'переподключение', offline: 'нет связи' };
const DOTS = ['.  ', '.. ', '...', ' ..', '  .', '   '];

function TypingDots() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % DOTS.length), 160);
    return () => clearInterval(id);
  }, []);
  return <span className="pre">{DOTS[i]}</span>;
}

export default function Chat() {
  useTitle('Чат');
  const { user } = useAuth();
  const { status, error, messages, online, typingUsers, send, notifyTyping } = useChat(user);
  const [text, setText] = useState('');
  const log = useRef(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const submit = (e) => {
    e.preventDefault();
    if (send(text)) setText('');
  };

  return (
    <>
      <PageHead title="чат рецензентов">
        {status === 'online' ? '*' : <Spinner />} {STATUS_TEXT[status]}
        {online.length > 0 && <> · в сети: {online.map((u) => u.name).join(', ')}</>}
      </PageHead>
      <div className="term">
        <ol className="term__log" ref={log} aria-live="polite">
          {messages.map((m) => (m.system ? (
            <li key={m.id} className="muted">{fmtTime(m.time)} -- {m.text}</li>
          ) : (
            <li key={m.id} className={m.user.id === user.id ? 'is-mine' : ''}>
              <span className="muted">{fmtTime(m.time)}</span> <b>{m.user.name}:</b> {m.text}
            </li>
          )))}
        </ol>
        <p className="term__typing muted">{typingUsers.length > 0 && <>{typingUsers.join(', ')} печатает<TypingDots /></>}</p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <form className="term__input" onSubmit={submit}>
          <span aria-hidden="true">&gt;</span>
          <input id="chat-input" value={text} maxLength={500} onChange={(e) => { setText(e.target.value); notifyTyping(); }}
            placeholder={status === 'online' ? 'сообщение' : 'нет соединения'} disabled={status !== 'online'} aria-label="Сообщение" autoComplete="off" />
          <span className="muted small">{text.length}/500</span>
          <button className="btn" disabled={!text.trim() || status !== 'online'}>отправить</button>
        </form>
      </div>
    </>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFamilyData } from '../contexts/FamilyDataContext';

const QUICK_REACTIONS = ['👏', '❤️', '🔥', '🏆'];
const QUICK_PHRASES = [
  'Bom jogo, família! 🧩',
  'Quem topa o Desafio Diário? 📅',
  'Esse tava difícil! 😅',
];

function formatHour(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatPage() {
  const { player } = useAuth();
  const { messages, sendChatMessage, toggleReaction, markChatRead } = useFamilyData();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    markChatRead();
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, markChatRead]);

  const send = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || sending) return;
    setChatError('');
    setSending(true);
    try {
      await sendChatMessage(trimmed, 'text');
      if (content === text) setText('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text);
  };

  return (
    <div className="page-container">
      <div className="card chat-box">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>💬 Chat da Família</h3>
        </div>

        <div className="chat-list">
          {messages.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', marginTop: 24 }}>
              Nenhuma mensagem ainda. Dê um oi para a família!
            </p>
          ) : (
            messages.map((m) => {
              const isMine = m.playerId === player?.id;
              const cls = [
                'chat-msg',
                m.kind === 'achievement' ? 'achievement' : isMine ? 'mine' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div key={m.id} className={cls}>
                  <div className="chat-author">
                    <span>
                      {m.playerAvatar} {m.playerNickname}
                    </span>
                    <span className="chat-time">{formatHour(m.createdAt)}</span>
                  </div>
                  <div className="chat-text">{m.text}</div>
                  <div className="reactions-row">
                    {QUICK_REACTIONS.map((emoji) => {
                      const users = m.reactions[emoji] ?? [];
                      const reacted = player ? users.includes(player.id) : false;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          className={`reaction-btn ${reacted ? 'active' : ''}`}
                          onClick={() => void toggleReaction(m.id, emoji)}
                        >
                          {emoji} {users.length > 0 ? users.length : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <div className="row" style={{ overflowX: 'auto', paddingBottom: 6 }}>
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              style={{ fontSize: '0.75rem', padding: '4px 8px', whiteSpace: 'nowrap' }}
              onClick={() => void send(phrase)}
            >
              {phrase}
            </button>
          ))}
        </div>

        {chatError && (
          <div className="error-text" style={{ paddingBottom: 4 }}>
            {chatError}
          </div>
        )}

        <form className="chat-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Escreva uma mensagem..."
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="primary" disabled={sending || !text.trim()}>
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

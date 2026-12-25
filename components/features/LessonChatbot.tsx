'use client';

import Icon from '@/components/ui/Icon';
import { useState, useRef, useEffect } from 'react';
import type { LessonContent, QuizQuestion } from '@/lib/types';
import { useToast } from '@/components/ui/Toast';

interface Message {
  role: 'user' | 'bot';
  content: string;
}

export default function LessonChatbot({ lessonContent }: { lessonContent: LessonContent }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'bot', content: "Une question sur cette leçon ? Je suis là pour t'aider !" }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { addToast } = useToast();

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    
    const userMsg: Message = { role: 'user', content: input.trim() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/lesson-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.content,
          chatHistory: messages,
          lessonContent,
        }),
      });

      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      
      if (data.error) throw new Error(data.error);

      setMessages(prev => [...prev, { role: 'bot', content: data.reply }]);

      // Si le chatbot a généré une nouvelle question de quiz
      if (data.newQuizQuestion) {
        const customQ = sessionStorage.getItem('customQuizQuestions');
        const parsedQ = customQ ? JSON.parse(customQ) : [];
        parsedQ.push(data.newQuizQuestion);
        sessionStorage.setItem('customQuizQuestions', JSON.stringify(parsedQ));
        
        addToast('Bonne question ! Le quiz a été adapté.', 'success');
      }
    } catch (err) {
      console.error('[CHAT] Error:', err);
      setMessages(prev => [...prev, { role: 'bot', content: "Désolé, je n'ai pas pu répondre à ta question. " }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {isOpen && (
        <div className="chat-panel" role="dialog" aria-label="Questions sur la leçon">
          <div className="chat-head">
            Une question sur la leçon ?
            <button onClick={() => setIsOpen(false)} aria-label="Fermer"><Icon name="close" /></button>
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.map((msg, i) => <div key={i} className={msg.role === 'user' ? 'is-user' : ''}>{msg.content}</div>)}
            {loading && <div className="text-muted">Réponse en cours...</div>}
            <div ref={messagesEndRef} />
          </div>
          <div className="chat-input">
            <input
              className="form-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              // isComposing : ne pas envoyer pendant une saisie IME
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSend(); }}
              placeholder="Pose ta question"
              aria-label="Ta question"
            />
            <button className="btn btn-primary btn-icon" onClick={handleSend} disabled={loading || !input.trim()} aria-label="Envoyer"><Icon name="send" /></button>
          </div>
        </div>
      )}
      <button className="btn btn-primary chat-fab" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen}>
        <Icon name="chat" /> Une question ?
      </button>
    </>
  );
}

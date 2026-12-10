'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bot,
  Compass,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ADMIN_HELP_ARTICLES,
  findAdminHelpMatches,
  getContextualQuickPrompts,
  type AdminHelpArticle,
} from '@/lib/admin-assistant-kb';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text?: string;
  article?: AdminHelpArticle;
  related?: AdminHelpArticle[];
  autoNavigatedTo?: string;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! I am the ADYORA Admin Guide. Ask me anything about adding products, bulk paste, changing hero banners, prices, sizes/colours, delivery charges, UPI payment sync, printing labels, coupons, or policies — click any button below to jump straight there!',
};

export function AdminChatbot() {
  const pathname = usePathname();
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [autoRedirect, setAutoRedirect] = useState(true);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const quickPrompts = getContextualQuickPrompts(pathname || '/admin');

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  // Never show floating help button on dedicated label printing routes
  if (
    pathname?.includes('/admin/orders/labels') ||
    pathname?.endsWith('/label')
  ) {
    return null;
  }

  const navigateToSection = (href: string) => {
    const [targetPath, hash] = href.split('#');
    if (pathname === targetPath && hash) {
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    router.push(href);
  };

  const handleAsk = (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };

    const { best, related } = findAdminHelpMatches(question);

    if (best) {
      const targetPath = best.action.href.split('#')[0];
      let didAutoNavigate = false;

      if (autoRedirect && targetPath !== pathname) {
        navigateToSection(best.action.href);
        didAutoNavigate = true;
      } else if (autoRedirect && best.action.href.includes('#')) {
        navigateToSection(best.action.href);
        didAutoNavigate = true;
      }

      const botMsg: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        article: best,
        related,
        autoNavigatedTo: didAutoNavigate ? best.action.label : undefined,
      };
      setMessages((prev) => [...prev, userMsg, botMsg]);
    } else {
      const fallbackMsg: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: 'I did not find an exact match for that phrase. Try asking about one of these core ADYORA Admin topics below:',
        related: ADMIN_HELP_ARTICLES.slice(0, 6),
      };
      setMessages((prev) => [...prev, userMsg, fallbackMsg]);
    }

    setInput('');
  };

  const handleSelectArticleDirectly = (article: AdminHelpArticle) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: article.title,
    };

    let didAutoNavigate = false;
    if (autoRedirect) {
      navigateToSection(article.action.href);
      didAutoNavigate = true;
    }

    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      article,
      autoNavigatedTo: didAutoNavigate ? article.action.label : undefined,
    };
    setMessages((prev) => [...prev, userMsg, botMsg]);
  };

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE]);
    setInput('');
  };

  return (
    <div
      data-print-hidden="true"
      className="print:hidden fixed bottom-5 right-5 z-50 flex flex-col items-end"
    >
      {/* Chat Drawer Window */}
      {isOpen && (
        <div className="mb-3 flex h-[540px] max-h-[80vh] w-[calc(100vw-2rem)] sm:w-[390px] flex-col overflow-hidden border border-[#080808]/20 bg-white shadow-2xl">
          {/* Dark Luxury Header */}
          <div className="flex items-center justify-between bg-[#080808] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center bg-[#0066FF] text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black uppercase tracking-wider">
                    ADYORA Admin Guide
                  </span>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    Admin Only
                  </span>
                </div>
                <p className="text-[10px] text-neutral-400">
                  Instant steps &amp; 1-click page navigation
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Clear conversation"
                className="p-1.5 text-neutral-400 hover:text-white transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Admin Guide"
                className="p-1.5 text-neutral-400 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Auto-Redirect Toggle Strip */}
          <div className="flex items-center justify-between border-b border-[#E5E5E5] bg-[#FAFAFA] px-4 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-neutral-600">
              <Compass className="h-3.5 w-3.5 text-[#0066FF]" />
              Auto-Redirect to Section
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoRedirect}
              onClick={() => setAutoRedirect((v) => !v)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                autoRedirect ? 'bg-[#0066FF]' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  autoRedirect ? 'translate-x-4' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Messages List */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto bg-[#F7F7F8] p-3.5 space-y-3"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] bg-[#080808] px-3.5 py-2 text-xs font-medium text-white shadow-sm">
                    {msg.text}
                  </div>
                ) : (
                  <div className="w-full max-w-[95%] border border-[#E5E5E5] bg-white p-3.5 text-xs text-[#080808] shadow-sm space-y-2.5">
                    {msg.text && (
                      <p className="leading-relaxed text-neutral-700">
                        {msg.text}
                      </p>
                    )}

                    {msg.article && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="bg-[#0066FF]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#0066FF]">
                            {msg.article.category}
                          </span>
                          {msg.autoNavigatedTo && (
                            <span className="text-[10px] font-bold text-emerald-700">
                              ✓ Opened page
                            </span>
                          )}
                        </div>

                        <h3 className="text-xs font-black uppercase tracking-wide text-[#080808]">
                          {msg.article.title}
                        </h3>

                        <p className="text-[11px] leading-relaxed text-neutral-600">
                          {msg.article.summary}
                        </p>

                        <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-neutral-800">
                          {msg.article.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>

                        {msg.article.tip && (
                          <div className="border-l-2 border-[#0066FF] bg-[#F4F8FF] px-2.5 py-1.5 text-[11px] text-neutral-700">
                            <strong className="text-[#0066FF]">Tip:</strong>{' '}
                            {msg.article.tip}
                          </div>
                        )}

                        {/* Primary & Optional Secondary 1-Click Redirect Buttons */}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              navigateToSection(msg.article!.action.href)
                            }
                            className="inline-flex items-center gap-1.5 bg-[#080808] px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-white hover:bg-[#0066FF] transition"
                          >
                            <span>{msg.article.action.label}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          {msg.article.secondaryAction && (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToSection(
                                  msg.article!.secondaryAction!.href
                                )
                              }
                              className="inline-flex items-center gap-1 border border-[#080808] bg-white px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider text-[#080808] hover:bg-neutral-100 transition"
                            >
                              <span>{msg.article.secondaryAction.label}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </>
                    )}

                    {/* Related Quick Follow-ups */}
                    {msg.related && msg.related.length > 0 && (
                      <div className="border-t border-neutral-100 pt-2">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Related Help Topics:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.related.map((rel) => (
                            <button
                              key={rel.id}
                              type="button"
                              onClick={() => handleSelectArticleDirectly(rel)}
                              className="border border-[#E5E5E5] bg-[#FAFAFA] px-2 py-1 text-left text-[10px] font-bold text-neutral-700 hover:border-[#0066FF] hover:text-[#0066FF] transition"
                            >
                              {rel.title.replace(/^How to\s+/i, '')}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {/* Contextual Quick Prompts */}
            <div className="pt-1">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Quick Shortcuts:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => handleAsk(qp.query)}
                    className="inline-flex items-center gap-1 border border-[#080808]/15 bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#080808] hover:border-[#0066FF] hover:bg-[#0066FF] hover:text-white transition"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>{qp.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(input);
            }}
            className="flex items-center gap-2 border-t border-[#E5E5E5] bg-white p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask e.g. change banner, delivery charge, bulk products..."
              className="flex-1 border border-[#E5E5E5] bg-[#FAFAFA] px-3 py-2 text-xs text-[#080808] placeholder:text-neutral-400 focus:border-[#0066FF] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send question"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center bg-[#080808] text-white hover:bg-[#0066FF] disabled:opacity-40 transition"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Open ADYORA Admin Guide Chatbot"
        className="inline-flex items-center gap-2 border border-white/15 bg-[#080808] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-xl hover:bg-[#0066FF] transition-all"
      >
        {isOpen ? (
          <>
            <X className="h-4 w-4" />
            <span>Close Guide</span>
          </>
        ) : (
          <>
            <Bot className="h-4 w-4 text-[#0066FF] group-hover:text-white" />
            <span>Admin Help</span>
          </>
        )}
      </button>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OpenAI from 'openai';
import { Island } from '../island';
import './ai-chatbot.scss';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, toHostPoint, toViewBoxPoint } from '@plait/core';
import { insertImage } from '../../data/image';
import { useDrawnix } from '../../hooks/use-drawnix';
import { Popover, PopoverContent, PopoverTrigger } from '../popover/popover';
import { MenuIcon, PlusIcon, SettingsIcon, MinusIcon, TrashIcon } from '../icons';
import { AiImageLoader } from './ai-image-loader';
import { ImageViewer } from '../../libs/image-viewer';

type ChatRole = 'user' | 'assistant' | 'system';

type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  imageFinal?: string; // persisted final image (data:image...)
  textStatus?: 'idle' | 'loading' | 'streaming' | 'done';
  imageStatus?: 'idle' | 'loading' | 'done';
};

const genId = () => Math.random().toString(36).slice(2);

type AiSettings = {
  apiKey: string;
  baseURL: string;
  model: string;
};

const DEFAULT_SETTINGS: AiSettings = {
  apiKey: '',
  baseURL: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
};

const SETTINGS_KEY = 'drawnix:ai-settings';

function loadSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...obj } as AiSettings;
    }
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(s: AiSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

// (legacy helpers removed)

// Prefer OpenAI SDK if available (dynamic import), fallback to manual SSE parser
async function streamOpenAIResponsesPreferred(
  input: string,
  settings: AiSettings,
  handlers: {
    onItemAdded: (itemType: string) => void;
    onTextDelta: (delta: string) => void;
    onTextDone?: () => void;
    onImageDone: (dataUrl: string) => void;
  },
  previousId?: string,
  onResponseId?: (id: string) => void
) {
    const client = new OpenAI({
      apiKey: settings.apiKey,
      baseURL: settings.baseURL,
      dangerouslyAllowBrowser: true,
    });
    const imageBuffers: Record<number, string> = {};
    let notifiedId = false;
    const base64Like = (s: string) => /^(?:[A-Za-z0-9+\/\n\r]+={0,2})$/.test(s) && s.length > 128;
    const sanitizeBase64 = (s: string) => (s || '').replace(/[^A-Za-z0-9+/=]/g, '');
    const extractFirstBase64 = (obj: any): string | null => {
      if (!obj) return null;
      if (typeof obj === 'string') return base64Like(obj) ? obj : null;
      if (typeof obj !== 'object') return null;
      if (typeof (obj as any).partial_image_b64 === 'string') return (obj as any).partial_image_b64;
      if (typeof (obj as any).result === 'string') return (obj as any).result;
      if (typeof (obj as any).b64_json === 'string') return (obj as any).b64_json;
      if (typeof (obj as any).image_base64 === 'string') return (obj as any).image_base64;
      if (typeof (obj as any).base64 === 'string') return (obj as any).base64;
      const keys = Object.keys(obj);
      for (const k of keys) {
        const v = (obj as any)[k];
        const found = extractFirstBase64(v);
        if (found) return found;
      }
      return null;
    };
    const req: any = previousId
      ? {
          model: settings.model || 'gpt-4o-mini',
          previous_response_id: previousId,
          input,
          tools: [{ type: 'image_generation', partial_images: 0 }],
          stream: true,
        }
      : {
          model: settings.model || 'gpt-4o-mini',
          input,
          tools: [{ type: 'image_generation', partial_images: 0 }],
          stream: true,
        };

    const stream = await client.responses.stream(req);
    for await (const event of stream) {
      const t = String(event?.type || '');
      if (!notifiedId) {
        const rid = event?.response?.id || event?.id || event?.response_id;
        if (typeof rid === 'string' && rid) {
          onResponseId && onResponseId(rid);
          notifiedId = true;
        }
      }
      if (!t) continue;
      // id handled globally above
      if (t === 'response.output_item.added') {
        const itemType = event?.item?.type;
        if (typeof itemType === 'string') handlers.onItemAdded(itemType);
        continue;
      }
      if (t === 'response.output_text.delta') {
        const delta = event?.delta ?? event?.text ?? '';
        if (typeof delta === 'string' && delta) handlers.onTextDelta(delta);
        continue;
      }
      if (t === 'response.output_text.done') {
        handlers.onTextDone && handlers.onTextDone();
        continue;
      }
      if (t === 'response.error') {
        throw new Error(event?.error?.message || 'responses stream error');
      }
      if (t === 'response.output_item.done' || t.includes('output_item.done')) {
        const itemType = event?.item?.type;
        if (itemType === 'image_generation_call') {
          const b64raw = event?.item?.result || extractFirstBase64(event);
          if (b64raw) {
            handlers.onImageDone(`data:image/png;base64,${sanitizeBase64(b64raw)}`);
          }
        } else if (itemType === 'message') {
          handlers.onTextDone && handlers.onTextDone();
        }
        continue;
      }
      if (t === 'response.completed') {
        // normally nothing to do
        continue;
      }
    }
 
}

// (removed legacy text/image extraction helpers)

export const AiChatbot: React.FC = () => {
  const board = useBoard();
  const { appState } = useDrawnix();

  const [open, setOpen] = useState<boolean>(() => {
    // default open; on mobile start collapsed
    try {
      const saved = localStorage.getItem('drawnix:ai-open');
      if (saved !== null) return saved === '1';
    } catch {}
    return true;
  });

  useEffect(() => {
    if (appState.isMobile) setOpen(false);
  }, [appState.isMobile]);

  useEffect(() => {
    try {
      localStorage.setItem('drawnix:ai-open', open ? '1' : '0');
    } catch {}
  }, [open]);

  // Conversations and persistence
  type Conversation = {
    id: string;
    title: string;
    createdAt: number;
    updatedAt: number;
    messages: ChatMessage[];
    lastResponseId?: string | null;
  };
  const STORAGE_KEY = 'drawnix:ai-conversations';
  const CURRENT_KEY = 'drawnix:ai-current-conv';

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    const initial: Conversation = {
      id: 'c_' + genId(),
      title: 'New Conversation',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        {
          id: genId(),
          role: 'assistant',
          content:
            '你好，我可以帮助你生成文案、头脑风暴，或根据提示生成图片。你也可以把生成的图片拖到白板里使用。',
        },
      ],
      lastResponseId: null,
    };
    return [initial];
  });
  const [currentId, setCurrentId] = useState<string | undefined>(() => {
    try {
      const raw = localStorage.getItem(CURRENT_KEY);
      if (raw) return raw;
    } catch {}
    return undefined;
  });
  useEffect(() => {
    if (!currentId && conversations[0]) setCurrentId(conversations[0].id);
  }, [conversations, currentId]);

  const current = useMemo(
    () => conversations.find((c) => c.id === currentId) || conversations[0],
    [conversations, currentId]
  );
  const messages = current?.messages || [];

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [previewImages, setPreviewImages] = useState<Record<string, string | undefined>>({});
  const viewerRef = useRef<ImageViewer | null>(null);
  const [menuRoot, setMenuRoot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const root = panelRef.current?.closest('.drawnix') as HTMLElement | null;
    if (root) setMenuRoot(root);
  }, [panelRef.current]);

  useEffect(() => {
    const root = panelRef.current?.closest('.drawnix') as HTMLElement | null;
    if (root && root !== menuRoot) setMenuRoot(root);
  }, [open, board]);
  type Size = { width: number; height: number };
  const SIZE_KEY = 'drawnix:ai-size';
  const [size, setSize] = useState<Size>(() => {
    try {
      const raw = localStorage.getItem(SIZE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { width: 480, height: 560 };
  });
  useEffect(() => {
    try { localStorage.setItem(SIZE_KEY, JSON.stringify(size)); } catch {}
  }, [size]);
  const [settings, setSettings] = useState<AiSettings>(() => loadSettings());

  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [messages.length, open, currentId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {}
  }, [conversations]);
  useEffect(() => {
    try {
      if (currentId) localStorage.setItem(CURRENT_KEY, currentId);
    } catch {}
  }, [currentId]);

  async function generateTitleFromFirstIntent(firstUserText: string): Promise<string> {
    const fallback = () => {
      const t = firstUserText.trim().replace(/\s+/g, ' ');
      return t.length > 24 ? t.slice(0, 24) + '…' : t || 'New Conversation';
    };
    if (!settings.apiKey) return fallback();
    try {
      const client = new OpenAI({
        apiKey: settings.apiKey,
        baseURL: settings.baseURL,
        dangerouslyAllowBrowser: true,
      });
      const instructions = '你是标题生成器。请根据用户消息，猜测他的意图，并生成一个 6-12 个字的中文标题，简洁、无标点。只返回标题本身。';
      const input = `用户消息：${firstUserText}`;
      const resp: any = await client.responses.create({
        model: 'gpt-5-mini',
        instructions,
        input,
      });
      // Prefer SDK-provided aggregation when available
      let title = '';
      if (typeof resp?.output_text === 'string') {
        title = resp.output_text.trim();
      } else if (Array.isArray(resp?.output)) {
        for (const item of resp.output) {
          if (item?.type === 'message' && Array.isArray(item?.content)) {
            for (const part of item.content) {
              if (typeof part === 'string') {
                title += part;
              } else if (typeof part?.text === 'string') {
                title += part.text;
              } else if (typeof part?.content === 'string') {
                title += part.content;
              }
            }
          }
        }
        title = title.trim();
      }
      return title || fallback();
    } catch {
      return fallback();
    }
  }

  const onSend = useCallback(async () => {
    const text = input.trim();
    if (!text || sending || !current) return;
    const myMsg: ChatMessage = { id: genId(), role: 'user', content: text };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === current.id
          ? { ...c, messages: [...c.messages, myMsg], updatedAt: Date.now() }
          : c
      )
    );
    setInput('');
    setSending(true);
    // Kick off title generation in parallel if it's the first user message
    try {
      const hasTitleNow = current.title && current.title !== 'New Conversation';
      const userCountNow = [...messages, myMsg].filter((m) => m.role === 'user').length;
      if (!hasTitleNow && userCountNow === 1) {
        const convId = current.id;
        generateTitleFromFirstIntent(text)
          .then((title) => {
            setConversations((prev) =>
              prev.map((c) => (c.id === convId ? { ...c, title } : c))
            );
          })
          .catch(() => {
            // ignore; fallback handled inside generator
          });
      }
    } catch {}
    const baseMessages = [...messages, myMsg];
    if (settings.apiKey) {
      // Streaming via Responses API with image tool
      const assistantId = 'a_' + genId();
      setConversations((prev) =>
        prev.map((c) =>
          c.id === current.id
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  { id: assistantId, role: 'assistant', content: '' },
                ],
                updatedAt: Date.now(),
              }
            : c
        )
      );
      try {
        await streamOpenAIResponsesPreferred(
          text,
          settings,
          {
          // item added
          onItemAdded: (itemType) => {
            if (itemType === 'image_generation_call') {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === current.id
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === assistantId ? { ...m, imageStatus: 'loading' } : m
                        ),
                        updatedAt: Date.now(),
                      }
                    : c
                )
              );
            } else if (itemType === 'message') {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === current.id
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === assistantId ? { ...m, textStatus: 'loading' } : m
                        ),
                        updatedAt: Date.now(),
                      }
                    : c
                )
              );
            }
          },
          // text delta
          onTextDelta: (delta) => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === current.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? { ...m, content: (m.content || '') + delta, textStatus: 'streaming' }
                          : m
                      ),
                      updatedAt: Date.now(),
                    }
                  : c
              )
            );
          },
          onTextDone: () => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === current.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId ? { ...m, textStatus: 'done' } : m
                      ),
                      updatedAt: Date.now(),
                    }
                  : c
              )
            );
          },
          // image completed
          onImageDone: (dataUrl) => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === current.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? { ...m, imageFinal: dataUrl, imageStatus: 'done' }
                          : m
                      ),
                      updatedAt: Date.now(),
                    }
                  : c
              )
            );
          }},
          current.lastResponseId || undefined,
          (newId) => {
            setConversations((prev) =>
              prev.map((c) => (c.id === current.id ? { ...c, lastResponseId: newId } : c))
            );
          }
        );
      } catch (e: any) {
        const errMsg = `调用 OpenAI 失败：${e?.message || 'unknown'}。`;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === current.id
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantId ? { ...m, content: errMsg } : m
                  ),
                }
              : c
          )
        );
      }
      setSending(false);
    } else {
      // no key → friendly fallback
      const reply: ChatMessage = {
        id: genId(),
        role: 'assistant',
        content:
          '未配置 API Key。点击右上角设置图标，填写 OpenAI API Key 后可直接在浏览器调用。',
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === current.id
            ? { ...c, messages: [...c.messages, reply], updatedAt: Date.now() }
            : c
        )
      );
      setSending(false);
    }

  }, [input, sending, messages, current]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  // Insert image onto the board near the viewport center
  const insertImageToBoard = useCallback(
    async (src: string) => {
      const res = await fetch(src);
      const blob = await res.blob();
      const file = new File([blob], 'ai-image.' + (blob.type.split('/')[1] || 'png'), { type: blob.type });

      const host = PlaitBoard.getBoardContainer(board);
      const rect = host.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const viewPoint = toViewBoxPoint(board, toHostPoint(board, centerX, centerY));
      await insertImage(board, file, viewPoint, false);
    },
    [board]
  );

  // When starting to drag an image, attach a File to the DataTransfer so
  // the existing image drop plugin can handle it.
  const onDragStartImage = useCallback(async (e: React.DragEvent, src: string) => {
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const file = new File([blob], 'ai-image.' + (blob.type.split('/')[1] || 'png'), { type: blob.type });
      // Some browsers support adding files directly
      if (e.dataTransfer?.items) {
        e.dataTransfer.items.add(file);
      }
    } catch {}
  }, []);

  if (!open) {
    return (
      <button className="ai-collapse-button" onClick={() => setOpen(true)} title="展开">
        +
      </button>
    );
  }

  return (
    <div className="ai-chatbot">
      <Island
        className="ai-chatbot__panel"
        padding={0}
        ref={panelRef as any}
        style={{ width: size.width, height: size.height, ['--panel-width' as any]: `${size.width}px` }}
      >
        <div
          className="ai-chatbot__resize-handle"
          onMouseDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            const startY = e.clientY;
            const startW = size.width;
            const startH = size.height;
            const minW = 360;
            const minH = 320;
            const maxW = Math.min(window.innerWidth - 80, 900);
            const maxH = Math.min(window.innerHeight - 80, 900);

            const onMove = (ev: MouseEvent) => {
              const dx = startX - ev.clientX; // dragging left increases width
              const dy = startY - ev.clientY; // dragging up increases height
              const nextW = Math.max(minW, Math.min(maxW, Math.round(startW + dx)));
              const nextH = Math.max(minH, Math.min(maxH, Math.round(startH + dy)));
              setSize({ width: nextW, height: nextH });
            };
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
        />
        <div className="ai-chatbot__header">
          <div className="ai-chatbot__title">{current?.title || 'New Conversation'}</div>
          <div className="ai-chatbot__actions">
            <button
              className="ai-chatbot__icon-btn"
              title="新建会话"
              onClick={() => {
                const conv: Conversation = {
                  id: 'c_' + genId(),
                  title: 'New Conversation',
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  messages: [
                    {
                      id: genId(),
                      role: 'assistant',
                      content: '新的会话已创建。描述你的想法或给出一个指令开始吧。',
                    },
                  ],
                };
                setConversations((prev) => [conv, ...prev]);
                setCurrentId(conv.id);
              }}
            >
              {PlusIcon}
            </button>
            <Popover placement="bottom-end" sideOffset={8}>
              <PopoverTrigger asChild>
                <button className="ai-chatbot__icon-btn" title="历史会话">{MenuIcon}</button>
              </PopoverTrigger>
              <PopoverContent className="menu" style={{ zIndex: 20 }} container={menuRoot || undefined}>
                <Island className="menu-container" padding={2} style={{ width: 260 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: 'var(--color-on-surface)' }}>历史会话</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflow: 'auto' }}>
                    {conversations.length === 0 && (
                      <div style={{ color: 'var(--color-disabled)' }}>暂无会话</div>
                    )}
                    {conversations.map((c) => (
                      <div
                        key={c.id}
                        className="menu-item menu-item-base"
                        style={{
                          padding: '0 8px',
                          borderRadius: 'var(--border-radius-md)',
                          background: c.id === currentId ? 'var(--color-surface-primary-container)' : undefined,
                        }}
                        onClick={() => setCurrentId(c.id)}
                      >
                        <div className="menu-item__text">
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.title || 'New Conversation'}
                          </span>
                        </div>
                        <button
                          className="ai-chatbot__icon-btn"
                          title="删除"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConversations((prev) => prev.filter((x) => x.id !== c.id));
                            if (currentId === c.id && conversations.length > 1) {
                              const next = conversations.find((x) => x.id !== c.id);
                              if (next) setCurrentId(next.id);
                            }
                          }}
                          style={{ width: 24, height: 24, marginLeft: 8 }}
                        >
                          {TrashIcon}
                        </button>
                      </div>
                    ))}
                  </div>
                </Island>
              </PopoverContent>
            </Popover>
            <Popover placement="bottom-end" sideOffset={8}>
              <PopoverTrigger asChild>
                <button className="ai-chatbot__icon-btn" title="设置">{SettingsIcon}</button>
              </PopoverTrigger>
              <PopoverContent className="menu" style={{ zIndex: 20 }} container={menuRoot || undefined}>
                <Island className="menu-container ai-chatbot__settings" padding={2} style={{ width: 300 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>设置</div>
                  <div className="field">
                    <label>OpenAI API Key（仅保存在本机）</label>
                    <input
                      type="password"
                      placeholder="sk-..."
                      value={settings.apiKey}
                      onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label>Base URL</label>
                    <input
                      type="text"
                      placeholder="https://api.openai.com/v1"
                      value={settings.baseURL}
                      onChange={(e) => setSettings((s) => ({ ...s, baseURL: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label>Chat Model</label>
                    <input
                      type="text"
                      placeholder="gpt-4o-mini"
                      value={settings.model}
                      onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
                    />
                  </div>
                  <div className="actions">
                    <button
                      className="ai-chatbot__button"
                      onClick={() => {
                        setSettings({ ...DEFAULT_SETTINGS });
                        saveSettings({ ...DEFAULT_SETTINGS });
                      }}
                    >
                      恢复默认
                    </button>
                    <button
                      className="ai-chatbot__button"
                      onClick={() => {
                        saveSettings(settings);
                      }}
                    >
                      保存
                    </button>
                  </div>
                </Island>
              </PopoverContent>
            </Popover>
            <button className="ai-chatbot__icon-btn" onClick={() => setOpen(false)} title={'收起'}>
              {MinusIcon}
            </button>
          </div>
        </div>
        <div className="ai-chatbot__body" ref={scrollRef}>
          {messages.map((m) => {
            const imageSrc = m.imageFinal || previewImages[m.id];
            const displayText = m.content;
            const isFinalImage = !!m.imageFinal;
            return (
              <div className={`ai-chatbot__message ${m.role}`} key={m.id}>
                <div className="ai-chatbot__message-content">
                  <div className="ai-chatbot__message-bubble">
                    {m.textStatus === 'loading' && !displayText && (
                      <div className="ai-dots" aria-label="loading" />
                    )}
                    {displayText && <div className="ai-chatbot__text">{displayText}</div>}
                    {(m.imageStatus === 'loading' || imageSrc) && (
                      <div className="ai-chatbot__image-block" key="img">
                        {m.imageStatus === 'loading' && !isFinalImage ? (
                          <AiImageLoader size={160} />
                        ) : (
                        <img
                          className="ai-image"
                          draggable
                          onDragStart={(e) => onDragStartImage(e, imageSrc)}
                          onClick={() => {
                            if (!viewerRef.current) {
                              viewerRef.current = new ImageViewer({
                                zoomStep: 0.3,
                                minZoom: 0.2,
                                maxZoom: 5,
                                enableKeyboard: true,
                              });
                            }
                            viewerRef.current.open(imageSrc);
                          }}
                          src={imageSrc}
                          alt="AI 生成的图片"
                        />)}
                        {isFinalImage && (
                          <div className="image-actions">
                            <button className="ai-chatbot__button" onClick={() => insertImageToBoard(imageSrc)}>
                              加到白板
                            </button>
                            <a className="ai-chatbot__button" href={imageSrc} download target="_blank" rel="noreferrer">
                              下载
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="ai-chatbot__footer">
          <textarea
            className="ai-chatbot__input"
            placeholder="输入消息，Shift+Enter 换行"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button className="ai-chatbot__button" onClick={onSend} disabled={sending}>
            {sending ? '发送中…' : '发送'}
          </button>
        </div>
      </Island>
    </div>
  );
};

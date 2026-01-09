import { useState, useRef, useEffect } from "react";
import Database from "@tauri-apps/plugin-sql";
import { Send, Bot, User, Loader2, Terminal as TerminalIcon, Eraser, AlertCircle, StopCircle, HelpCircle } from "lucide-react";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TerminalTheme } from "@/lib/themes";
import { AIConfig } from "./AIConfigManager";
import { AgentExecutor, Message } from "../lib/agent";

interface AgentPanelProps {
  activeTabId: string;
  theme: TerminalTheme;
}

export function AgentPanel({ activeTabId, theme }: AgentPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'agent', content: '你好！我是你的终端助手。我已经接入了 OpenAI 协议，请先确保在设置中配置并激活了模型。' }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeConfig, setActiveConfig] = useState<AIConfig | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadActiveConfig = async () => {
      try {
        const db = await Database.load("sqlite:agent-terminal.db");
        const result = await db.select<AIConfig[]>("SELECT * FROM ai_configs WHERE is_active = 1 LIMIT 1");
        if (result.length > 0) {
          setActiveConfig(result[0]);
        } else {
          setActiveConfig(null);
        }
      } catch (error) {
        console.error("Failed to load active AI config:", error);
      }
    };
    loadActiveConfig();
    
    // 每隔几秒检查一下配置是否有更新（简单处理）
    const interval = setInterval(loadActiveConfig, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading || !activeConfig) return;

    const userMessage: Message = { role: 'user', content: input };
    setMessages(prev => [...prev, userMessage]);
    const currentInput = input;
    const currentHistory = [...messages];
    setInput('');
    setIsLoading(true);

    try {
      const executor = new AgentExecutor({
        activeConfig,
        activeTabId,
        onMessage: (message) => {
          setMessages(prev => [...prev, message]);
        }
      });

      await executor.execute(currentInput, currentHistory);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'agent', content: `发生错误: ${error instanceof Error ? error.message : String(error)}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div 
      className="flex flex-col h-full border-l"
      style={{ backgroundColor: theme.tabBarBg, borderColor: theme.border }}
    >
      {/* Header */}
      <div 
        className="flex items-center gap-2 px-4 py-2 border-b font-medium text-sm"
        style={{ borderColor: theme.border, color: theme.foreground }}
      >
        <Bot size={16} />
        <span>Terminal Agent</span>
        {activeConfig && (
          <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded ml-2 truncate max-w-[100px]">
            {activeConfig.name}
          </span>
        )}
        <button 
          onClick={() => setMessages([{ role: 'agent', content: '会话已重置。' }])}
          className="ml-auto p-1 hover:bg-black/20 rounded transition-colors"
          title="清空对话"
        >
          <Eraser size={14} />
        </button>
      </div>

      {!activeConfig && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 p-2 flex items-center gap-2 text-[10px] text-amber-500">
          <AlertCircle size={12} />
          <span>未激活 AI 配置，请点击右上角设置图标进行配置。</span>
        </div>
      )}

      {/* Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar"
      >
        {messages.map((msg, i) => (
          <div 
            key={i} 
            className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div 
              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                msg.role === 'agent' ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400'
              }`}
            >
              {msg.role === 'agent' ? <Bot size={18} /> : <User size={18} />}
            </div>
            <div 
              className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                msg.role === 'agent' 
                  ? msg.type === 'command'
                    ? 'bg-zinc-900 text-amber-400 border border-amber-500/30 font-mono'
                    : msg.type === 'stop'
                      ? 'bg-red-500/10 text-red-200 border border-red-500/20'
                      : msg.type === 'ask_user'
                        ? 'bg-purple-500/10 text-purple-200 border border-purple-500/20'
                        : 'bg-black/20 text-slate-200 border border-white/5'
                  : 'bg-blue-600/20 text-blue-100 border border-blue-500/20'
              }`}
            >
              {msg.type === 'command' && (
                <div className="flex items-center gap-2 mb-1 text-xs opacity-70 text-amber-500/80">
                  <TerminalIcon size={12} />
                  <span>Execute Command</span>
                </div>
              )}
              {msg.type === 'stop' && (
                <div className="flex items-center gap-2 mb-1 text-xs opacity-70 text-red-400">
                  <StopCircle size={12} />
                  <span>Agent Stopped</span>
                </div>
              )}
              {msg.type === 'ask_user' && (
                <div className="flex items-center gap-2 mb-1 text-xs opacity-70 text-purple-400">
                  <HelpCircle size={12} />
                  <span>Agent Request</span>
                </div>
              )}
              
              <div className="prose prose-invert prose-sm max-w-none">
                {msg.role === 'user' || msg.type === 'text' || !msg.type ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                )}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <Bot size={18} />
            </div>
            <div className="bg-black/20 rounded-lg px-3 py-2">
              <Loader2 size={18} className="animate-spin text-slate-400" />
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div 
        className="p-4 border-t"
        style={{ borderColor: theme.border }}
      >
        <div className="relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={activeConfig ? "问问 Agent..." : "请先配置 AI..."}
            disabled={!activeConfig}
            className="w-full bg-black/20 border rounded-md py-2 pl-3 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/50 resize-none no-scrollbar min-h-[40px] max-h-[120px]"
            style={{ borderColor: theme.border, color: theme.foreground }}
            rows={1}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading || !activeConfig}
            className="absolute right-2 bottom-2 p-1.5 rounded-md text-blue-400 hover:bg-blue-500/20 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
          >
            <Send size={16} />
          </button>
        </div>
        <div className="mt-2 text-[10px] text-slate-500 flex justify-between px-1">
          <span>Shift + Enter 换行</span>
          <span>Agent 可执行终端命令</span>
        </div>
      </div>
    </div>
  );
}


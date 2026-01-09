import { useState, useEffect } from "react";
import Database from "@tauri-apps/plugin-sql";
import { Plus, Trash2, Settings, Check, X, Globe, Key, Box } from "lucide-react";
import { TerminalTheme } from "@/lib/themes";

export interface AIConfig {
  id?: number;
  name: string;
  api_key: string;
  base_url: string;
  model: string;
  is_active: number;
}

interface AIConfigManagerProps {
  theme: TerminalTheme;
  onClose: () => void;
}

export function AIConfigManager({ theme, onClose }: AIConfigManagerProps) {
  const [configs, setConfigs] = useState<AIConfig[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingConfig, setEditingConfig] = useState<Partial<AIConfig> | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadConfigs = async () => {
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      const result = await db.select<AIConfig[]>("SELECT * FROM ai_configs ORDER BY created_at DESC");
      setConfigs(result);
    } catch (error) {
      console.error("Failed to load AI configs:", error);
    }
  };

  useEffect(() => {
    loadConfigs();
  }, []);

  const handleSave = async () => {
    if (!editingConfig) return;
    
    if (!editingConfig.name || !editingConfig.api_key || !editingConfig.base_url || !editingConfig.model) {
      alert("请填写所有必要字段");
      return;
    }

    setIsSaving(true);
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      
      if (editingConfig.id) {
        await db.execute(
          "UPDATE ai_configs SET name = $1, api_key = $2, base_url = $3, model = $4 WHERE id = $5",
          [editingConfig.name, editingConfig.api_key, editingConfig.base_url, editingConfig.model, editingConfig.id]
        );
      } else {
        await db.execute(
          "INSERT INTO ai_configs (name, api_key, base_url, model, is_active) VALUES ($1, $2, $3, $4, 0)",
          [editingConfig.name, editingConfig.api_key, editingConfig.base_url, editingConfig.model]
        );
      }
      
      setIsAdding(false);
      setEditingConfig(null);
      await loadConfigs();
    } catch (error) {
      console.error("Failed to save AI config:", error);
      alert("保存失败: " + error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSetActive = async (id: number) => {
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      await db.execute("UPDATE ai_configs SET is_active = 0");
      await db.execute("UPDATE ai_configs SET is_active = 1 WHERE id = $1", [id]);
      await loadConfigs();
    } catch (error) {
      console.error("Failed to set active config:", error);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("确定要删除此配置吗？")) return;
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      await db.execute("DELETE FROM ai_configs WHERE id = $1", [id]);
      await loadConfigs();
    } catch (error) {
      console.error("Failed to delete config:", error);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div 
        className="w-full max-w-md rounded-lg border shadow-2xl flex flex-col max-h-[80vh]"
        style={{ backgroundColor: theme.tabBarBg, borderColor: theme.border, color: theme.foreground }}
      >
        <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: theme.border }}>
          <div className="flex items-center gap-2">
            <Settings size={18} />
            <span className="font-semibold">AI 模型配置 (OpenAI 协议)</span>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {configs.map((config) => (
            <div 
              key={config.id}
              className={`p-3 rounded-md border transition-all ${config.is_active ? 'ring-1 ring-blue-500' : ''}`}
              style={{ 
                backgroundColor: theme.background, 
                borderColor: config.is_active ? 'rgb(59 130 246)' : theme.border 
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-sm">{config.name}</span>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => handleSetActive(config.id!)}
                    className={`p-1 rounded transition-colors ${config.is_active ? 'text-blue-500' : 'text-slate-500 hover:text-white hover:bg-white/10'}`}
                    title={config.is_active ? "当前激活" : "设为激活"}
                  >
                    <Check size={16} />
                  </button>
                  <button 
                    onClick={() => handleDelete(config.id!)}
                    className="p-1 text-slate-500 hover:text-red-500 hover:bg-white/10 rounded transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="space-y-1 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <Globe size={12} />
                  <span className="truncate">{config.base_url}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Box size={12} />
                  <span>{config.model}</span>
                </div>
              </div>
            </div>
          ))}

          {isAdding || editingConfig ? (
            <div className="p-4 border rounded-md space-y-3" style={{ borderColor: theme.border, backgroundColor: theme.background }}>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">配置名称</label>
                <input 
                  value={editingConfig?.name || ""}
                  onChange={e => setEditingConfig(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="例如: DeepSeek-V3"
                  className="w-full bg-black/20 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  style={{ borderColor: theme.border }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Base URL</label>
                <input 
                  value={editingConfig?.base_url || ""}
                  onChange={e => setEditingConfig(prev => ({ ...prev, base_url: e.target.value }))}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full bg-black/20 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  style={{ borderColor: theme.border }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">API Key</label>
                <div className="relative">
                  <Key size={14} className="absolute left-2 top-2 text-slate-500" />
                  <input 
                    type="password"
                    value={editingConfig?.api_key || ""}
                    onChange={e => setEditingConfig(prev => ({ ...prev, api_key: e.target.value }))}
                    placeholder="sk-..."
                    className="w-full bg-black/20 border rounded pl-8 pr-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    style={{ borderColor: theme.border }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">模型名称 (Model)</label>
                <input 
                  value={editingConfig?.model || ""}
                  onChange={e => setEditingConfig(prev => ({ ...prev, model: e.target.value }))}
                  placeholder="deepseek-chat"
                  className="w-full bg-black/20 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  style={{ borderColor: theme.border }}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button 
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-sm py-1.5 rounded-md transition-colors disabled:opacity-50"
                >
                  {isSaving ? "保存中..." : "保存配置"}
                </button>
                <button 
                  onClick={() => { setIsAdding(false); setEditingConfig(null); }}
                  className="px-4 border border-slate-600 hover:bg-white/10 text-sm py-1.5 rounded-md transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <button 
              onClick={() => { setIsAdding(true); setEditingConfig({ name: "", base_url: "https://api.openai.com/v1", api_key: "", model: "" }); }}
              className="w-full border-dashed border-2 p-4 rounded-md text-slate-500 hover:text-white hover:border-blue-500 hover:bg-blue-500/5 transition-all flex flex-col items-center gap-2"
              style={{ borderColor: theme.border }}
            >
              <Plus size={24} />
              <span className="text-sm">添加新模型配置</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect } from "react";
import Database from "@tauri-apps/plugin-sql";
import { Plus, Trash2, Edit2, Play, X, Server } from "lucide-react";
import { TerminalTheme } from "@/lib/themes";

export interface Connection {
  id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  auth_type: string;
  password?: string;
  key_path?: string;
}

interface ConnectionManagerProps {
  theme: TerminalTheme;
  onClose?: () => void;
  onConnect: (conn: Connection) => void;
  isModal?: boolean;
}

export function ConnectionManager({ theme, onClose, onConnect, isModal = true }: ConnectionManagerProps) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingConn, setEditingConn] = useState<Partial<Connection> | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadConnections = async () => {
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      const result = await db.select<Connection[]>("SELECT * FROM connections ORDER BY created_at DESC");
      setConnections(result);
    } catch (error) {
      console.error("Failed to load connections:", error);
    }
  };

  useEffect(() => {
    loadConnections();
  }, []);

  const handleSave = async () => {
    if (!editingConn) return;
    
    // Basic validation
    if (!editingConn.name || !editingConn.host || !editingConn.username) {
      alert("请填写必要字段：名称、主机和用户名");
      return;
    }

    setIsSaving(true);
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      
      const params = [
        editingConn.name,
        editingConn.host,
        editingConn.port || 22,
        editingConn.username,
        editingConn.auth_type || "password",
        editingConn.password || null,
        editingConn.key_path || null
      ];

      if (editingConn.id) {
        await db.execute(
          "UPDATE connections SET name = $1, host = $2, port = $3, username = $4, auth_type = $5, password = $6, key_path = $7 WHERE id = $8",
          [...params, editingConn.id]
        );
      } else {
        await db.execute(
          "INSERT INTO connections (name, host, port, username, auth_type, password, key_path) VALUES ($1, $2, $3, $4, $5, $6, $7)",
          params
        );
      }
      
      setIsAdding(false);
      setEditingConn(null);
      await loadConnections();
    } catch (error) {
      console.error("Failed to save connection:", error);
      alert("保存失败: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("确定要删除此连接吗？")) return;
    try {
      const db = await Database.load("sqlite:agent-terminal.db");
      await db.execute("DELETE FROM connections WHERE id = $1", [id]);
      await loadConnections();
    } catch (error) {
      console.error("Failed to delete connection:", error);
      alert("删除失败: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  const content = (
    <div 
      className={`${isModal ? 'w-[600px] max-h-[80vh] shadow-2xl' : 'w-full h-full'} rounded-lg border flex flex-col transition-all`}
      style={{ backgroundColor: theme.background, borderColor: theme.border, color: theme.foreground }}
    >
      <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: theme.border }}>
        <div className="flex items-center gap-2">
          <Server size={18} />
          <h2 className="text-lg font-semibold">{isModal ? 'SSH 连接管理' : '工作台'}</h2>
        </div>
        {isModal && onClose && (
          <button onClick={onClose} className="hover:text-red-400 transition-colors">
            <X size={20} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {!isAdding && !editingConn ? (
          <div className="max-w-5xl mx-auto space-y-8">
            {!isModal && (
              <section className="space-y-3">
                <h3 className="text-sm font-semibold opacity-50 uppercase tracking-wider">快速开始</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <button 
                    onClick={() => onConnect({ id: -1, name: 'Local Terminal', host: 'localhost', port: 0, username: '', auth_type: 'local' })}
                    className="p-4 rounded-md border flex items-center gap-4 hover:bg-black/10 transition-colors text-left"
                    style={{ borderColor: theme.border }}
                  >
                    <div className="p-2 rounded bg-blue-500/10 text-blue-500">
                      <Play size={20} />
                    </div>
                    <div>
                      <div className="font-medium">本地终端</div>
                      <div className="text-xs opacity-60">启动一个本地 Shell 会话</div>
                    </div>
                  </button>
                </div>
              </section>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold opacity-50 uppercase tracking-wider">远程连接</h3>
                {!isModal && (
                  <button 
                    onClick={() => {
                      setIsAdding(true);
                      setEditingConn({ port: 22, auth_type: "password" });
                    }}
                    className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-400 transition-colors"
                  >
                    <Plus size={14} />
                    <span>添加新连接</span>
                  </button>
                )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {isModal && (
                  <button 
                    onClick={() => {
                      setIsAdding(true);
                      setEditingConn({ port: 22, auth_type: "password" });
                    }}
                    className="h-full min-h-[100px] border-2 border-dashed rounded-md flex flex-col items-center justify-center gap-2 hover:bg-black/10 transition-colors"
                    style={{ borderColor: theme.border, color: theme.textMuted }}
                  >
                    <Plus size={20} />
                    <span className="text-sm">新建连接</span>
                  </button>
                )}
                
                {connections.map((conn) => (
                  <div 
                    key={conn.id}
                    className="p-4 rounded-md border flex flex-col gap-3 group hover:bg-black/10 transition-colors relative"
                    style={{ borderColor: theme.border }}
                  >
                    <div className="flex-1">
                      <div className="font-medium text-base">{conn.name}</div>
                      <div className="text-xs opacity-60 font-mono mt-1">{conn.username}@{conn.host}:{conn.port}</div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => onConnect(conn)}
                        className="flex-1 flex items-center justify-center gap-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm transition-colors"
                      >
                        <Play size={14} />
                        <span>连接</span>
                      </button>
                      <button 
                        onClick={() => setEditingConn(conn)}
                        className="p-1.5 hover:bg-black/20 rounded border transition-colors"
                        style={{ borderColor: theme.border }}
                        title="编辑"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button 
                        onClick={() => handleDelete(conn.id)}
                        className="p-1.5 hover:bg-red-500/20 text-red-500 rounded border border-transparent hover:border-red-500/20 transition-colors"
                        title="删除"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">名称</label>
                <input 
                  type="text"
                  value={editingConn?.name || ""}
                  onChange={e => setEditingConn({...editingConn, name: e.target.value})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                  placeholder="我的服务器"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">主机</label>
                <input 
                  type="text"
                  value={editingConn?.host || ""}
                  onChange={e => setEditingConn({...editingConn, host: e.target.value})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                  placeholder="192.168.1.1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">端口</label>
                <input 
                  type="number"
                  value={editingConn?.port || ""}
                  onChange={e => setEditingConn({...editingConn, port: e.target.value ? parseInt(e.target.value) : undefined})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                  placeholder="22"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">用户名</label>
                <input 
                  type="text"
                  value={editingConn?.username || ""}
                  onChange={e => setEditingConn({...editingConn, username: e.target.value})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                  placeholder="root"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium opacity-70">认证方式</label>
              <select 
                value={editingConn?.auth_type || "password"}
                onChange={e => setEditingConn({...editingConn, auth_type: e.target.value})}
                className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                style={{ borderColor: theme.border, colorScheme: "dark" }}
              >
                <option value="password">密码</option>
                <option value="key">密钥</option>
              </select>
            </div>

            {editingConn?.auth_type === "password" ? (
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">密码</label>
                <input 
                  type="password"
                  value={editingConn?.password || ""}
                  onChange={e => setEditingConn({...editingConn, password: e.target.value})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-70">密钥路径</label>
                <input 
                  type="text"
                  value={editingConn?.key_path || ""}
                  onChange={e => setEditingConn({...editingConn, key_path: e.target.value})}
                  className="w-full px-3 py-1.5 rounded bg-black/20 border outline-none focus:border-blue-500 transition-colors"
                  style={{ borderColor: theme.border }}
                  placeholder="~/.ssh/id_rsa"
                />
              </div>
            )}

            <div className="flex gap-2 pt-4">
              <button 
                onClick={() => {
                  setIsAdding(false);
                  setEditingConn(null);
                }}
                disabled={isSaving}
                className="flex-1 py-2 rounded border hover:bg-black/10 transition-colors disabled:opacity-50"
                style={{ borderColor: theme.border }}
              >
                取消
              </button>
              <button 
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>保存中...</span>
                  </>
                ) : (
                  "保存"
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
        {content}
      </div>
    );
  }

  return content;
}

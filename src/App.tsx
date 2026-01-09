import { useState, useCallback, useEffect } from "react";
import { Terminal } from "@/components/Terminal";
import { ConnectionManager } from "@/components/ConnectionManager";
import { SftpBrowser } from "@/components/SftpBrowser";
import { AgentPanel } from "@/components/AgentPanel";
import { AIConfigManager } from "@/components/AIConfigManager";
import { Plus, X, Terminal as TerminalIcon, Palette, Server, PanelRight, Bot, Settings } from "lucide-react";
import { themes, TerminalTheme } from "@/lib/themes";
import "./App.css";

interface Tab {
  id: string;
  title: string;
  type: 'local' | 'ssh' | 'dashboard';
  connection?: {
    host: string;
    port: number;
    username: string;
    password?: string;
    key_path?: string;
  };
}

function App() {
  const [tabs, setTabs] = useState<Tab[]>([
    { id: "dashboard", title: "New Tab", type: 'dashboard' },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>("dashboard");
  const [currentTheme, setCurrentTheme] = useState<TerminalTheme>(themes.tokyoNight);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showConnectionManager, setShowConnectionManager] = useState(false);
  const [showSftp, setShowSftp] = useState(false);
  const [showAgent, setShowAgent] = useState(false);
  const [showAIConfig, setShowAIConfig] = useState(false);

  const activeTab = tabs.find(t => t.id === activeTabId);

  useEffect(() => {
    // Trigger resize event when panels are toggled or active tab changes
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 100);
    return () => clearTimeout(timer);
  }, [showSftp, showAgent, activeTabId]);

  const addTab = useCallback(() => {
    const newId = `dash-${Date.now()}`;
    const newTab: Tab = { id: newId, title: "New Tab", type: 'dashboard' };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  }, []);

  const onConnectFromDashboard = useCallback((id: string, conn: any) => {
    setTabs((prev) => prev.map(tab => {
      if (tab.id === id) {
        if (conn.auth_type === 'local') {
          return {
            ...tab,
            title: 'Local Terminal',
            type: 'local',
            connection: undefined
          };
        }
        return {
          ...tab,
          title: `${conn.name} (${conn.host})`,
          type: 'ssh',
          connection: {
            host: conn.host,
            port: conn.port,
            username: conn.username,
            password: conn.password,
            key_path: conn.key_path
          }
        };
      }
      return tab;
    }));
  }, []);

  const addSshTab = useCallback((conn: any) => {
    const newId = `ssh-${Date.now()}`;
    const newTab: Tab = { 
      id: newId, 
      title: `${conn.name} (${conn.host})`, 
      type: 'ssh',
      connection: {
        host: conn.host,
        port: conn.port,
        username: conn.username,
        password: conn.password,
        key_path: conn.key_path
      }
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
    setShowConnectionManager(false);
  }, []);

  const closeTab = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (tabs.length === 1) return;

    setTabs((prev) => {
      const newTabs = prev.filter((t) => t.id !== id);
      if (activeTabId === id) {
        setActiveTabId(newTabs[newTabs.length - 1].id);
      }
      return newTabs;
    });
  }, [activeTabId, tabs.length]);

  return (
    <main 
      className="w-screen h-screen flex flex-col overflow-hidden select-none"
      style={{ backgroundColor: currentTheme.background, color: currentTheme.foreground }}
    >
      {/* Tab Bar */}
      <div 
        className="flex items-center border-b h-10 px-2 overflow-x-auto no-scrollbar relative"
        style={{ backgroundColor: currentTheme.tabBarBg, borderColor: currentTheme.border }}
      >
        {tabs.map((tab) => (
          <div
            key={tab.id}
            onClick={() => setActiveTabId(tab.id)}
            className={`
              flex items-center gap-2 px-3 py-1 mr-1 rounded-t-md cursor-pointer transition-colors text-sm min-w-[120px] max-w-[200px] border-t border-x
            `}
            style={{
              backgroundColor: activeTabId === tab.id ? currentTheme.activeTabBg : "transparent",
              color: activeTabId === tab.id ? currentTheme.foreground : currentTheme.textMuted,
              borderColor: activeTabId === tab.id ? currentTheme.border : "transparent",
            }}
          >
            {tab.type === 'dashboard' ? (
              <Plus size={14} className="flex-shrink-0" />
            ) : (
              <TerminalIcon size={14} className="flex-shrink-0" />
            )}
            <span className="truncate flex-1">{tab.title}</span>
            {tabs.length > 1 && (
              <X
                size={14}
                className="hover:text-red-400 rounded-full hover:bg-black/20 p-0.5 transition-colors flex-shrink-0"
                onClick={(e) => closeTab(e, tab.id)}
              />
            )}
          </div>
        ))}
        <button
          onClick={addTab}
          className="p-1.5 rounded-md transition-colors"
          style={{ color: currentTheme.textMuted }}
        >
          <Plus size={16} />
        </button>

        {/* Theme Selector Toggle */}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setShowConnectionManager(true)}
            className="p-1.5 rounded-md transition-colors hover:bg-black/20"
            style={{ color: currentTheme.textMuted }}
            title="SSH 连接"
          >
            <Server size={16} />
          </button>
          {activeTab?.type === 'ssh' && (
            <button
              onClick={() => setShowSftp(!showSftp)}
              className="p-1.5 rounded-md transition-colors hover:bg-black/20"
              style={{ 
                color: showSftp ? currentTheme.foreground : currentTheme.textMuted,
                backgroundColor: showSftp ? 'rgba(0,0,0,0.1)' : 'transparent'
              }}
              title="SFTP 浏览器"
            >
              <PanelRight size={16} />
            </button>
          )}
          <button
            onClick={() => setShowThemeMenu(!showThemeMenu)}
            className="p-1.5 rounded-md transition-colors hover:bg-black/20"
            style={{ color: currentTheme.textMuted }}
            title="主题"
          >
            <Palette size={16} />
          </button>
          <button
            onClick={() => setShowAgent(!showAgent)}
            className="p-1.5 rounded-md transition-colors hover:bg-black/20"
            style={{ 
              color: showAgent ? currentTheme.foreground : currentTheme.textMuted,
              backgroundColor: showAgent ? 'rgba(0,0,0,0.1)' : 'transparent'
            }}
            title="Agent 助手"
          >
            <Bot size={16} />
          </button>
          <button
            onClick={() => setShowAIConfig(true)}
            className="p-1.5 rounded-md transition-colors hover:bg-black/20"
            style={{ color: currentTheme.textMuted }}
            title="AI 配置"
          >
            <Settings size={16} />
          </button>
        </div>

        {/* Theme Menu */}
        {showThemeMenu && (
          <div 
            className="absolute right-2 top-10 z-50 rounded-md border shadow-lg p-1 min-w-[150px]"
            style={{ backgroundColor: currentTheme.tabBarBg, borderColor: currentTheme.border }}
          >
            {Object.entries(themes).map(([key, theme]) => (
              <div
                key={key}
                onClick={() => {
                  setCurrentTheme(theme);
                  setShowThemeMenu(false);
                }}
                className="px-3 py-1.5 text-xs cursor-pointer rounded hover:bg-black/20 transition-colors"
                style={{ color: currentTheme.foreground }}
              >
                {theme.name}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Terminal Containers and SFTP Browser */}
      <div className="flex-1 flex overflow-hidden relative bg-black/10">
        <div className="flex-1 relative">
          {tabs.map((tab) => (
            tab.type === 'dashboard' ? (
              <div 
                key={tab.id} 
                className={`absolute inset-0 ${activeTabId === tab.id ? 'z-10' : 'z-0 opacity-0 pointer-events-none'}`}
              >
                <ConnectionManager 
                  theme={currentTheme} 
                  isModal={false}
                  onConnect={(conn) => onConnectFromDashboard(tab.id, conn)}
                />
              </div>
            ) : (
              <Terminal
                key={tab.id}
                id={tab.id}
                type={tab.type as 'local' | 'ssh'}
                connection={tab.connection}
                visible={activeTabId === tab.id}
                theme={currentTheme}
              />
            )
          ))}
        </div>
        
        {showSftp && activeTab?.type === 'ssh' && (
          <div className="w-[300px] h-full flex-shrink-0 animate-in slide-in-from-right duration-200">
            <SftpBrowser id={activeTab.id} theme={currentTheme} />
          </div>
        )}

        {showAgent && activeTab && activeTab.type !== 'dashboard' && (
          <div className="w-[350px] h-full flex-shrink-0 animate-in slide-in-from-right duration-200">
            <AgentPanel activeTabId={activeTab.id} theme={currentTheme} />
          </div>
        )}
      </div>

      {/* Connection Manager Modal */}
      {showConnectionManager && (
        <ConnectionManager 
          theme={currentTheme}
          onClose={() => setShowConnectionManager(false)}
          onConnect={addSshTab}
        />
      )}

      {/* AI Config Manager Modal */}
      {showAIConfig && (
        <AIConfigManager 
          theme={currentTheme}
          onClose={() => setShowAIConfig(false)}
        />
      )}
    </main>
  );
}

export default App;

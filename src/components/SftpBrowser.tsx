import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Folder, File, ChevronLeft, RefreshCw, Download, Upload, Trash2, Home } from "lucide-react";
import { TerminalTheme } from "@/lib/themes";

interface FileInfo {
  name: string;
  size: number;
  is_dir: boolean;
  modified: number;
}

interface SftpBrowserProps {
  id: string;
  theme: TerminalTheme;
}

export function SftpBrowser({ id, theme }: SftpBrowserProps) {
  const [currentPath, setCurrentPath] = useState("/");
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = async (path: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await invoke<FileInfo[]>("sftp_list", { id, path });
      // Sort: directories first, then files, both alphabetical
      const sorted = result.sort((a, b) => {
        if (a.is_dir && !b.is_dir) return -1;
        if (!a.is_dir && b.is_dir) return 1;
        return a.name.localeCompare(b.name);
      });
      setFiles(sorted);
      setCurrentPath(path);
    } catch (err: any) {
      setError(err.toString());
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setLoading(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const reader = new FileReader();
        const data = await new Promise<Uint8Array>((resolve, reject) => {
          reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
          reader.onerror = reject;
          reader.readAsArrayBuffer(file);
        });

        const fullPath = currentPath.endsWith("/") ? `${currentPath}${file.name}` : `${currentPath}/${file.name}`;
        await invoke("sftp_upload", { id, path: fullPath, data });
      }
      loadFiles(currentPath);
    } catch (err: any) {
      alert(`上传失败: ${err}`);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownload = async (name: string) => {
    const fullPath = currentPath.endsWith("/") ? `${currentPath}${name}` : `${currentPath}/${name}`;
    setLoading(true);
    try {
      const data = await invoke<number[]>("sftp_download", { id, path: fullPath });
      const uint8Array = new Uint8Array(data);
      const blob = new Blob([uint8Array], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`下载失败: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCurrentPath("/");
    setFiles([]);
    loadFiles("/");
  }, [id]);

  const handleDirClick = (name: string) => {
    const newPath = currentPath.endsWith("/") ? `${currentPath}${name}` : `${currentPath}/${name}`;
    loadFiles(newPath);
  };

  const handleBack = () => {
    if (currentPath === "/") return;
    const parts = currentPath.split("/").filter(Boolean);
    parts.pop();
    const newPath = "/" + parts.join("/");
    loadFiles(newPath);
  };

  const handleDelete = async (name: string) => {
    if (!confirm(`确定要删除 ${name} 吗？`)) return;
    const fullPath = currentPath.endsWith("/") ? `${currentPath}${name}` : `${currentPath}/${name}`;
    setLoading(true);
    try {
      await invoke("sftp_remove", { id, path: fullPath });
      await loadFiles(currentPath);
    } catch (err: any) {
      alert(`删除失败: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div 
      className="h-full flex flex-col border-l"
      style={{ backgroundColor: theme.tabBarBg, borderColor: theme.border, color: theme.foreground }}
    >
      <div className="p-2 border-b flex items-center gap-2" style={{ borderColor: theme.border }}>
        <button 
          onClick={handleBack}
          disabled={currentPath === "/"}
          className="p-1 hover:bg-black/20 rounded disabled:opacity-30"
        >
          <ChevronLeft size={16} />
        </button>
        <button 
          onClick={() => loadFiles("/")}
          className="p-1 hover:bg-black/20 rounded"
        >
          <Home size={16} />
        </button>
        <div className="flex-1 text-xs truncate font-mono opacity-70">
          {currentPath}
        </div>
        <button 
          onClick={() => loadFiles(currentPath)}
          className={`p-1 hover:bg-black/20 rounded ${loading ? 'animate-spin' : ''}`}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden text-sm">
        {error && (
          <div className="p-4 text-red-400 text-xs break-all">
            {error}
          </div>
        )}
        
        {loading && files.length === 0 ? (
          <div className="p-4 text-center opacity-50 text-xs">
            加载中...
          </div>
        ) : (
          <div className="divide-y divide-black/5" style={{ borderColor: theme.border }}>
            {files.map((file) => (
              <div 
                key={file.name}
                className="flex items-center gap-2 p-2 hover:bg-black/10 group cursor-default"
                onDoubleClick={() => file.is_dir && handleDirClick(file.name)}
              >
                {file.is_dir ? (
                  <Folder size={14} className="text-blue-400 flex-shrink-0" />
                ) : (
                  <File size={14} className="text-gray-400 flex-shrink-0" />
                )}
                <span className="truncate flex-1" title={file.name}>
                  {file.name}
                </span>
                {!file.is_dir && (
                  <span className="text-[10px] opacity-40 flex-shrink-0">
                    {formatSize(file.size)}
                  </span>
                )}
                <div className="hidden group-hover:flex items-center gap-1">
                  {!file.is_dir && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownload(file.name);
                      }}
                      disabled={loading}
                      className="p-1 hover:bg-black/20 rounded cursor-pointer disabled:opacity-30" 
                      title="下载"
                    >
                      <Download size={12} />
                    </button>
                  )}
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(file.name);
                    }}
                    disabled={loading}
                    className="p-1 hover:bg-red-500/20 text-red-400 rounded cursor-pointer disabled:opacity-30" 
                    title="删除"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-2 border-t text-[10px] opacity-40 flex justify-between" style={{ borderColor: theme.border }}>
        <span>{files.length} 个项目</span>
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleUpload} 
          className="hidden" 
          multiple 
        />
        <button 
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 hover:opacity-100 disabled:opacity-30"
          disabled={loading}
        >
          <Upload size={10} /> 上传
        </button>
      </div>
    </div>
  );
}

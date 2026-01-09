use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::Arc,
    thread,
};
use tokio::sync::Mutex;
use std::sync::Mutex as StdMutex;
use tauri::{AppHandle, Emitter, Runtime, State};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PtyPayload {
    pub id: String,
    pub data: String,
}

pub enum Session {
    Local {
        master: Box<dyn MasterPty + Send>,
        writer: Box<dyn Write + Send>,
        child: Box<dyn portable_pty::Child + Send>,
    },
    Ssh {
        channel: ssh2::Channel,
        session: ssh2::Session,
    },
}

pub struct PtyState {
    pub sessions: Arc<Mutex<HashMap<String, Session>>>,
    pub output_buffers: Arc<StdMutex<HashMap<String, String>>>,
}

impl PtyState {
    pub fn default() -> Self {
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            output_buffers: Arc::new(StdMutex::new(HashMap::new())),
        }
    }
}

pub fn spawn_reader_thread<R: Runtime, T: Read + Send + 'static>(
    id: String,
    mut reader: T,
    app_handle: AppHandle<R>,
    output_buffers: Arc<StdMutex<HashMap<String, String>>>,
) {
    thread::spawn(move || {
        let mut buffer = [0u8; 8192];
        println!("Reader thread started for id: {}", id);
        loop {
            match reader.read(&mut buffer) {
                Ok(0) => {
                    println!("Reader thread EOF for id: {}", id);
                    break;
                }
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buffer[..n]).to_string();
                    
                    // Update output buffer
                    {
                        if let Ok(mut buffers) = output_buffers.lock() {
                            let buf = buffers.entry(id.clone()).or_insert_with(String::new);
                            buf.push_str(&data);
                            // Keep only last 50000 characters for more context
                            if buf.len() > 50000 {
                                let drain_to = buf.len() - 50000;
                                buf.replace_range(..drain_to, "");
                            }
                        }
                    }

                    let _ = app_handle.emit("pty-data", PtyPayload {
                        id: id.clone(),
                        data,
                    });
                }
                Err(e) => {
                    if e.kind() == std::io::ErrorKind::WouldBlock {
                        thread::sleep(std::time::Duration::from_millis(10));
                        continue;
                    }
                    println!("Reader thread error for id: {}: {}", id, e);
                    break;
                }
            }
        }
        println!("Reader thread finished for id: {}", id);
    });
}

#[tauri::command]
pub async fn spawn_pty<R: Runtime>(
    id: String,
    rows: u16,
    cols: u16,
    app_handle: AppHandle<R>,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e: anyhow::Error| e.to_string())?;

    let shell = if cfg!(target_os = "windows") {
        "powershell.exe"
    } else {
        if std::path::Path::new("/bin/zsh").exists() {
            "/bin/zsh"
        } else if std::path::Path::new("/usr/bin/zsh").exists() {
            "/usr/bin/zsh"
        } else {
            "sh"
        }
    };

    println!("Spawning PTY with shell: {} for id: {}", shell, id);
    let cmd = CommandBuilder::new(shell);
    let child = pair.slave.spawn_command(cmd).map_err(|e: anyhow::Error| e.to_string())?;

    let master = pair.master;
    let reader = master.try_clone_reader().map_err(|e: anyhow::Error| e.to_string())?;
    let writer = master.take_writer().map_err(|e: anyhow::Error| e.to_string())?;
    
    let session = Session::Local {
        master,
        writer,
        child,
    };
    
    state.sessions.lock().await.insert(id.clone(), session);
    spawn_reader_thread(id, reader, app_handle, state.output_buffers.clone());

    Ok(())
}

#[tauri::command]
pub async fn get_terminal_output(
    id: String,
    state: State<'_, PtyState>,
) -> std::result::Result<String, String> {
    let buffers = state.output_buffers.lock().map_err(|e| e.to_string())?;
    Ok(buffers.get(&id).cloned().unwrap_or_default())
}

#[tauri::command]
pub async fn clear_terminal_output(
    id: String,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let mut buffers = state.output_buffers.lock().map_err(|e| e.to_string())?;
    buffers.remove(&id);
    Ok(())
}

#[tauri::command]
pub async fn write_pty(
    id: String,
    data: String,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let mut sessions = state.sessions.lock().await;
    if let Some(session) = sessions.get_mut(&id) {
        match session {
            Session::Local { writer, .. } => {
                writer.write_all(data.as_bytes()).map_err(|e| {
                    println!("Failed to write to local PTY {}: {}", id, e);
                    e.to_string()
                })?;
                writer.flush().map_err(|e| e.to_string())?;
            }
            Session::Ssh { channel, .. } => {
                loop {
                    match channel.write_all(data.as_bytes()) {
                        Ok(_) => break,
                        Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
                            continue;
                        }
                        Err(e) => return Err(e.to_string()),
                    }
                }
                channel.flush().map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    } else {
        println!("Session not found for write_pty: {}", id);
        Err(format!("Session not found: {}", id))
    }
}

#[tauri::command]
pub async fn resize_pty(
    id: String,
    rows: u16,
    cols: u16,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let mut sessions = state.sessions.lock().await;
    if let Some(session) = sessions.get_mut(&id) {
        match session {
            Session::Local { master, .. } => {
                master
                    .resize(PtySize {
                        rows,
                        cols,
                        pixel_width: 0,
                        pixel_height: 0,
                    })
                    .map_err(|e| e.to_string())?;
            }
            Session::Ssh { channel, .. } => {
                channel
                    .request_pty_size(cols.into(), rows.into(), None, None)
                    .map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

use ssh2::{Session, KeyboardInteractivePrompt, Prompt};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::Path;
use std::time::Duration;
use tauri::{AppHandle, Runtime, State};
use crate::pty::{PtyState, Session as PtySession, spawn_reader_thread};
use serde::{Deserialize, Serialize};

struct SimplePrompt {
    password: String,
}

impl KeyboardInteractivePrompt for SimplePrompt {
    fn prompt<'a>(
        &mut self,
        _username: &str,
        _instructions: &str,
        prompts: &[Prompt<'a>],
    ) -> Vec<String> {
        prompts.iter().map(|_| self.password.clone()).collect()
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileInfo {
    pub name: String,
    pub size: u64,
    pub is_dir: bool,
    pub modified: u64,
}

fn is_eagain(e: &ssh2::Error) -> bool {
    matches!(e.code(), ssh2::ErrorCode::Session(-37)) || matches!(e.code(), ssh2::ErrorCode::SFTP(-37))
}

#[tauri::command]
pub async fn sftp_list(
    id: String,
    path: String,
    state: State<'_, PtyState>,
) -> std::result::Result<Vec<FileInfo>, String> {
    let sessions = state.sessions.lock().await;
    if let Some(PtySession::Ssh { session, .. }) = sessions.get(&id) {
        let sftp = loop {
            match session.sftp() {
                Ok(s) => break s,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("SFTP error: {}", e)),
            }
        };
        
        let entries = loop {
            match sftp.readdir(Path::new(&path)) {
                Ok(e) => break e,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Read dir error: {}", e)),
            }
        };
        
        let mut files = Vec::new();
        for (path, stat) in entries {
            files.push(FileInfo {
                name: path.file_name().unwrap_or_default().to_string_lossy().to_string(),
                size: stat.size.unwrap_or(0),
                is_dir: stat.is_dir(),
                modified: stat.mtime.unwrap_or(0),
            });
        }
        Ok(files)
    } else {
        Err("Session not found or not an SSH session".to_string())
    }
}

#[tauri::command]
pub async fn sftp_remove(
    id: String,
    path: String,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let sessions = state.sessions.lock().await;
    if let Some(PtySession::Ssh { session, .. }) = sessions.get(&id) {
        let sftp = loop {
            match session.sftp() {
                Ok(s) => break s,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("SFTP error: {}", e)),
            }
        };
        
        let p = Path::new(&path);
        // Try to remove as file first, then as directory
        loop {
            match sftp.unlink(p) {
                Ok(_) => return Ok(()),
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(_) => break, // Try rmdir if unlink fails
            }
        }
        
        loop {
            match sftp.rmdir(p) {
                Ok(_) => return Ok(()),
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Remove error: {}", e)),
            }
        }
    } else {
        Err("Session not found".to_string())
    }
}

#[tauri::command]
pub async fn sftp_upload(
    id: String,
    path: String,
    data: Vec<u8>,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    let sessions = state.sessions.lock().await;
    if let Some(PtySession::Ssh { session, .. }) = sessions.get(&id) {
        let sftp = loop {
            match session.sftp() {
                Ok(s) => break s,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("SFTP error: {}", e)),
            }
        };
        
        let mut file = loop {
            match sftp.create(Path::new(&path)) {
                Ok(f) => break f,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Create file error: {}", e)),
            }
        };

        use std::io::Write;
        let mut pos = 0;
        while pos < data.len() {
            match file.write(&data[pos..]) {
                Ok(n) => {
                    if n == 0 {
                        return Err("Write returned 0 bytes".to_string());
                    }
                    pos += n;
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Write error: {}", e)),
            }
        }
        
        Ok(())
    } else {
        Err("Session not found".to_string())
    }
}

#[tauri::command]
pub async fn sftp_download(
    id: String,
    path: String,
    state: State<'_, PtyState>,
) -> std::result::Result<Vec<u8>, String> {
    let sessions = state.sessions.lock().await;
    if let Some(PtySession::Ssh { session, .. }) = sessions.get(&id) {
        let sftp = loop {
            match session.sftp() {
                Ok(s) => break s,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("SFTP error: {}", e)),
            }
        };
        
        let mut file = loop {
            match sftp.open(Path::new(&path)) {
                Ok(f) => break f,
                Err(e) if is_eagain(&e) => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Open file error: {}", e)),
            }
        };

        use std::io::Read;
        let mut buffer = Vec::new();
        let mut chunk = [0u8; 16384];
        loop {
            match file.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => buffer.extend_from_slice(&chunk[..n]),
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                    continue;
                }
                Err(e) => return Err(format!("Read error: {}", e)),
            }
        }
        
        Ok(buffer)
    } else {
        Err("Session not found".to_string())
    }
}

#[tauri::command]
pub async fn connect_ssh<R: Runtime>(
    id: String,
    host: String,
    port: u16,
    username: String,
    password: Option<String>,
    key_path: Option<String>,
    rows: u16,
    cols: u16,
    app_handle: AppHandle<R>,
    state: State<'_, PtyState>,
) -> std::result::Result<(), String> {
    println!("Connecting to {}:{} as {}", host, port, username);

    // Resolve hostname
    let addr = format!("{}:{}", host, port);
    let socket_addr = addr.to_socket_addrs()
        .map_err(|e| format!("Failed to resolve host: {}", e))?
        .next()
        .ok_or_else(|| "Could not resolve host".to_string())?;

    // Connect with timeout
    let tcp = TcpStream::connect_timeout(&socket_addr, Duration::from_secs(10))
        .map_err(|e| format!("Connection timeout: {}", e))?;
    
    let mut sess = Session::new().map_err(|e| format!("Failed to create SSH session: {}", e))?;
    sess.set_timeout(15000); // 15 seconds timeout for SSH operations
    sess.set_tcp_stream(tcp);
    sess.handshake().map_err(|e| format!("SSH handshake failed: {}", e))?;

    // Try authentication methods in order: Key, Password, Agent
    let mut authenticated = false;

    // 1. Try Private Key if provided
    if let Some(path) = key_path {
        if !path.is_empty() {
            println!("Trying key auth with {}", path);
            let key_path = Path::new(&path);
            if key_path.exists() {
                match sess.userauth_pubkey_file(&username, None, key_path, password.as_deref()) {
                    Ok(_) => {
                        authenticated = true;
                        println!("Authenticated with key");
                    },
                    Err(e) => println!("Key auth failed: {}", e),
                }
            } else {
                println!("Key file does not exist: {}", path);
            }
        }
    }

    // 2. Try Password if provided and not yet authenticated
    if !authenticated {
        if let Some(pwd) = password {
            if !pwd.is_empty() {
                println!("Trying password auth");
                match sess.userauth_password(&username, &pwd) {
                    Ok(_) => {
                        authenticated = true;
                        println!("Authenticated with password");
                    },
                    Err(e) => {
                        println!("Password auth failed, trying keyboard-interactive: {}", e);
                        let mut prompter = SimplePrompt { password: pwd.clone() };
                        match sess.userauth_keyboard_interactive(&username, &mut prompter) {
                            Ok(_) => {
                                authenticated = true;
                                println!("Authenticated with keyboard-interactive");
                            },
                            Err(e) => println!("Keyboard-interactive auth failed: {}", e),
                        }
                    }
                }
            }
        }
    }

    // 3. Try SSH Agent if not yet authenticated
    if !authenticated {
        println!("Trying agent auth");
        if let Ok(_) = sess.userauth_agent(&username) {
            authenticated = true;
            println!("Authenticated with agent");
        }
    }

    if !authenticated {
        return Err("Authentication failed: all methods exhausted".to_string());
    }

    println!("Authenticated successfully");
    
    // Set non-blocking after authentication but before channel operations
    // Actually, let's keep it blocking for setup, and only set non-blocking at the very end
    
    let mut channel = sess.channel_session().map_err(|e| format!("Failed to open channel: {}", e))?;
    channel.request_pty("xterm-256color", None, Some((cols.into(), rows.into(), 0, 0))).map_err(|e| format!("Failed to request PTY: {}", e))?;
    channel.shell().map_err(|e| format!("Failed to start shell: {}", e))?;

    let reader = channel.stream(0); // stdout
    
    // Set non-blocking here
    sess.set_blocking(false);
    
    // Store the channel and session in PtyState
    let session = PtySession::Ssh {
        channel,
        session: sess,
    };
    
    state.sessions.lock().await.insert(id.clone(), session);
    
    // Spawn reader thread for the SSH channel
    spawn_reader_thread(id, reader, app_handle, state.output_buffers.clone());

    println!("SSH session established");
    Ok(())
}

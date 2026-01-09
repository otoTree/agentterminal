use tauri::State;
use crate::pty::{PtyState, Session};
use crate::ssh::sftp_download;

#[tauri::command]
pub async fn agent_read_file(
    id: String,
    path: String,
    state: State<'_, PtyState>,
) -> std::result::Result<String, String> {
    let sessions = state.sessions.lock().await;
    if let Some(session) = sessions.get(&id) {
        match session {
            Session::Local { .. } => {
                std::fs::read_to_string(&path).map_err(|e| e.to_string())
            }
            Session::Ssh { .. } => {
                drop(sessions);
                let data = sftp_download(id, path, state).await?;
                String::from_utf8(data).map_err(|e| e.to_string())
            }
        }
    } else {
        std::fs::read_to_string(&path).map_err(|e| e.to_string())
    }
}

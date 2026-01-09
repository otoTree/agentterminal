mod pty;
mod connections;
mod ssh;
mod agent;

use pty::{PtyState, spawn_pty, write_pty, resize_pty, get_terminal_output, clear_terminal_output};
use ssh::{connect_ssh, sftp_list, sftp_remove, sftp_upload, sftp_download};
use agent::agent_read_file;
use connections::get_migrations;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PtyState::default())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:agent-terminal.db", get_migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            spawn_pty,
            write_pty,
            resize_pty,
            get_terminal_output,
            clear_terminal_output,
            connect_ssh,
            sftp_list,
            sftp_remove,
            sftp_upload,
            sftp_download,
            agent_read_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

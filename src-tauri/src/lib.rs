// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! kPaint's desktop shell: the window, file access for the page
//! (src/platform/tauri.ts calls these commands), and the connection to
//! Claude and other assistants (mcp.rs).

mod fonts;
mod fsops;
mod mcp;
mod mcp_json;
pub mod mcp_server;
mod print;
mod recovery;
mod updater;
mod windowdrag;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|_app| {
            // Windows: kPaint draws its own title bar (src/ui/TitleBar.tsx,
            // with the window buttons), so the system's goes. macOS keeps
            // its window buttons over the bar (titleBarStyle "Overlay").
            #[cfg(windows)]
            {
                use tauri::Manager;
                if let Some(w) = _app.get_webview_window("main") {
                    let _ = w.set_decorations(false);
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window closes the connection to Claude and takes
            // its endpoint file away.
            if let tauri::WindowEvent::Destroyed = event {
                if window.label() == "main" {
                    mcp::stop();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            fsops::read_text,
            fsops::write_text,
            fsops::exists,
            fsops::file_info,
            fsops::launch_args,
            fsops::opened_files,
            fsops::read_binary,
            fsops::write_binary,
            fsops::page_log,
            fsops::paint_objects,
            fsops::remove_object,
            fsops::user_data_dir,
            fsops::list_dir,
            fonts::pdf_fonts,
            fonts::letter_outlines,
            print::print_pdf,
            recovery::recovery_keep,
            recovery::recovery_clear,
            recovery::recovery_left,
            recovery::recovery_remove,
            windowdrag::start_window_drag,
            mcp::mcp_start,
            mcp::mcp_stop,
            mcp::mcp_status,
            mcp::mcp_respond,
            mcp::mcp_launch_command,
            mcp::mcp_host_context,
            mcp::mcp_write_atomic,
            mcp::mcp_path_kind,
            mcp::mcp_copy,
            mcp::mcp_which,
            mcp::mcp_run,
            updater::update_check,
            updater::update_build,
            updater::update_restart,
        ])
        .build(tauri::generate_context!())
        .expect("error while running kPaint")
        .run(|_app, _event| {
            // macOS hands over a drawing double-clicked in Finder as an
            // event, at the start or while the app runs, not as an argument.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                use tauri::Emitter;
                fsops::add_opened(urls.iter().filter_map(|u| u.to_file_path().ok()));
                let _ = _app.emit("open-files", ());
            }
        });
}

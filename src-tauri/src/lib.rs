// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! kPaint's desktop shell: the window, and file access for the page
//! (src/platform/tauri.ts calls these commands).

mod fsops;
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
            windowdrag::start_window_drag,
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

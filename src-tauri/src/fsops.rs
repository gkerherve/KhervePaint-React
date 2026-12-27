// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! Reading and writing drawings. A save writes a temporary file beside the
//! target and renames it over, so a crash mid-save never leaves half a file.
//! The file commands are async (off the main thread): macOS asks the user
//! before an app first reads Documents or Desktop, and a command waiting
//! for that answer on the main thread would freeze the window.

use std::fs;
use std::path::Path;

#[tauri::command]
pub async fn read_text(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("{path}: {e}"))
}

#[tauri::command]
pub async fn write_text(path: String, text: String) -> Result<(), String> {
    let target = Path::new(&path);
    let name = target
        .file_name()
        .ok_or_else(|| format!("{path}: not a file path"))?
        .to_string_lossy()
        .to_string();
    let tmp = target.with_file_name(format!(".{name}.kpaint-tmp"));
    fs::write(&tmp, text.as_bytes()).map_err(|e| format!("{path}: {e}"))?;
    fs::rename(&tmp, target).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("{path}: {e}")
    })
}

#[tauri::command]
pub async fn exists(path: String) -> bool {
    Path::new(&path).exists()
}

/// For the recent-files lists: whether the file is still there, and when it
/// was last changed (milliseconds since 1970), as the start page shows.
#[derive(serde::Serialize)]
pub struct FileInfo {
    exists: bool,
    modified: Option<f64>,
}

#[tauri::command]
pub async fn file_info(path: String) -> FileInfo {
    match fs::metadata(&path) {
        Ok(m) => FileInfo {
            exists: true,
            modified: m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as f64),
        },
        Err(_) => FileInfo { exists: false, modified: None },
    }
}

/// The command line: a .kpaint given to the app opens at start.
#[tauri::command]
pub fn launch_args() -> Vec<String> {
    std::env::args().skip(1).collect()
}

static OPENED: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

/// Files macOS asked the app to open, kept until the page takes them.
#[cfg(target_os = "macos")]
pub fn add_opened(paths: impl Iterator<Item = std::path::PathBuf>) {
    if let Ok(mut l) = OPENED.lock() {
        l.extend(paths.map(|p| p.to_string_lossy().into_owned()));
    }
}

/// Those files, handed over once.
#[tauri::command]
pub fn opened_files() -> Vec<String> {
    OPENED.lock().map(|mut l| std::mem::take(&mut *l)).unwrap_or_default()
}

/// A file's bytes, sent to the page as raw IPC (an ArrayBuffer), not JSON.
/// Async, so it runs off the main thread: a first read in a folder macOS
/// guards (Documents, Desktop) waits for the user's permission, and on the
/// main thread that wait would freeze the window.
#[tauri::command]
pub async fn read_binary(path: String) -> Result<tauri::ipc::Response, String> {
    fs::read(&path)
        .map(tauri::ipc::Response::new)
        .map_err(|e| format!("{path}: {e}"))
}

/// Write the raw request body to the path in the `path` header
/// (percent-encoded), atomically like write_text; folders are made.
#[tauri::command]
pub async fn write_binary(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("write_binary: expected raw bytes".into());
    };
    let path = request
        .headers()
        .get("path")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .ok_or("write_binary: no path")?;
    let target = Path::new(&path);
    if let Some(dir) = target.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("{path}: {e}"))?;
    }
    let name = target
        .file_name()
        .ok_or_else(|| format!("{path}: not a file path"))?
        .to_string_lossy()
        .to_string();
    let tmp = target.with_file_name(format!(".{name}.kpaint-tmp"));
    fs::write(&tmp, data).map_err(|e| format!("{path}: {e}"))?;
    fs::rename(&tmp, target).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("{path}: {e}")
    })
}

pub fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The page's errors and notes, appended to kpaint-page.log in the temp
/// folder: a desktop build has no console to read them in.
#[tauri::command]
pub fn page_log(line: String) {
    use std::io::Write;
    let path = std::env::temp_dir().join("kpaint-page.log");
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let t = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let _ = writeln!(f, "{t} {line}");
    }
}

/// KhervePaint's reusable-object library (paintlibrary.py): the folder its
/// `library.objects_dir()` uses — `KHERVEPAINT_OBJECTS_DIR`, else the
/// KhervePaint app-data folder — and every `.svg` under it, sorted.
#[derive(serde::Serialize)]
pub struct PaintObjects {
    dir: String,
    files: Vec<String>,
}

/// The per-user app-data folder the Kherve apps keep their files in:
/// %APPDATA%, ~/Library/Application Support, or the XDG data folder.
fn data_base() -> std::path::PathBuf {
    let home = std::env::var("HOME").or_else(|_| std::env::var("USERPROFILE")).unwrap_or_default();
    if cfg!(target_os = "windows") {
        std::env::var("APPDATA").map(Into::into).unwrap_or_else(|_| Path::new(&home).join("AppData/Roaming"))
    } else if cfg!(target_os = "macos") {
        Path::new(&home).join("Library/Application Support")
    } else {
        std::env::var("XDG_DATA_HOME").map(Into::into).unwrap_or_else(|_| Path::new(&home).join(".local/share"))
    }
}

fn paint_objects_dir() -> std::path::PathBuf {
    if let Ok(d) = std::env::var("KHERVEPAINT_OBJECTS_DIR") {
        if !d.is_empty() {
            return d.into();
        }
    }
    data_base().join("KhervePaint").join("objects")
}

/// That folder (KherveRef keeps its libraries.json under it).
#[tauri::command]
pub fn user_data_dir() -> String {
    data_base().to_string_lossy().to_string()
}

/// The files directly in *path* with extension *ext* (no dot, any case),
/// full paths sorted by file name; none when it is not a folder.
#[tauri::command]
pub async fn list_dir(path: String, ext: String) -> Vec<String> {
    let Ok(rd) = fs::read_dir(&path) else { return Vec::new() };
    let mut out: Vec<(String, String)> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file() && p.extension().is_some_and(|x| x.to_string_lossy().eq_ignore_ascii_case(&ext)))
        .map(|p| (p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), p.to_string_lossy().to_string()))
        .collect();
    out.sort();
    out.into_iter().map(|(_, p)| p).collect()
}

fn svgs_under(dir: &Path, out: &mut Vec<String>, depth: u32) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() && depth < 6 {
            svgs_under(&p, out, depth + 1);
        } else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("svg")) {
            out.push(p.to_string_lossy().to_string());
        }
    }
}

#[tauri::command]
pub async fn paint_objects() -> PaintObjects {
    let dir = paint_objects_dir();
    let mut files = Vec::new();
    svgs_under(&dir, &mut files, 0);
    files.sort_by_key(|f| f.to_lowercase());
    PaintObjects { dir: dir.to_string_lossy().to_string(), files }
}

/// Move one saved object out of the library: to a `.deleted` folder beside
/// it, so a slip can be undone by hand.
#[tauri::command]
pub async fn remove_object(path: String) -> Result<(), String> {
    let dir = paint_objects_dir();
    let p = Path::new(&path);
    if !p.starts_with(&dir) || path.contains("..") {
        return Err(format!("{path}: not in the objects folder"));
    }
    let bin = dir.with_file_name("deleted objects");
    fs::create_dir_all(&bin).map_err(|e| e.to_string())?;
    let name = p.file_name().ok_or("no file name")?;
    fs::rename(p, bin.join(name)).map_err(|e| format!("{path}: {e}"))
}

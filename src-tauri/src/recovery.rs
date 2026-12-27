// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! The copy of an unsaved drawing (src/app/recovery.ts), for the next start
//! if kPaint stops before it is saved. Each running kPaint has its own file
//! and holds a lock on the one beside it; the system lets go of the lock when
//! the program ends, however it ends, so a free lock means a copy left over.

use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::mcp_server::state_dir;

static MINE: Mutex<Option<(PathBuf, File)>> = Mutex::new(None);

fn folder() -> PathBuf {
    state_dir().join("recovery")
}

fn open_lock(path: &Path) -> std::io::Result<File> {
    File::options().create(true).truncate(false).write(true).open(path)
}

fn keep(dir: &Path, mine: &mut Option<(PathBuf, File)>, text: &str) -> std::io::Result<()> {
    if mine.is_none() {
        fs::create_dir_all(dir)?;
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis());
        let base = dir.join(format!("{now}-{}", std::process::id()));
        let lock = open_lock(&base.with_extension("lock"))?;
        lock.try_lock()?;
        *mine = Some((base, lock));
    }
    let base = &mine.as_ref().unwrap().0;
    // Written beside, then moved: a crash while writing leaves the last copy.
    let part = base.with_extension("part");
    fs::write(&part, text)?;
    fs::rename(&part, base.with_extension("json"))
}

fn left(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == "json"))
        .filter(|p| open_lock(&p.with_extension("lock")).is_ok_and(|f| f.try_lock().is_ok()))
        .collect();
    out.sort();
    out.reverse();
    out
}

fn remove(base: &Path) {
    for ext in ["json", "part", "lock"] {
        let _ = fs::remove_file(base.with_extension(ext));
    }
}

/// Keep *text* as this window's unsaved drawing.
#[tauri::command]
pub async fn recovery_keep(text: String) -> Result<(), String> {
    keep(&folder(), &mut MINE.lock().unwrap(), &text).map_err(|e| e.to_string())
}

/// The drawing is saved, or was given up: no copy.
#[tauri::command]
pub async fn recovery_clear() {
    if let Some((base, lock)) = MINE.lock().unwrap().take() {
        drop(lock);
        remove(&base);
    }
}

/// The copies programs no longer running left, newest first: (file, text).
#[tauri::command]
pub async fn recovery_left() -> Vec<(String, String)> {
    left(&folder()).into_iter().filter_map(|p| Some((p.file_name()?.to_str()?.to_string(), fs::read_to_string(&p).ok()?))).collect()
}

/// Remove a left copy, by the name `recovery_left` gave.
#[tauri::command]
pub async fn recovery_remove(name: String) {
    let dir = folder();
    if let Some(p) = left(&dir).into_iter().find(|p| p.file_name().is_some_and(|n| n == name.as_str())) {
        remove(&p);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_copy_shows_once_its_program_is_gone() {
        let dir = std::env::temp_dir().join(format!("kpaint-recovery-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let mut mine = None;
        keep(&dir, &mut mine, "one").unwrap();
        keep(&dir, &mut mine, "two").unwrap();
        assert!(left(&dir).is_empty(), "still running");
        drop(mine);
        // Another test starting a program at this moment holds the lock on
        // for an instant.
        let found = (0..100).map(|_| { std::thread::sleep(std::time::Duration::from_millis(20)); left(&dir) }).find(|l| !l.is_empty()).unwrap();
        assert_eq!(fs::read_to_string(&found[0]).unwrap(), "two");
        remove(&found[0]);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 0);
        let _ = fs::remove_dir_all(&dir);
    }
}

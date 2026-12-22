// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! Updates. A copy built from its source folder (the way kPaint is started
//! on its author's computers) looks at the newest version on GitHub with git,
//! and brings itself up to date: pull, build, start again. Any other copy
//! looks at the published releases from the page (src/app/updates.ts).
//! KHERVEPAINT_NO_UPDATE=1 turns it all off.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::Emitter;

#[derive(Serialize, Default, Debug)]
pub struct Found {
    /// "source", "release" (look at the releases) or "off".
    kind: &'static str,
    /// The version there is, 0 when it could not be told.
    version: u32,
    /// What changed since this one, newest first.
    changes: Vec<String>,
}

/// The source folder, when the running app is the one built inside it.
fn source_of(exe: &Path) -> Option<PathBuf> {
    let root = exe.ancestors().find(|p| p.ends_with("src-tauri/target/release"))?.ancestors().nth(3)?;
    (root.join(".git").exists() && root.join("package.json").is_file()).then(|| root.to_path_buf())
}

fn source() -> Option<PathBuf> {
    source_of(&std::env::current_exe().ok()?.canonicalize().ok()?)
}

/// An app started from Finder has a bare PATH: add where the tools live.
fn tool(name: &str, dir: &Path) -> Command {
    let mut path: Vec<PathBuf> = std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()).collect();
    if let Some(home) = std::env::var_os("HOME").map(PathBuf::from) {
        path.push(home.join(".cargo/bin"));
        if let Ok(all) = std::fs::read_dir(home.join(".rustup/toolchains")) {
            path.extend(all.flatten().map(|d| d.path().join("bin")));
        }
    }
    path.extend(["/opt/homebrew/opt/rustup/bin", "/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
    let mut c = if cfg!(windows) && name != "git" {
        let mut c = Command::new("cmd");
        c.args(["/C", name]);
        c
    } else {
        Command::new(name)
    };
    c.current_dir(dir).stdin(Stdio::null()).env("GIT_TERMINAL_PROMPT", "0").env("PATH", std::env::join_paths(path).unwrap_or_default());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // no console window
    }
    c
}

fn run(name: &str, args: &[&str], dir: &Path) -> Result<String, String> {
    let out = tool(name, dir).args(args).output().map_err(|e| format!("{name}: {e}"))?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).trim().to_string());
    }
    let text = format!("{}\n{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    Err(lines[lines.len().saturating_sub(12)..].join("\n"))
}

fn version_in(package: &str) -> u32 {
    serde_json::from_str::<serde_json::Value>(package).ok()
        .and_then(|v| v["version"].as_str()?.split('.').next()?.parse().ok()).unwrap_or(0)
}

fn check(root: &Path, have: u32) -> Result<Found, String> {
    run("git", &["fetch", "--quiet"], root)?;
    let version = version_in(&run("git", &["show", "@{upstream}:package.json"], root)?);
    let mut changes = Vec::new();
    if version > have {
        let n = (version - have).min(40).to_string();
        changes = run("git", &["log", "--format=%s", "-n", &n, "@{upstream}"], root)?.lines().map(String::from).collect();
    }
    Ok(Found { kind: "source", version, changes })
}

#[tauri::command(async)]
pub fn update_check(have: u32) -> Result<Found, String> {
    if std::env::var_os("KHERVEPAINT_NO_UPDATE").is_some_and(|v| !v.is_empty()) || cfg!(debug_assertions) {
        return Ok(Found { kind: "off", ..Default::default() });
    }
    match source() {
        Some(root) => check(&root, have),
        None => Ok(Found { kind: "release", ..Default::default() }),
    }
}

/// Pull and build the new version over this one; it runs from the next start.
#[tauri::command(async)]
pub fn update_build(app: tauri::AppHandle) -> Result<(), String> {
    let root = source().ok_or("This copy was not built from its source folder.")?;
    let say = |t: &str| { let _ = app.emit("update-progress", t); };
    say("Getting the new version…");
    let before = run("git", &["rev-parse", "HEAD"], &root)?;
    run("git", &["pull", "--ff-only", "--quiet"], &root)?;
    let after = run("git", &["rev-parse", "HEAD"], &root)?;
    let changed = run("git", &["diff", "--name-only", &before, &after], &root)?;
    if !root.join("node_modules").is_dir() || changed.lines().any(|l| l == "package-lock.json") {
        say("Getting its parts…");
        run("npm", &["install"], &root)?;
    }
    say("Building it (a minute or two)…");
    let kind: &[&str] = if cfg!(target_os = "macos") { &["tauri", "build", "--bundles", "app", "--no-sign"] } else { &["tauri", "build", "--no-bundle"] };
    run("npx", kind, &root)?;
    // The launcher reads this to know the build is the newest.
    let _ = std::fs::write(root.join("src-tauri/target/release/built-commit"), after);
    Ok(())
}

#[tauri::command]
pub fn update_restart(app: tauri::AppHandle) {
    crate::mcp::stop();
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn commit(dir: &Path, n: u32) {
        std::fs::write(dir.join("package.json"), format!("{{\"version\": \"{n}.0.0\"}}")).unwrap();
        run("git", &["add", "-A"], dir).unwrap();
        run("git", &["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", &format!("v{n}: feat: thing {n}")], dir).unwrap();
    }

    #[test]
    fn sees_new_versions_and_only_from_its_own_folder() {
        let tmp = std::env::temp_dir().join(format!("kpaint-update-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let (there, here) = (tmp.join("there"), tmp.join("here"));
        std::fs::create_dir_all(&there).unwrap();
        run("git", &["init", "-q", "-b", "dev"], &there).unwrap();
        commit(&there, 10);
        run("git", &["clone", "-q", there.to_str().unwrap(), here.to_str().unwrap()], &tmp).unwrap();
        assert!(check(&here, 10).unwrap().changes.is_empty());
        commit(&there, 11);
        commit(&there, 12);
        let f = check(&here, 10).unwrap();
        assert_eq!((f.version, f.changes), (12, vec!["v12: feat: thing 12".to_string(), "v11: feat: thing 11".to_string()]));
        // A copy newer than GitHub has nothing to get.
        assert!(check(&here, 13).unwrap().changes.is_empty());
        let exe = here.join("src-tauri/target/release/bundle/macos/kPaint.app/Contents/MacOS/kpaint");
        assert_eq!(source_of(&exe), Some(here.clone()));
        assert_eq!(source_of(Path::new("/Applications/kPaint.app/Contents/MacOS/kpaint")), None);
        assert!(run("git", &["no-such-thing"], &here).unwrap_err().contains("no-such-thing"));
        std::fs::remove_dir_all(&tmp).unwrap();
    }
}

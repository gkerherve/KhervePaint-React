// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

// Prevents an additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `khervepaint --mcp-server`: the stdio MCP server Claude and the other
    // assistants launch. It relays to the running app's bridge and never
    // opens a window.
    if std::env::args().skip(1).any(|a| a == "--mcp-server") {
        std::process::exit(khervepaint_lib::mcp_server::main());
    }
    khervepaint_lib::run();
}

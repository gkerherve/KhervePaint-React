// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! The letters of a PDF (src/core/paint/paintPdf.ts): each character found in
//! the computer's fonts, in the drawing's own font or in one that has it, and
//! those glyphs alone cut out of the font files, to be put in the document.

use std::collections::BTreeMap;
use std::sync::OnceLock;

use fontdb::{Database, Family, Query, Stretch, Style, Weight, ID};
use subsetter::GlyphRemapper;
use ttf_parser::{Face, OutlineBuilder, Permissions, Tag};

#[derive(serde::Deserialize)]
pub struct Want {
    family: String,
    bold: bool,
    italic: bool,
    text: String,
}

/// Lengths are in thousandths of the letter size.
#[derive(serde::Serialize)]
pub struct FaceOut {
    name: String,
    bold: bool,
    italic: bool,
    cff: bool,
    ascent: f32,
    descent: f32,
    cap: f32,
    angle: f32,
    bbox: [f32; 4],
    data: Vec<u8>,
}

#[derive(serde::Serialize)]
pub struct Found {
    faces: Vec<FaceOut>,
    /// For each text asked for: character -> (face, glyph, advance).
    glyphs: Vec<BTreeMap<char, (usize, u16, f32)>>,
}

fn database() -> &'static Database {
    static DB: OnceLock<Database> = OnceLock::new();
    DB.get_or_init(|| {
        let mut db = Database::new();
        db.load_system_fonts();
        db
    })
}

/// Where a character is looked for when its own font lacks it.
const SANS: &[&str] = &[
    "Helvetica", "Arial", "Helvetica Neue", "Segoe UI", "Liberation Sans", "DejaVu Sans", "Lucida Grande", "Arial Unicode MS",
    "Segoe UI Symbol", "Cambria Math", "STIX Two Math", "Apple Symbols", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB",
    "Heiti SC", "STHeiti", "SimSun", "Noto Sans CJK SC",
];
const SERIF: &[&str] = &["Times New Roman", "Times", "STIX Two Text", "Cambria", "Liberation Serif", "Songti SC", "SimSun"];
const MONO: &[&str] = &["Courier New", "Courier", "Menlo", "Consolas", "Liberation Mono"];

struct Ink(bool);
impl OutlineBuilder for Ink {
    fn move_to(&mut self, _: f32, _: f32) { self.0 = true }
    fn line_to(&mut self, _: f32, _: f32) {}
    fn quad_to(&mut self, _: f32, _: f32, _: f32, _: f32) {}
    fn curve_to(&mut self, _: f32, _: f32, _: f32, _: f32, _: f32, _: f32) {}
    fn close(&mut self) {}
}

/// The glyph and advance of *c* in a face that may go in a document and
/// draws it with outlines (a colour picture font does not).
fn glyph(db: &Database, id: ID, c: char) -> Option<(u16, f32)> {
    db.with_face_data(id, |data, index| {
        let face = Face::parse(data, index).ok()?;
        if face.permissions() == Some(Permissions::Restricted) {
            return None;
        }
        let g = face.glyph_index(c).filter(|g| g.0 != 0)?;
        let mut ink = Ink(false);
        face.outline_glyph(g, &mut ink);
        if !ink.0 && !c.is_whitespace() {
            return None;
        }
        Some((g.0, face.glyph_hor_advance(g).unwrap_or(0) as f32 * 1000.0 / face.units_per_em() as f32))
    })
    .flatten()
}

fn candidates(db: &Database, w: &Want) -> Vec<ID> {
    let own: Vec<&str> = w.family.split(',').map(|f| f.trim().trim_matches(['"', '\''])).collect();
    let low = w.family.to_lowercase();
    let near = if ["courier", "mono", "consol", "menlo"].iter().any(|k| low.contains(k)) {
        MONO
    } else if !low.contains("sans") && ["times", "georgia", "serif", "garamond", "palatino", "cambria"].iter().any(|k| low.contains(k)) {
        SERIF
    } else {
        &[]
    };
    let (weight, style) = (if w.bold { Weight::BOLD } else { Weight::NORMAL }, if w.italic { Style::Italic } else { Style::Normal });
    let mut out = Vec::new();
    for name in own.iter().chain(near).chain(SANS) {
        if let Some(id) = db.query(&Query { families: &[Family::Name(name)], weight, stretch: Stretch::Normal, style }) {
            if !out.contains(&id) {
                out.push(id);
            }
        }
    }
    out
}

fn face_out(db: &Database, id: ID, used: &GlyphRemapper) -> Option<FaceOut> {
    let info = db.face(id)?;
    db.with_face_data(id, |data, index| {
        let face = Face::parse(data, index).ok()?;
        let cut = subsetter::subset(data, index, used).ok()?;
        // A PDF takes the CFF table alone, or a whole TrueType file.
        let cff = ttf_parser::RawFace::parse(&cut, 0).ok().and_then(|r| r.table(Tag::from_bytes(b"CFF ")).map(<[u8]>::to_vec));
        let k = 1000.0 / face.units_per_em() as f32;
        let b = face.global_bounding_box();
        Some(FaceOut {
            name: info.post_script_name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect(),
            bold: info.weight >= Weight::SEMIBOLD,
            italic: info.style != Style::Normal,
            cff: cff.is_some(),
            ascent: face.ascender() as f32 * k,
            descent: face.descender() as f32 * k,
            cap: face.capital_height().unwrap_or(face.ascender()) as f32 * k,
            angle: face.italic_angle(),
            bbox: [b.x_min, b.y_min, b.x_max, b.y_max].map(|v| v as f32 * k),
            data: cff.unwrap_or(cut),
        })
    })
    .flatten()
}

fn find(db: &Database, wants: &[Want]) -> Found {
    let mut ids: Vec<ID> = Vec::new();
    let mut used: Vec<GlyphRemapper> = Vec::new();
    let mut glyphs = Vec::new();
    for w in wants {
        let near = candidates(db, w);
        let mut map = BTreeMap::new();
        for c in w.text.chars() {
            if map.contains_key(&c) || c.is_control() {
                continue;
            }
            let everywhere = || db.faces().map(|f| f.id).filter(|id| !near.contains(id));
            let hit = near.iter().copied().chain(everywhere()).find_map(|id| glyph(db, id, c).map(|g| (id, g)));
            if let Some((id, (g, advance))) = hit {
                let i = ids.iter().position(|x| *x == id).unwrap_or_else(|| {
                    ids.push(id);
                    used.push(GlyphRemapper::new());
                    ids.len() - 1
                });
                map.insert(c, (i, used[i].remap(g), advance));
            }
        }
        glyphs.push(map);
    }
    // A font that cannot be cut keeps its place, empty: its letters count
    // as not found.
    let mut faces = Vec::new();
    let mut place = Vec::new();
    for (id, u) in ids.iter().zip(&used) {
        let f = face_out(db, *id, u);
        place.push(f.is_some().then_some(faces.len()));
        faces.extend(f);
    }
    for map in &mut glyphs {
        map.retain(|_, g| place[g.0].map(|i| g.0 = i).is_some());
    }
    Found { faces, glyphs }
}

#[tauri::command]
pub async fn pdf_fonts(wants: Vec<Want>) -> Found {
    find(database(), &wants)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_and_cuts_the_letters_of_a_figure() {
        let want = |family: &str, bold, italic, text: &str| Want { family: family.into(), bold, italic, text: text.into() };
        let wants = [want("Helvetica", false, false, "CO₂ 10⁻¹⁰ λ Δ µ → Å"), want("Times New Roman", true, true, "α = 2"), want("No Such Font", false, false, "Ab")];
        let got = find(database(), &wants);
        for (w, map) in wants.iter().zip(&got.glyphs) {
            for c in w.text.chars() {
                let (face, g, advance) = *map.get(&c).unwrap_or_else(|| panic!("no {c}"));
                assert!(face < got.faces.len() && g > 0 && advance > 0.0, "{c}");
            }
        }
        for f in &got.faces {
            assert!(!f.data.is_empty() && f.data.len() < 200_000, "{} {}", f.name, f.data.len());
        }
    }
}

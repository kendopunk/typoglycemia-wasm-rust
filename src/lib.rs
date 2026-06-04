use wasm_bindgen::prelude::*;

// ---------------------------------------------------------------------------
// JS bindings
// ---------------------------------------------------------------------------

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console)]
    fn log(s: &str);
}

// ---------------------------------------------------------------------------
// Exported WASM functions
// ---------------------------------------------------------------------------

/// Scramble `text` with the standard typoglycemia algorithm:
/// first and last characters of each word stay in place; interior
/// characters are shuffled randomly.
#[wasm_bindgen]
pub fn convert_typoglycemia(text: &str) -> String {
    typoglycemia::typoglycemia(text)
}

/// Scramble `text` with typoglycemia **plus** leet-speak substitutions.
///
/// `level` must be 1, 2 or 3 (1 = most human-readable, 3 = most replaced).
#[wasm_bindgen]
pub fn convert_leet(text: &str, level: u8) -> String {
    typoglycemia::typoglycemia_leet(text, level)
}

/// Return the Unicode emoji character that represents the conversion mode.
///
/// Uses the `emojis` crate to look up emojis by their GitHub shortcode so
/// that the mapping is data-driven rather than hard-coded strings.
#[wasm_bindgen]
pub fn mode_emoji(mode: &str) -> String {
    let shortcode = match mode {
        "typoglycemia" => "twisted_rightwards_arrows", // 🔀
        "leet1" => "one",                              // 1️⃣
        "leet2" => "two",                              // 2️⃣
        "leet3" => "three",                            // 3️⃣
        _ => "sparkles",                               // ✨
    };

    emojis::get_by_shortcode(shortcode)
        .map(|e| e.as_str().to_string())
        .unwrap_or_else(|| String::from("✨"))
}

/// Search for emojis whose shortcode starts with `prefix`.
///
/// Returns a JSON array of up to 10 matches, e.g.:
/// `[{"emoji":"🐕","shortcode":"dog"},{"emoji":"🍩","shortcode":"doughnut"}]`
///
/// Returns `"[]"` for an empty prefix.
#[wasm_bindgen]
pub fn search_emojis_by_prefix(prefix: &str) -> String {
    if prefix.is_empty() {
        return String::from("[]");
    }
    let matches: Vec<String> = emojis::iter()
        .filter_map(|e| {
            e.shortcode().filter(|sc| sc.starts_with(prefix)).map(|sc| {
                // shortcodes only contain [A-Za-z0-9_] — no JSON escaping needed
                format!("{{\"emoji\":\"{}\",\"shortcode\":\"{}\"}}", e.as_str(), sc)
            })
        })
        .take(10)
        .collect();
    format!("[{}]", matches.join(","))
}

use wasm_bindgen::prelude::*;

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
/// `level` should be 1, 2 or 3 (1 = most human-readable, 3 = most replaced).
/// Out-of-range values are clamped to that range.
#[wasm_bindgen]
pub fn convert_leet(text: &str, level: u8) -> String {
    typoglycemia::typoglycemia_leet(text, level.clamp(1, 3))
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

/// Search for emojis with a shortcode that starts with `prefix`
/// (case-insensitive). Every shortcode of an emoji is checked, including
/// aliases, so `"poop"` finds 💩 even though its primary shortcode is
/// `"hankey"`.
///
/// Returns a JSON array of up to 10 matches, e.g.:
/// `[{"emoji":"🐶","shortcode":"dog"},{"emoji":"🐕","shortcode":"dog2"}]`
///
/// Returns `"[]"` for an empty prefix.
#[wasm_bindgen]
pub fn search_emojis_by_prefix(prefix: &str) -> String {
    let prefix = prefix.to_lowercase();
    if prefix.is_empty() {
        return String::from("[]");
    }
    let matches: Vec<String> = emojis::iter()
        .flat_map(|e| {
            let prefix = &prefix;
            e.shortcodes()
                .filter(move |sc| sc.starts_with(prefix.as_str()))
                .map(move |sc| (e, sc))
        })
        .take(10)
        .map(|(e, sc)| {
            // gemoji shortcodes only contain [a-z0-9_+-] and emoji contain no
            // quotes or backslashes, so no JSON escaping is needed.
            debug_assert!(!sc.contains(['"', '\\']));
            format!("{{\"emoji\":\"{}\",\"shortcode\":\"{}\"}}", e.as_str(), sc)
        })
        .collect();
    format!("[{}]", matches.join(","))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_prefix_returns_empty_array() {
        assert_eq!(search_emojis_by_prefix(""), "[]");
    }

    #[test]
    fn prefix_search_is_case_insensitive() {
        assert_eq!(search_emojis_by_prefix("DOG"), search_emojis_by_prefix("dog"));
        assert!(search_emojis_by_prefix("Dog").contains("\"shortcode\":\"dog\""));
    }

    #[test]
    fn prefix_search_matches_aliases() {
        // 💩 has shortcodes "hankey", "poop" and "shit"; only "hankey" is
        // returned by Emoji::shortcode().
        assert!(search_emojis_by_prefix("hankey").contains("💩"));
        assert!(search_emojis_by_prefix("poop").contains("💩"));
        // 💥 is "boom" first, "collision" second
        assert!(search_emojis_by_prefix("collis").contains("💥"));
    }

    #[test]
    fn prefix_search_handles_plus_and_hyphen() {
        assert!(search_emojis_by_prefix("+1").contains("\"shortcode\":\"+1\""));
        assert!(search_emojis_by_prefix("t-r").contains("\"shortcode\":\"t-rex\""));
    }

    #[test]
    fn prefix_search_caps_results_at_ten() {
        assert!(search_emojis_by_prefix("a").matches("\"emoji\"").count() <= 10);
    }

    #[test]
    fn mode_emoji_resolves_every_mode() {
        assert_eq!(mode_emoji("typoglycemia"), "🔀");
        assert_eq!(mode_emoji("leet1"), "1️⃣");
        assert_eq!(mode_emoji("unknown"), "✨");
    }

    #[test]
    fn convert_leet_clamps_level() {
        // Level 0 behaves like level 1, 9 like level 3 ('b' -> '8' only at 2+).
        assert!(!convert_leet("bb", 0).contains('8'));
        assert_eq!(convert_leet("bb", 9), "88");
    }
}

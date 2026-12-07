//! Robot mode's output: `am robot` encodes its JSON reply as TOON with the `toon` crate (tru), the
//! same call output.rs and robot_commands.rs make.
use serde_json::{Value, json};

use crate::field;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "toon" => encode(request),
        _ => Err(format!("unknown robot op {name:?}")),
    }
}

/// `value` is any JSON value; the reply carries it as TOON and as the two JSON forms it replaces.
fn encode(request: &Value) -> Result<Value, String> {
    let value = field(request, "value")?;
    let compact = serde_json::to_string(value).map_err(|e| e.to_string())?;
    let pretty = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    let toon = toon::json_to_toon(&compact).map_err(|e| format!("toon: {e}"))?;
    Ok(json!({
        "toon": toon,
        "json": pretty,
        "compact": compact,
        "tokens": { "json": estimate_tokens(&pretty), "compact": estimate_tokens(&compact), "toon": estimate_tokens(&toon) },
    }))
}

/// The estimate `toon --stats` prints (tru 0.2, src/cli/mod.rs, private there, so copied here):
/// non-whitespace characters over four, and never fewer than the word count.
fn estimate_tokens(text: &str) -> usize {
    let char_estimate = text.chars().filter(|c| !c.is_whitespace()).count() / 4;
    let word_estimate = text.split_whitespace().count();
    char_estimate.max(word_estimate).max(1)
}

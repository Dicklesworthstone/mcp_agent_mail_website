//! Share and export: the scrubber's text pass (share's scrub.rs), which every exported message body
//! and subject goes through before a bundle leaves the machine.
use serde_json::{Value, json};

use crate::str_field;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "scrub" => scrub(request),
        _ => Err(format!("unknown share op {name:?}")),
    }
}

fn scrub(request: &Value) -> Result<Value, String> {
    let text = str_field(request, "text")?;
    if text.len() > 64 * 1024 {
        return Err("at most 64 KiB of text per request".into());
    }
    let (scrubbed, count) = crate::scrub::scan(text);
    Ok(json!({ "text": scrubbed, "redactions": count }))
}

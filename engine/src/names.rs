//! Agent identities (core's models.rs): the names `register_agent` hands out and the checks it runs
//! on a name an agent asks for.
use serde_json::{Value, json};

use crate::models::{
    VALID_ADJECTIVES, VALID_NOUNS, detect_agent_name_mistake, generate_agent_name, is_reserved_operator_agent_name,
    is_valid_agent_name, normalize_agent_name,
};
use crate::str_field;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "generate" => generate(request),
        "check" => check(request),
        _ => Err(format!("unknown names op {name:?}")),
    }
}

fn generate(request: &Value) -> Result<Value, String> {
    let count = request.get("count").and_then(Value::as_u64).unwrap_or(1).clamp(1, 64) as usize;
    let names: Vec<String> = (0..count).map(|_| generate_agent_name()).collect();
    Ok(json!({
        "names": names,
        "adjectives": VALID_ADJECTIVES.len(),
        "nouns": VALID_NOUNS.len(),
    }))
}

fn check(request: &Value) -> Result<Value, String> {
    let value = str_field(request, "value")?;
    let mistake = detect_agent_name_mistake(value).map(|(kind, message)| json!({ "kind": kind, "message": message }));
    Ok(json!({
        "valid": is_valid_agent_name(value),
        "normalized": normalize_agent_name(value),
        "reserved": is_reserved_operator_agent_name(value),
        "mistake": mistake,
    }))
}

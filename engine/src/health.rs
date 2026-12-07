//! The per-agent report card (core's agent_health.rs), the one `am robot agents --health` and the
//! console's Agents screen show.
use serde_json::{Value, json};

use crate::agent_health::{AgentHealthInputs, compute_agent_health};
use crate::field;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "grade" => grade(request),
        _ => Err(format!("unknown health op {name:?}")),
    }
}

/// `inputs` is one `AgentHealthInputs` or a list of them.
fn grade(request: &Value) -> Result<Value, String> {
    let inputs = field(request, "inputs")?;
    let list: Vec<AgentHealthInputs> = if inputs.is_array() {
        serde_json::from_value(inputs.clone())
    } else {
        serde_json::from_value(inputs.clone()).map(|one| vec![one])
    }
    .map_err(|e| format!("inputs: {e}"))?;
    if list.len() > crate::claims::MAX_ITEMS {
        return Err(format!("at most {} agents per request", crate::claims::MAX_ITEMS));
    }
    let cards: Vec<Value> = list
        .iter()
        .map(|i| serde_json::to_value(compute_agent_health(i)).unwrap_or(Value::Null))
        .collect();
    Ok(json!({ "cards": cards }))
}

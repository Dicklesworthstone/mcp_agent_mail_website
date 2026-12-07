//! File leases: the overlap rule (core's pattern_overlap.rs) and the conflict index that
//! `file_reservation_paths` builds from the other agents' active leases (tools' reservation_index.rs).
use serde_json::{Value, json};

use crate::pattern_overlap::{CompiledPattern, patterns_overlap};
use crate::product::reservation_index::{ReservationIndex, ReservationRef};
use crate::{field, str_field};

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "overlap" => overlap(request),
        "match" => matches(request),
        "request" => reserve(request),
        _ => Err(format!("unknown claims op {name:?}")),
    }
}

/// The most patterns, paths or leases one request may carry; the page sends a few dozen.
pub(crate) const MAX_ITEMS: usize = 256;

fn strings(request: &Value, key: &str) -> Result<Vec<String>, String> {
    let list = field(request, key)?.as_array().ok_or_else(|| format!("{key:?} must be a list"))?;
    if list.len() > MAX_ITEMS {
        return Err(format!("{key:?} may hold at most {MAX_ITEMS} entries"));
    }
    list.iter()
        .map(|v| v.as_str().map(str::to_owned).ok_or_else(|| format!("{key:?} must hold strings")))
        .collect()
}

/// `patterns_overlap` for every pair in `patterns`, as an upper-triangular matrix.
fn overlap(request: &Value) -> Result<Value, String> {
    let patterns = strings(request, "patterns")?;
    let rows: Vec<Vec<bool>> = patterns
        .iter()
        .map(|a| patterns.iter().map(|b| patterns_overlap(a, b)).collect())
        .collect();
    let compiled: Vec<Value> = patterns
        .iter()
        .map(|p| {
            let c = CompiledPattern::new(p);
            json!({ "normalized": c.normalized(), "glob": c.is_glob(), "valid": c.is_matchable() })
        })
        .collect();
    Ok(json!({ "overlap": rows, "patterns": compiled }))
}

/// Which of `paths` each of `patterns` covers.
fn matches(request: &Value) -> Result<Value, String> {
    let patterns = strings(request, "patterns")?;
    let paths = strings(request, "paths")?;
    let covers: Vec<Vec<usize>> = patterns
        .iter()
        .map(|p| {
            let c = CompiledPattern::new(p);
            paths
                .iter()
                .enumerate()
                .filter(|(_, path)| if c.is_glob() { c.matches(path) } else { patterns_overlap(p, path) })
                .map(|(i, _)| i)
                .collect()
        })
        .collect();
    Ok(json!({ "covers": covers }))
}

/// One `file_reservation_paths` call against the leases already held: the conflicts the tool would
/// report for each requested pattern. The index holds the other agents' active leases; an exclusive
/// request conflicts with any of them, a shared one only with exclusive ones (reservations.rs).
fn reserve(request: &Value) -> Result<Value, String> {
    let agent = str_field(request, "agent")?;
    let exclusive = field(request, "exclusive")?.as_bool().ok_or("\"exclusive\" must be true or false")?;
    let paths = strings(request, "paths")?;
    let held = field(request, "held")?.as_array().ok_or("\"held\" must be a list")?;
    if held.len() > MAX_ITEMS {
        return Err(format!("\"held\" may hold at most {MAX_ITEMS} leases"));
    }
    let mut leases = Vec::new();
    for (i, h) in held.iter().enumerate() {
        let holder = str_field(h, "agent")?;
        let pattern = str_field(h, "pattern")?;
        let lease_exclusive = h.get("exclusive").and_then(Value::as_bool).unwrap_or(true);
        leases.push((i, holder.to_owned(), pattern.to_owned(), lease_exclusive));
    }
    let index = ReservationIndex::build(
        leases
            .iter()
            .filter(|(_, holder, _, lease_exclusive)| holder != agent && (exclusive || *lease_exclusive))
            .map(|(i, _, pattern, lease_exclusive)| {
                (
                    pattern.clone(),
                    ReservationRef {
                        agent_id: *i as i64,
                        path_pattern: pattern.clone(),
                        exclusive: *lease_exclusive,
                        expires_ts: 0,
                    },
                )
            }),
    );
    let results: Vec<Value> = paths
        .iter()
        .map(|p| {
            let compiled = CompiledPattern::new(p);
            let mut found = Vec::new();
            index.find_conflicts(&compiled, &mut found);
            let mut holders: Vec<usize> = found.iter().map(|r| r.agent_id as usize).collect();
            holders.sort_unstable();
            holders.dedup();
            json!({ "path": p, "conflicts": holders })
        })
        .collect();
    Ok(json!({ "results": results }))
}

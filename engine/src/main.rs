//! am-engine: Agent Mail's own Rust code, run by the website in the reader's browser.
//!
//! One request per run. The page writes `{"op": "<area>.<name>", ...}` to stdin and reads one JSON
//! reply from stdout: `{"ok": true, ...}` or `{"ok": false, "error": "..."}`.
//!
//! The modules under `product` are mcp_agent_mail_rust's own files, compiled by path (build.rs), and
//! `scrub` holds items copied from it verbatim. The files in this directory only translate between
//! JSON and those modules' types; none of them reimplements a rule the product applies.
#![forbid(unsafe_code)]

use std::io::{Read, Write};

use serde_json::{Value, json};

// The product's modules name each other as `mcp_agent_mail_core::…` across crates and `crate::…`
// within one; both resolve to `product` here.
extern crate self as mcp_agent_mail_core;
pub use product::{agent_health, bocpd, conformal, models, pattern_overlap};

#[allow(dead_code, unused_imports, clippy::all, clippy::pedantic, clippy::nursery)]
mod product {
    include!(concat!(env!("OUT_DIR"), "/product.rs"));
}

#[allow(dead_code, clippy::all, clippy::pedantic, clippy::nursery)]
mod scrub {
    use regex::Regex;
    use std::sync::LazyLock;
    include!(concat!(env!("OUT_DIR"), "/scrub.rs"));

    /// The share pipeline's text pass: secrets replaced with `[REDACTED]`, and how many.
    pub fn scan(input: &str) -> (String, i64) {
        scrub_text(input)
    }
}

mod atc;
mod claims;
mod health;
mod metrics;
mod names;
mod robot;
mod share;

fn main() {
    let mut input = String::new();
    let reply = match std::io::stdin().read_to_string(&mut input) {
        Ok(_) => match serde_json::from_str::<Value>(&input) {
            Ok(request) => dispatch(&request),
            Err(err) => json!({ "ok": false, "error": format!("the request is not JSON: {err}") }),
        },
        Err(err) => json!({ "ok": false, "error": format!("stdin: {err}") }),
    };
    let mut out = std::io::stdout().lock();
    // A failed write has nowhere to be reported; the page sees an empty reply instead.
    let _ = out.write_all(reply.to_string().as_bytes());
    let _ = out.flush();
}

fn dispatch(request: &Value) -> Value {
    let op = request.get("op").and_then(Value::as_str).unwrap_or("");
    let (area, name) = op.split_once('.').unwrap_or((op, ""));
    let result: Result<Value, String> = match area {
        "engine" => Ok(info()),
        "atc" => atc::handle(name, request),
        "claims" => claims::handle(name, request),
        "names" => names::handle(name, request),
        "health" => health::handle(name, request),
        "metrics" => metrics::handle(name, request),
        "robot" => robot::handle(name, request),
        "share" => share::handle(name, request),
        _ => Err(format!("unknown op {op:?}")),
    };
    match result {
        Ok(Value::Object(mut map)) => {
            map.insert("ok".into(), Value::Bool(true));
            Value::Object(map)
        }
        Ok(other) => json!({ "ok": true, "value": other }),
        Err(error) => json!({ "ok": false, "error": error }),
    }
}

/// Where the engine's code came from.
fn info() -> Value {
    json!({
        "commit": env!("AM_RUST_COMMIT"),
        "commit_date": env!("AM_RUST_COMMIT_DATE"),
        "dirty": env!("AM_RUST_DIRTY") == "1",
    })
}

/// A request field, or an error naming it.
pub(crate) fn field<'a>(request: &'a Value, key: &str) -> Result<&'a Value, String> {
    request.get(key).ok_or_else(|| format!("missing field {key:?}"))
}

pub(crate) fn str_field<'a>(request: &'a Value, key: &str) -> Result<&'a str, String> {
    field(request, key)?.as_str().ok_or_else(|| format!("{key:?} must be a string"))
}

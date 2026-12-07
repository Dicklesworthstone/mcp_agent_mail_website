//! The console's Tool Metrics screen watches every tool's latency with two of core's detectors:
//! Bayesian online change-point detection (bocpd.rs) and a split-conformal interval (conformal.rs).
//! The defaults below are the screen's own (tui_screens/tool_metrics.rs).
use serde_json::{Value, json};

use crate::bocpd::BocpdDetector;
use crate::conformal::ConformalPredictor;
use crate::field;

/// BOCPD_HAZARD, BOCPD_THRESHOLD, BOCPD_MAX_RUN, CONFORMAL_WINDOW, CONFORMAL_COVERAGE.
const HAZARD: f64 = 1.0 / 250.0;
const THRESHOLD: f64 = 0.5;
const MAX_RUN: usize = 500;
const WINDOW: usize = 200;
const COVERAGE: f64 = 0.90;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "stream" => stream(request),
        _ => Err(format!("unknown metrics op {name:?}")),
    }
}

/// A probability as round(-20·log10 p), clamped to 0..=255 (see `stream`).
fn code(p: f64) -> u8 {
    if p.is_nan() || p <= 0.0 {
        return 255;
    }
    (-20.0 * p.log10()).round().clamp(0.0, 255.0) as u8
}

fn num(request: &Value, key: &str, default: f64) -> f64 {
    request.get(key).and_then(Value::as_f64).unwrap_or(default)
}

/// Feeds `latencies` (ms) through both detectors, one call at a time, as the screen does. For each
/// call: the interval the screen showed before it arrived, the most probable run length after it,
/// and the change point it set off, if any. `rows` > 0 adds that many rows of the run-length
/// posterior after every call, for drawing the posterior itself, as `posterior_code`: each
/// probability p as round(-20·log10 p), a twentieth of a decade per step, 255 for p below about
/// 1e-12.75. That keeps a 300-call, 129-row picture to a few hundred kilobytes less than full floats.
fn stream(request: &Value) -> Result<Value, String> {
    let latencies: Vec<f64> = serde_json::from_value(field(request, "latencies")?.clone())
        .map_err(|e| format!("latencies: {e}"))?;
    if latencies.len() > 5_000 {
        return Err("at most 5,000 latencies per request".into());
    }
    let hazard = num(request, "hazard", HAZARD);
    let threshold = num(request, "threshold", THRESHOLD);
    let coverage = num(request, "coverage", COVERAGE);
    let rows = request.get("rows").and_then(Value::as_u64).unwrap_or(0).min(256) as usize;
    let mut bocpd = BocpdDetector::new(hazard, threshold, MAX_RUN);
    let mut conformal = ConformalPredictor::new(WINDOW, coverage);

    let mut intervals = Vec::with_capacity(latencies.len());
    let mut run = Vec::with_capacity(latencies.len());
    let mut changes = Vec::new();
    let mut posterior: Vec<Vec<u8>> = Vec::new();
    for (i, &x) in latencies.iter().enumerate() {
        intervals.push(conformal.predict().map(|p| json!([p.lower, p.upper])).unwrap_or(Value::Null));
        conformal.observe(x);
        if let Some(cp) = bocpd.observe(x) {
            changes.push(json!({
                "at": i,
                "index": cp.index,
                "probability": cp.probability,
                "pre_mean": cp.pre_mean,
                "post_mean": cp.post_mean,
            }));
        }
        run.push(bocpd.most_probable_run_length());
        if rows > 0 {
            let dist = bocpd.run_length_distribution();
            posterior.push((0..rows).map(|r| code(dist.get(r).copied().unwrap_or(0.0))).collect());
        }
    }
    Ok(json!({
        "intervals": intervals,
        "run_length": run,
        "changes": changes,
        "posterior_code": posterior,
        "coverage": conformal.empirical_coverage(),
        "settings": { "hazard": hazard, "threshold": threshold, "max_run": MAX_RUN, "window": WINDOW, "coverage": coverage },
    }))
}

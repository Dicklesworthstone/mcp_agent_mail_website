//! Air traffic control: the pure front of the server's atc_engine.rs (build.rs), with ATC's default
//! suspicion k = 3 (`AtcConfig::default`).
use std::collections::HashMap;

use serde_json::{Value, json};

use crate::claims::MAX_ITEMS;
use crate::field;
use crate::pattern_overlap::CompiledPattern;
use crate::product::atc_engine::{
    AgentRhythm, HardEdge, LivenessAction, LivenessState, ProjectConflictGraph, default_liveness_core,
    find_deadlock_cycles, program_prior_interval_secs,
};
use crate::product::reservation_index::{ReservationIndex, ReservationRef};

const SUSPICION_K: f64 = 3.0;
const MICROS: f64 = 1_000_000.0;

pub fn handle(name: &str, request: &Value) -> Result<Value, String> {
    match name {
        "liveness" => liveness(request),
        "surface" => surface(request),
        "deadlock" => deadlock(request),
        _ => Err(format!("unknown atc op {name:?}")),
    }
}

/// Seconds as the engine's microsecond timestamps, 1 µs past zero so the first activity counts (an
/// AgentRhythm treats timestamp 0 as "never heard from"). Out-of-range seconds saturate.
fn micros(seconds: f64) -> i64 {
    ((seconds * MICROS) as i64).saturating_add(1)
}

fn numbers(request: &Value, key: &str) -> Result<Vec<f64>, String> {
    serde_json::from_value(field(request, key)?.clone()).map_err(|e| format!("{key}: {e}"))
}

const fn action_name(a: LivenessAction) -> &'static str {
    match a {
        LivenessAction::DeclareAlive => "DeclareAlive",
        LivenessAction::Suspect => "Suspect",
        LivenessAction::ReleaseReservations => "ReleaseReservations",
    }
}

const ACTIONS: [LivenessAction; 3] =
    [LivenessAction::DeclareAlive, LivenessAction::Suspect, LivenessAction::ReleaseReservations];
const STATES: [LivenessState; 3] = [LivenessState::Alive, LivenessState::Flaky, LivenessState::Dead];

/// One agent's liveness, reviewed at each time in `reviews` (seconds): its rhythm learns from every
/// activity in `activity` (seconds) up to that moment, and a review that finds the silence past the
/// tail-risk threshold updates the posterior and picks the action of least expected loss.
///
/// The likelihoods a suspicious review feeds the posterior are the three lines AtcEngine's liveness
/// review computes them with (alive e^(-r/2), flaky e^(-r/10), dead 1 - alive, for r = silence over
/// the learned interval); everything else is the engine's own code.
fn liveness(request: &Value) -> Result<Value, String> {
    let program = request.get("program").and_then(Value::as_str).unwrap_or("claude-code");
    let k = request.get("k").and_then(Value::as_f64).unwrap_or(SUSPICION_K);
    let mut activity = numbers(request, "activity")?;
    let reviews = numbers(request, "reviews")?;
    if activity.len() > 2_000 || reviews.len() > 2_000 {
        return Err("at most 2,000 activities and reviews per request".into());
    }
    activity.sort_by(f64::total_cmp);
    let prior = program_prior_interval_secs(program);
    let mut rhythm = AgentRhythm::new(prior);
    let mut core = default_liveness_core();
    let mut next = 0;
    let mut out = Vec::with_capacity(reviews.len());
    let mut state = "Alive";
    for &t in &reviews {
        while next < activity.len() && activity[next] <= t {
            rhythm.observe(micros(activity[next]));
            // observe_activity: any activity brings the agent back to Alive.
            state = "Alive";
            next += 1;
        }
        let now = micros(t);
        let silence = rhythm.silence_duration(now) as f64 / MICROS;
        let threshold = rhythm.suspicion_threshold(k) / MICROS;
        let suspicious = rhythm.is_suspicious(now, k);
        // No decision is made for an agent inside its rhythm, and none for a Dead one, which
        // evaluate_liveness does not review again until it shows activity.
        let mut action = None;
        if suspicious && state != "Dead" {
            let silence_ratio = rhythm.silence_duration(now) as f64 / rhythm.effective_avg().max(1.0);
            let alive_lk = (-silence_ratio * 0.5).exp().max(0.01);
            let flaky_lk = (-silence_ratio * 0.1).exp().max(0.05);
            let dead_lk = 1.0 - alive_lk;
            core.update_posterior(&[
                (LivenessState::Alive, alive_lk),
                (LivenessState::Flaky, flaky_lk),
                (LivenessState::Dead, dead_lk),
            ]);
            let chosen = core.choose_action().0;
            match chosen {
                LivenessAction::Suspect => state = "Flaky",
                LivenessAction::ReleaseReservations => state = "Dead",
                LivenessAction::DeclareAlive => {}
            }
            action = Some(action_name(chosen));
        }
        out.push(json!({
            "t": t,
            "silence": silence,
            "avg": rhythm.effective_avg() / MICROS,
            "std": rhythm.std_dev() / MICROS,
            "threshold": threshold,
            "suspicious": suspicious,
            "posterior": STATES.map(|s| core.posterior_probability(s)),
            "losses": ACTIONS.map(|a| core.expected_loss_for(a)),
            "action": action,
            "state": state,
            "observations": rhythm.observation_count,
        }));
    }
    Ok(json!({ "prior": prior, "k": k, "reviews": out }))
}

/// The liveness core's choice across the whole belief simplex: for each posterior on an `n`-step
/// triangular grid, the action `choose_action` returns and its expected loss. Each point is reached
/// from the default prior the way the engine reaches it, through `update_posterior`.
fn surface(request: &Value) -> Result<Value, String> {
    let n = request.get("n").and_then(Value::as_u64).unwrap_or(40).clamp(4, 120) as usize;
    let alpha = 0.3; // default_liveness_core's EWMA weight on new evidence
    let prior = default_liveness_core();
    let mut points = Vec::new();
    for i in 0..=n {
        for j in 0..=(n - i) {
            let p = [i as f64 / n as f64, j as f64 / n as f64, (n - i - j) as f64 / n as f64];
            // P(s) <- normalize(P(s) * lk(s)^alpha): lk = (p / prior)^(1/alpha) lands exactly on p.
            let lks: Vec<(LivenessState, f64)> = STATES
                .iter()
                .zip(p)
                .map(|(&s, target)| (s, (target.max(1e-9) / prior.posterior_probability(s)).powf(1.0 / alpha)))
                .collect();
            let mut core = prior.clone();
            core.update_posterior(&lks);
            let (action, loss, runner_up) = core.choose_action();
            points.push(json!([p[0], p[1], p[2], action_name(action), loss, runner_up]));
        }
    }
    let losses: Vec<Value> = ACTIONS
        .iter()
        .map(|&a| json!({ "action": action_name(a), "loss": STATES.map(|s| prior.loss_entry(a, s)) }))
        .collect();
    Ok(json!({ "n": n, "points": points, "loss_table": losses, "prior": STATES.map(|s| prior.posterior_probability(s)) }))
}

/// Leases held and leases wanted, in one project. Each want is checked against the other agents'
/// exclusive leases with the reservation tool's own index; every conflict is a hard edge from the
/// holder to the blocked agent, and the engine's Tarjan search reports the cycles.
fn deadlock(request: &Value) -> Result<Value, String> {
    let held = field(request, "held")?.as_array().ok_or("\"held\" must be a list")?;
    let wants = field(request, "wants")?.as_array().ok_or("\"wants\" must be a list")?;
    if held.len() > MAX_ITEMS || wants.len() > MAX_ITEMS {
        return Err(format!("\"held\" and \"wants\" may hold at most {MAX_ITEMS} entries each"));
    }
    let mut owners: Vec<String> = Vec::new();
    let mut leases = Vec::new();
    for h in held {
        let agent = h.get("agent").and_then(Value::as_str).ok_or("each lease needs an agent")?;
        let pattern = h.get("pattern").and_then(Value::as_str).ok_or("each lease needs a pattern")?;
        let id = owners.iter().position(|o| o == agent).unwrap_or_else(|| {
            owners.push(agent.to_owned());
            owners.len() - 1
        });
        leases.push((id, pattern.to_owned()));
    }
    let mut graph = ProjectConflictGraph::default();
    let mut edges = Vec::new();
    for w in wants {
        let agent = w.get("agent").and_then(Value::as_str).ok_or("each want needs an agent")?;
        let pattern = w.get("pattern").and_then(Value::as_str).ok_or("each want needs a pattern")?;
        let index = ReservationIndex::build(leases.iter().filter(|(id, _)| owners[*id] != agent).map(|(id, p)| {
            (p.clone(), ReservationRef { agent_id: *id as i64, path_pattern: p.clone(), exclusive: true, expires_ts: 0 })
        }));
        let mut found = Vec::new();
        index.find_conflicts(&CompiledPattern::new(pattern), &mut found);
        let mut by_holder: HashMap<usize, Vec<String>> = HashMap::new();
        for r in found {
            by_holder.entry(r.agent_id as usize).or_default().push(r.path_pattern.clone());
        }
        let mut holders: Vec<_> = by_holder.into_iter().collect();
        holders.sort_by_key(|(id, _)| *id);
        for (id, contested) in holders {
            let holder = owners[id].clone();
            edges.push(json!({ "holder": holder, "blocked": agent, "want": pattern, "contested": contested }));
            graph.hard_edges.entry(holder.clone()).or_default().push(HardEdge {
                holder,
                blocked: agent.to_owned(),
                contested_patterns: contested,
                since: 0,
            });
        }
    }
    // Tarjan pops a simple cycle in waits-for order, which the advisory joins with arrows; the
    // starting member depends on hash order, so each cycle is turned to start at its first name,
    // keeping that order, and the cycles are listed in that order too.
    let mut cycles = find_deadlock_cycles(&graph);
    for c in &mut cycles {
        if let Some(first) = (0..c.len()).min_by(|&a, &b| c[a].cmp(&c[b])) {
            c.rotate_left(first);
        }
    }
    cycles.sort();
    Ok(json!({ "edges": edges, "cycles": cycles }))
}

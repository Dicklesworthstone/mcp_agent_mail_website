/**
 * The nine longest source files under each crate's src/ in mcp_agent_mail_rust at e9041874 (the
 * HEAD data/facts.json records), with their line counts:
 *   git grep -c '' e9041874 -- 'crates/*\/src/*.rs'
 * The leases opener draws one tower per file, as tall as its line count, one district per crate.
 */
export const CRATE_FILES: Record<string, [file: string, lines: number][]> = {
  "mcp-agent-mail-cli": [["lib.rs", 112163], ["robot_commands.rs", 33493], ["doctor/mod.rs", 7167], ["legacy.rs", 6242], ["e2e_runner.rs", 4937], ["ci.rs", 4192], ["doctor/undo.rs", 3786], ["doctor/fixers/mod.rs", 3294], ["reservation_read.rs", 3029]],
  "mcp-agent-mail-server": [["lib.rs", 46664], ["atc_engine.rs", 16409], ["tui_app.rs", 16193], ["tui_screens/messages.rs", 11622], ["tui_screens/dashboard.rs", 9979], ["tui_screens/search.rs", 9480], ["tui_widgets.rs", 9308], ["tui_poller.rs", 8539], ["mail_ui.rs", 8125]],
  "mcp-agent-mail-db": [["queries.rs", 50975], ["pool.rs", 49054], ["reconstruct.rs", 19449], ["search_service.rs", 14463], ["schema.rs", 12175], ["forensics.rs", 7842], ["recovery_state.rs", 7816], ["sync.rs", 7008], ["search_v3.rs", 6733]],
  "mcp-agent-mail-core": [["setup.rs", 18197], ["config.rs", 9160], ["pane_identity.rs", 4820], ["metrics.rs", 4053], ["kpi.rs", 3185], ["experience.rs", 3044], ["mcp_config.rs", 2741], ["legacy.rs", 2502], ["diagnostics.rs", 2440]],
  "mcp-agent-mail-storage": [["lib.rs", 48143], ["recovery/message_reconcile/database/checkpoint.rs", 4526], ["recovery/message_reconcile/database.rs", 4285], ["recovery/agent_reconcile.rs", 3909], ["recovery/reservation_reconcile.rs", 3257], ["recovery/active_reservations.rs", 3080], ["recovery/agent_reconcile/retry/checkpoint.rs", 2528], ["recovery/reservation_reconcile/retry.rs", 2266], ["recovery/message_reconcile/database/admission_tests.rs", 2242]],
  "mcp-agent-mail-tools": [["messaging.rs", 16539], ["resources.rs", 15072], ["reservations.rs", 12191], ["identity.rs", 9113], ["lib.rs", 4663], ["products.rs", 4025], ["search.rs", 3428], ["archive_read.rs", 3232], ["build_slots.rs", 2911]],
  "mcp-agent-mail-share": [["snapshot.rs", 5625], ["bundle.rs", 4936], ["deploy.rs", 4911], ["crypto.rs", 4712], ["scrub.rs", 3592], ["static_render.rs", 3443], ["finalize.rs", 2822], ["planner.rs", 2177], ["executor.rs", 1797]],
  "mcp-agent-mail-search-core": [["two_tier.rs", 3345], ["embedding_jobs.rs", 2281], ["lexical_parser.rs", 1806], ["consistency.rs", 1721], ["cache.rs", 1592], ["hybrid_candidates.rs", 1561], ["vector_index.rs", 1501], ["embedder.rs", 1406], ["updater.rs", 1249]],
  "mcp-agent-mail-dashboard-wasm": [["demo_pack.rs", 2488], ["tui_screens.rs", 1997], ["exporter.rs", 1667], ["model.rs", 1336], ["runner_core.rs", 800], ["bin/export_demo_pack.rs", 592], ["state.rs", 538], ["wasm.rs", 158], ["browser_contracts.rs", 130]],
  "mcp-agent-mail-guard": [["lib.rs", 8824]],
  "mcp-agent-mail-conformance": [["main.rs", 292], ["lib.rs", 207]],
  "mcp-agent-mail": [["main.rs", 1614]],
  "mcp-agent-mail-test-helpers": [["shim_git.rs", 381], ["repo.rs", 272], ["parity.rs", 181], ["lib.rs", 115]],
  "mcp-agent-mail-agent-detect": [["lib.rs", 415]],
};

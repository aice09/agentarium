// A scripted loop of invented agent activity, for the public demo page and for ?demo.
// Nothing here comes from a real session.
export const DEMO_MS = 120000;

export function demoEvents(t0 = 0, loop = 0) {
  const out = [];
  const at = (sec, session, project, o) => out.push({ ts: t0 + sec * 1000, session, project, ...o });
  const shop = (sec, o) => at(sec, "demo-shop", "shop", o);
  const api = (sec, o) => at(sec, "demo-api", "api-server", o);
  const pay = (sec, o) => at(sec, "demo-shop-pay", "shop", o); // a second session on the same project
  const docs = (sec, o) => at(sec, `demo-docs-${loop}`, "handbook", o);
  let n = 0;
  // one tool call: start and finish
  const use = (emit, sec, secs, tool, text, who = {}, ok = true) => {
    const id = `d${loop}-${n++}`;
    emit(sec, { event: "PreToolUse", tool, id, ...(text ? { text } : {}), ...who });
    emit(sec + secs, ok ? { event: "PostToolUse", tool, id, ...who } : { event: "PostToolUseFailure", tool, id, ok: false, ...who });
  };
  const rust = { agent: `rs${loop}`, role: "rust-engineer" }, qa = { agent: `qa${loop}`, role: "qa-engineer" };
  const sec = { agent: `sec${loop}`, role: "security-reviewer" }, sre = { agent: `sre${loop}`, role: "sre-engineer" };
  const scout = { agent: `ex${loop}`, role: "Explore" }, writer = { agent: `tw${loop}`, role: "technical-writer" };

  // shop: a lead hands a bug to a builder and a tester
  shop(0, { event: "SessionStart" });
  shop(1, { event: "UserPromptSubmit" });
  use(shop, 2, 2, "Read", "cart.rs");
  use(shop, 5, 2, "Grep", "fn total");
  shop(8, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a1`, to: "rust-engineer", text: "Fix the rounding bug in cart totals" });
  shop(9, { event: "SubagentStart", ...rust });
  shop(11, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a2`, to: "qa-engineer", text: "Write tests for empty and huge carts" });
  shop(12, { event: "SubagentStart", ...qa });
  use(shop, 13, 3, "Read", "cart.rs", rust);
  use(shop, 14, 3, "Read", "cart_test.rs", qa);
  use(shop, 17, 4, "Edit", "cart.rs", rust);
  use(shop, 18, 5, "Write", "cart_edge_test.rs", qa);
  use(shop, 22, 6, "Bash", "Run the cart tests", rust, false);
  use(shop, 24, 7, "Bash", "Run the new edge tests", qa);
  use(shop, 29, 3, "Edit", "cart.rs", rust);
  use(shop, 33, 6, "Bash", "Run the cart tests", rust);
  shop(32, { event: "SubagentStop", text: "Added 6 edge tests. The huge-cart one fails on main.", ...qa });
  shop(40, { event: "SubagentStop", text: "Fixed. Totals round half up; all tests pass.", ...rust });
  shop(42, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-m1`, to: rust.agent, text: "Nice. Does the huge-cart test pass now too?" });
  shop(43, { event: "SubagentStart", ...rust });
  use(shop, 44, 5, "Bash", "Run the edge tests", rust);
  shop(50, { event: "SubagentStop", text: "Yes, 18 of 18 green.", ...rust });
  shop(46, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-x4`, to: `demo-docs-${loop}`, kind: "session", style: "ladder", text: "Please add the cart rounding rule to the handbook." });
  shop(53, { event: "PermissionRequest", tool: "Bash", text: "Push the branch" });
  use(shop, 62, 3, "Bash", "Push the branch");
  shop(56, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-x1`, to: "api-server", kind: "session", style: "elevator", text: "Is staging back? Our checkout tests need it." });
  shop(66, { event: "Stop" });

  // shop, second session: someone else works on payments in the same project, so the two just walk over
  pay(2, { event: "SessionStart" });
  pay(3, { event: "UserPromptSubmit" });
  use(pay, 4, 3, "Read", "payment.rs");
  pay(8, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a7`, to: "software-architect", text: "Sketch the refund flow" });
  pay(9, { event: "SubagentStart", agent: `ar${loop}`, role: "software-architect" });
  use(pay, 10, 4, "Read", "refund.rs", { agent: `ar${loop}`, role: "software-architect" });
  pay(15, { event: "TaskCreated", text: "Refunds go through the ledger", agent: `ar${loop}`, role: "software-architect" });
  use(pay, 24, 4, "Write", "refund-flow.md", { agent: `ar${loop}`, role: "software-architect" });
  pay(30, { event: "SubagentStop", text: "Refund flow sketched: three steps, one ledger entry.", agent: `ar${loop}`, role: "software-architect" });
  use(pay, 31, 5, "Edit", "payment.rs");
  pay(38, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-x5`, to: "demo-shop", kind: "session", text: "I am changing the totals type. Are you touching cart.rs?" });
  use(pay, 52, 6, "Bash", "Run the payment tests");
  pay(70, { event: "Stop" });

  // api-server: an operator chases an outage while a reviewer and a scout look around
  api(3, { event: "SessionStart" });
  api(4, { event: "UserPromptSubmit" });
  api(6, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a3`, to: "sre-engineer", text: "Find out why the health check flaps" });
  api(7, { event: "SubagentStart", ...sre });
  api(9, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a4`, to: "Explore", text: "Where do we set request timeouts?" });
  api(10, { event: "SubagentStart", ...scout });
  use(api, 11, 5, "Bash", "Check pod restarts", sre);
  use(api, 12, 2, "Glob", "**/timeout*", scout);
  use(api, 15, 2, "Grep", "timeout_ms", scout);
  use(api, 18, 4, "WebSearch", "health check flapping causes", scout);
  use(api, 17, 6, "Bash", "Read the last 200 log lines", sre);
  api(24, { event: "SubagentStop", text: "Timeouts live in config/http.toml, 2 s default.", ...scout });
  use(api, 25, 5, "Bash", "Query the latency dashboard", sre);
  api(31, { event: "TaskCreated", text: "Raise the health check timeout", ...sre });
  use(api, 33, 3, "Edit", "http.toml", sre);
  api(37, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a5`, to: "security-reviewer", text: "Review the timeout change before it ships" });
  api(38, { event: "SubagentStart", ...sec });
  use(api, 39, 4, "Read", "http.toml", sec);
  use(api, 44, 3, "Grep", "allow_origin", sec);
  api(48, { event: "SubagentStop", text: "Change is fine. Unrelated: CORS allows any origin.", ...sec });
  use(api, 46, 8, "Bash", "Roll out to staging", sre);
  api(55, { event: "TaskCompleted", text: "Raise the health check timeout", ...sre });
  api(57, { event: "SubagentStop", text: "Stable for 5 minutes. It was the 2 s timeout.", ...sre });
  api(60, { event: "PreCompact" });
  use(api, 63, 3, "Write", "incident-notes.md");
  api(66, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-x2`, to: "shop", kind: "session", style: "mail", text: "Staging is stable again. It was a 2 s timeout." });
  api(68, { event: "Stop" });

  // handbook: a short session that comes and goes
  docs(35, { event: "SessionStart" });
  docs(36, { event: "UserPromptSubmit" });
  docs(38, { event: "PreToolUse", tool: "Agent", id: `d${loop}-a6`, to: "technical-writer", text: "Tighten the onboarding page" });
  docs(39, { event: "SubagentStart", ...writer });
  use(docs, 40, 3, "Read", "onboarding.md", writer);
  use(docs, 44, 6, "Edit", "onboarding.md", writer);
  use(docs, 51, 3, "WebFetch", "example.org", writer);
  docs(56, { event: "SubagentStop", text: "Cut it from 900 words to 400.", ...writer });
  docs(58, { event: "PreToolUse", tool: "SendMessage", id: `d${loop}-x3`, to: "api-server", kind: "session", style: "call", text: "Can I quote your incident notes in the handbook?" });
  docs(60, { event: "Stop" });
  docs(75, { event: "SessionEnd" });

  return out.sort((a, b) => a.ts - b.ts);
}

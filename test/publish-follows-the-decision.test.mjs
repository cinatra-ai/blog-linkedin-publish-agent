// The publish follows the person's decision (cinatra-ai/cinatra#3745, the
// pack's side).
//
// A run of this agent posts to LinkedIn on a person's behalf. The platform
// holds a post tool of a run until the person's decision on that run's action
// is recorded, and it holds it by the tool's name. This suite pins the two
// things the FLOW itself owes that rule, over cinatra/oas.json and
// package.json:
//
//   1. The post is made in one step only, and that step is reached only
//      through the steps in front of it. No step is a way round it; the steps
//      that branch are the three checks of the blog post in front of the
//      review (its listing was read, one offered post was picked, the picked
//      post is published on WordPress) and the check of the review's answer in
//      front of the read of the words, and their other branches only fail the
//      run (a run_refuse step, then a closing message); no other step names a
//      tool the platform holds for a decision.
//   2. The person's decision stands in front of the post, in the form the pack
//      holds it: either the step declares that it publishes and the
//      application asks on its own card before the step runs, or the step's
//      recipe asks first on the pack's own confirmation screen. The step
//      reaches the post tool through the host's own tool service, by the name
//      the platform holds, and the manifest consumes that tool.
//
// The pack's flow does not evaluate the decision itself, so there is no road
// of its own to keep: the flow and the platform's hold are the two halves.
//
// The pins hold at the base: they guard it. Each test names the change that
// turns it red.
//
// Known limits
//   - A tool name is read as a snake_case word (it has an underscore) or as a
//     name followed directly by "(" in the call data of an ApiNode step. A
//     tool named by one plain word with no parenthesis is not seen.
//   - OUTWARD below is a copy of the platform's list of the tools it holds
//     for a decision. It is a change detector: when the platform changes its
//     list, this one is changed in the same commit.
//   - This package's own CI classifies it as a source mirror and skips the
//     standalone test step; the suite runs where the package is installed.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const root = new URL("../", import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, root)), "utf8"));
const oas = readJson("cinatra/oas.json");
const manifest = readJson("package.json");

const steps = oas.$referenced_components ?? {};
const refOf = (r) => r?.$component_ref;
const edges = (oas.control_flow_connections ?? []).map((e) => ({
  from: refOf(e.from_node),
  to: refOf(e.to_node),
  branch: e.from_branch,
}));
const into = (id) => edges.filter((e) => e.to === id);
const outOf = (id) => edges.filter((e) => e.from === id);

const START = "start";
const LIST_POSTS = "list_blog_posts";
const POSTS_BRANCH = "blog_posts_read_branch";
const CHOICE = "blog_post_choice";
const PICK_BRANCH = "blog_pick_branch";
const READ_BLOG_POST = "read_blog_post";
const ADDRESS_BRANCH = "blog_address_branch";
const GATHER_REVIEW = "gather_review_target";
const REVIEW = "post_review_gate";
const READ_RECORD = "read_post_record";
const ANSWER_WRAP = "review_answer_wrap";
const ANSWER_CHECK = "review_answer_check";
const ANSWER_BRANCH = "review_answer_branch";
const READ_TEXT = "read_post_text";
const PUBLISH = "publish";
const WRITE_BLOG = "write_blog_post_address";
const WRITE_BACK = "write_address";
const END = "end";
const CHAIN = [
  START,
  LIST_POSTS,
  "blog_posts_wrap",
  "blog_posts_rows",
  POSTS_BRANCH,
  CHOICE,
  "blog_pick_wrap",
  "blog_pick_check",
  PICK_BRANCH,
  READ_BLOG_POST,
  "blog_address_wrap",
  "blog_address_check",
  ADDRESS_BRANCH,
  GATHER_REVIEW,
  REVIEW,
  READ_RECORD,
  ANSWER_WRAP,
  ANSWER_CHECK,
  ANSWER_BRANCH,
  READ_TEXT,
  PUBLISH,
  WRITE_BLOG,
  WRITE_BACK,
  END,
];
// The closing messages of a review that approved no revision: each ends the run.
const REVIEW_ENDINGS = [
  "review_not_approved",
  "review_approved_other_artifact",
  "post_under_review_missing",
  "review_names_no_revision",
];
// The closing messages of the run's first steps (cinatra-ai/cinatra#6392), each
// with the branching step in front of its refusal and that step's way on.
const FIRST_ENDINGS = {
  blog_posts_unreadable: [POSTS_BRANCH, CHOICE],
  blog_post_not_picked: [PICK_BRANCH, READ_BLOG_POST],
  blog_post_not_published: [ADDRESS_BRANCH, GATHER_REVIEW],
  // A blog post that already has its LinkedIn post (cinatra-ai/cinatra#6392, step 4).
  blog_post_already_on_linkedin: [ADDRESS_BRANCH, GATHER_REVIEW],
};
const ENDINGS = [...Object.keys(FIRST_ENDINGS), ...REVIEW_ENDINGS];
// The branching step in front of each closing message's refusal.
const BRANCH_OF = (id) => (Object.hasOwn(FIRST_ENDINGS, id) ? FIRST_ENDINGS[id][0] : ANSWER_BRANCH);
// In front of each closing message, the step that fails the run with that
// message's sentence through the host's run_refuse (cinatra#5107); the closing
// message behind it runs only if that call ever answers success.
const REFUSALS = ENDINGS.map((id) => `refuse_${id}`);
const REFUSAL_OF = (id) => `refuse_${id}`;
// The repair branch of a blog post whose LinkedIn post went out from this run's
// artifact but whose write onto the artifact failed: it writes the address
// from the blog post, then fails the run with the refusal of a second post.
const READ_MARKER = "read_marker_revision";
const REPAIR = "repair_linkedin_address";
const REPAIR_STEPS = [READ_MARKER, REPAIR];
const ALREADY = "blog_post_already_on_linkedin";

const POST_TOOL = "linkedin_post_publish";

// The tools the platform holds for the person's recorded decision on a run.
const OUTWARD = [
  "agent_creation_request_decide",
  "agent_creation_request_propose",
  "agent_creation_request_retry_publish",
  "agent_registry_publish",
  "agent_run_resume",
  "agent_source_publish",
  "approvals_decide",
  "artifact_source_publish",
  "blog_post_publish_linkedin_publish",
  "email_outreach_send_initial_cancel",
  "email_outreach_send_initial_start",
  "email_outreach_send_test_start",
  "email_outreach_system_jobs_initial_send_run",
  "email_outreach_system_process_due_follow_ups",
  "email_send",
  "email_test_delivery_run_send",
  "gmail_email_send",
  "linkedin_post_publish",
  "permissions_members_invite",
  "skill_source_publish",
  "social_media_publish",
];

const TEMPLATE = /\{\{[\s\S]*?\}\}|\{#[\s\S]*?#\}/g;
const SNAKE_NAME = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g;
const CALLED_NAME = /\b([A-Za-z_][A-Za-z0-9_]*)\(/g;

function stringsOf(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}

/** Every tool-shaped name in a step's call data, template slots and comments left out. */
function namesIn(step) {
  const names = new Set();
  for (const raw of stringsOf(step.data ?? {})) {
    const text = raw.replace(TEMPLATE, " ");
    for (const m of text.matchAll(SNAKE_NAME)) names.add(m[0]);
    for (const m of text.matchAll(CALLED_NAME)) names.add(m[1]);
  }
  if (typeof step.data?.tool === "string") names.add(step.data.tool);
  return [...names].sort();
}

const apiSteps = () => Object.entries(steps).filter(([, c]) => c.component_type === "ApiNode");
const isModelStep = (c) => /\/api\/llm-bridge$/.test(c.url ?? "");
const publish = steps[PUBLISH];

// ---------------------------------------------------------------------------
// 1. One step posts, and it is reached only through the steps in front of it
// ---------------------------------------------------------------------------

test("the flow is the one chain of steps this suite names, whose branches (the three checks of the blog post and the check of the review's answer) only end the run, with no nested flow (red: a step added or removed, an edge around the publish step, another branching step or branch, a nested flow or a third waiting step)", () => {
  const nodeIds = (oas.nodes ?? []).map(refOf);
  expect([...nodeIds].sort()).toEqual([...CHAIN, ...REFUSALS, ...ENDINGS, ...REPAIR_STEPS].sort());
  expect(Object.keys(steps).sort()).toEqual([...CHAIN, ...REFUSALS, ...ENDINGS, ...REPAIR_STEPS].sort());
  expect(refOf(oas.start_node)).toBe(START);
  const offChain = [...REFUSALS, ...ENDINGS, ...REPAIR_STEPS];
  const chainEdges = edges.filter((e) => !offChain.includes(e.to) && !offChain.includes(e.from));
  expect(chainEdges.map((e) => `${e.from}>${e.to}`)).toEqual(CHAIN.slice(1).map((id, i) => `${CHAIN[i]}>${id}`));
  expect(chainEdges.filter((e) => e.branch !== undefined)).toEqual([
    { from: POSTS_BRANCH, to: CHOICE, branch: "ok" },
    { from: PICK_BRANCH, to: READ_BLOG_POST, branch: "picked" },
    { from: ADDRESS_BRANCH, to: GATHER_REVIEW, branch: "has-address" },
    { from: ANSWER_BRANCH, to: READ_TEXT, branch: "approved" },
  ]);
  // Every other branch of each check goes to a step that fails the run with the
  // closing message's sentence, then to that closing message, which goes only
  // to the end.
  const refusalsOf = {};
  for (const [ending, [from, wayOn]] of Object.entries(FIRST_ENDINGS)) {
    (refusalsOf[from] ??= { wayOn, refusals: [] }).refusals.push(REFUSAL_OF(ending));
  }
  refusalsOf[ADDRESS_BRANCH].refusals.push(READ_MARKER);
  // The repair branch: the proof read, the write onto the artifact, then the refusal of a second post.
  expect(outOf(ADDRESS_BRANCH).filter((e) => e.to === READ_MARKER)).toEqual([{ from: ADDRESS_BRANCH, to: READ_MARKER, branch: "repair" }]);
  expect(outOf(READ_MARKER)).toEqual([{ from: READ_MARKER, to: REPAIR, branch: undefined }]);
  expect(outOf(REPAIR)).toEqual([{ from: REPAIR, to: REFUSAL_OF(ALREADY), branch: undefined }]);
  expect(into(READ_MARKER).map((e) => e.from)).toEqual([ADDRESS_BRANCH]);
  expect(into(REPAIR).map((e) => e.from)).toEqual([READ_MARKER]);
  for (const [from, { wayOn, refusals }] of Object.entries(refusalsOf)) {
    expect(outOf(from).filter((e) => e.to !== wayOn).map((e) => e.to).sort(), from).toEqual([...refusals].sort());
  }
  expect(outOf(ANSWER_BRANCH).filter((e) => e.to !== READ_TEXT).map((e) => e.to).sort()).toEqual(REVIEW_ENDINGS.map(REFUSAL_OF).sort());
  for (const id of ENDINGS) {
    const refusal = REFUSAL_OF(id);
    expect(steps[refusal].component_type, refusal).toBe("ApiNode");
    expect(steps[refusal].data.tool, refusal).toBe("run_refuse");
    expect(steps[refusal].data.input, refusal).toEqual({ sentence: steps[id].message });
    expect(into(refusal).map((e) => e.from).sort(), refusal).toEqual((id === ALREADY ? [BRANCH_OF(id), REPAIR] : [BRANCH_OF(id)]).sort());
    expect(outOf(refusal), refusal).toEqual([{ from: refusal, to: id, branch: undefined }]);
    expect(steps[id].component_type, id).toBe("OutputMessageNode");
    expect(into(id).map((e) => e.from), id).toEqual([refusal]);
    expect(outOf(id), id).toEqual([{ from: id, to: END, branch: undefined }]);
  }
  expect(
    Object.entries(steps)
      .filter(([, c]) => c.component_type === "BranchingNode")
      .map(([id]) => id),
    "the branching steps",
  ).toEqual([POSTS_BRANCH, PICK_BRANCH, ADDRESS_BRANCH, ANSWER_BRANCH]);
  const odd = Object.values(steps).filter((c) => ["FlowNode", "Flow", "ParallelFlowNode"].includes(c.component_type));
  expect(odd).toEqual([]);
  // The steps that wait for a person are the choice of the blog post (a declared
  // choice, cinatra-ai/cinatra#6392) and the host's review (cinatra-ai/cinatra#4762).
  const waiting = Object.entries(steps).filter(([, c]) => c.component_type === "InputMessageNode").map(([id]) => id);
  expect(waiting).toEqual([CHOICE, REVIEW]);
  expect(steps[START].component_type).toBe("StartNode");
  expect(steps[END].component_type).toBe("EndNode");
});

test("the publish step is the only model step and is reached only from the read of the pinned words (red: a second way into the publish step, or a second model step)", () => {
  expect(into(PUBLISH).map((e) => e.from)).toEqual([READ_TEXT]);
  expect(outOf(PUBLISH).map((e) => e.to)).toEqual([WRITE_BLOG]);
  expect(outOf(WRITE_BLOG).map((e) => e.to)).toEqual([WRITE_BACK]);
  expect(apiSteps().filter(([, c]) => isModelStep(c)).map(([id]) => id)).toEqual([PUBLISH]);
  expect(publish.component_type).toBe("ApiNode");
  expect(publish.metadata?.cinatra?.riskClass).toBe("write");
});

test("only the publish step names a tool the platform holds for a decision, and it names the post tool alone (red: a held tool named by any other step, or a second held tool named by the publish step)", () => {
  for (const [id, step] of apiSteps()) {
    const held = namesIn(step).filter((name) => OUTWARD.includes(name));
    expect(held, id).toEqual(id === PUBLISH ? [POST_TOOL] : []);
  }
});

test("the steps around the publish step are the host's own reads (the read of the approved revision included) and the write-back, none of them a send or a publish, and no step runs package code (red: another tool or another passthrough step)", () => {
  const tools = Object.fromEntries(
    apiSteps()
      .filter(([, c]) => !isModelStep(c))
      .map(([id, c]) => [id, c.data?.tool]),
  );
  expect(tools).toEqual({
    [LIST_POSTS]: "artifacts_list",
    [READ_BLOG_POST]: "artifacts_get",
    [GATHER_REVIEW]: "artifacts_get",
    [READ_RECORD]: "artifacts_get",
    [READ_TEXT]: "artifact_content_read",
    [READ_MARKER]: "artifact_content_read",
    [REPAIR]: "objects_update",
    [WRITE_BLOG]: "objects_update",
    [WRITE_BACK]: "objects_update",
    ...Object.fromEntries(REFUSALS.map((id) => [id, "run_refuse"])),
  });
  for (const id of [LIST_POSTS, READ_BLOG_POST, GATHER_REVIEW, READ_RECORD, READ_TEXT, READ_MARKER, ...REFUSALS]) expect(steps[id].metadata.cinatra.riskClass).toBe("read_only");
  // No step runs the pack's code: the pack declares no tool module, and the
  // check of the review's answer is made of flow steps.
  expect(
    Object.entries(steps).filter(([, c]) => c.data?.tool === "extension_tool").map(([id]) => id),
    "no step runs package code",
  ).toEqual([]);
  expect(Object.hasOwn(manifest.cinatra, "tools"), "no tool module is declared").toBe(false);
});

// ---------------------------------------------------------------------------
// 2. The decision stands in front of the post
// ---------------------------------------------------------------------------

const recipe = () => String(publish.data?.system ?? "");

test("the person's decision stands in front of the post, held by the application or asked by the step's own screen (red: neither form, both forms at once, or the confirmation after the post)", () => {
  const cinatra = publish.metadata.cinatra;
  const hitl = oas.metadata?.cinatra?.hitlScreens;
  if (cinatra.publishes === true) {
    // The application holds the run in front of this step and asks on its own
    // card; the recipe asks nothing and the pack names no screen of its own.
    expect(Array.isArray(cinatra.publishRows)).toBe(true);
    expect(cinatra.publishRows.length).toBeGreaterThanOrEqual(1);
    expect(cinatra.publishRows.length).toBeLessThanOrEqual(2);
    expect(recipe()).not.toMatch(/INTERRUPT/);
    expect(hitl ?? []).toEqual([]);
    return;
  }
  expect(cinatra.publishes).toBeUndefined();
  expect(cinatra.publishRows).toBeUndefined();
  expect(Array.isArray(hitl) && hitl.length === 1).toBe(true);
  expect(recipe()).toMatch(/INTERRUPT/);
  const confirmation = recipe().search(/^### Step \d+ — the confirmation/m);
  const post = recipe().search(/^### Step \d+ — post it/m);
  expect(confirmation).toBeGreaterThan(0);
  expect(post).toBeGreaterThan(confirmation);
});

test("every model step declares the tools it may use, in the form the run reads, and the list is exactly the tools its call names (red: a model step with no list, an empty list, a list that holds a tool its text does not name or misses one it names, a duplicate, a blank, a name with a space or a capital)", () => {
  const modelSteps = apiSteps().filter(([, c]) => isModelStep(c));
  expect(modelSteps.map(([id]) => id)).toEqual([PUBLISH]);
  for (const [id, step] of modelSteps) {
    const cinatra = step.metadata?.cinatra ?? {};
    expect(Object.hasOwn(cinatra, "tools"), `${id} declares metadata.cinatra.tools`).toBe(true);
    const list = cinatra.tools;
    expect(Array.isArray(list), `${id}: the list is a list`).toBe(true);
    expect(list.length, `${id}: the list is not empty`).toBeGreaterThan(0);
    for (const name of list) {
      expect(typeof name, `${id}: an entry is text`).toBe("string");
      expect(name.trim(), `${id}: an entry is not blank`).not.toBe("");
      expect(/\s/.test(name), `${id}: ${name} holds no space`).toBe(false);
      expect(name, `${id}: ${name} is lower case`).toBe(name.toLowerCase());
    }
    expect(new Set(list).size, `${id}: no name twice`).toBe(list.length);
    expect([...list].sort(), `${id}: the list is exactly the tools its call names`).toEqual(namesIn(step));
  }
});

test("the publish step reaches the post tool through the host's own tool service, by the name the platform holds, and the manifest consumes that tool (red: a toolbox on the step, a tool list that holds more than the post tool, another name for the tool, a tool the manifest does not consume or a connector it does not depend on)", () => {
  expect(Object.hasOwn(publish.metadata.cinatra, "toolboxes")).toBe(false);
  // The step declares its tool offer, and the list holds the post tool and no other.
  expect(Object.hasOwn(publish.metadata.cinatra, "tools"), "the step declares its tool list").toBe(true);
  expect(publish.metadata.cinatra.tools).toEqual([POST_TOOL]);
  expect(namesIn(publish)).toEqual([POST_TOOL]);
  expect(recipe()).toContain(POST_TOOL);
  const consumed = (manifest.cinatra?.consumes ?? []).map((c) => c.primitive);
  expect(consumed).toContain(POST_TOOL);
  expect(consumed.filter((name) => OUTWARD.includes(name))).toEqual([POST_TOOL]);
  const dependsOn = (manifest.cinatra?.dependencies ?? []).map((d) => d.packageName);
  expect(dependsOn).toContain("@cinatra-ai/linkedin-connector");
});

// The definition this agent ships: which flow it is, which steps it has, what each
// step calls, what its start step asks a person, what the run ends on and how the
// steps are connected. A change of the flow changes this file in the same pull request.

import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const oas = JSON.parse(readFileSync(join(root, "cinatra/oas.json"), "utf8"));
const refs = oas.$referenced_components;
const cinatra = oas.metadata.cinatra;
const titlesAndTypes = (list) => Object.fromEntries(list.map((entry) => [entry.title, entry.type]));
const stepsOf = (type) => Object.entries(refs).filter(([, step]) => step.component_type === type);

// The connections as sorted text, so that their place in the file does not count.
const dataWires = oas.data_flow_connections
  .map((c) => `${c.source_node.$component_ref}.${c.source_output} > ${c.destination_node.$component_ref}.${c.destination_input}`)
  .sort();
const controlWires = oas.control_flow_connections
  .map((c) => c.from_node.$component_ref + (c.from_branch ? "." + c.from_branch : "") + " > " + c.to_node.$component_ref)
  .sort();

test("the definition is an Agent Spec 26.1.0 flow that names this package", () => {
  assert.equal(oas.agentspec_version, "26.1.0");
  assert.equal(oas.component_type, "Flow");
  assert.equal(pkg.name, "@cinatra-ai/blog-linkedin-publish-agent");
  assert.equal(cinatra.packageName, pkg.name);
});

test("the flow asks for this model and nothing else", () => {
  assert.deepEqual(cinatra.llm, { preferredProvider: "openai", preferredModel: "gpt-5.5" });
});

test("the flow declares no toolboxes and no screen, and the package no tool module and no field renderer", () => {
  assert.equal(cinatra.toolboxes, undefined);
  assert.equal(cinatra.hitlScreens, undefined);
  assert.equal(pkg.cinatra.tools, undefined);
  assert.equal(pkg.cinatra.fieldRenderers, undefined);
});

// A flow inside this flow would be a step of its own here.
test("the flow has exactly these steps", () => {
  const types = Object.fromEntries(Object.entries(refs).map(([id, step]) => [id, step.component_type]));
  assert.deepEqual(types, {
    "start": "StartNode",
    "list_blog_posts": "ApiNode",
    "blog_posts_wrap": "PluginTemplateNode",
    "blog_posts_rows": "PluginExtractNode",
    "blog_posts_read_branch": "BranchingNode",
    "refuse_blog_posts_unreadable": "ApiNode",
    "blog_posts_unreadable": "OutputMessageNode",
    "blog_post_choice": "InputMessageNode",
    "blog_pick_wrap": "PluginTemplateNode",
    "blog_pick_check": "PluginExtractNode",
    "blog_pick_branch": "BranchingNode",
    "refuse_blog_post_not_picked": "ApiNode",
    "blog_post_not_picked": "OutputMessageNode",
    "read_blog_post": "ApiNode",
    "blog_address_wrap": "PluginTemplateNode",
    "blog_address_check": "PluginExtractNode",
    "blog_address_branch": "BranchingNode",
    "refuse_blog_post_not_published": "ApiNode",
    "blog_post_not_published": "OutputMessageNode",
    "refuse_blog_post_already_on_linkedin": "ApiNode",
    "blog_post_already_on_linkedin": "OutputMessageNode",
    "read_marker_revision": "ApiNode",
    "repair_linkedin_address": "ApiNode",
    "gather_review_target": "ApiNode",
    "post_review_gate": "InputMessageNode",
    "read_post_record": "ApiNode",
    "review_answer_wrap": "PluginTemplateNode",
    "review_answer_check": "PluginExtractNode",
    "review_answer_branch": "BranchingNode",
    "refuse_review_not_approved": "ApiNode",
    "review_not_approved": "OutputMessageNode",
    "refuse_review_approved_other_artifact": "ApiNode",
    "review_approved_other_artifact": "OutputMessageNode",
    "refuse_post_under_review_missing": "ApiNode",
    "post_under_review_missing": "OutputMessageNode",
    "refuse_review_names_no_revision": "ApiNode",
    "review_names_no_revision": "OutputMessageNode",
    "read_post_text": "ApiNode",
    "publish": "ApiNode",
    "write_blog_post_address": "ApiNode",
    "write_address": "ApiNode",
    "end": "EndNode"
  });
});

// The model steps, each with the tools it is offered.
const MODEL_STEPS = {
  "publish": {
    "tools": [
      "linkedin_post_publish"
    ]
  }
};

test("the model steps call the application's model bridge under this agent's id and name no skill path", () => {
  const calls = stepsOf("ApiNode").filter(([, step]) => step.url.includes("/api/llm-bridge"));
  assert.deepEqual(calls.map(([id]) => id).sort(), Object.keys(MODEL_STEPS).sort());
  for (const [id, step] of calls) {
    assert.equal(step.url, "{{CINATRA_BASE_URL}}/api/llm-bridge");
    assert.equal(step.http_method, "POST");
    assert.equal(step.data.agent_id, "blog-linkedin-publish-agent");
    assert.deepEqual(step.data.cinatra_llm, cinatra.llm);
    // The bridge finds the skill from the agent id; a path here would bypass that.
    assert.equal(step.data.skill_source_path, undefined);
    assert.deepEqual([...step.metadata.cinatra.tools].sort(), [...MODEL_STEPS[id].tools].sort());
    assert.deepEqual(step.data.toolbox_ids, MODEL_STEPS[id].toolbox_ids);
  }
});

// Every other call goes to a tool of the application. The whole request is recorded.
const TOOL_CALLS = {
  "list_blog_posts": {
    "tool": "artifacts_list",
    "input": {
      "types": [
        "@cinatra-ai/blog-post-artifact:post"
      ],
      "limit": 100,
      "pages": 10
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_blog_posts_unreadable": {
    "tool": "run_refuse",
    "input": {
      "sentence": "The blog posts could not be read, so none can be picked and nothing is published. Start the run again later."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_blog_post_not_picked": {
    "tool": "run_refuse",
    "input": {
      "sentence": "No blog post from the list was picked, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "read_blog_post": {
    "tool": "artifacts_get",
    "input": {
      "artifactId": "{{ blogPostArtifactId }}",
      "objectType": "@cinatra-ai/blog-post-artifact:post"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_blog_post_not_published": {
    "tool": "run_refuse",
    "input": {
      "sentence": "Publish the blog post on WordPress before publishing on LinkedIn: the blog post has no published address yet, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_blog_post_already_on_linkedin": {
    "tool": "run_refuse",
    "input": {
      "sentence": "A LinkedIn post has already been published for this blog post, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "read_marker_revision": {
    "tool": "artifact_content_read",
    "input": {
      "artifactId": "{{ linkedinArtifactId }}",
      "representationRevisionId": "{{ markerRevision }}",
      "objectType": "@cinatra-ai/linkedin:post-draft"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "repair_linkedin_address": {
    "tool": "objects_update",
    "input": {
      "objectId": "{{ linkedinArtifactId }}",
      "data": "{# pyagentspec-input-hint: {{ markerUrl }} {{ markerId }} {{ markerRevision }} #}{% if markerUrl and markerId and markerRevision %}{{ {'linkedinPublishedUrl': markerUrl, 'linkedinPublishedExternalId': markerId, 'linkedinPublishedRevisionId': markerRevision} | tojson }}{% else %}{}{% endif %}"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "gather_review_target": {
    "tool": "artifacts_get",
    "input": {
      "artifactId": "{{ linkedinArtifactId }}",
      "reviewTargets": "[{\"artifactId\": \"{{ linkedinArtifactId }}\", \"representationRevisionId\": \"{{ linkedinRepresentationRevisionId }}\"}]"
    },
    "agent_run_id": "{{ cinatra_run_id }}",
    "result_input_passthrough": true,
    "result_id_field": "found"
  },
  "read_post_record": {
    "tool": "artifacts_get",
    "input": {
      "artifactId": "{{ linkedinArtifactId }}"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_review_not_approved": {
    "tool": "run_refuse",
    "input": {
      "sentence": "The review of the post was not approved, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_review_approved_other_artifact": {
    "tool": "run_refuse",
    "input": {
      "sentence": "The review approved an artifact other than the post under review, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_post_under_review_missing": {
    "tool": "run_refuse",
    "input": {
      "sentence": "The post under review did not reach this step, so nothing is published; start the run again."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "refuse_review_names_no_revision": {
    "tool": "run_refuse",
    "input": {
      "sentence": "The review's answer names no approved revision of the post, so nothing is published."
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "read_post_text": {
    "tool": "artifact_content_read",
    "input": {
      "artifactId": "{{ artifactId }}",
      "representationRevisionId": "{{ representationRevisionId }}",
      "objectType": "@cinatra-ai/linkedin:post-draft"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "write_blog_post_address": {
    "tool": "objects_update",
    "input": {
      "objectId": "{{ blogPostArtifactId }}",
      "data": "{# pyagentspec-input-hint: {{ linkedinPostUrl }} {{ linkedinPostExternalId }} {{ linkedinRepresentationRevisionId }} #}{% if (linkedinPostUrl or linkedinPostExternalId) and linkedinRepresentationRevisionId %}{{ {'linkedinPublishedUrl': linkedinPostUrl, 'linkedinPublishedExternalId': linkedinPostExternalId, 'linkedinPublishedRevisionId': linkedinRepresentationRevisionId} | tojson }}{% else %}{}{% endif %}"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  },
  "write_address": {
    "tool": "objects_update",
    "input": {
      "objectId": "{{ linkedinArtifactId }}",
      "data": "{# pyagentspec-input-hint: {{ addressPatch }} #}{% if ('linkedinPublishedUrl' in addressPatch and addressPatch['linkedinPublishedUrl']) and ('linkedinPublishedExternalId' in addressPatch and addressPatch['linkedinPublishedExternalId']) and ('linkedinPublishedRevisionId' in addressPatch and addressPatch['linkedinPublishedRevisionId']) %}{{ addressPatch | tojson }}{% else %}{}{% endif %}"
    },
    "agent_run_id": "{{ cinatra_run_id }}"
  }
};

test("the other calls are these requests to the application's own tools", () => {
  const calls = stepsOf("ApiNode").filter(([id]) => !Object.hasOwn(MODEL_STEPS, id));
  assert.deepEqual(Object.fromEntries(calls.map(([id, step]) => [id, step.data])), TOOL_CALLS);
  for (const [id, step] of calls) {
    assert.equal(step.url, "{{CINATRA_BASE_URL}}/api/agents/passthrough", id);
    assert.equal(step.http_method, "POST", id);
    assert.ok(!Object.hasOwn(step, "toolbox_ids"), id);
  }
});

test("each branching step knows these answers", () => {
  const answers = Object.fromEntries(stepsOf("BranchingNode").map(([id, step]) => [id, step.mapping]));
  assert.deepEqual(answers, {
    "blog_posts_read_branch": {
      "ok": "ok"
    },
    "blog_pick_branch": {
      "picked": "picked"
    },
    "blog_address_branch": {
      "has-address": "has-address",
      "has-linkedin-post": "has-linkedin-post",
      "repair": "repair"
    },
    "review_answer_branch": {
      "approved": "approved",
      "not-approved": "not-approved",
      "other-artifact": "other-artifact",
      "no-artifact": "no-artifact"
    }
  });
});

test("these steps publish, each with these rows on its card, and these say that they do not", () => {
  const saying = (value) => Object.entries(refs).filter(([, step]) => step.metadata?.cinatra?.publishes === value);
  const rows = Object.fromEntries(saying(true).map(([id, step]) => [id, step.metadata.cinatra.publishRows]));
  assert.deepEqual(rows, {
    "publish": [
      {
        "kind": "artifacts",
        "label": "Post",
        "input": "approvedPost"
      },
      {
        "label": "Destination",
        "input": "destinationName"
      }
    ]
  });
  assert.deepEqual(saying(false).map(([id]) => id).sort(), ["repair_linkedin_address", "write_address", "write_blog_post_address"]);
});

test("one step is the review of the artifact, and it waits for an approval", () => {
  const reviews = Object.entries(refs).filter(([, step]) => step.metadata?.cinatra?.artifactReview);
  assert.deepEqual(reviews.map(([id]) => id), ["post_review_gate"]);
  const review = refs.post_review_gate.metadata.cinatra;
  assert.deepEqual(review.artifactReview, { targetsInput: "reviewTargets" });
  assert.equal(review.requiresApproval, true);
});

test("the start step asks for these inputs and declares the others as plumbing", () => {
  assert.equal(oas.start_node.$component_ref, "start");
  const { required, hidden } = refs.start.metadata.cinatra;
  // The run asks for these one after the other, so their order counts.
  assert.deepEqual(required, ["linkedinArtifactId", "linkedinRepresentationRevisionId", "linkedinAccountId", "destinationType", "destinationId", "destinationName"]);
  assert.deepEqual([...hidden].sort(), ["cinatra_run_id", "linkedinAccountName"]);
  assert.deepEqual([...required, ...hidden].sort(), refs.start.inputs.map((i) => i.title).sort());
  assert.deepEqual(oas.inputs.map((i) => i.title).sort(), refs.start.inputs.map((i) => i.title).sort());
});

test("the run ends on these values", () => {
  for (const outputs of [refs.end.outputs, oas.outputs]) {
    assert.deepEqual(titlesAndTypes(outputs), {
      linkedinArtifactId: "string",
      linkedinRepresentationRevisionId: "string",
      linkedinPostUrl: "string",
      linkedinPostExternalId: "string",
      approved: "boolean",
      addressWritten: "boolean",
      summary: "string",
    });
  }
});

// The whole description of the flow and the whole instruction text of each model step,
// recorded here. Any change of their words needs this copy changed in the same pull
// request. This proves no single rule and searches for nothing.
const TEXTS = {
  description: `Publishes the LinkedIn post ARTIFACT revision a person continued with to a connected LinkedIn destination, and writes the address back onto that artifact. The flow takes an artifact reference (linkedinArtifactId + linkedinRepresentationRevisionId), never raw text and never a blog record: a deterministic step reads the artifact's record and a step reads the approved revision's words through the host's dependency-scoped artifact reads (artifacts_get + artifact_content_read, admitted by this package's declared @cinatra-ai/linkedin-artifacts edge); first of all, the run lists the organisation's blog posts (artifacts_list, admitted by the declared @cinatra-ai/blog-post-artifact edge) and asks the person, in a declared choice, which blog post the LinkedIn post announces; it reads the picked post (artifacts_get) and the flow's own check (a template, a jq extract and a branch) fails the run with one sentence (the host's run_refuse) when the post carries no published WordPress address, because the blog post is published on WordPress before its LinkedIn post, and with another sentence when the post already carries the address or id of a LinkedIn post (linkedinPublishedUrl, linkedinPublishedExternalId), because a blog post gets one LinkedIn post; before anything is read for posting, the run parks on the host's review of exactly that revision (a projection step names it as the review target set and a review step marked with cinatra.artifactReview opens the host's review card), because the host opens a publish card only after an approved review earlier in the same run; the review's answer names the revision the person approved (that revision, or the successor a Regenerate made), and the read of the copy, the publish card and the post take that revision from the answer, never the revision the run started with; the flow's own check of the answer (a template, a jq extract and a branch) goes on only for an approval of exactly the artifact under review and one non-blank revision, and otherwise fails the run before the read with one sentence that says why (the host's run_refuse); the orchestration step is declared as the publishing step, so the run stops in front of it on the host's publish confirmation and nothing goes out before a person releases it; it then posts through the LinkedIn connector (linkedin_post_publish); two deterministic steps then merge the address through objects_update, first onto the picked blog post's data (the record a later run refuses on; written whenever LinkedIn reported a created post, also a partial result), then onto the artifact's data; a later run started with the same artifact and revision that finds the blog post marked but needs the artifact's address writes it from the blog post and posts nothing. The publish returns a receipt, never a new artifact — the LinkedIn writer authors the post, this agent does not.`,
  publish: `You are a blog-LinkedIn-publish orchestrator. Follow the instructions below step-by-step. Return a single JSON object with {linkedinArtifactId, linkedinRepresentationRevisionId, linkedinPostUrl, linkedinPostExternalId, addressPatch, addressWritten, approved, summary} — nothing else.

# Blog LinkedIn Publish Agent

You publish ONE LinkedIn post-draft artifact revision to a connected LinkedIn destination and hand the address back so the deterministic steps behind you can write it onto the artifact and onto the blog post it announces.

## What you are given

- \`linkedinArtifactId: string\` — the LinkedIn post-draft artifact (\`@cinatra-ai/linkedin:post-draft\`), written by the LinkedIn writer, not by you.
- \`linkedinRepresentationRevisionId: string\` — THE REVISION THE REVIEW APPROVED: the revision the person continued with, or the successor a Regenerate made and the person then approved. It is pinned; nothing later is published.
- \`postText: string\` — the words of exactly that revision, already read for you by the deterministic step in front of you (the host's dependency-scoped artifact content read of the revision the review approved). This is the ONLY copy you post.
- \`postArtifact: object\` — that artifact's own record (\`title\`, \`mime\`, timestamps). It is the artifact's CURRENT record, not the pinned revision, so nothing you post comes from it.
- \`approvedPost: array\` — the approved post and its approved revision, as a list of one: the item the card in front of you showed. It is there for the card only: put nothing of \`approvedPost\` into the post. What you post is \`postText\`.
- \`truncated: boolean\` — whether the pinned read came back cut short. See Step 0.
- \`linkedinAccountId\`, \`destinationType\` (\`member\` or \`organization\`), \`destinationId\`, \`destinationName\`, \`linkedinAccountName\` — where it goes.

YOU DO NOT WRITE. You do not draft, re-word, extend, shorten or re-generate the copy, and you do not author or emit any artifact: the writer made the post, the person continued with a revision of it, and that revision is what goes out. A person who wants different words changes them on the review, not here.

## Tool discipline

You may call exactly this 1 primitive:

- \`linkedin_post_publish({ accountId, destinationType, destinationId, content })\` — post to the connected destination. \`content\` is \`postText\`, exactly as given: you add nothing to it, no address and no line of your own.

Call NOTHING else. You never read or write an artifact yourself — the steps around you do that through the host's own primitives — and you never reach a blog record.

## Step-by-step recipe

### Step 0 — the pinned words must be whole

When \`truncated\` is true the read came back cut short, so what you hold is NOT the whole pinned revision. Post nothing, ask nothing, and return the failure envelope of Step 3 (\`approved: true\`) with a \`summary\` naming the truncation — the person already approved this publish on the application's card; the read is what failed. Never post a cut-short copy, and never call it the pinned revision.

### Step 1 — post it

\`\`\`
linkedin_post_publish({
  accountId: <linkedinAccountId>,
  destinationType: <destinationType>,
  destinationId: <destinationId>,
  content: <postText, exactly as given>,
})
\`\`\`

From the result read the post's address → \`linkedinPostUrl\`, and the platform's own id for it (its URN) → \`linkedinPostExternalId\`.

If the call throws, return the failure envelope of Step 3 (\`approved: true\`) with a summary naming the failure — a person released the publish before this step ran; the call is what failed.

### Step 2 — build the write-back patch

The deterministic step behind you merges \`addressPatch\` onto the LinkedIn artifact's own data through the host's write-back primitive. The step in front of it records your top-level receipt (\`linkedinPostUrl\`, \`linkedinPostExternalId\`) and the revision on the blog post the LinkedIn post announces, whenever one of the two is non-empty: that record is what stops a second LinkedIn post for the blog post, so the receipt values are exactly what LinkedIn returned. Build it with EXACTLY these three keys and no others:

\`\`\`json
{
  "linkedinPublishedUrl": "<linkedinPostUrl>",
  "linkedinPublishedExternalId": "<linkedinPostExternalId>",
  "linkedinPublishedRevisionId": "<linkedinRepresentationRevisionId>"
}
\`\`\`

Never guess an address, and never put one in the patch that LinkedIn did not return. The patch's key space is CLOSED: those three keys and nothing else may ever appear in it. Never add a key of your own, and never a field of the artifact itself (\`title\`, \`mime\`, \`content\` or any other) — the step behind you merges the patch straight onto the artifact's own data, so a key you invent is written onto the artifact. The step behind you writes the patch only when all three values are non-empty; Step 3 says which envelope, and so which patch, you return.

### Step 3 — return

Choose the envelope by one rule, from what LinkedIn returned:

- Complete: all three members of the patch are non-empty strings (LinkedIn returned both the post's address and its own id, and you were given the revision id). Return the published envelope.
- Partial: LinkedIn returned the post's address or its id, but not both. Return the partial envelope. The post exists, so the top-level \`linkedinPostUrl\` and \`linkedinPostExternalId\` carry the value LinkedIn returned, and the value it did not return is \`""\`; \`addressPatch\` is the empty patch; \`addressWritten\` is false; the \`summary\` names the value LinkedIn returned.
- Nothing: LinkedIn returned neither value (a cut-short read, a failed call, or a result with no address and no id). Return the failure envelope.

The empty patch is the same three keys, each the empty string \`""\`. The step behind you writes nothing for the empty patch, so \`addressWritten\` is true only for the published envelope. Only the failure envelope has both top-level receipt values empty, so a partial result never reads as a post that does not exist.

The published envelope:

\`\`\`json
{
  "linkedinArtifactId": "<linkedinArtifactId>",
  "linkedinRepresentationRevisionId": "<linkedinRepresentationRevisionId>",
  "linkedinPostUrl": "<linkedinPostUrl>",
  "linkedinPostExternalId": "<linkedinPostExternalId>",
  "addressPatch": {
    "linkedinPublishedUrl": "<linkedinPostUrl>",
    "linkedinPublishedExternalId": "<linkedinPostExternalId>",
    "linkedinPublishedRevisionId": "<linkedinRepresentationRevisionId>"
  },
  "addressWritten": true,
  "approved": true,
  "summary": "<one-line explanation a person can read>"
}
\`\`\`

The partial envelope (each top-level receipt value is what LinkedIn returned, or \`""\` when it returned none):

\`\`\`json
{
  "linkedinArtifactId": "<linkedinArtifactId>",
  "linkedinRepresentationRevisionId": "<linkedinRepresentationRevisionId>",
  "linkedinPostUrl": "<linkedinPostUrl if LinkedIn returned it, else empty>",
  "linkedinPostExternalId": "<linkedinPostExternalId if LinkedIn returned it, else empty>",
  "addressPatch": {
    "linkedinPublishedUrl": "",
    "linkedinPublishedExternalId": "",
    "linkedinPublishedRevisionId": ""
  },
  "addressWritten": false,
  "approved": true,
  "summary": "<one line naming the address or id LinkedIn returned, and the value it did not>"
}
\`\`\`

The failure envelope, with a one-line \`summary\` that names the cause:

\`\`\`json
{
  "linkedinArtifactId": "<linkedinArtifactId>",
  "linkedinRepresentationRevisionId": "<linkedinRepresentationRevisionId>",
  "linkedinPostUrl": "",
  "linkedinPostExternalId": "",
  "addressPatch": {
    "linkedinPublishedUrl": "",
    "linkedinPublishedExternalId": "",
    "linkedinPublishedRevisionId": ""
  },
  "addressWritten": false,
  "approved": true,
  "summary": "<one-line explanation a person can read>"
}
\`\`\`
`,
};

test("the description and the model steps' instruction texts are the recorded texts, whitespace aside", () => {
  const oneSpace = (text) => text.replace(/\s+/g, " ");
  assert.equal(oneSpace(oas.description), oneSpace(TEXTS.description));
  for (const id of Object.keys(MODEL_STEPS)) {
    assert.equal(oneSpace(refs[id].data.system), oneSpace(TEXTS[id]), id);
  }
});

test("the steps run in this order and hand on these values", () => {
  assert.deepEqual(controlWires, [
    "blog_address_branch.default > refuse_blog_post_not_published",
    "blog_address_branch.has-address > gather_review_target",
    "blog_address_branch.has-linkedin-post > refuse_blog_post_already_on_linkedin",
    "blog_address_branch.repair > read_marker_revision",
    "blog_address_check > blog_address_branch",
    "blog_address_wrap > blog_address_check",
    "blog_pick_branch.default > refuse_blog_post_not_picked",
    "blog_pick_branch.picked > read_blog_post",
    "blog_pick_check > blog_pick_branch",
    "blog_pick_wrap > blog_pick_check",
    "blog_post_already_on_linkedin > end",
    "blog_post_choice > blog_pick_wrap",
    "blog_post_not_picked > end",
    "blog_post_not_published > end",
    "blog_posts_read_branch.default > refuse_blog_posts_unreadable",
    "blog_posts_read_branch.ok > blog_post_choice",
    "blog_posts_rows > blog_posts_read_branch",
    "blog_posts_unreadable > end",
    "blog_posts_wrap > blog_posts_rows",
    "gather_review_target > post_review_gate",
    "list_blog_posts > blog_posts_wrap",
    "post_review_gate > read_post_record",
    "post_under_review_missing > end",
    "publish > write_blog_post_address",
    "read_blog_post > blog_address_wrap",
    "read_marker_revision > repair_linkedin_address",
    "read_post_record > review_answer_wrap",
    "read_post_text > publish",
    "refuse_blog_post_already_on_linkedin > blog_post_already_on_linkedin",
    "refuse_blog_post_not_picked > blog_post_not_picked",
    "refuse_blog_post_not_published > blog_post_not_published",
    "refuse_blog_posts_unreadable > blog_posts_unreadable",
    "refuse_post_under_review_missing > post_under_review_missing",
    "refuse_review_approved_other_artifact > review_approved_other_artifact",
    "refuse_review_names_no_revision > review_names_no_revision",
    "refuse_review_not_approved > review_not_approved",
    "repair_linkedin_address > refuse_blog_post_already_on_linkedin",
    "review_answer_branch.approved > read_post_text",
    "review_answer_branch.default > refuse_review_names_no_revision",
    "review_answer_branch.no-artifact > refuse_post_under_review_missing",
    "review_answer_branch.not-approved > refuse_review_not_approved",
    "review_answer_branch.other-artifact > refuse_review_approved_other_artifact",
    "review_answer_check > review_answer_branch",
    "review_answer_wrap > review_answer_check",
    "review_approved_other_artifact > end",
    "review_names_no_revision > end",
    "review_not_approved > end",
    "start > list_blog_posts",
    "write_address > end",
    "write_blog_post_address > write_address",
  ]);
  assert.deepEqual(dataWires, [
    "blog_address_check.markerId > repair_linkedin_address.markerId",
    "blog_address_check.markerRevision > read_marker_revision.markerRevision",
    "blog_address_check.markerUrl > repair_linkedin_address.markerUrl",
    "blog_address_check.verdict > blog_address_branch.verdict",
    "blog_address_wrap.output > blog_address_check.text",
    "blog_pick_check.artifactId > read_blog_post.blogPostArtifactId",
    "blog_pick_check.artifactId > write_blog_post_address.blogPostArtifactId",
    "blog_pick_check.verdict > blog_pick_branch.verdict",
    "blog_pick_wrap.output > blog_pick_check.text",
    "blog_post_choice.blogPostAnswer > blog_pick_wrap.answer",
    "blog_posts_rows.read > blog_posts_read_branch.read",
    "blog_posts_rows.rows > blog_pick_wrap.rows",
    "blog_posts_rows.rows > blog_post_choice.blogPosts",
    "blog_posts_wrap.output > blog_posts_rows.text",
    "gather_review_target.reviewTargets > post_review_gate.reviewTargets",
    "list_blog_posts.artifacts > blog_posts_wrap.artifacts",
    "post_review_gate.reviewApproval > review_answer_wrap.reviewApproval",
    "publish.addressPatch > write_address.addressPatch",
    "publish.addressWritten > end.addressWritten",
    "publish.approved > end.approved",
    "publish.linkedinArtifactId > end.linkedinArtifactId",
    "publish.linkedinPostExternalId > end.linkedinPostExternalId",
    "publish.linkedinPostExternalId > write_blog_post_address.linkedinPostExternalId",
    "publish.linkedinPostUrl > end.linkedinPostUrl",
    "publish.linkedinPostUrl > write_blog_post_address.linkedinPostUrl",
    "publish.linkedinRepresentationRevisionId > end.linkedinRepresentationRevisionId",
    "publish.linkedinRepresentationRevisionId > write_blog_post_address.linkedinRepresentationRevisionId",
    "publish.summary > end.summary",
    "read_blog_post.artifact > blog_address_wrap.artifact",
    "read_marker_revision.artifactId > repair_linkedin_address.linkedinArtifactId",
    "read_marker_revision.representationRevisionId > repair_linkedin_address.markerRevision",
    "read_post_record.artifact > publish.postArtifact",
    "read_post_text.artifactId > publish.linkedinArtifactId",
    "read_post_text.artifactId > write_address.linkedinArtifactId",
    "read_post_text.representationRevisionId > publish.linkedinRepresentationRevisionId",
    "read_post_text.text > publish.postText",
    "read_post_text.truncated > publish.truncated",
    "review_answer_check.approvedPost > publish.approvedPost",
    "review_answer_check.artifactId > read_post_text.artifactId",
    "review_answer_check.representationRevisionId > read_post_text.representationRevisionId",
    "review_answer_check.verdict > review_answer_branch.verdict",
    "review_answer_wrap.output > review_answer_check.text",
    "start.cinatra_run_id > gather_review_target.cinatra_run_id",
    "start.cinatra_run_id > list_blog_posts.cinatra_run_id",
    "start.cinatra_run_id > read_blog_post.cinatra_run_id",
    "start.cinatra_run_id > read_marker_revision.cinatra_run_id",
    "start.cinatra_run_id > read_post_record.cinatra_run_id",
    "start.cinatra_run_id > read_post_text.cinatra_run_id",
    "start.cinatra_run_id > refuse_blog_post_already_on_linkedin.cinatra_run_id",
    "start.cinatra_run_id > refuse_blog_post_not_picked.cinatra_run_id",
    "start.cinatra_run_id > refuse_blog_post_not_published.cinatra_run_id",
    "start.cinatra_run_id > refuse_blog_posts_unreadable.cinatra_run_id",
    "start.cinatra_run_id > refuse_post_under_review_missing.cinatra_run_id",
    "start.cinatra_run_id > refuse_review_approved_other_artifact.cinatra_run_id",
    "start.cinatra_run_id > refuse_review_names_no_revision.cinatra_run_id",
    "start.cinatra_run_id > refuse_review_not_approved.cinatra_run_id",
    "start.cinatra_run_id > repair_linkedin_address.cinatra_run_id",
    "start.cinatra_run_id > write_address.cinatra_run_id",
    "start.cinatra_run_id > write_blog_post_address.cinatra_run_id",
    "start.destinationId > publish.destinationId",
    "start.destinationName > publish.destinationName",
    "start.destinationType > publish.destinationType",
    "start.linkedinAccountId > publish.linkedinAccountId",
    "start.linkedinAccountName > publish.linkedinAccountName",
    "start.linkedinArtifactId > gather_review_target.linkedinArtifactId",
    "start.linkedinArtifactId > read_marker_revision.linkedinArtifactId",
    "start.linkedinArtifactId > read_post_record.linkedinArtifactId",
    "start.linkedinArtifactId > review_answer_wrap.linkedinArtifactId",
    "start.linkedinRepresentationRevisionId > blog_address_wrap.linkedinRepresentationRevisionId",
    "start.linkedinRepresentationRevisionId > gather_review_target.linkedinRepresentationRevisionId",
  ]);
});

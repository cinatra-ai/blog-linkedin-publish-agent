// THE CONTRACT THIS AGENT IS FOR (cinatra-ai/cinatra#3035, plan section 6.1
// step 7): "the LinkedIn step, converted the same way, posts the LinkedIn
// artifact with that address; both return receipts, not artifacts".
//
// The pack ships no runtime of its own — an agent's product IS its manifest and
// its flow — so every case below reads those two files. Each names the sentence
// it serves.

import { expect, test } from "vitest";

import {
  artifactDependencies,
  bridgeNode,
  consumedPrimitives,
  manifest,
  node,
  oas,
  oasText,
  titles,
} from "./__tests__/contract-readers.mjs";

const ADDRESS_KEYS = [
  "linkedinPublishedUrl",
  "linkedinPublishedExternalId",
  "linkedinPublishedRevisionId",
];

// ---------------------------------------------------------------------------
// 1. "the revision the person continued with published FROM THE ARTIFACT"
// ---------------------------------------------------------------------------

test("the flow takes an artifact reference, not a blog record", () => {
  const inputs = titles(oas.inputs);
  expect(inputs, "linkedinArtifactId is an input").toContain("linkedinArtifactId");
  expect(
    inputs,
    "the revision the person continued with is an input",
  ).toContain("linkedinRepresentationRevisionId");
  expect(inputs, "the blog project id is gone").not.toContain("projectId");
  expect(inputs, "the blog post record id is gone").not.toContain("postId");
});

test("the artifact reference is what the person is asked for", () => {
  const meta = node("start").metadata.cinatra;
  expect(meta.required).toEqual([
    "linkedinArtifactId",
    "linkedinRepresentationRevisionId",
    "linkedinAccountId",
    "destinationType",
    "destinationId",
    "destinationName",
  ]);
  expect(
    meta.hidden,
    "the blog address is read from the blog post the person picks (cinatra-ai/cinatra#6392), never a start input",
  ).not.toContain("blogPostUrl");
});

test("the copy comes from the revision the review APPROVED, read through the host's own content read", () => {
  const read = node("read_post_text");
  expect(read.data.tool, "the read is the host's content read, no package code").toBe("artifact_content_read");
  expect(read.data.input.artifactId).toBe("{{ artifactId }}");
  expect(read.data.input.representationRevisionId).toBe("{{ representationRevisionId }}");
  const into = (input) =>
    oas.data_flow_connections
      .filter((e) => e.destination_node.$component_ref === "read_post_text" && e.destination_input === input)
      .map((e) => `${e.source_node.$component_ref}.${e.source_output}`);
  expect(into("artifactId"), "the artifact the review's answer names").toEqual(["review_answer_check.artifactId"]);
  expect(
    into("representationRevisionId"),
    "the revision is the one the review's answer names, never the latest and never the start input",
  ).toEqual(["review_answer_check.representationRevisionId"]);
  expect(JSON.stringify(read.data)).not.toMatch(/linkedinRepresentationRevisionId/);
  expect(read.metadata.cinatra.riskClass).toBe("read_only");
});

test("the read is admitted by a declared artifact dependency", () => {
  expect(
    artifactDependencies(),
    "the type's owning package is declared, which is what admits the read",
  ).toContain("@cinatra-ai/linkedin-artifacts");
  for (const primitive of ["artifacts_get", "artifact_content_read"]) {
    expect(
      consumedPrimitives(),
      `${primitive} is declared in cinatra.consumes`,
    ).toContain(primitive);
  }
});

test("the copy the orchestration posts is that read, not text of its own", () => {
  const fed = oas.data_flow_connections.find(
    (e) =>
      e.source_node.$component_ref === "read_post_text" &&
      e.source_output === "text" &&
      e.destination_node.$component_ref === "publish",
  );
  expect(fed, "the pinned revision's text feeds the orchestration node").toBeTruthy();
  expect(
    bridgeNode().data.system,
    "the recipe forbids drafting: the writer made the post, this agent publishes it",
  ).toMatch(/YOU DO NOT WRITE\./);
});

// ---------------------------------------------------------------------------
// 2. "both return receipts, not artifacts" + the address written back
// ---------------------------------------------------------------------------

test("the agent emits no new artifact — it annotates the one it was handed", () => {
  expect(consumedPrimitives()).not.toContain("artifact_authoring_emit");
  expect(oasText()).not.toContain("artifact_authoring_emit");
  // And so it declares no produced type. The only write this flow makes is the
  // three-key address patch merged onto the artifact it was given: an address
  // recorded on an existing row, not a revision of the post's words. A produced
  // type would have to name a revision this flow persists, and there is none —
  // the writer agent authors the post-draft and declares it against its own end
  // node's binding.
  expect(
    manifest.cinatra.produces,
    "the publisher annotates the post-draft it was handed, and produces nothing",
  ).toEqual([]);
});

test("the address is written back onto the SAME artifact, through the host's write-back primitive", () => {
  const write = node("write_address");
  expect(write, "a deterministic node writes through objects_update").toBeTruthy();
  expect(
    write.data.input.objectId,
    "the write lands on the artifact that was read, never a new row",
  ).toBe("{{ linkedinArtifactId }}");
  // The patch reaches the artifact. The pinned runtime renders every leaf of an
  // ApiNode's data as a string, so the leaf carries the patch as JSON text
  // encoding an object, which the host's objects_update seam parses. The leaf
  // writes the patch only when every address member is present and non-empty,
  // and `{}` otherwise; the hint keeps addressPatch visible to the runtime's
  // placeholder inference.
  expect(write.data.input.data).toBe(
    "{# pyagentspec-input-hint: {{ addressPatch }} #}{% if ('linkedinPublishedUrl' in addressPatch and addressPatch['linkedinPublishedUrl']) and ('linkedinPublishedExternalId' in addressPatch and addressPatch['linkedinPublishedExternalId']) and ('linkedinPublishedRevisionId' in addressPatch and addressPatch['linkedinPublishedRevisionId']) %}{{ addressPatch | tojson }}{% else %}{}{% endif %}",
  );
  expect(
    write.metadata.cinatra.riskClass,
    "a persisting node is never labelled read_only",
  ).not.toBe("read_only");
  expect(consumedPrimitives()).toContain("objects_update");
});

// What the runtime writes for one `{{ name | tojson }}` expression: JSON text
// with sorted keys, ", " and ": " separators, and the ampersand, less-than,
// greater-than and apostrophe written as \u0026, \u003c, \u003e and \u0027.
function tojsonText(value) {
  const keys = Object.keys(value).sort();
  const body = keys
    .map((k) => `${JSON.stringify(k)}: ${JSON.stringify(value[k])}`)
    .join(", ");
  return `{${body}}`
    .replaceAll("&", "\\u0026")
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("'", "\\u0027");
}

// The leaf's text with its comments removed must be one tojson expression,
// optionally under one condition whose terms each ask one member of that
// value to be present and non-empty, with `{}` in the else branch; anything
// else is not JSON text and is refused here.
function renderLeaf(text, values) {
  const body = text.replace(/\{#[\s\S]*?#\}/g, "");
  const gated =
    /^\{% if ([^%]*) %\}(\{\{[^}]*\}\})\{% else %\}\{\}\{% endif %\}$/.exec(body);
  const expression = gated ? gated[2] : body;
  const m = /^\{\{\s*(\w+)\s*\|\s*tojson\s*\}\}$/.exec(expression);
  if (!m) throw new Error(`the write-back leaf is not one tojson expression: ${body}`);
  const value = values[m[1]];
  if (gated) {
    for (const term of gated[1].split(" and (")) {
      const t = /^\(?'(\w+)' in (\w+) and (\w+)\['(\w+)'\]\)$/.exec(term);
      if (!t || t[2] !== m[1] || t[3] !== m[1] || t[4] !== t[1]) {
        throw new Error(`the write-back condition has a term it cannot read: ${term}`);
      }
      if (!(t[1] in value) || !value[t[1]]) return "{}";
    }
  }
  return tojsonText(value);
}

test("the address is written onto the blog post the person picked, through the same primitive, in front of the write onto the artifact", () => {
  const writes = Object.entries(oas.$referenced_components)
    .filter(([, c]) => c?.component_type === "ApiNode" && c?.data?.tool === "objects_update")
    .map(([id]) => id);
  expect(writes.sort()).toEqual(["repair_linkedin_address", "write_address", "write_blog_post_address"]);
  const blog = node("write_blog_post_address");
  expect(blog.url).toBe(node("write_address").url);
  expect(blog.data.input.objectId, "the write lands on the blog post that was picked and read").toBe("{{ blogPostArtifactId }}");
  const from = (input) =>
    oas.data_flow_connections
      .filter((e) => e.destination_node.$component_ref === "write_blog_post_address" && e.destination_input === input)
      .map((e) => `${e.source_node.$component_ref}.${e.source_output}`);
  expect(from("blogPostArtifactId"), "the id of the pick the read used").toEqual(["blog_pick_check.artifactId"]);
  // The receipt LinkedIn returned, which a partial result keeps, and the pinned revision.
  expect(from("linkedinPostUrl")).toEqual(["publish.linkedinPostUrl"]);
  expect(from("linkedinPostExternalId")).toEqual(["publish.linkedinPostExternalId"]);
  expect(from("linkedinRepresentationRevisionId")).toEqual(["publish.linkedinRepresentationRevisionId"]);
  expect(blog.metadata.cinatra.riskClass).not.toBe("read_only");
  expect(blog.metadata.cinatra.addressPatchKeys).toEqual(ADDRESS_KEYS);
  expect(artifactDependencies(), "the blog post type is a declared dependency").toContain("@cinatra-ai/blog-post-artifact");
  const range = manifest.cinatra.dependencies.find((d) => d.packageName === "@cinatra-ai/blog-post-artifact").versionConstraint.range;
  expect(range, "the version that declares the LinkedIn published keys, so the read returns them").toBe("^0.1.6");
});

test("the write-back leaf renders the patch as JSON text of exactly its three declared members", () => {
  const leaf = node("write_address").data.input.data;
  const declared = Object.keys(
    bridgeNode().outputs.find((o) => o.title === "addressPatch").json_schema.properties,
  );
  expect(declared, "the members the publish step declares").toEqual(ADDRESS_KEYS);
  const patch = {
    linkedinPublishedUrl: "https://example.com/feed/update/1/?a=1&b=2",
    linkedinPublishedExternalId: "urn:li:share:1",
    linkedinPublishedRevisionId: "rev-1",
  };
  const parsed = JSON.parse(renderLeaf(leaf, { addressPatch: patch }));
  expect(Object.keys(parsed).sort(), "exactly the declared members").toEqual(
    [...declared].sort(),
  );
  expect(parsed, "every value arrives unchanged, the ampersand included").toEqual(patch);
  expect(
    JSON.parse(renderLeaf(leaf, { addressPatch: {} })),
    "nothing published is the empty record, which merges nothing",
  ).toEqual({});
  const emptyPatch = Object.fromEntries(declared.map((k) => [k, ""]));
  expect(
    JSON.parse(renderLeaf(leaf, { addressPatch: emptyPatch })),
    "the empty patch of a run that published nothing renders the empty record",
  ).toEqual({});
  for (const key of declared) {
    expect(
      JSON.parse(renderLeaf(leaf, { addressPatch: { ...patch, [key]: "" } })),
      `a patch with ${key} empty renders the empty record, never a half address`,
    ).toEqual({});
  }
});

test("the address never travels a side channel", () => {
  const text = oasText();
  for (const forbidden of [
    "blog_post_publish_linkedin_start",
    "blog_post_publish_linkedin_update",
    "blog_post_publish_linkedin_publish",
    "blog_post_publish_linkedin_cancel",
    "blog_project_get",
  ]) {
    expect(
      text,
      `${forbidden} is gone from the flow — the publish is not keyed by a blog record`,
    ).not.toContain(forbidden);
    expect(
      consumedPrimitives(),
      `${forbidden} is gone from cinatra.consumes`,
    ).not.toContain(forbidden);
  }
});

test("the patch carries exactly the three address keys", () => {
  const system = bridgeNode().data.system;
  for (const key of ADDRESS_KEYS) {
    expect(system, `the recipe names ${key}`).toContain(`"${key}"`);
  }
  const patchOutput = bridgeNode().outputs.find((o) => o.title === "addressPatch");
  expect(patchOutput, "the orchestration emits the patch").toBeTruthy();
  expect(patchOutput.type).toBe("object");
  expect(
    Object.keys(patchOutput.json_schema?.properties ?? {}),
    "the three members are DECLARED, not only described — an object level with no declared members is sent as a closed, empty object",
  ).toEqual(ADDRESS_KEYS);
  for (const key of ADDRESS_KEYS) {
    expect(
      patchOutput.json_schema.properties[key].type,
      `${key} is declared a string — every value is a non-empty string LinkedIn returned`,
    ).toBe("string");
  }
  expect(
    patchOutput.json_schema.required,
    "the derived contract carries no optional key, so every declared member is required",
  ).toEqual(ADDRESS_KEYS);
});

test("nothing published means nothing written", () => {
  expect(
    bridgeNode().data.system,
    "the recipe states the empty patch, so no empty address is ever merged",
  ).toMatch(/The empty patch is the same three keys, each the empty string/);
});

// ---------------------------------------------------------------------------
// 3. "the declared inputs/outputs updated so the pipeline's end node can bind"
// ---------------------------------------------------------------------------

test("the end node hands the pipeline the address it published", () => {
  const outputs = titles(oas.outputs);
  for (const t of [
    "linkedinArtifactId",
    "linkedinRepresentationRevisionId",
    "linkedinPostUrl",
    "linkedinPostExternalId",
    "approved",
    "addressWritten",
    "summary",
  ]) {
    expect(outputs, `${t} is a declared output`).toContain(t);
  }
  expect(titles(node("end").outputs)).toEqual(outputs);
  expect(outputs, "the blog-record draft id is not an output").not.toContain("linkedinDraftId");
});

test("the publish goes through the declared connector", () => {
  expect(consumedPrimitives()).toContain("linkedin_post_publish");
  expect(bridgeNode().data.system).toContain("linkedin_post_publish");
  const declared = (manifest.cinatra.dependencies ?? []).map((d) => d.packageName);
  expect(declared).toContain("@cinatra-ai/linkedin-connector");
});

// ---------------------------------------------------------------------------
// The flow's own integrity — a typo in a reference is a broken agent.
// ---------------------------------------------------------------------------

test("every node input is fed and every edge resolves", () => {
  const comps = oas.$referenced_components;
  const fed = new Set(
    oas.data_flow_connections.map(
      (e) => `${e.destination_node.$component_ref}.${e.destination_input}`,
    ),
  );
  for (const e of oas.data_flow_connections) {
    const src = comps[e.source_node.$component_ref];
    const dst = comps[e.destination_node.$component_ref];
    expect(src, `edge source ${e.source_node.$component_ref} exists`).toBeTruthy();
    expect(dst, `edge destination ${e.destination_node.$component_ref} exists`).toBeTruthy();
    expect(
      titles(src.outputs ?? src.inputs),
      `${e.name}: ${e.source_node.$component_ref} emits ${e.source_output}`,
    ).toContain(e.source_output);
    expect(
      titles(dst.inputs ?? dst.outputs),
      `${e.name}: ${e.destination_node.$component_ref} takes ${e.destination_input}`,
    ).toContain(e.destination_input);
  }
  for (const [id, c] of Object.entries(comps)) {
    if (id === "start") continue;
    for (const input of titles(c.inputs)) {
      expect([...fed], `${id}.${input} has an inbound edge`).toContain(`${id}.${input}`);
    }
  }
});

// ---------------------------------------------------------------------------
// 7. The convergence round: what the pinned revision means at the edges
// ---------------------------------------------------------------------------

const dataEdge = (s, so, dn, di) =>
  (oas.data_flow_connections ?? []).find(
    (c) =>
      c.source_node?.$component_ref === s &&
      c.source_output === so &&
      c.destination_node?.$component_ref === dn &&
      c.destination_input === di,
  );
const edgeInto = (dn, di) =>
  (oas.data_flow_connections ?? []).find(
    (c) => c.destination_node?.$component_ref === dn && c.destination_input === di,
  );

test("a cut-short read is never posted as the pinned revision", () => {
  const read = node("read_post_text");
  expect(titles(read.outputs), "the host's read reports truncation").toContain("truncated");
  expect(
    titles(bridgeNode().inputs),
    "the orchestration step is told about it",
  ).toContain("truncated");
  expect(
    dataEdge("read_post_text", "truncated", "publish", "truncated"),
    "and it is actually wired, not merely declared",
  ).toBeTruthy();
  const recipe = bridgeNode().data.system;
  expect(recipe).toMatch(/When `truncated` is true/);
  expect(recipe).toMatch(/Never post a cut-short copy/);
});

test("the run reports the address as written only when a patch was built", () => {
  expect(
    titles(bridgeNode().outputs),
    "the orchestration step says whether it built a patch",
  ).toContain("addressWritten");
  const e = edgeInto("end", "addressWritten");
  expect(e, "the end node's addressWritten is fed").toBeTruthy();
  expect(
    e.source_node.$component_ref,
    "from the step that knows whether there was an address — the write node's ok is true for an empty patch too",
  ).toBe("publish");
  expect(e.source_output).toBe("addressWritten");
});

test("the patch's key space is declared closed, not only described", () => {
  const write = node("write_address");
  expect(
    write.metadata.cinatra.addressPatchKeys,
    "the allowlist is a declaration the next leg can read",
  ).toEqual(ADDRESS_KEYS);
  const recipe = bridgeNode().data.system;
  expect(recipe).toMatch(/The patch's key space is CLOSED/);
  expect(
    recipe,
    "an invented key would land on the artifact's own data",
  ).toMatch(/never a field of the artifact itself/);
});

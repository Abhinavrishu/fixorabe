import assert from "node:assert/strict";
import { reciprocalRankFusion } from "./rrf.js";
import { mmr } from "./mmr.js";
import { generateFromSelection } from "./rag.js";
import { vectorSearch } from "./vectorSearch.js";
import { splitIntoChunks } from "./chunkText.js";

function unit(values) {
  const norm = Math.hypot(...values);
  return values.map((value) => value / norm);
}

const query = [1, 0];
const shared = {
  id: 1,
  content: "Broken access control overview",
  topic: "access",
  source: "A01.json",
  embedding: unit([0.75, 0.66])
};
const redundant = {
  id: 2,
  content: "Broken access control repeated",
  topic: "access",
  source: "A01.json",
  embedding: unit([0.74, 0.67])
};
const otherAngle = {
  id: 3,
  content: "Force browsing is a different access failure",
  topic: "browsing",
  source: "A11.json",
  embedding: unit([0.72, -0.69])
};
const logging = {
  id: 4,
  content: "Log access-control failures",
  topic: "logging",
  source: "A09.json",
  embedding: unit([0.2, 0.98])
};

const lists = [
  [shared, redundant],
  [shared, otherAngle],
  [shared, logging]
];

const before = lists.map((list) => list.map((doc) => doc.id));
const fused = reciprocalRankFusion(lists, { k: 60 });
const after = mmr({
  documents: fused,
  queryEmbedding: query,
  k: 3,
  lambda: 0.7
});

assert.deepEqual(before, [[1, 2], [1, 3], [1, 4]]);
assert.equal(fused[0].id, 1);
assert.ok(Math.abs(fused[0].rrfScore - 3 / 61) < 1e-12);
assert.deepEqual(fused.map((doc) => doc.id), [1, 2, 3, 4]);
assert.equal(after[0].id, 1);
assert.ok(after.findIndex((doc) => doc.id === 3) < after.findIndex((doc) => doc.id === 2));
assert.equal(after.some((doc) => doc.id === 4), false);
assert.equal("embedding" in after[0], false);
assert.equal(after[0].source, "A01.json");
assert.equal(after[0].topic, "access");

const singleLists = [
  [{ id: 10, content: "only A", source: "A05.json", topic: "injection" }],
  [{ id: 11, content: "only B", source: "A02.json", topic: "config" }],
  [{ id: 12, content: "only C", source: "A07.json", topic: "auth" }]
];
const different = reciprocalRankFusion(singleLists, { k: 60 });
assert.deepEqual(different.map((doc) => doc.id), [10, 11, 12]);
assert.ok(different.every((doc) => Math.abs(doc.rrfScore - 1 / 61) < 1e-12));

assert.deepEqual(reciprocalRankFusion([[], [], []], { k: 60 }), []);

const missing = mmr({
  documents: reciprocalRankFusion([
    [{ id: 1, content: "kept by rank", source: "A01.json" }],
    [{ id: 2, content: "second", source: "A02.json" }]
  ], { k: 60 }),
  queryEmbedding: query,
  k: 2,
  lambda: 0.7
});
assert.deepEqual(missing.map((doc) => doc.id), [1, 2]);

const invalid = mmr({
  documents: [
    { id: 7, content: "bad dimensions", embedding: [1, 0, 0], rrfScore: 0.9, source: "A01.json" },
    { id: 8, content: "valid", embedding: [1, 0], rrfScore: 0.1, source: "A05.json" }
  ],
  queryEmbedding: [1, 0],
  k: 1,
  lambda: 0.7
});
assert.deepEqual(invalid.map((doc) => doc.id), [8]);

const malformed = mmr({
  documents: [
    { id: 5, content: "malformed", embedding: "not-a-vector", rrfScore: 1 },
    { id: 6, content: "ok", embedding: "[1,0]", rrfScore: 0.2 }
  ],
  queryEmbedding: "[1,0]",
  k: 1,
  lambda: 0.7
});
assert.equal(malformed[0].id, 6);

const direct = await generateFromSelection({
  selected: [{ id: 1, content: "ctx", source: "A01.json", topic: "access" }],
  standalone: "question",
  history: [],
  answer: async () => "taught concept\nQ1. What is it?\nA1. Access control.",
  merge: async () => { throw new Error("merge should not run"); }
});
assert.equal(direct, "taught concept\nQ1. What is it?\nA1. Access control.");

await assert.rejects(
  () => generateFromSelection({
    selected: [{ id: 1, content: "ctx", source: "A01.json", topic: "access" }],
    standalone: "question",
    history: [],
    answer: async () => { throw new Error("gemini down"); },
    merge: async () => "should not merge"
  }),
  /gemini down/
);

const started = performance.now();
for (let i = 0; i < 200; i++) {
  mmr({
    documents: reciprocalRankFusion(lists, { k: 60 }),
    queryEmbedding: query,
    k: 3,
    lambda: 0.7
  });
}
const elapsed = performance.now() - started;

let supabaseFailure = "";
try {
  await vectorSearch([0.1, 0.2], 1);
  supabaseFailure = "call returned without throwing";
} catch (err) {
  supabaseFailure = err.message;
  assert.ok(supabaseFailure.length > 0);
}

console.log(JSON.stringify({
  before,
  rrf: fused.map((doc) => ({ id: doc.id, rrfScore: Number(doc.rrfScore.toFixed(6)), source: doc.source })),
  mmr: after.map((doc) => ({ id: doc.id, source: doc.source, topic: doc.topic })),
  rrfMmrMsFor200Runs: Number(elapsed.toFixed(3)),
  supabaseFailure
}, null, 2));

const chunked = splitIntoChunks(`${"Access control fails when the server trusts the client. ".repeat(40)}\n\n${"Log the denied request. ".repeat(40)}`, { size: 500, overlap: 40 });
assert.ok(chunked.length >= 2);
assert.ok(chunked.every((part) => part.length <= 500));

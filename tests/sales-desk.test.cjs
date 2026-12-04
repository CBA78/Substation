const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Core = require("../core.js");

const root = path.resolve(__dirname, "..");
const csv = fs.readFileSync(path.join(root, "leads.csv"), "utf8");
const markdown = fs.readFileSync(path.join(root, "outreach.md"), "utf8");
const leads = Core.parseLeads(csv);
const drafts = Core.parseOutreach(markdown);

test("parses all seeded public organization leads and their three segments", () => {
  assert.equal(leads.length, 49);
  assert.equal(new Set(leads.map((lead) => lead.id)).size, 49);
  assert.deepEqual(
    Object.fromEntries(Object.values(Core.SEGMENTS).map((segment) => [segment, leads.filter((lead) => lead.segment === segment).length])),
    { "Ջերմոց/այգի": 16, "Խանութ/սրճարան": 19, "Կրթություն/ակումբ": 14 },
  );
  assert.ok(leads.every((lead) => lead.organization && lead.contact && /^https?:\/\//.test(lead.source)));
  assert.ok(leads.every((lead) => lead.status === "new"));
});

test("parses nine Armenian draft messages without treating them as sent", () => {
  assert.equal(drafts.length, 9);
  assert.deepEqual(drafts.map((draft) => draft.id), ["G1", "G2", "G3", "S1", "S2", "S3", "E1", "E2", "E3"]);
  assert.ok(drafts.every((draft) => draft.text.length < 600));
  assert.ok(drafts.every((draft) => draft.text.includes("Բարև ձեզ")));
});

test("CSV parser handles BOM, quoted commas, escaped quotes, and embedded line breaks", () => {
  const parsed = Core.parseCSV('\uFEFFname,note\r\n"Cafe, Inc.","Said ""hello""\nand left"\r\n');
  assert.deepEqual(parsed, [["name", "note"], ["Cafe, Inc.", 'Said "hello"\nand left']]);
});

test("state hydration preserves local statuses and logs while refreshing source leads", () => {
  const saved = {
    leads: [
      { ...leads[0], status: "replied", notes: "human reply" },
      { id: "custom-1", custom: true, organization: "Local lead", status: "new", notes: "" },
    ],
    sends: [{ id: "send-1" }], experiments: [{ id: "exp-1" }], projects: [{ id: "project-1" }], payments: [{ id: "payment-1" }],
  };
  const state = Core.mergeState({ leads, drafts }, saved);
  assert.equal(state.leads.length, 50);
  assert.equal(state.leads[0].status, "replied");
  assert.equal(state.leads[0].notes, "human reply");
  assert.equal(state.leads.at(-1).organization, "Local lead");
  assert.equal(state.sends.length, 1);
  assert.equal(state.drafts.length, 9);
});

test("payment allocation uses the 50/20/15/15 split and exactly preserves AMD totals", () => {
  assert.deepEqual(Core.allocationBreakdown(100000), {
    part50: 50000, part20: 20000, part15A: 15000, part15B: 15000, total: 100000,
  });
  for (const amount of [0, 1, 17, 999, 100001, 10000000]) {
    const split = Core.allocationBreakdown(amount);
    assert.equal(split.total, amount);
    assert.ok(split.part50 >= 0 && split.part20 >= 0 && split.part15A >= 0 && split.part15B >= 0);
  }
});

test("sales require written agreement and actual receipts of at least half the price", () => {
  const project = { id: "p-1", price: 100000, writtenAgreed: true };
  assert.equal(Core.qualifiesProject(project, [{ projectId: "p-1", amount: 49999 }]), false);
  assert.equal(Core.qualifiesProject(project, [{ projectId: "p-1", amount: 50000 }]), true);
  assert.equal(Core.qualifiesProject({ ...project, writtenAgreed: false }, [{ projectId: "p-1", amount: 100000 }]), false);
  assert.equal(Core.projectProfit({ price: 80000, materials: 17000 }), 63000);
});

test("experiment metrics use manual sends, human replies, actual receipts, and provisional/confirmed thresholds", () => {
  const experiment = { id: "exp-demo" };
  const sends = [];
  for (let i = 0; i < 10; i += 1) sends.push({ id: `c${i}`, leadId: `control-${i}`, experimentId: experiment.id, group: "control", replied: i === 0 });
  for (let i = 0; i < 10; i += 1) sends.push({ id: `v${i}`, leadId: `variant-${i}`, experimentId: experiment.id, group: "variant", replied: i < 2 });
  const data = {
    sends,
    projects: [
      { id: "pc", leadId: "control-0", price: 100000, writtenAgreed: true },
      { id: "pv", leadId: "variant-0", price: 100000, writtenAgreed: true },
    ],
    payments: [
      { id: "pay-c", projectId: "pc", amount: 50000 },
      { id: "pay-v", projectId: "pv", amount: 40000 },
    ],
  };
  let summary = Core.summarizeExperiment(experiment, data);
  assert.equal(summary.total, 20);
  assert.equal(summary.control.replyRate, 0.1);
  assert.equal(summary.variant.replyRate, 0.2);
  assert.equal(summary.decision, "keep");
  assert.equal(summary.confidence, "provisional");
  assert.equal(summary.control.sales, 1);
  assert.equal(summary.variant.sales, 0);
  assert.equal(summary.control.revenue, 50000);
  assert.equal(summary.variant.revenue, 40000);

  for (let i = 10; i < 20; i += 1) {
    sends.push({ id: `c${i}`, leadId: `control-${i}`, experimentId: experiment.id, group: "control", replied: i === 10 });
    sends.push({ id: `v${i}`, leadId: `variant-${i}`, experimentId: experiment.id, group: "variant", replied: i < 14 });
  }
  summary = Core.summarizeExperiment(experiment, data);
  assert.equal(summary.total, 40);
  assert.equal(summary.confidence, "confirmed (n≥40)");
});

test("unbalanced experiment groups cannot be labelled provisional or confirmed", () => {
  const experiment = { id: "unbalanced" };
  const sends = [];
  for (let i = 0; i < 20; i += 1) sends.push({ id: `c${i}`, leadId: `c-lead-${i}`, experimentId: experiment.id, group: "control", replied: i < 4 });
  sends.push({ id: "v0", leadId: "v-lead-0", experimentId: experiment.id, group: "variant", replied: true });
  const summary = Core.summarizeExperiment(experiment, { sends, projects: [], payments: [] });
  assert.equal(summary.total, 21);
  assert.equal(summary.decision, "");
  assert.equal(summary.confidence, "insufficient");
});

test("TSV export keeps the results template column order and does not invent data", () => {
  const tsv = Core.toResultsTsv([], { sends: [], projects: [], payments: [] });
  const header = tsv.trimEnd().split("\n")[0].split("\t");
  assert.equal(header.length, 23);
  assert.equal(header[0], "experiment_id");
  assert.equal(header[22], "notes");
  assert.equal(tsv.trimEnd().split("\n").length, 1);
});

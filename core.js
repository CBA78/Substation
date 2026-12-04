(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SalesDeskCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SEGMENTS = {
    G: "Ջերմոց/այգի",
    S: "Խանութ/սրճարան",
    E: "Կրթություն/ակումբ",
  };

  function parseCSV(text) {
    const input = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < input.length; i += 1) {
      const char = input[i];
      if (quoted) {
        if (char === '"' && input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (char === '"') {
          quoted = false;
        } else {
          field += char;
        }
      } else if (char === '"' && field.length === 0) {
        quoted = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && input[i + 1] === "\n") i += 1;
        row.push(field);
        if (row.some((cell) => cell.trim() !== "")) rows.push(row);
        row = [];
        field = "";
      } else {
        field += char;
      }
    }

    if (field !== "" || row.length > 0) {
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
    }
    return rows;
  }

  function parseLeads(csvText) {
    const rows = parseCSV(csvText);
    if (rows.length < 2) return [];
    const headers = rows[0].map((value) => value.trim().toLowerCase());
    const index = (name) => headers.indexOf(name);
    const get = (row, name) => {
      const at = index(name);
      return at < 0 ? "" : String(row[at] ?? "").trim();
    };

    return rows.slice(1).map((row, i) => ({
      id: `lead-${String(i + 1).padStart(3, "0")}`,
      segment: get(row, "segment"),
      organization: get(row, "organization"),
      contact: get(row, "public_contact"),
      source: get(row, "source"),
      sourceStatus: get(row, "status"),
      sourceNote: get(row, "note"),
      status: "new",
      notes: "",
      custom: false,
    })).filter((lead) => lead.organization);
  }

  function parseOutreach(markdown) {
    const drafts = [];
    let current = null;
    const flush = () => {
      if (!current) return;
      const text = current.lines.join("\n").trim();
      if (text) drafts.push({ ...current.draft, text });
      current = null;
    };

    for (const line of String(markdown || "").split(/\r?\n/)) {
      const match = line.match(/^###\s+([GSE])(\d+)\s+—\s*(.+?)\s*$/);
      if (match) {
        flush();
        const [, prefix, number, title] = match;
        current = {
          draft: {
            id: `${prefix}${number}`,
            segment: SEGMENTS[prefix],
            title: title.trim(),
          },
          lines: [],
        };
      } else if (/^#{1,3}\s/.test(line)) {
        flush();
      } else if (current) {
        current.lines.push(line);
      }
    }
    flush();
    return drafts;
  }

  function mergeState(seed, saved) {
    const initial = seed || {};
    if (!saved || typeof saved !== "object") {
      return {
        version: 1,
        leads: [...(initial.leads || [])],
        drafts: [...(initial.drafts || [])],
        sends: [],
        experiments: [],
        projects: [],
        payments: [],
      };
    }

    const savedLeads = Array.isArray(saved.leads) ? saved.leads : [];
    const byId = new Map(savedLeads.filter((lead) => lead && lead.id).map((lead) => [lead.id, lead]));
    const seedLeads = (initial.leads || []).map((lead) => {
      const old = byId.get(lead.id);
      if (!old) return { ...lead };
      byId.delete(lead.id);
      return {
        ...lead,
        status: typeof old.status === "string" ? old.status : "new",
        notes: typeof old.notes === "string" ? old.notes : "",
      };
    });
    const customLeads = [...byId.values()].filter((lead) => lead.custom === true);

    return {
      version: 1,
      leads: [...seedLeads, ...customLeads],
      drafts: [...(initial.drafts || [])],
      sends: Array.isArray(saved.sends) ? saved.sends : [],
      experiments: Array.isArray(saved.experiments) ? saved.experiments : [],
      projects: Array.isArray(saved.projects) ? saved.projects : [],
      payments: Array.isArray(saved.payments) ? saved.payments : [],
    };
  }

  function receivedForProject(projectId, payments) {
    return (payments || []).reduce((total, payment) => {
      return payment.projectId === projectId ? total + (Number(payment.amount) || 0) : total;
    }, 0);
  }

  function projectProfit(project) {
    return (Number(project && project.price) || 0) - (Number(project && project.materials) || 0);
  }

  function qualifiesProject(project, payments) {
    const price = Number(project && project.price) || 0;
    return Boolean(project && project.writtenAgreed && price > 0 && receivedForProject(project.id, payments) >= price * 0.5);
  }

  function allocationBreakdown(amount) {
    const total = Math.max(0, Math.round(Number(amount) || 0));
    const part50 = Math.round(total * 0.5);
    const part20 = Math.round(total * 0.2);
    const part15A = Math.round(total * 0.15);
    const part15B = total - part50 - part20 - part15A;
    return { part50, part20, part15A, part15B, total: part50 + part20 + part15A + part15B };
  }

  function summarizeGroup(experiment, group, data) {
    const sends = (data.sends || []).filter((send) => send.experimentId === experiment.id && send.group === group);
    const leadIds = new Set(sends.map((send) => send.leadId));
    const relevantProjects = (data.projects || []).filter((project) => leadIds.has(project.leadId));
    const projectIds = new Set(relevantProjects.map((project) => project.id));
    const sales = relevantProjects.filter((project) => qualifiesProject(project, data.payments)).length;
    const revenue = (data.payments || []).reduce((total, payment) => {
      return projectIds.has(payment.projectId) ? total + (Number(payment.amount) || 0) : total;
    }, 0);
    const replies = sends.filter((send) => send.replied === true).length;
    return {
      sent: sends.length,
      replies,
      sales,
      revenue,
      replyRate: sends.length ? replies / sends.length : null,
      salePerReply: replies ? sales / replies : null,
    };
  }

  function summarizeExperiment(experiment, data) {
    const control = summarizeGroup(experiment, "control", data);
    const variant = summarizeGroup(experiment, "variant", data);
    const total = control.sent + variant.sent;
    const balancedProvisional = control.sent >= 10 && variant.sent >= 10;
    const balancedConfirmed = control.sent >= 20 && variant.sent >= 20;
    const decision = balancedProvisional
      ? (variant.replyRate > control.replyRate ? "keep" : "discard")
      : "";
    const confidence = balancedConfirmed ? "confirmed (n≥40)" : balancedProvisional ? "provisional" : "insufficient";
    return { control, variant, total, decision, confidence };
  }

  function cleanTsv(value) {
    return String(value ?? "").replace(/[\t\r\n]+/g, " ").trim();
  }

  function ratioForTsv(value) {
    return value === null || value === undefined ? "" : Number(value).toFixed(4);
  }

  function toResultsTsv(experiments, data) {
    const headers = [
      "experiment_id", "date_started", "date_ended", "segment", "control_id", "variant_id",
      "changed_variable", "hypothesis", "control_sent", "control_replies", "control_sales",
      "control_revenue_amd", "variant_sent", "variant_replies", "variant_sales", "variant_revenue_amd",
      "control_reply_rate", "variant_reply_rate", "control_sale_per_reply", "variant_sale_per_reply",
      "decision", "confidence", "notes",
    ];
    const rows = (experiments || []).map((experiment) => {
      const summary = summarizeExperiment(experiment, data);
      return [
        experiment.id,
        experiment.dateStarted,
        experiment.dateEnded || "",
        experiment.segment,
        experiment.controlDraftId,
        `${experiment.id}-variant`,
        experiment.changedVariable,
        experiment.hypothesis,
        summary.control.sent,
        summary.control.replies,
        summary.control.sales,
        summary.control.revenue,
        summary.variant.sent,
        summary.variant.replies,
        summary.variant.sales,
        summary.variant.revenue,
        ratioForTsv(summary.control.replyRate),
        ratioForTsv(summary.variant.replyRate),
        ratioForTsv(summary.control.salePerReply),
        ratioForTsv(summary.variant.salePerReply),
        summary.decision,
        summary.confidence,
        experiment.notes || "",
      ].map(cleanTsv).join("\t");
    });
    return [headers.join("\t"), ...rows].join("\n") + "\n";
  }

  return {
    SEGMENTS,
    parseCSV,
    parseLeads,
    parseOutreach,
    mergeState,
    receivedForProject,
    projectProfit,
    qualifiesProject,
    allocationBreakdown,
    summarizeExperiment,
    toResultsTsv,
  };
});

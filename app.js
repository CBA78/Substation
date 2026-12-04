(() => {
  "use strict";

  const Core = window.SalesDeskCore;
  const STORAGE_KEY = "substation.sales-desk.v1";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const VIEW_INFO = {
    dashboard: { title: "Ամփոփում", add: "Ավելացնել լիդ", addAction: "add-lead" },
    leads: { title: "Կազմակերպություններ", add: "Նոր լիդ", addAction: "add-lead" },
    drafts: { title: "Հաղորդագրություններ", add: "Նոր լիդ", addAction: "add-lead" },
    experiments: { title: "A/B փորձեր", add: "Նոր փորձ", addAction: "add-experiment" },
    projects: { title: "Նախագծեր և վաճառք", add: "Նոր նախագիծ", addAction: "add-project" },
    payments: { title: "Վճարների բաշխում", add: "Գրանցել վճար", addAction: "add-payment" },
  };

  const LEAD_STATUSES = [
    { value: "new", label: "Նոր" },
    { value: "ready", label: "Պատրաստ է" },
    { value: "sent", label: "Ուղարկվել է" },
    { value: "replied", label: "Մարդկային պատասխան" },
    { value: "customer", label: "Հաճախորդ (կանխավճարից հետո)" },
    { value: "dnc", label: "Չկապվել այլևս" },
  ];

  let seed = null;
  let state = null;
  let currentView = "dashboard";
  let leadSearch = "";
  let leadSegmentFilter = "all";
  let leadStatusFilter = "all";
  let draftSearch = "";
  let draftSegmentFilter = "all";
  let preferredDraftId = "";
  let toastTimer = null;

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));

  function safeHttpUrl(value) {
    if (!String(value || "").trim()) return "";
    try {
      const url = new URL(String(value || ""), window.location.href);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function id(prefix) {
    const token = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}-${token}`;
  }

  function todayISO() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function formatDate(value) {
    if (!value) return "—";
    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return esc(value);
    return new Intl.DateTimeFormat("hy-AM", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
  }

  function money(value) {
    const amount = Number(value) || 0;
    return `${new Intl.NumberFormat("hy-AM", { maximumFractionDigits: 0 }).format(Math.round(amount))} ֏`;
  }

  function shortMoney(value) {
    const amount = Number(value) || 0;
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(amount % 1000000 ? 1 : 0)} մլն ֏`;
    if (amount >= 10000) return `${Math.round(amount / 1000)} հազ. ֏`;
    return money(amount);
  }

  function rate(value) {
    return value === null || value === undefined ? "—" : `${(value * 100).toFixed(1)}%`;
  }

  function number(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function segmentCode(segment) {
    if (String(segment).startsWith("Ջերմոց")) return "G";
    if (String(segment).startsWith("Խանութ")) return "S";
    if (String(segment).startsWith("Կրթություն")) return "E";
    return "X";
  }

  function segmentPill(segment) {
    const code = segmentCode(segment);
    return `<span class="segment-pill segment-${code}">${esc(segment || "Այլ")}</span>`;
  }

  function statusLabel(value) {
    return LEAD_STATUSES.find((item) => item.value === value)?.label || "Նոր";
  }

  function statusPill(value) {
    const className = ({
      new: "status-new", ready: "status-ready", sent: "status-sent",
      replied: "status-replied", customer: "status-customer", dnc: "status-dnc",
    })[value] || "status-new";
    return `<span class="status-pill ${className}">${esc(statusLabel(value))}</span>`;
  }

  function leadById(leadId) {
    return state?.leads.find((lead) => lead.id === leadId) || null;
  }

  function projectById(projectId) {
    return state?.projects.find((project) => project.id === projectId) || null;
  }

  function receivedForProject(projectId) {
    return Core.receivedForProject(projectId, state.payments);
  }

  function qualifies(project) {
    return Core.qualifiesProject(project, state.payments);
  }

  function setSaveLabel(text, error = false) {
    const target = $("#save-state");
    if (!target) return;
    target.innerHTML = `<span class="save-dot"${error ? ' style="background:#c9655f;box-shadow:0 0 0 3px #fde9e7"' : ""}></span>${esc(text)}`;
  }

  function saveState() {
    if (!state) return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }));
      setSaveLabel("Պահված է այս բրաուզերում");
      return true;
    } catch (error) {
      setSaveLabel("Պահպանման խնդիր", true);
      showToast("Տվյալները չպահվեցին։ Ներբեռնեք JSON պահուստային պատճենը և ստուգեք բրաուզերի պահոցը։");
      return false;
    }
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3100);
  }

  function openModal(content, wide = false) {
    const layer = $("#modal-layer");
    const panel = $("#modal-panel");
    $("#modal-content").innerHTML = content;
    panel.classList.toggle("modal-wide", wide);
    layer.classList.add("open");
    layer.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    window.setTimeout(() => $("#modal-content input, #modal-content select, #modal-content textarea, #modal-content button:not(.modal-close)")?.focus(), 40);
  }

  function closeModal() {
    const layer = $("#modal-layer");
    layer.classList.remove("open");
    layer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    $("#modal-content").innerHTML = "";
  }

  function setView(view) {
    if (!VIEW_INFO[view]) return;
    currentView = view;
    $$(".nav-item[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    $("#topbar-title").textContent = VIEW_INFO[view].title;
    const addButton = $("#topbar-add");
    if (addButton) {
      addButton.dataset.action = VIEW_INFO[view].addAction;
      const label = $("span", addButton);
      if (label) label.textContent = VIEW_INFO[view].add;
    }
    document.body.classList.remove("sidebar-open");
    $("#mobile-menu")?.setAttribute("aria-expanded", "false");
    render();
  }

  function render() {
    if (!state) return;
    $("#nav-lead-count").textContent = String(state.leads.length);
    const root = $("#page-content");
    if (currentView === "dashboard") root.innerHTML = renderDashboard();
    else if (currentView === "leads") {
      root.innerHTML = renderLeads();
      renderLeadRows();
    }
    else if (currentView === "drafts") root.innerHTML = renderDrafts();
    else if (currentView === "experiments") root.innerHTML = renderExperiments();
    else if (currentView === "projects") root.innerHTML = renderProjects();
    else if (currentView === "payments") root.innerHTML = renderPayments();
  }

  function renderDashboard() {
    const sent = state.sends.length;
    const replies = state.sends.filter((send) => send.replied === true).length;
    const confirmedProjects = state.projects.filter(qualifies);
    const received = state.payments.reduce((sum, payment) => sum + number(payment.amount), 0);
    const leadCount = state.leads.length;
    const segments = Object.values(Core.SEGMENTS).map((name) => {
      const leads = state.leads.filter((lead) => lead.segment === name);
      const contacted = leads.filter((lead) => ["sent", "replied", "customer"].includes(lead.status)).length;
      return `<button class="segment-card" type="button" data-action="filter-segment" data-segment="${esc(name)}">
        <strong>${esc(name)}</strong><span class="segment-meta"><span>${contacted} / ${leads.length} կապի գրանցում</span><b>${leads.length}</b></span>
      </button>`;
    }).join("");
    const relativeWidth = (value, base) => base ? Math.max(value > 0 ? 4 : 0, Math.min(100, value / base * 100)) : 0;
    const activity = buildActivity();
    const activityHtml = activity.length
      ? `<ul class="focus-list">${activity.slice(0, 5).map((item) => `<li><span class="focus-number">${esc(item.icon)}</span><span><strong>${esc(item.title)}</strong><br>${esc(item.detail)} · ${esc(formatDate(item.date))}</span></li>`).join("")}</ul>`
      : `<div class="activity-empty"><span class="empty-icon">↗</span><span>Գործողություն դեռ չկա։ Սևագրերը չուղարկված են, իսկ փորձի ու վաճառքի թվերը չեն լրացվել։</span></div>`;

    return `
      <section class="dashboard-hero">
        <div class="hero-copy"><div class="kicker">${esc(new Intl.DateTimeFormat("hy-AM", { weekday: "long", day: "numeric", month: "long" }).format(new Date()))}</div>
          <h1>Աշխատեք ձեր հաջորդ քայլի վրա։</h1>
          <p>Մի տեղում պահեք հրապարակային կազմակերպական լիդերը, հաղորդագրությունների սևագրերը և միայն մարդու տրամադրած արդյունքները։ Ուղարկումն անում եք դուք՝ ձեռքով։</p>
        </div>
        <div class="hero-actions">
          <button class="button button-hero" type="button" data-view="leads">Դիտել կազմակերպությունները <span aria-hidden="true">→</span></button>
          <button class="button button-hero-ghost" type="button" data-view="drafts">Բացել սևագրերը</button>
        </div>
      </section>

      <section class="metric-grid" aria-label="Ամփոփ ցուցանիշներ">
        ${metricCard("Հրապարակային լիդեր", leadCount, "Սկզբնական ցանկից", "people", "#e9f4ef", "#27744f")}
        ${metricCard("Ձեռքով գրանցված ուղարկումներ", sent, "Այս բրաուզերում գրանցված", "send", "#edf4fb", "#47789a")}
        ${metricCard("Մարդկային պատասխաններ", replies, "Ավտոմատները չեն հաշվվում", "reply", "#fff4dd", "#ad741b")}
        ${metricCard("Փաստացի ստացված եկամուտ", shortMoney(received), "Միայն մուտքագրված վճարներ", "money", "#eaf4ed", "#347a54")}
      </section>

      <div class="dashboard-grid">
        <div class="card card-pad">
          <div class="card-title-row"><div><h2>Ըստ սեգմենտի</h2><p>Ընտրեք խումբը՝ համապատասխան կազմակերպությունները դիտելու համար։</p></div><button class="text-button" type="button" data-view="leads">Բոլորը →</button></div>
          <div class="segment-grid">${segments}</div>
        </div>
        <div class="card card-pad">
          <div class="card-title-row"><div><h2>Ձագարի ընթացքը</h2><p>Փաստացի գրանցումներ, ոչ թիրախ կամ կանխատեսում։</p></div></div>
          <div class="funnel-list">
            ${funnelRow("Ուղարկված", sent, leadCount, relativeWidth(sent, leadCount))}
            ${funnelRow("Պատասխաններ", replies, sent, relativeWidth(replies, sent))}
            ${funnelRow("Վաճառքներ", confirmedProjects.length, replies || sent, relativeWidth(confirmedProjects.length, replies || sent))}
            ${funnelRow("Ստացված AMD", shortMoney(received), received, received ? 100 : 0)}
          </div>
        </div>
        <div class="card card-pad">
          <div class="card-title-row"><div><h2>Հաջորդ անվտանգ քայլը</h2><p>Տվյալները լրացնում եք ձեր իսկ գործողություններից հետո։</p></div></div>
          <ol class="focus-list">
            <li><span class="focus-number">1</span><span>Ստուգեք կոնտակտը և աղբյուրը նախքան կապ հաստատելը։</span></li>
            <li><span class="focus-number">2</span><span>Ընտրեք սևագիր, ինքներդ ձեռքով ուղարկեք և հետո գրանցեք ուղարկումը։</span></li>
            <li><span class="focus-number">3</span><span>Փաստացի վճարը գրանցեք միայն ստանալուց հետո․ գներ կամ արդյունքներ չեն ենթադրվում։</span></li>
          </ol>
        </div>
        <div class="card card-pad">
          <div class="card-title-row"><div><h2>Վերջին ակտիվությունը</h2><p>Նշանակալի գրանցումներ այս բրաուզերում։</p></div><button class="text-button" type="button" data-view="projects">Նախագծեր →</button></div>
          ${activityHtml}
        </div>
      </div>
    `;
  }

  function metricCard(label, value, foot, icon, glow, color) {
    const paths = {
      people: '<circle cx="9" cy="8" r="3.5"/><path d="M3.5 20v-1.6a5.5 5.5 0 0 1 11 0V20M16 5.2a3.5 3.5 0 0 1 0 6.7"/>',
      send: '<path d="m3 11 18-8-8 18-2.7-7.3L3 11Z"/><path d="m10.3 13.7 4.2-4.2"/>',
      reply: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 7.7 7.7 0 0 1-3.6-.9L4 20l1.4-4.2a7.5 7.5 0 1 1 14.6-4.3Z"/>',
      money: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M12 12.5v4M10 14.5h4"/>',
    };
    return `<article class="metric-card" style="--metric-glow:${glow};--metric-color:${color}"><div class="metric-top"><span>${esc(label)}</span><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${paths[icon]}</svg></span></div><div class="metric-value">${esc(value)}</div><div class="metric-foot">${esc(foot)}</div></article>`;
  }

  function funnelRow(label, value, base, width) {
    return `<div class="funnel-row"><span class="funnel-label">${esc(label)}</span><span class="funnel-track"><span class="funnel-fill" style="display:block;width:${width}%"></span></span><span class="funnel-value">${esc(value)}</span></div>`;
  }

  function buildActivity() {
    const items = [];
    for (const send of state.sends) {
      const lead = leadById(send.leadId);
      items.push({ date: send.date, title: "Ձեռքով ուղարկումը գրանցվել է", detail: lead?.organization || "Կազմակերպություն", icon: "↗" });
    }
    for (const project of state.projects) {
      items.push({ date: project.date, title: "Նախագիծ է գրանցվել", detail: project.name || project.organization || "Նախագիծ", icon: "▤" });
    }
    for (const payment of state.payments) {
      const project = projectById(payment.projectId);
      items.push({ date: payment.date, title: "Փաստացի վճար է գրանցվել", detail: `${money(payment.amount)} · ${project?.name || "Նախագիծ"}`, icon: "֏" });
    }
    return items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function leadFiltered() {
    const query = leadSearch.trim().toLocaleLowerCase("hy-AM");
    return state.leads.filter((lead) => {
      const segmentOkay = leadSegmentFilter === "all" || lead.segment === leadSegmentFilter;
      const statusOkay = leadStatusFilter === "all" || lead.status === leadStatusFilter;
      const haystack = `${lead.organization} ${lead.contact} ${lead.segment} ${lead.sourceNote}`.toLocaleLowerCase("hy-AM");
      return segmentOkay && statusOkay && (!query || haystack.includes(query));
    }).sort((a, b) => a.organization.localeCompare(b.organization, "hy-AM"));
  }

  function renderLeads() {
    const statuses = LEAD_STATUSES.map((status) => `<option value="${status.value}"${leadStatusFilter === status.value ? " selected" : ""}>${esc(status.label)}</option>`).join("");
    const segments = Object.values(Core.SEGMENTS).map((segment) => `<option value="${esc(segment)}"${leadSegmentFilter === segment ? " selected" : ""}>${esc(segment)}</option>`).join("");
    return `
      <div class="view-heading"><div><div class="kicker">ԿԱԶՄԱԿԵՐՊԱԿԱՆ ԿՈՆՏԱԿՏՆԵՐ</div><h1>Կազմակերպություններ</h1><p>${state.leads.length} հրապարակային կազմակերպական գրառում՝ աղբյուրի հղումով։ Մինչ ուղարկելը վերահաստատեք կոնտակտը։</p></div><div class="view-heading-actions"><button class="button button-quiet" type="button" data-action="export-leads">Արտահանել CSV</button><button class="button button-primary" type="button" data-action="add-lead"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Նոր լիդ</button></div></div>
      <div class="notice notice-info"><span class="notice-icon">ⓘ</span><span>Սկզբնական լիդերը չեն նշվում որպես կապ հաստատված։ <strong>Ուղարկված</strong> է համարվում միայն մարդու ձեռքով ուղարկված և այստեղ գրանցված հաղորդագրությունը։ «Չկապվել այլևս» կարգավիճակով լիդին ուղարկում չի թույլատրվում։</span></div>
      <div class="toolbar">
        <label class="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg><input class="field-control" id="lead-search" type="search" placeholder="Որոնել կազմակերպություն կամ կոնտակտ…" value="${esc(leadSearch)}" aria-label="Որոնել լիդեր"></label>
        <select class="field-control" id="lead-segment-filter" aria-label="Ընտրել սեգմենտ" style="width:auto;min-width:165px"><option value="all">Բոլոր սեգմենտները</option>${segments}</select>
        <select class="field-control" id="lead-status-filter" aria-label="Ընտրել կարգավիճակ" style="width:auto;min-width:150px"><option value="all">Բոլոր կարգավիճակները</option>${statuses}</select>
        <span class="result-count" id="lead-result-count"></span>
      </div>
      <div class="card table-card"><div class="table-wrap"><table><thead><tr><th>Կազմակերպություն</th><th>Սեգմենտ</th><th>Հրապարակային կոնտակտ</th><th>Կարգավիճակ</th><th>Աղբյուր</th><th></th></tr></thead><tbody id="lead-table-body"></tbody></table></div></div>
    `;
  }

  function renderLeadRows() {
    const body = $("#lead-table-body");
    if (!body) return;
    const leads = leadFiltered();
    $("#lead-result-count").textContent = `${leads.length} / ${state.leads.length} կազմակերպություն`;
    if (!leads.length) {
      body.innerHTML = `<tr><td colspan="6" class="table-empty">Այս ֆիլտրերով կազմակերպություն չի գտնվել։</td></tr>`;
      return;
    }
    body.innerHTML = leads.map((lead) => {
      const href = safeHttpUrl(lead.source);
      const source = href ? `<a class="source-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Աղբյուրը բացել <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg></a>` : `<span class="field-hint">Աղբյուր չկա</span>`;
      return `<tr>
        <td class="org-cell"><strong title="${esc(lead.organization)}">${esc(lead.organization)}</strong><small>${esc(lead.sourceNote || (lead.custom ? "Ձեռքով ավելացված գրառում" : "Հրապարակային կազմակերպական կոնտակտ"))}</small></td>
        <td>${segmentPill(lead.segment)}</td>
        <td class="contact-cell">${esc(lead.contact || "Կոնտակտ տրամադրված չէ")}</td>
        <td>${statusPill(lead.status)}</td>
        <td>${source}</td>
        <td><div class="row-actions"><button class="button button-quiet button-small" type="button" data-action="open-lead" data-id="${esc(lead.id)}">Բացել</button></div></td>
      </tr>`;
    }).join("");
  }

  function renderDrafts() {
    const segmentOptions = Object.values(Core.SEGMENTS).map((segment) => `<option value="${esc(segment)}"${draftSegmentFilter === segment ? " selected" : ""}>${esc(segment)}</option>`).join("");
    return `
      <div class="view-heading"><div><div class="kicker">9 ՍԵՎԱԳԻՐ · 3 ՍԵԳՄԵՆՏ</div><h1>Հաղորդագրություններ</h1><p>Սրանք չուղարկված նախագծեր են։ Ընտրեք լիդ, պատճենեք տեքստը և ուղարկեք ինքներդ՝ ձեռքով։</p></div></div>
      <div class="notice notice-warning"><span class="notice-icon">↗</span><span>Այս կայքը <strong>չի ուղարկում</strong> էլ․ նամակ, DM կամ զանգ։ Նախ ստուգեք կազմակերպության հրապարակային կոնտակտը և հաղորդագրությունը հարմարեցրեք ձեռքով։ Եթե ստացողը մերժում է, այլևս մի՛ կապվեք։</span></div>
      <div class="draft-toolbar">
        <label class="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg><input class="field-control" id="draft-search" type="search" placeholder="Փնտրել սևագրերում…" value="${esc(draftSearch)}"></label>
        <select class="field-control" id="draft-segment-filter" style="width:auto;min-width:190px"><option value="all">Բոլոր սեգմենտները</option>${segmentOptions}</select>
      </div>
      <div class="draft-grid" id="draft-grid">${renderDraftCards()}</div>
    `;
  }

  function renderDraftCards() {
    if (!state) return "";
    const query = draftSearch.trim().toLocaleLowerCase("hy-AM");
    const drafts = state.drafts.filter((draft) => (draftSegmentFilter === "all" || draft.segment === draftSegmentFilter)
      && (!query || `${draft.id} ${draft.title} ${draft.text}`.toLocaleLowerCase("hy-AM").includes(query)));
    if (!drafts.length) return `<div class="card empty-card"><strong>Սևագիր չի գտնվել</strong><p>Փոխեք որոնման բառը կամ սեգմենտը։</p></div>`;
    return drafts.map((draft) => `<article class="card draft-card">
      <div class="draft-card-top"><div>${segmentPill(draft.segment)}<h2>${esc(draft.id)} · ${esc(draft.title)}</h2></div><button class="icon-button" type="button" title="Պատճենել" data-action="copy-draft" data-id="${esc(draft.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button></div>
      <p class="draft-text">${esc(draft.text)}</p>
      <div class="draft-card-footer"><span>${draft.text.length} նիշ · Չուղարկված</span><button class="button button-quiet button-small" type="button" data-action="use-draft" data-id="${esc(draft.id)}">Ընտրել կազմակերպություն</button></div>
    </article>`).join("");
  }

  function draftOptions(segment, selectedId = "") {
    return state.drafts.filter((draft) => !segment || draft.segment === segment).map((draft) => `<option value="${esc(draft.id)}"${draft.id === selectedId ? " selected" : ""}>${esc(draft.id)} · ${esc(draft.title)}</option>`).join("");
  }

  function renderExperiments() {
    const cards = state.experiments.length
      ? state.experiments.slice().reverse().map(renderExperimentCard).join("")
      : `<div class="card empty-card"><strong>Փորձ դեռ չկա</strong><p>Սկսեք մեկ սեգմենտից, ընտրեք վերահսկիչ սևագիր և փոխեք տարբերակում միայն մեկ փոփոխական։ Նախնական 10+10-ը ազդանշան է, ոչ ապացույց։</p></div>`;
    return `
      <div class="view-heading"><div><div class="kicker">ՄԱՐԴԿԱՅԻՆ ԱՐԴՅՈՒՆՔՆԵՐԻ ԳՐԱՆՑՈՒՄ</div><h1>A/B փորձեր</h1><p>Ուղարկումները գրանցվում են միայն ձեր ձեռքով կատարվելուց հետո։</p></div><div class="view-heading-actions"><button class="button button-quiet" type="button" data-action="export-tsv">Արտահանել results.tsv</button></div></div>
      <div class="notice notice-info"><span class="notice-icon">ⓘ</span><span><strong>Փորձի շեմեր․</strong> առնվազն 20 ընդհանուր ուղարկումից հետո կարելի է տեսնել նախնական keep/discard համեմատություն։ «Հաստատված» չի նշվում մինչև առնվազն 40 ուղարկում՝ 20-ական յուրաքանչյուր խմբում։ Փոքր նմուշը երաշխիք չէ։</span></div>
      <div class="experiment-layout">
        <section class="card form-card">
          <div class="card-title-row"><div><h2>Նոր փորձ</h2><p>Վերահսկիչ տեքստը պատճենվում է տարբերակի դաշտ։ Այնտեղ խմբագրեք միայն մեկ փոփոխական։</p></div></div>
          <form class="form-stack" data-form="experiment">
            <div class="field"><label for="exp-name">Փորձի անուն</label><input class="field-control" id="exp-name" name="name" required maxlength="90" placeholder="Օրինակ՝ G1 բացման նախադասություն"></div>
            <div class="form-grid">
              <div class="field"><label for="exp-segment">Սեգմենտ</label><select class="field-control" id="exp-segment" name="segment" required>${Object.values(Core.SEGMENTS).map((segment, i) => `<option value="${esc(segment)}"${i === 0 ? " selected" : ""}>${esc(segment)}</option>`).join("")}</select></div>
              <div class="field"><label for="exp-date">Սկսելու ամսաթիվ</label><input class="field-control" id="exp-date" name="dateStarted" type="date" value="${todayISO()}" required></div>
            </div>
            <div class="field"><label for="exp-control">Վերահսկիչ սևագիր</label><select class="field-control" id="exp-control" name="controlDraftId" required>${draftOptions(Object.values(Core.SEGMENTS)[0], state.drafts.find((draft) => draft.segment === Object.values(Core.SEGMENTS)[0])?.id)}</select></div>
            <div class="field"><label for="exp-variable">Փոփոխվող մեկ փոփոխական</label><input class="field-control" id="exp-variable" name="changedVariable" required maxlength="100" placeholder="Օր․ առաջին նախադասությունը"><span class="field-hint">Փորձի երկու խմբերում փոխեք միայն այս նշված տարրը։</span></div>
            <div class="field"><label for="exp-hypothesis">Ստուգելի վարկած</label><textarea class="field-control" id="exp-hypothesis" name="hypothesis" required maxlength="400" placeholder="Ի՞նչ չափելի տարբերություն եք ակնկալում և ինչո՞ւ։"></textarea></div>
            <div class="field"><label for="exp-variant">Տարբերակի տեքստ</label><textarea class="field-control" id="exp-variant" name="variantText" rows="6" required maxlength="600"></textarea><span class="field-hint">Սկզբում նույնն է, ինչ վերահսկիչը։ Խմբագրեք միայն մեկ փոփոխականը․ պահպանվելու է հենց այս տեքստը։</span></div>
            <div class="form-actions"><button class="button button-primary" type="submit">Ստեղծել փորձը</button></div>
          </form>
        </section>
        <section><div class="card-title-row"><div><h2>Գործող փորձեր</h2><p>Արդյունքները հաշվարկվում են միայն գրանցված ձեռքով ուղարկումներից։</p></div></div><div class="experiment-list">${cards}</div></section>
      </div>
    `;
  }

  function renderExperimentCard(experiment) {
    const summary = Core.summarizeExperiment(experiment, state);
    const pct = Math.min(100, Math.min(summary.control.sent / 20, summary.variant.sent / 20) * 100);
    const decisionText = summary.decision === "keep" ? "Տարբերակի պատասխանների տոկոսը բարձր է՝ նախնական keep" : summary.decision === "discard" ? "Տարբերակի տոկոսը բարձր չէ՝ discard ըստ ընթացիկ կանոնի" : summary.total >= 20 ? "Լրացրեք առնվազն 10 ուղարկում յուրաքանչյուր խմբում՝ նախնական համեմատության համար։" : "Որոշման համար բավարար ուղարկում դեռ չկա։";
    const confidenceClass = summary.confidence.startsWith("confirmed") ? "confirmed" : "";
    const control = state.drafts.find((draft) => draft.id === experiment.controlDraftId);
    return `<article class="card experiment-card">
      <div class="experiment-card-head"><div><h3>${esc(experiment.name)}</h3><p>${esc(experiment.segment)} · Սկիզբ՝ ${esc(formatDate(experiment.dateStarted))}${control ? ` · Վերահսկիչ՝ ${esc(control.id)}` : ""}</p></div><span class="confidence-pill ${confidenceClass}">${summary.confidence === "insufficient" ? "Տվյալներ են հավաքվում" : esc(summary.confidence)}</span></div>
      <p><strong>Փոփոխական․</strong> ${esc(experiment.changedVariable)} · <strong>Վարկած․</strong> ${esc(experiment.hypothesis)}</p>
      <details class="experiment-details"><summary>Դիտել վերահսկիչի և տարբերակի տեքստերը</summary><div class="experiment-message-pair"><div><strong>Վերահսկիչ</strong><p class="message-preview">${esc(control?.text || "Սևագիրը չի գտնվել")}</p></div><div><strong>Տարբերակ</strong><p class="message-preview">${esc(experiment.variantText)}</p></div></div></details>
      <div class="experiment-progress"><div class="progress-copy"><span>Վերահսկիչ ${summary.control.sent}/20 · Տարբերակ ${summary.variant.sent}/20</span><span>${summary.confidence.startsWith("confirmed") ? "Երկու խմբի շեմը լրացված է" : "10+10՝ նախնական · 20+20՝ հաստատման շեմ"}</span></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div></div>
      <div class="experiment-stats">
        ${experimentStat("Վերահսկիչ", `${summary.control.sent} ուղարկում`, `${summary.control.replies} պատասխան · ${rate(summary.control.replyRate)}`)}
        ${experimentStat("Տարբերակ", `${summary.variant.sent} ուղարկում`, `${summary.variant.replies} պատասխան · ${rate(summary.variant.replyRate)}`)}
        ${experimentStat("Վաճառքներ", `${summary.control.sales + summary.variant.sales}`, "Միայն 50% կանխավճարից հետո")}
        ${experimentStat("Ստացված AMD", shortMoney(summary.control.revenue + summary.variant.revenue), "Իրական ստացված մուտքեր")}
      </div>
      <div class="experiment-decision">${esc(decisionText)} ${summary.decision ? `· Վստահություն՝ ${esc(summary.confidence)}` : ""}</div>
      <div class="experiment-card-footer">${experiment.dateEnded ? `<span class="field-hint">Ավարտված՝ ${esc(formatDate(experiment.dateEnded))}</span>` : `<button class="button button-quiet button-small" type="button" data-action="finish-experiment" data-id="${esc(experiment.id)}">Ավարտել փորձը և նշել ամսաթիվը</button>`}</div>
    </article>`;
  }

  function experimentStat(label, value, foot) {
    return `<div class="experiment-stat"><strong>${esc(value)}</strong><small>${esc(label)}<br>${esc(foot)}</small></div>`;
  }

  function renderProjects() {
    const received = state.payments.reduce((sum, payment) => sum + number(payment.amount), 0);
    const sold = state.projects.filter(qualifies);
    const grossMargin = state.projects.reduce((sum, project) => sum + Core.projectProfit(project), 0);
    const rows = state.projects.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((project) => {
      const lead = leadById(project.leadId);
      const paid = receivedForProject(project.id);
      const qualifiesSale = qualifies(project);
      const status = qualifiesSale ? `<span class="status-pill status-customer">Վաճառք հաստատված</span>` : project.writtenAgreed ? `<span class="status-pill status-replied">Կանխավճարի շեմը չի լրացել</span>` : `<span class="status-pill status-new">Գրավոր հաստատում չկա</span>`;
      return `<tr>
        <td>${esc(formatDate(project.date))}</td>
        <td class="project-name"><strong>${esc(project.name)}</strong><small>${esc(lead?.organization || project.organization || "Անկախ նախագիծ")}</small></td>
        <td class="money-cell">${money(project.price)}</td>
        <td class="money-cell">${money(project.materials)}</td>
        <td class="money-cell">${money(paid)}<small> / ${money(project.price * 0.5)} շեմ</small></td>
        <td class="money-cell">${money(Core.projectProfit(project))}<small>${project.hours > 0 ? ` · ${money(Core.projectProfit(project) / project.hours)}/ժ` : ""}</small></td>
        <td>${status}</td>
        <td><button class="button button-quiet button-small" type="button" data-action="new-payment-for-project" data-id="${esc(project.id)}">+ Վճար</button></td>
      </tr>`;
    }).join("");
    return `
      <div class="view-heading"><div><div class="kicker">ՓԱՍՏԱՑԻ ՊԱՏՎԵՐՆԵՐ ԵՎ ԱՇԽԱՏԱՆՔ</div><h1>Նախագծեր և վաճառք</h1><p>Գինն ու ծախսերը մուտքագրեք միայն գրավոր համաձայնեցումից հետո։ Վաճառքը հաշվվում է 50% ստացված կանխավճարի դեպքում։</p></div><div class="view-heading-actions"><button class="button button-primary" type="button" data-action="add-project"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Նոր նախագիծ</button></div></div>
      <div class="notice notice-info"><span class="notice-icon">ⓘ</span><span>Շահույթ = համաձայնեցված գին − նյութեր․ հարկերը ներառված չեն, քանի որ հարկային տվյալ չի տրամադրվել։ Առանց գրավոր հաստատման և փաստացի ստացված առնվազն 50% կանխավճարի նախագիծը վաճառք չի համարվում։</span></div>
      <div class="project-summary-grid">
        ${summaryChip("Նախագծեր", state.projects.length)}
        ${summaryChip("Վաճառք (50%+ կանխավճար)", sold.length)}
        ${summaryChip("Փաստացի ստացված", shortMoney(received))}
        ${summaryChip("Հաշվարկված շահույթ", shortMoney(grossMargin))}
      </div>
      <div class="card table-card"><div class="table-wrap"><table><thead><tr><th>Ամսաթիվ</th><th>Նախագիծ / կազմակերպություն</th><th>Գին</th><th>Նյութեր</th><th>Ստացված / կանխավճարի շեմ</th><th>Շահույթ / ժամ</th><th>Վիճակ</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="8" class="table-empty">Իրական նախագիծ դեռ չկա։ Ավելացնելիս լրացրեք միայն գրավոր համաձայնեցված տվյալները։</td></tr>`}</tbody></table></div></div>
    `;
  }

  function summaryChip(label, value) {
    return `<div class="summary-chip"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  }

  function renderPayments() {
    const total = state.payments.reduce((sum, payment) => sum + number(payment.amount), 0);
    const parts = Core.allocationBreakdown(total);
    const paymentRows = state.payments.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((payment) => {
      const project = projectById(payment.projectId);
      const split = Core.allocationBreakdown(payment.amount);
      return `<article class="payment-entry">
        <div class="payment-entry-title"><strong>${esc(project?.name || "Նախագիծը հեռացված է")}</strong><small>${esc(formatDate(payment.date))}${payment.kind ? ` · ${esc(payment.kind)}` : ""}${payment.note ? ` · ${esc(payment.note)}` : ""}</small></div>
        <div class="payment-entry-amount">${money(payment.amount)}</div>
        <div class="payment-breakdown">${shareChip("50%", split.part50)}${shareChip("20%", split.part20)}${shareChip("15%", split.part15A)}${shareChip("15%", split.part15B)}</div>
        <button class="icon-button" type="button" title="Հեռացնել սխալ մուտքը" aria-label="Հեռացնել վճարի մուտքը" data-action="delete-payment" data-id="${esc(payment.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg></button>
      </article>`;
    }).join("");
    return `
      <div class="view-heading"><div><div class="kicker">ՓԱՍՏԱՑԻ ՍՏԱՑՎԱԾ ՎՃԱՐՆԵՐ</div><h1>Վճարների բաշխում</h1><p>Յուրաքանչյուր փաստացի ստացված վճար/տրանշ առանձին գրանցեք։ Կանխավճարների գումար մի մուտքագրեք, մինչև այն ստացված չլինի։</p></div><div class="view-heading-actions"><button class="button button-primary" type="button" data-action="add-payment"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Գրանցել վճար</button></div></div>
      <div class="notice notice-warning"><span class="notice-icon">֏</span><span>Բաշխման բաժինների անուններն ու նպատակները տրամադրված չեն, ուստի նշված են միայն տոկոսներով։ Մուտքերը բաժանվում են 50% / 20% / 15% / 15%։ Ամբողջ դրամի ճշգրտման դեպքում վերջին 15% բաժինը հավասարակշռում է մնացորդը։</span></div>
      <div class="project-summary-grid">
        ${summaryChip("Ընդամենը ստացված", money(total))}
        ${summaryChip("50% բաժին", money(parts.part50))}
        ${summaryChip("20% բաժին", money(parts.part20))}
        ${summaryChip("15% + 15% բաժիններ", `${money(parts.part15A)} · ${money(parts.part15B)}`)}
      </div>
      <div class="card card-pad" style="margin-bottom:14px"><div class="card-title-row"><div><h2>Ստացված վճարներ</h2><p>Բաշխումն ավտոմատ հաշվարկվում է յուրաքանչյուր գրանցված մուտքի համար։</p></div><span class="segment-pill">${state.payments.length} գրառում</span></div>
        <div class="payment-list">${paymentRows || `<div class="empty-card"><strong>Վճար դեռ չի գրանցվել</strong><p>Եկամուտը զրո է մնում, մինչև իրական վճարը ձեռքով գրանցեք։</p></div>`}</div>
      </div>
    `;
  }

  function shareChip(label, amount) {
    return `<span class="share-chip">${esc(label)} · ${esc(money(amount))}</span>`;
  }

  function openLeadModal(leadId) {
    const lead = leadById(leadId);
    if (!lead) return;
    const drafts = state.drafts.filter((draft) => draft.segment === lead.segment);
    const initialDraft = drafts.find((draft) => draft.id === preferredDraftId) || drafts[0];
    preferredDraftId = "";
    const experiments = state.experiments.filter((experiment) => experiment.segment === lead.segment && !experiment.dateEnded);
    const statusChoices = LEAD_STATUSES.map((item) => {
      const disabled = item.value === "customer" && lead.status !== "customer" ? " disabled" : "";
      return `<option value="${item.value}"${lead.status === item.value ? " selected" : ""}${disabled}>${esc(item.label)}</option>`;
    }).join("");
    const source = safeHttpUrl(lead.source);
    const history = state.sends.filter((send) => send.leadId === lead.id).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const historyHtml = history.length ? `<div class="modal-section"><div class="modal-section-title">Ուղարկումների պատմություն</div>${history.slice(0, 4).map((send) => {
      const experiment = state.experiments.find((item) => item.id === send.experimentId);
      return `<ul class="focus-list"><li><span class="focus-number">↗</span><span>${esc(formatDate(send.date))} · ${esc(send.channel || "ձեռքով")} ${send.replied ? "· մարդկային պատասխան գրանցված է" : ""}${experiment ? ` · ${esc(experiment.name)} / ${send.group === "variant" ? "տարբերակ" : "վերահսկիչ"}` : ""}</span></li></ul>`;
    }).join("")}</div>` : "";

    openModal(`
      <div class="modal-head"><div class="kicker">${esc(lead.segment)}</div><h2 id="modal-title">${esc(lead.organization)}</h2><p>Սկզբնական կոնտակտը հրապարակային աղբյուրից է․ մինչև կապ հաստատելը վերահաստատեք այն։</p></div>
      <form class="form-stack" data-form="lead-detail" data-id="${esc(lead.id)}">
        <div class="notice notice-info"><span class="notice-icon">ⓘ</span><span><strong>Ձեռքով ուղարկում։</strong> Կայքը հաղորդագրություն չի ուղարկում։ Պատճենեք սևագիրը, ինքներդ ուղարկեք կազմակերպության հրապարակային ալիքով և միայն հետո գրանցեք ուղարկումը։</span></div>
        <div class="form-grid">
          <div class="field"><label>Հրապարակային կոնտակտ</label><div class="field-control" style="height:auto;min-height:38px;display:flex;align-items:center;line-height:1.5;overflow-wrap:anywhere">${esc(lead.contact || "Տրամադրված չէ")}</div></div>
          <div class="field"><label>Կոնտակտի աղբյուր</label><div class="field-control" style="height:auto;min-height:38px;display:flex;align-items:center;line-height:1.5;overflow-wrap:anywhere">${source ? `<a class="source-link" href="${esc(source)}" target="_blank" rel="noopener noreferrer">Բացել հրապարակային աղբյուրը ↗</a>` : "Աղբյուր չկա"}</div></div>
        </div>
        ${lead.sourceNote ? `<div class="field-hint">Աղբյուրի նշում․ ${esc(lead.sourceNote)}</div>` : ""}
        <div class="form-grid">
          <div class="field"><label for="lead-status">Կարգավիճակ</label><select class="field-control" id="lead-status" name="status">${statusChoices}</select></div>
          <div class="field"><label for="lead-experiment">A/B փորձ (ըստ ցանկության)</label><select class="field-control" id="lead-experiment" name="experimentId"><option value="">Առանց փորձի</option>${experiments.map((experiment) => `<option value="${esc(experiment.id)}">${esc(experiment.name)}</option>`).join("")}</select></div>
        </div>
        <div class="form-grid" id="experiment-group-row" hidden>
          <div class="field"><label for="send-group">Փորձի խումբ</label><select class="field-control" id="send-group" name="group"><option value="control">Վերահսկիչ</option><option value="variant">Մեկ փոփոխված տարբերակ</option></select></div>
          <div class="field"><span class="field-hint" style="padding-top:25px">Մի փորձի շրջանակում նույն կազմակերպությանը գրանցեք միայն մեկ խմբում։</span></div>
        </div>
        <div class="field" id="regular-draft-row"><label for="lead-draft">Սևագիր</label><select class="field-control" id="lead-draft" name="draftId">${draftOptions(lead.segment, initialDraft?.id)}</select></div>
        <div class="field"><label>Ուղարկվելու տեքստի նախադիտում</label><div class="message-preview" id="lead-message-preview">${esc(initialDraft?.text || "Այս սեգմենտի համար սևագիր չկա։")}</div><div><button class="button button-quiet button-small" type="button" data-action="copy-current-message">Պատճենել տեքստը</button></div></div>
        <div class="field"><label for="lead-notes">Ձեր նշումները</label><textarea class="field-control" id="lead-notes" name="notes" rows="2" maxlength="800" placeholder="Միայն ձեր իրական զրույցի/աշխատանքի նշումները">${esc(lead.notes || "")}</textarea></div>
        <div class="modal-section">
          <div class="modal-section-title">Գրանցել արդեն կատարված ձեռքով ուղարկումը</div>
          <div class="form-grid">
            <div class="field"><label for="send-date">Ուղարկման ամսաթիվ</label><input class="field-control" id="send-date" name="sentDate" type="date" value="${todayISO()}" required></div>
            <div class="field"><label for="send-channel">Հրապարակային ալիք</label><select class="field-control" id="send-channel" name="channel"><option>Email</option><option>Կայքի կապի ձև</option><option>Կազմակերպության հրապարակային էջ</option><option>Այլ՝ ձեռքով</option></select></div>
          </div>
          <p class="field-hint">Այս գործողությունը միայն գրանցում է ձեր արդեն ուղարկած հաղորդագրությունը։</p>
        </div>
        ${historyHtml}
        <div class="modal-actions">
          <div class="modal-actions-left"><button class="button button-quiet button-small" type="button" data-action="mark-reply" data-id="${esc(lead.id)}">Գրանցել մարդկային պատասխանը</button>${lead.status !== "customer" ? `<button class="button button-quiet button-small" type="button" data-action="add-project-for-lead" data-id="${esc(lead.id)}">Նախագիծ ավելացնել</button>` : ""}</div>
          <div class="modal-actions-left"><button class="button button-quiet" type="submit">Պահել</button><button class="button button-primary" type="button" data-action="record-send" data-id="${esc(lead.id)}"${lead.status === "dnc" ? " disabled" : ""}>Գրանցել ձեռքով ուղարկվածը</button></div>
        </div>
      </form>
    `, true);
    updateLeadDraftPreview();
  }

  function updateLeadDraftPreview() {
    const form = $('#modal-content [data-form="lead-detail"]');
    if (!form) return;
    const experimentId = form.elements.experimentId.value;
    const groupRow = $("#experiment-group-row", form);
    const draftRow = $("#regular-draft-row", form);
    const preview = $("#lead-message-preview", form);
    if (experimentId) {
      const experiment = state.experiments.find((item) => item.id === experimentId);
      if (!experiment) return;
      const group = form.elements.group.value;
      const control = state.drafts.find((draft) => draft.id === experiment.controlDraftId);
      preview.textContent = group === "variant" ? experiment.variantText : (control?.text || "Վերահսկիչ սևագիրը չի գտնվել։");
      groupRow.hidden = false;
      draftRow.hidden = true;
    } else {
      const draft = state.drafts.find((item) => item.id === form.elements.draftId.value);
      preview.textContent = draft?.text || "Այս սեգմենտի համար սևագիր չկա։";
      groupRow.hidden = true;
      draftRow.hidden = false;
    }
  }

  function openAddLeadModal() {
    openModal(`
      <div class="modal-head"><div class="kicker">ՆՈՐ ՀՐԱՊԱՐԱԿԱՅԻՆ ԿԱԶՄԱԿԵՐՊԱԿԱՆ ԿՈՆՏԱԿՏ</div><h2 id="modal-title">Ավելացնել լիդ</h2><p>Ավելացրեք միայն կազմակերպության հրապարակային բիզնես կոնտակտ։ Նոր լիդը կսկսի «Նոր» կարգավիճակով։</p></div>
      <form class="form-stack" data-form="add-lead">
        <div class="field"><label for="new-lead-name">Կազմակերպության անուն</label><input class="field-control" id="new-lead-name" name="organization" required maxlength="140"></div>
        <div class="form-grid"><div class="field"><label for="new-lead-segment">Սեգմենտ</label><select class="field-control" id="new-lead-segment" name="segment" required>${Object.values(Core.SEGMENTS).map((segment) => `<option value="${esc(segment)}">${esc(segment)}</option>`).join("")}</select></div>
        <div class="field"><label for="new-lead-contact">Հրապարակային կոնտակտ</label><input class="field-control" id="new-lead-contact" name="contact" required maxlength="220" placeholder="Ընդհանուր email / հեռախոս"></div></div>
        <div class="field"><label for="new-lead-source">Աղբյուրի URL</label><input class="field-control" id="new-lead-source" name="source" type="url" placeholder="https://…"><span class="field-hint">Օգտագործեք միայն հրապարակային կազմակերպական էջ։</span></div>
        <div class="field"><label for="new-lead-note">Աղբյուրի/կոնտակտի նշում</label><textarea class="field-control" id="new-lead-note" name="sourceNote" rows="2" maxlength="300"></textarea></div>
        <div class="modal-actions modal-actions-end"><button class="button button-quiet" type="button" data-action="close-modal">Չեղարկել</button><button class="button button-primary" type="submit">Ավելացնել</button></div>
      </form>
    `);
  }

  function openProjectModal(preselectedLeadId = "") {
    const leadOptions = state.leads.slice().sort((a, b) => a.organization.localeCompare(b.organization, "hy-AM")).map((lead) => `<option value="${esc(lead.id)}"${lead.id === preselectedLeadId ? " selected" : ""}>${esc(lead.organization)}</option>`).join("");
    openModal(`
      <div class="modal-head"><div class="kicker">ՓԱՍՏԱՑԻ ՊԱՅՄԱՆԱՎՈՐՎԱԾ ԱՇԽԱՏԱՆՔ</div><h2 id="modal-title">Նոր նախագիծ</h2><p>Գինն ու ծախսերը նշեք միայն գրավոր համաձայնեցումից հետո։ Նախագիծ ավելացնելը դեռ վաճառք չի նշանակում։</p></div>
      <form class="form-stack" data-form="add-project">
        <div class="form-grid"><div class="field"><label for="project-lead">Կազմակերպություն (ըստ ցանկության)</label><select class="field-control" id="project-lead" name="leadId"><option value="">Առանձին նախագիծ</option>${leadOptions}</select></div>
          <div class="field"><label for="project-date">Ամսաթիվ</label><input class="field-control" id="project-date" name="date" type="date" value="${todayISO()}" required></div></div>
        <div class="field"><label for="project-name">Նախագծի համառոտ անուն</label><input class="field-control" id="project-name" name="name" required maxlength="140" placeholder="Համաձայնեցված աշխատանք"></div>
        <div class="form-grid"><div class="field"><label for="project-price">Գրավոր համաձայնեցված գին (AMD)</label><input class="field-control" id="project-price" name="price" type="number" min="1" step="1" required></div>
          <div class="field"><label for="project-materials">Նյութերի փաստացի ծախս (AMD)</label><input class="field-control" id="project-materials" name="materials" type="number" min="0" step="1" value="0" required></div></div>
        <div class="field"><label for="project-hours">Աշխատաժամեր</label><input class="field-control" id="project-hours" name="hours" type="number" min="0" step="0.25" value="0"><span class="field-hint">Մուտքագրեք փաստացի ժամերը։ Շահույթ/ժամը կհաշվարկվի ավտոմատ։</span></div>
        <label class="form-check"><input type="checkbox" name="writtenAgreed"><span>Պայմաններն ու ծավալը հաճախորդի հետ գրավոր համաձայնեցված են։</span></label>
        <div class="field"><label for="project-note">Նշումներ</label><textarea class="field-control" id="project-note" name="note" rows="2" maxlength="500"></textarea></div>
        <div class="notice notice-warning"><span class="notice-icon">֏</span><span>Վաճառք կհաշվվի միայն գրավոր համաձայնեցման և փաստացի ստացված գնի առնվազն 50% կանխավճարի դեպքում։ Ստացված վճարը գրանցեք «Վճարների բաշխում» բաժնում։</span></div>
        <div class="modal-actions modal-actions-end"><button class="button button-quiet" type="button" data-action="close-modal">Չեղարկել</button><button class="button button-primary" type="submit">Պահել նախագիծը</button></div>
      </form>
    `, true);
  }

  function openPaymentModal(projectId = "") {
    if (!state.projects.length) {
      closeModal();
      setView("projects");
      showToast("Նախ գրանցեք իրական նախագիծը, հետո՝ ստացված վճարը։");
      return;
    }
    const options = state.projects.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((project) => {
      const balance = Math.max(0, number(project.price) - receivedForProject(project.id));
      const label = `${project.name} · ${money(project.price)}${balance ? ` · մնացորդ ${money(balance)}` : ""}`;
      return `<option value="${esc(project.id)}"${project.id === projectId ? " selected" : ""}>${esc(label)}</option>`;
    }).join("");
    openModal(`
      <div class="modal-head"><div class="kicker">ՄԻԱՅՆ ՓԱՍՏԱՑԻ ՍՏԱՑՎԱԾ ՄՈՒՏՔ</div><h2 id="modal-title">Գրանցել վճարը</h2><p>Մուտքագրեք գումարը միայն վճարումը ստանալուց հետո։ Կանխավճարի չափը չի ստեղծվում կամ ենթադրվում։</p></div>
      <form class="form-stack" data-form="add-payment">
        <div class="field"><label for="payment-project">Նախագիծ</label><select class="field-control" id="payment-project" name="projectId" required>${options}</select></div>
        <div class="form-grid"><div class="field"><label for="payment-date">Ստացման ամսաթիվ</label><input class="field-control" id="payment-date" name="date" type="date" value="${todayISO()}" required></div>
          <div class="field"><label for="payment-kind">Վճարի տեսակ</label><select class="field-control" id="payment-kind" name="kind"><option>Կանխավճար</option><option>Միջանկյալ վճար</option><option>Վերջնական վճար</option><option>Այլ</option></select></div></div>
        <div class="field"><label for="payment-amount">Փաստացի ստացված գումար (AMD)</label><input class="field-control" id="payment-amount" name="amount" type="number" min="1" step="1" required></div>
        <div class="field"><label for="payment-note">Նշում (ըստ ցանկության)</label><input class="field-control" id="payment-note" name="note" maxlength="180" placeholder="Անդորրագիր / փոխանցման հղում՝ առանց գաղտնի տվյալների"></div>
        <div class="modal-actions modal-actions-end"><button class="button button-quiet" type="button" data-action="close-modal">Չեղարկել</button><button class="button button-primary" type="submit">Գրանցել ստացվածը</button></div>
      </form>
    `);
  }

  function addCurrent() {
    const action = VIEW_INFO[currentView]?.addAction;
    if (action === "add-project") openProjectModal();
    else if (action === "add-payment") openPaymentModal();
    else if (action === "add-experiment") {
      setView("experiments");
      document.querySelector("#exp-name")?.focus();
    } else openAddLeadModal();
  }

  function findLatestSend(leadId) {
    return state.sends.filter((send) => send.leadId === leadId).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  }

  function refreshLeadCustomerStatus() {
    for (const lead of state.leads) {
      const hasSale = state.projects.some((project) => project.leadId === lead.id && qualifies(project));
      if (hasSale && lead.status !== "dnc") {
        lead.status = "customer";
      } else if (!hasSale && lead.status === "customer") {
        const history = state.sends.filter((send) => send.leadId === lead.id);
        lead.status = history.some((send) => send.replied) ? "replied" : history.length ? "sent" : "new";
      }
    }
  }

  function saveLeadDetail(form, close = true) {
    const lead = leadById(form.dataset.id);
    if (!lead) return false;
    const oldStatus = lead.status;
    const nextStatus = form.elements.status.value;
    if (nextStatus === "customer" && oldStatus !== "customer") {
      showToast("«Հաճախորդ» կարգավիճակը գրանցվում է միայն նախագծի և 50% փաստացի կանխավճարի հիմքով։");
      return false;
    }
    lead.status = nextStatus;
    lead.notes = form.elements.notes.value.trim();
    if (nextStatus === "replied" && oldStatus !== "replied") {
      const latest = findLatestSend(lead.id);
      if (latest) latest.replied = true;
    }
    saveState();
    if (close) {
      closeModal();
      render();
      showToast("Կազմակերպության տվյալները պահպանվեցին։");
    }
    return true;
  }

  function recordManualSend(leadId) {
    const form = $('#modal-content [data-form="lead-detail"]');
    const lead = leadById(leadId);
    if (!form || !lead) return;
    const currentStatus = form.elements.status.value;
    if (currentStatus === "dnc" || lead.status === "dnc") {
      showToast("Այս կազմակերպությունը նշված է «այլևս չկապվել»։ Ուղարկում չի գրանցվի։");
      return;
    }
    const experimentId = form.elements.experimentId.value;
    const group = form.elements.group.value;
    const date = form.elements.sentDate.value;
    const channel = form.elements.channel.value;
    let draftId = form.elements.draftId.value;
    let messageText = "";

    if (experimentId) {
      const experiment = state.experiments.find((item) => item.id === experimentId);
      if (!experiment || experiment.segment !== lead.segment || experiment.dateEnded) {
        showToast("Փորձը փակ է կամ չի համապատասխանում այս սեգմենտին։");
        return;
      }
      if (state.sends.some((send) => send.leadId === lead.id && send.experimentId === experiment.id)) {
        showToast("Այս լիդը արդեն ներառված է այս փորձի մեջ․ կրկնակի հաշվառում չի արվի։");
        return;
      }
      const control = state.drafts.find((draft) => draft.id === experiment.controlDraftId);
      draftId = group === "variant" ? `${experiment.id}-variant` : experiment.controlDraftId;
      messageText = group === "variant" ? experiment.variantText : (control?.text || "");
    } else {
      const draft = state.drafts.find((item) => item.id === draftId);
      messageText = draft?.text || "";
    }
    if (!date || !messageText) {
      showToast("Ընտրեք վավեր ամսաթիվ և սևագիր նախքան ուղարկումը գրանցելը։");
      return;
    }

    lead.notes = form.elements.notes.value.trim();
    if (!["replied", "customer"].includes(lead.status)) lead.status = "sent";
    state.sends.push({
      id: id("send"), leadId: lead.id, date, channel, draftId,
      experimentId: experimentId || "", group: experimentId ? group : "",
      messageText, replied: false,
    });
    saveState();
    closeModal();
    render();
    showToast("Ուղարկումը գրանցվեց։ Հաղորդագրությունն ուղարկվել է ձեր կողմից, կայքը այն չի ուղարկում։");
  }

  function markHumanReply(leadId) {
    const lead = leadById(leadId);
    if (!lead) return;
    const latest = findLatestSend(leadId);
    if (latest) latest.replied = true;
    if (lead.status !== "dnc" && lead.status !== "customer") lead.status = "replied";
    saveState();
    closeModal();
    render();
    showToast("Մարդկային պատասխանն է գրանցվել։ Ավտոմատ պատասխանները մի նշեք։");
  }

  function handleFormSubmit(event) {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    const formType = form.dataset.form;
    const data = new FormData(form);

    if (formType === "lead-detail") {
      saveLeadDetail(form, true);
      return;
    }

    if (formType === "add-lead") {
      const organization = String(data.get("organization") || "").trim();
      const contact = String(data.get("contact") || "").trim();
      const source = String(data.get("source") || "").trim();
      if (!organization || !contact) return;
      if (source && !safeHttpUrl(source)) {
        showToast("Աղբյուրը պետք է լինի HTTP կամ HTTPS հղում։");
        return;
      }
      state.leads.push({
        id: id("custom"), segment: String(data.get("segment") || ""), organization, contact, source,
        sourceStatus: "", sourceNote: String(data.get("sourceNote") || "").trim(),
        status: "new", notes: "", custom: true,
      });
      saveState();
      closeModal();
      render();
      showToast("Նոր կազմակերպությունը ավելացվեց «Նոր» կարգավիճակով։");
      return;
    }

    if (formType === "experiment") {
      const name = String(data.get("name") || "").trim();
      const segment = String(data.get("segment") || "");
      const controlDraftId = String(data.get("controlDraftId") || "");
      const control = state.drafts.find((draft) => draft.id === controlDraftId && draft.segment === segment);
      const variantText = String(data.get("variantText") || "").trim();
      const changedVariable = String(data.get("changedVariable") || "").trim();
      const hypothesis = String(data.get("hypothesis") || "").trim();
      if (!name || !control || !changedVariable || !hypothesis) {
        showToast("Լրացրեք անունը, սեգմենտը, վերահսկիչը, մեկ փոփոխականն ու վարկածը։");
        return;
      }
      if (!variantText || variantText.length > 600 || variantText === control.text) {
        showToast("Տարբերակի տեքստը պետք է տարբերվի վերահսկիչից և մնա 600 նիշից կարճ։");
        return;
      }
      state.experiments.push({
        id: id("exp"), name, segment, dateStarted: String(data.get("dateStarted") || todayISO()),
        controlDraftId, variantText, changedVariable, hypothesis, dateEnded: "", notes: "",
      });
      saveState();
      render();
      showToast("Փորձը ստեղծվեց։ Մինչ ուղարկելը ստուգեք, որ փոխվել է միայն մեկ տարր։");
      return;
    }

    if (formType === "add-project") {
      const price = number(data.get("price"));
      const materials = number(data.get("materials"));
      const hours = number(data.get("hours"));
      const leadId = String(data.get("leadId") || "");
      if (price <= 0 || materials < 0 || hours < 0) {
        showToast("Գինը պետք է լինի դրական թիվ, իսկ ծախսերն ու ժամերը՝ զրո կամ ավելի։");
        return;
      }
      const lead = leadById(leadId);
      state.projects.push({
        id: id("project"), leadId, organization: lead?.organization || "",
        name: String(data.get("name") || "").trim(), date: String(data.get("date") || todayISO()),
        price, materials, hours, writtenAgreed: data.get("writtenAgreed") === "on",
        note: String(data.get("note") || "").trim(),
      });
      refreshLeadCustomerStatus();
      saveState();
      closeModal();
      render();
      showToast("Նախագիծը գրանցվեց։ Վաճառք կհաշվվի միայն 50% փաստացի կանխավճարից հետո։");
      return;
    }

    if (formType === "add-payment") {
      const amount = Math.round(number(data.get("amount")));
      const projectId = String(data.get("projectId") || "");
      if (!projectById(projectId) || amount <= 0) {
        showToast("Ընտրեք նախագիծ և մուտքագրեք դրական փաստացի ստացված գումար։");
        return;
      }
      state.payments.push({
        id: id("payment"), projectId, amount, date: String(data.get("date") || todayISO()),
        kind: String(data.get("kind") || ""), note: String(data.get("note") || "").trim(),
      });
      refreshLeadCustomerStatus();
      saveState();
      closeModal();
      render();
      showToast("Փաստացի ստացված վճարը գրանցվեց և բաժանվեց 50% / 20% / 15% / 15%։");
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        if (!copied) throw new Error("Clipboard permission unavailable");
      }
      showToast("Տեքստը պատճենվեց։ Ուղարկումը կատարեք ինքներդ՝ ձեռքով։");
    } catch (_) {
      showToast("Չհաջողվեց պատճենել։ Նշեք և պատճենեք տեքստը ձեռքով։");
    }
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportBackup() {
    const backup = { ...state, exportedAt: new Date().toISOString(), source: "Substation Sales Desk" };
    download(`substation-sales-backup-${todayISO()}.json`, JSON.stringify(backup, null, 2), "application/json;charset=utf-8");
    showToast("Տվյալների JSON պահուստային պատճենը ներբեռնվեց։ Պահեք այն ապահով տեղում։");
  }

  function exportTsv() {
    const tsv = Core.toResultsTsv(state.experiments, state);
    download(`results-${todayISO()}.tsv`, "\uFEFF" + tsv, "text/tab-separated-values;charset=utf-8");
    showToast("Փորձերի TSV ֆայլը ներբեռնվեց։ Չգրանցված փորձերի դեպքում միայն վերնագիրն է։");
  }

  function exportLeads() {
    const rows = [["segment", "organization", "public_contact", "source", "status", "notes"]];
    for (const lead of state.leads) rows.push([lead.segment, lead.organization, lead.contact, lead.source, statusLabel(lead.status), lead.notes || lead.sourceNote]);
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    download(`leads-${todayISO()}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
    showToast("Կազմակերպությունների CSV-ն ներբեռնվեց։");
  }

  function importBackup() {
    $("#backup-input").click();
  }

  async function handleBackupImport(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.leads)) throw new Error("Invalid backup structure");
      if (!window.confirm("Վերականգնե՞լ այս պահուստը։ Ներկայիս լոկալ գրառումները կփոխարինվեն ներմուծվող գրառումներով։")) return;
      state = Core.mergeState(seed, parsed);
      saveState();
      closeModal();
      render();
      showToast("Պահուստը վերականգնվեց այս բրաուզերում։");
    } catch (_) {
      showToast("Ֆայլը վավեր Substation JSON պահուստ չէ։");
    } finally {
      event.target.value = "";
    }
  }

  function handleClick(event) {
    const nav = event.target.closest("[data-view]");
    if (nav) {
      event.preventDefault();
      setView(nav.dataset.view);
      return;
    }
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.action;
    const itemId = actionButton.dataset.id;

    if (action === "close-modal") closeModal();
    else if (action === "add-current") addCurrent();
    else if (action === "add-lead") openAddLeadModal();
    else if (action === "add-project") openProjectModal();
    else if (action === "add-project-for-lead") { closeModal(); openProjectModal(itemId); }
    else if (action === "add-experiment") {
      setView("experiments");
      document.querySelector("#exp-name")?.focus();
    }
    else if (action === "add-payment") openPaymentModal();
    else if (action === "new-payment-for-project") openPaymentModal(itemId);
    else if (action === "open-lead") openLeadModal(itemId);
    else if (action === "copy-draft") {
      const draft = state.drafts.find((item) => item.id === itemId);
      if (draft) copyText(draft.text);
    } else if (action === "use-draft") {
      const draft = state.drafts.find((item) => item.id === itemId);
      if (draft) {
        preferredDraftId = draft.id;
        leadSegmentFilter = draft.segment;
        setView("leads");
        showToast(`${draft.id} սևագրի համար ընտրեք համապատասխան կազմակերպություն։`);
      }
    } else if (action === "copy-current-message") {
      const preview = $("#lead-message-preview");
      if (preview && preview.textContent) copyText(preview.textContent);
    } else if (action === "record-send") recordManualSend(itemId);
    else if (action === "mark-reply") markHumanReply(itemId);
    else if (action === "finish-experiment") {
      const experiment = state.experiments.find((item) => item.id === itemId);
      if (!experiment || experiment.dateEnded) return;
      if (!window.confirm("Ավարտե՞լ փորձը և գրանցել այսօրվա ամսաթիվը։ Հետագայում դրա նոր ուղարկումներ չեն գրանցվի։")) return;
      experiment.dateEnded = todayISO();
      saveState();
      render();
      showToast("Փորձի ավարտի ամսաթիվը գրանցվեց։ Արդյունքների TSV-ում կներառվի։");
    } else if (action === "export-json") exportBackup();
    else if (action === "export-tsv") exportTsv();
    else if (action === "export-leads") exportLeads();
    else if (action === "import-json") importBackup();
    else if (action === "delete-payment") {
      if (!window.confirm("Հեռացնե՞լ վճարի այս սխալ գրառումը։ Սա չի փոխում իրական վճարումը։")) return;
      state.payments = state.payments.filter((payment) => payment.id !== itemId);
      refreshLeadCustomerStatus();
      saveState();
      render();
      showToast("Վճարի գրառումը հեռացվեց։");
    } else if (action === "filter-segment") {
      leadSegmentFilter = actionButton.dataset.segment || "all";
      leadStatusFilter = "all";
      setView("leads");
    }
  }

  function handleInput(event) {
    if (event.target.id === "lead-search") {
      leadSearch = event.target.value;
      renderLeadRows();
    } else if (event.target.id === "draft-search") {
      draftSearch = event.target.value;
      const grid = $("#draft-grid");
      if (grid) grid.innerHTML = renderDraftCards();
    } else if (event.target.id === "exp-variant") {
      event.target.dataset.dirty = "true";
    }
  }

  function updateExperimentFormDrafts(resetVariant = false) {
    const segmentSelect = $("#exp-segment");
    const controlSelect = $("#exp-control");
    const variant = $("#exp-variant");
    if (!segmentSelect || !controlSelect || !variant) return;
    const segment = segmentSelect.value;
    const oldId = controlSelect.value;
    const drafts = state.drafts.filter((draft) => draft.segment === segment);
    controlSelect.innerHTML = drafts.map((draft) => `<option value="${esc(draft.id)}">${esc(draft.id)} · ${esc(draft.title)}</option>`).join("");
    if (drafts.some((draft) => draft.id === oldId)) controlSelect.value = oldId;
    const selected = drafts.find((draft) => draft.id === controlSelect.value) || drafts[0];
    if (selected && (resetVariant || variant.dataset.dirty !== "true")) {
      variant.value = selected.text;
      delete variant.dataset.dirty;
    }
  }

  function handleChange(event) {
    const target = event.target;
    if (target.id === "lead-segment-filter") {
      leadSegmentFilter = target.value;
      renderLeadRows();
    } else if (target.id === "lead-status-filter") {
      leadStatusFilter = target.value;
      renderLeadRows();
    } else if (target.id === "draft-segment-filter") {
      draftSegmentFilter = target.value;
      const grid = $("#draft-grid");
      if (grid) grid.innerHTML = renderDraftCards();
    } else if (target.id === "lead-experiment" || target.id === "send-group" || target.id === "lead-draft") {
      updateLeadDraftPreview();
    } else if (target.id === "exp-segment") {
      updateExperimentFormDrafts(true);
    } else if (target.id === "exp-control") {
      const variant = $("#exp-variant");
      const draft = state.drafts.find((item) => item.id === target.value);
      if (draft && variant && variant.dataset.dirty !== "true") variant.value = draft.text;
    }
  }

  function handleKeydown(event) {
    if (event.key === "Escape") {
      if ($("#modal-layer").classList.contains("open")) closeModal();
      else document.body.classList.remove("sidebar-open");
    }
  }

  function handleModalBackdrop(event) {
    if (event.target.id === "modal-layer") closeModal();
  }

  async function boot() {
    try {
      const [leadsResponse, outreachResponse] = await Promise.all([
        fetch("./leads.csv", { cache: "no-store" }),
        fetch("./outreach.md", { cache: "no-store" }),
      ]);
      if (!leadsResponse.ok || !outreachResponse.ok) throw new Error("Source files could not be loaded");
      const [csv, markdown] = await Promise.all([leadsResponse.text(), outreachResponse.text()]);
      seed = { leads: Core.parseLeads(csv), drafts: Core.parseOutreach(markdown) };
      if (seed.leads.length === 0) throw new Error("No lead records found");
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      } catch (_) {
        showToast("Նախորդ լոկալ պահոցը չէր կարդացվում։ Հիմնական ցանկը վերաբեռնվեց։");
      }
      state = Core.mergeState(seed, saved);
      setSaveLabel("Պահված է այս բրաուզերում");
      render();
    } catch (error) {
      console.error("Sales Desk initialization error:", error);
      $("#page-content").innerHTML = `<div class="card empty-card"><strong>Կայքը չկարողացավ կարդալ սկզբնական ֆայլերը։</strong><p>Բացեք կայքը վեբ սերվերով, ոչ թե անմիջապես file:// հասցեից։ Նախագծի պանակում գործարկեք <code>python3 -m http.server 8000</code>, ապա այցելեք <code>http://localhost:8000</code>։</p></div>`;
      setSaveLabel("Սկզբնական տվյալները չեն բեռնվել", true);
    }
  }

  document.addEventListener("click", handleClick);
  document.addEventListener("submit", handleFormSubmit);
  document.addEventListener("input", handleInput);
  document.addEventListener("change", handleChange);
  document.addEventListener("keydown", handleKeydown);
  $("#modal-layer").addEventListener("click", handleModalBackdrop);
  $("#backup-input").addEventListener("change", handleBackupImport);
  $("#mobile-menu").addEventListener("click", () => {
    const open = document.body.classList.toggle("sidebar-open");
    $("#mobile-menu").setAttribute("aria-expanded", String(open));
  });

  boot();
})();

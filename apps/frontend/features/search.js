import { connect } from "./connect.js";

export function mount(root, view, account, signal) {
  const byId = id => root.querySelector("#" + CSS.escape(id));
  let loadTimer;

  let minuteTimer;
  /* ================================================================== */
  /*  Тексты: русский и китайский                                        */
  /* ================================================================== */
  const TX = {
    ru: {
      title: "Поиск товара", queue: "Заявки", report: "Отчёт", people: "Участник",
      ru: "Создание и оценка", cn: "Поиск товара",
      st_new: "Новая", st_work: "В поиске", st_review: "Ждёт оценки", st_rework: "Искать ещё", st_done: "Подошло", st_bad: "Не подошло", st_off: "Отменена",
      f_active: "В работе", f_mine: "Мои", f_review: "Ждут оценки", f_closed: "Закрытые", f_all: "Все",
      newReq: "+ Новая заявка", code: "Код клиента", what: "Что найти", qty: "Количество", price: "Желаемая цена", details: "Подробности", link: "Ссылка или пример", photos: "Фото",
      create: "Создать заявку", cancel: "Отмена", save: "Сохранить", close: "Закрыть", back: "← Все заявки",
      take: "Взять в работу", addOpt: "+ Добавить вариант", deliver: "Отправить варианты на оценку", accept: "Подошло", reject: "Не подошло", rework: "Искать ещё", cancelReq: "Отменить заявку",
      optTitle: "Что нашли", optPrice: "Цена за шт, ¥", optMoq: "Мин. партия", optLead: "Срок производства", optLink: "Ссылка (1688, фабрика)", optNote: "Комментарий", optPhoto: "Фото",
      options: "Найденные варианты", noOptions: "Вариантов пока нет.", history: "История заявки",
      created: "создал(а) заявку", taken: "взял(а) в работу", optAdded: "добавил(а) вариант", delivered: "отправил(а) варианты на оценку", accepted: "оценил(а): подошло", rejected: "оценил(а): не подошло", reworked: "вернул(а): искать ещё", cancelled: "отменил(а) заявку",
      createdBy: "Создал(а)", searcher: "Ищет", wait: "Ждёт", age: "Создана", comment: "Комментарий к оценке",
      reworkWhy: "Что не так? Напишите, что искать дальше", rejectWhy: "Почему не подошло (необязательно)",
      translate: "Перевести на русский", translating: "Перевожу…", trOf: "Перевод", trNo: "Перевод сейчас недоступен.",
      late: "без ответа больше 24 ч", noRequests: "Заявок пока нет.", noSearches: "Пока ни одну заявку не взяли в работу.",
      period: "Период", today: "Сегодня", d7: "7 дней", d30: "30 дней",
      rTaken: "Взял в работу", rDelivered: "Отправил варианты", rTakeT: "Среднее время до взятия", rSearchT: "Среднее время поиска", rOk: "Подошло с первого раза", rRework: "Возвращено «искать ещё»",
      rCreated: "Создал заявок", rReviewT: "Среднее время оценки",
      dayT: "День по часам", dayHint: "Время Китая. Каждая клетка — час; цифра — сколько действий.", first: "Первое действие", last: "Последнее действие", gap: "Самый долгий перерыв", noActs: "В этот день действий нет.",
      nowT: "Сейчас", inQueue: "Ждут, пока возьмут", inWork: "В поиске", toReview: "Ждут оценки", lateList: "Без ответа больше 24 часов",
      saved: "Сохранено", errSave: "Не сохранилось. Попробуйте ещё раз.", errWhat: "Напишите, что нужно найти.", errOpt: "Напишите, что нашли.", errNoOpt: "Сначала добавьте хотя бы один вариант.",
      you: "Вы", someone: "Сотрудник", min: "мин", h: "ч", d: "д", ago: "назад", sec: "только что", del: "Удалить", preview: "Просмотр", download: "Скачать", deletePhoto: "Удалить фото", clearPhotos: "Убрать файлы", upload: "Загружаю фото…"
    },
    zh: {
      title: "产品搜索", queue: "请求", report: "报告", people: "人员",
      ru: "创建和评估", cn: "产品搜索",
      st_new: "新请求", st_work: "搜索中", st_review: "待评估", st_rework: "需重新搜索", st_done: "已通过", st_bad: "未通过", st_off: "已取消",
      f_active: "进行中", f_mine: "我的", f_review: "待评估", f_closed: "已关闭", f_all: "全部",
      newReq: "+ 新请求", code: "客户编号", what: "要找什么", qty: "数量", price: "期望价格", details: "详细说明", link: "链接或样品", photos: "照片",
      create: "创建请求", cancel: "取消", save: "保存", close: "关闭", back: "← 全部请求",
      take: "开始处理", addOpt: "+ 添加选项", deliver: "提交选项待评估", accept: "通过", reject: "不通过", rework: "继续寻找", cancelReq: "取消请求",
      optTitle: "找到的产品", optPrice: "单价, ¥", optMoq: "最小起订量", optLead: "生产周期", optLink: "链接 (1688, 工厂)", optNote: "备注", optPhoto: "照片",
      options: "找到的选项", noOptions: "暂无选项。", history: "请求记录",
      created: "创建了请求", taken: "开始处理", optAdded: "添加了选项", delivered: "提交了选项待评估", accepted: "评估：通过", rejected: "评估：不通过", reworked: "退回：继续寻找", cancelled: "取消了请求",
      createdBy: "创建人", searcher: "搜索人", wait: "等待", age: "创建于", comment: "评估备注",
      reworkWhy: "哪里不对？写下需要继续找什么", rejectWhy: "不通过的原因（可选）",
      translate: "翻译成中文", translating: "翻译中…", trOf: "翻译", trNo: "暂时无法翻译。",
      late: "超过24小时未回复", noRequests: "暂无请求。", noSearches: "暂无已接单的请求。",
      period: "时间段", today: "今天", d7: "7天", d30: "30天",
      rTaken: "开始处理", rDelivered: "提交选项", rTakeT: "平均接单时间", rSearchT: "平均搜索时间", rOk: "一次通过", rRework: "被退回继续寻找",
      rCreated: "创建请求", rReviewT: "平均评估时间",
      dayT: "按小时查看", dayHint: "中国时间。每格一小时；数字为操作次数。", first: "第一次操作", last: "最后一次操作", gap: "最长间隔", noActs: "这天没有操作。",
      nowT: "当前", inQueue: "等待接单", inWork: "搜索中", toReview: "待评估", lateList: "超过24小时未回复",
      saved: "已保存", errSave: "保存失败，请重试。", errWhat: "请写下要找什么。", errOpt: "请写下找到的产品。", errNoOpt: "请先添加至少一个选项。",
      you: "我", someone: "同事", min: "分钟", h: "小时", d: "天", ago: "前", sec: "刚刚", del: "删除", preview: "预览", download: "下载", deletePhoto: "删除照片", clearPhotos: "移除文件", upload: "正在上传照片…"
    }
  };
  let LANG = (() => { try { return localStorage.getItem("tw-search-lang") || (account.role === "cn" ? "zh" : "ru"); } catch { return "ru"; } })();
  const t = k => (TX[LANG || "ru"] || TX.ru)[k] ?? TX.ru[k] ?? k;

  /* ================================================================== */
  /*  Состояние                                                          */
  /* ================================================================== */
  const S = { db: null, assets: null, myId: account.id,
    reqs: [], events: [], opts: [], optUnsub: null, tab: "queue", open: null, filter: "active", form: null, oform: null, why: null,
    rep: { period: "d7", day: "", person: "" }, msg: null, busy: false, trBusy: "" };
  const STAT = { new: "--s-new", work: "--s-work", review: "--s-review", rework: "--s-work", done: "--s-done", bad: "--s-bad", off: "--s-off" };
  const DAY = 864e5, H = 36e5;
  const CAN_TRANSLATE = typeof window.Translator?.create === "function";

  /* ---------- утилиты ---------- */
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  const TZ = "Asia/Shanghai";
  function parts(ms) { const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(ms)); const o = {}; p.forEach(x => o[x.type] = x.value); if (o.hour === "24") o.hour = "00"; return o; }
  function dayKey(ms) { const o = parts(ms); return `${o.year}-${o.month}-${o.day}`; }
  function hourOf(ms) { return +parts(ms).hour; }
  function fmtTime(ms) { const o = parts(ms); return `${o.day}.${o.month} ${o.hour}:${o.minute}`; }
  function fmtHM(ms) { const o = parts(ms); return `${o.hour}:${o.minute}`; }
  function dur(ms) { if (!(ms >= 0)) return "—"; const m = Math.round(ms / 6e4); if (m < 60) return `${m} ${t("min")}`; const h = Math.floor(m / 60), mm = m % 60; if (h < 48) return `${h} ${t("h")}${mm ? " " + mm + " " + t("min") : ""}`; return `${Math.floor(h / 24)} ${t("d")} ${h % 24} ${t("h")}`; }
  function ago(ms) { const d = Date.now() - ms; return d < 6e4 ? t("sec") : `${dur(d)} ${t("ago")}`; }
  function nameOf(uid) { if (!uid) return "—"; return uid === S.myId ? t("you") : t("someone"); }
  function setStatus(text, warn = false) { view.setStatus(text, warn); }
  function gate(title, text) { view.setTabs([], ""); view.setMain(`<div class="gate"><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`); }
  const blobUrl = id => esc(S.assets.url(id));
  function avg(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN; }

  /* ================================================================== */
  /*  Подключение                                                        */
  /* ================================================================== */
  async function boot() {
    const { db, assets } = await connect("poisk", signal);
    if (signal.aborted) return;
    S.db = db; S.assets = assets;

    loadTimer = setTimeout(() => setStatus("База данных пока не отвечает. 数据库暂无响应。", true), 10000);
    const onErr = () => { clearTimeout(loadTimer); setStatus("Не удалось загрузить данные из базы данных. 数据加载失败。", true); };
    const ok = () => { clearTimeout(loadTimer); setStatus(""); };
    db.collection("requests").onSnapshot(snap => { ok(); S.reqs = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, onErr);
    db.collection("events").onSnapshot(snap => { S.events = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, onErr);
    bindEvents(); buildTabs(); render(true);
  }

  /* ================================================================== */
  /*  Отрисовка                                                          */
  /* ================================================================== */
  function buildTabs() {
    const keys = account.role === "owner" ? ["queue", "report"] : ["queue"];
    view.setTabs(keys.map(id => [id, t(id)]), S.tab);
    const role = (LANG === "zh" ? { owner: "所有者", ru: "俄罗斯经理", cn: "中国经理" } : { owner: "Владелец", ru: "Менеджер в России", cn: "Менеджер в Китае" })[account.role];
    view.setHeader({ title: t("title"), language: LANG, role });
    document.documentElement.lang = LANG === "zh" ? "zh-CN" : "ru";
  }
  let queued = false, force = false;
  function render(f) { if (signal.aborted || !S.db) return; if (f) force = true; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; const ff = force; force = false; if (!signal.aborted) draw(ff); }); }
  function draw(f) {
    const main = byId("main"), a = document.activeElement;
    if (!f && a && main.contains(a) && a.matches("input, textarea, select")) { a.addEventListener("blur", () => render(), { once: true }); return; }
    const y = window.scrollY;
    view.setMain(S.tab === "report" ? reportPage() : S.open ? reqPage() : queuePage());
    if (!f) window.scrollTo(0, y);
  }

  /* ---------- очередь ---------- */
  function stChip(st) { return `<span class="st" style="--st:var(${STAT[st] || "--s-off"})">${esc(t("st_" + st))}</span>`; }
  function isLate(r) { return (r.status === "new" || r.status === "rework" || r.status === "work") && Date.now() - (r.status === "rework" ? (r.reworkAt || r.createdAt) : r.createdAt) > DAY; }
  function filtered() {
    const f = S.filter, mine = r => r.createdBy === S.myId || r.takenBy === S.myId;
    return S.reqs.filter(r => f === "all" ? true : f === "mine" ? mine(r) : f === "review" ? r.status === "review" : f === "closed" ? ["done", "bad", "off"].includes(r.status) : ["new", "work", "rework", "review"].includes(r.status))
      .sort((a, b) => (isLate(b) - isLate(a)) || ((b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)));
  }
  function reqTitle(r) { return LANG === "zh" && r.titleZh ? r.titleZh : r.title; }
  function queuePage() {
    const counts = { active: 0, mine: 0, review: 0, closed: 0, all: S.reqs.length };
    for (const r of S.reqs) { if (["new", "work", "rework", "review"].includes(r.status)) counts.active++; if (r.createdBy === S.myId || r.takenBy === S.myId) counts.mine++; if (r.status === "review") counts.review++; if (["done", "bad", "off"].includes(r.status)) counts.closed++; }
    const list = filtered();
    return `<div class="list">
      ${account.role === "cn" ? "" : S.oform ? newForm() : `<div class="row"><button class="btn" data-act="new">${esc(t("newReq"))}</button></div>`}
      <div class="filters">${["active", "mine", "review", "closed", "all"].map(k => `<button class="chip" data-act="filter" data-v="${k}" aria-pressed="${S.filter === k}">${esc(t("f_" + k))}<span class="n">${counts[k]}</span></button>`).join("")}</div>
      ${list.length ? list.map(card).join("") : `<div class="empty">${esc(S.reqs.length ? "—" : t("noRequests"))}</div>`}
    </div>`;
  }
  function card(r) {
    const waitFrom = r.status === "review" ? r.deliveredAt : r.status === "rework" ? r.reworkAt : r.status === "work" ? r.takenAt : r.createdAt;
    return `<button class="req" data-act="open" data-id="${esc(r.id)}" style="--st:var(${STAT[r.status] || "--s-off"})">
      <div class="h"><b>${esc(reqTitle(r) || "—")}</b>${stChip(r.status)}${r.code ? `<span class="code">${esc(r.code)}</span>` : ""}${isLate(r) ? `<span class="late">${esc(t("late"))}</span>` : ""}</div>
      <div class="meta"><span>${esc(t("createdBy"))}: <b>${esc(nameOf(r.createdBy))}</b></span>${r.takenBy ? `<span>${esc(t("searcher"))}: <b>${esc(nameOf(r.takenBy))}</b></span>` : ""}<span>${esc(t("age"))}: ${esc(fmtTime(r.createdAt))}</span>${["new", "work", "rework", "review"].includes(r.status) && waitFrom ? `<span>${esc(t("wait"))}: <b>${esc(dur(Date.now() - waitFrom))}</b></span>` : ""}${r.optCount ? `<span>${esc(t("options"))}: <b>${r.optCount}</b></span>` : ""}</div>
    </button>`;
  }
  function newForm() {
    const f = S.oform;
    return `<form class="card" data-form="new" novalidate>
      <div class="row"><h2>${esc(t("newReq").replace("+ ", ""))}</h2><span class="spacer"></span><button type="button" class="link" data-act="close-new">${esc(t("close"))}</button></div>
      <div class="grid">
        <div class="f wide"><label for="n-what">${esc(t("what"))}</label><input id="n-what" data-bind="oform.title" value="${esc(f.title)}" autocomplete="off" placeholder="Например: защитное стекло 9H для iPhone 16, коробка с логотипом"></div>
        <div class="f"><label for="n-code">${esc(t("code"))}</label><input id="n-code" data-bind="oform.code" value="${esc(f.code)}" autocomplete="off"></div>
        <div class="f"><label for="n-qty">${esc(t("qty"))}</label><input id="n-qty" data-bind="oform.qty" value="${esc(f.qty)}" autocomplete="off" placeholder="2000 шт"></div>
        <div class="f"><label for="n-price">${esc(t("price"))}</label><input id="n-price" data-bind="oform.price" value="${esc(f.price)}" autocomplete="off" placeholder="до 3 ¥ за шт"></div>
        <div class="f wide"><label for="n-details">${esc(t("details"))}</label><textarea id="n-details" data-bind="oform.details">${esc(f.details)}</textarea></div>
        <div class="f wide"><label for="n-link">${esc(t("link"))}</label><input id="n-link" data-bind="oform.link" value="${esc(f.link)}" autocomplete="off"></div>
        ${photoPicker("n-photos", f.files, t("photos"), 6)}
      </div>
      <div class="row"><button type="button" class="btn" data-act="create" ${S.busy ? "disabled" : ""}>${esc(t("create"))}</button><span class="status ${S.msg?.where === "new" ? S.msg.cls : ""}" role="status">${S.msg?.where === "new" ? esc(S.msg.text) : ""}</span></div>
    </form>`;
  }

  /* ---------- заявка ---------- */
  function reqPage() {
    const r = S.reqs.find(x => x.id === S.open);
    if (!r) return `<div class="empty"><button class="link" data-act="back">${esc(t("back"))}</button></div>`;
    const evs = S.events.filter(e => e.reqId === r.id).sort((a, b) => a.ts - b.ts);
    const showTr = LANG === "zh" ? (r.titleZh || r.detailsZh) : false;
    const canTake = account.role !== "ru" && (r.status === "new" || r.status === "rework");
    const iSearch = r.status === "work" && (account.role === "owner" || (account.role === "cn" && r.takenBy === account.id));
    const canReview = r.status === "review" && account.role !== "cn";
    const canDeletePhotos = (account.role === "owner" || (account.role === "ru" && r.createdBy === account.id));
    const canCancel = account.role !== "cn" && ["new", "work", "rework"].includes(r.status);
    const comment = r.comment ? (LANG === "zh" && r.commentZh ? r.commentZh : r.comment) : "";
    return `<div class="list">
      <div><button class="link" data-act="back">${esc(t("back"))}</button></div>
      <section class="card">
        <div class="row"><h2 style="overflow-wrap:anywhere">${esc(r.title || "—")}</h2>${stChip(r.status)}${isLate(r) ? `<span class="late">${esc(t("late"))}</span>` : ""}</div>
        <dl class="kv">
          ${r.code ? `<dt>${esc(t("code"))}</dt><dd><b>${esc(r.code)}</b></dd>` : ""}
          ${r.qty ? `<dt>${esc(t("qty"))}</dt><dd>${esc(r.qty)}</dd>` : ""}
          ${r.price ? `<dt>${esc(t("price"))}</dt><dd>${esc(r.price)}</dd>` : ""}
          ${r.details ? `<dt>${esc(t("details"))}</dt><dd style="white-space:pre-wrap">${esc(r.details)}</dd>` : ""}
          ${r.link ? `<dt>${esc(t("link"))}</dt><dd>${/^https?:\/\//.test(r.link) ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.link)}</a>` : esc(r.link)}</dd>` : ""}
          <dt>${esc(t("createdBy"))}</dt><dd>${esc(nameOf(r.createdBy))} · ${esc(fmtTime(r.createdAt))}</dd>
          ${r.takenBy ? `<dt>${esc(t("searcher"))}</dt><dd>${esc(nameOf(r.takenBy))}</dd>` : ""}
        </dl>
        ${(r.photos || []).length ? `<div class="photos">${r.photos.map(id => photoAttachment(id, canDeletePhotos ? `<button type="button" class="link small" data-act="delete-request-photo" data-photo="${esc(id)}" ${S.busy ? "disabled" : ""}>${esc(t("deletePhoto"))}</button>` : "")).join("")}</div>` : ""}
        ${showTr ? `<div class="tr"><span class="lbl">${esc(t("trOf"))}</span>${esc([r.titleZh, r.detailsZh].filter(Boolean).join("\n\n"))}</div>` : ""}
        ${LANG === "zh" && !r.titleZh && CAN_TRANSLATE ? `<div><button class="btn ghost small" data-act="tr-req" ${S.trBusy ? "disabled" : ""}>${esc(S.trBusy === "req" ? t("translating") : t("translate"))}</button></div>` : ""}
        ${comment ? `<div class="notice warn"><b>${esc(t("comment"))}:</b> ${esc(comment)}</div>` : ""}
        ${LANG === "zh" && r.comment && !r.commentZh && CAN_TRANSLATE ? `<div><button class="btn ghost small" data-act="tr-comment" ${S.trBusy ? "disabled" : ""}>${esc(S.trBusy === "comment" ? t("translating") : t("translate"))}</button></div>` : ""}
        <div class="actions">
          ${canTake ? `<button class="btn" data-act="take">${esc(t("take"))}</button>` : ""}
          ${iSearch ? `<button class="btn ghost" data-act="add-opt">${esc(t("addOpt"))}</button><button class="btn" data-act="deliver">${esc(t("deliver"))}</button>` : ""}
          ${canReview ? `<button class="btn good" data-act="review" data-v="done">${esc(t("accept"))}</button><button class="btn ghost" data-act="why" data-v="rework">${esc(t("rework"))}</button><button class="btn bad" data-act="why" data-v="bad">${esc(t("reject"))}</button>` : ""}
          ${canCancel ? `<button class="btn quiet" data-act="cancel-req">${esc(t("cancelReq"))}</button>` : ""}
        </div>
        ${S.why ? whyForm() : ""}
        <span class="status ${S.msg?.where === "req" ? S.msg.cls : ""}" role="status">${S.msg?.where === "req" ? esc(S.msg.text) : ""}</span>
      </section>
      ${S.form ? optForm() : ""}
      <section class="card"><h2>${esc(t("options"))}</h2>
        ${S.opts.length ? `<div class="opts">${S.opts.slice().sort((a, b) => a.createdAt - b.createdAt).map(o => optCard(o, r)).join("")}</div>` : `<div class="empty">${esc(t("noOptions"))}</div>`}
      </section>
      <section class="card"><h2>${esc(t("history"))}</h2>
        <div class="log">${evs.map(e => `<div class="e"><span class="t">${esc(fmtTime(e.ts))}</span><span><b>${esc(nameOf(e.uid))}</b> ${esc(t(e.type))}${e.note ? ` — <span class="muted">${esc(e.note)}</span>` : ""}</span></div>`).join("") || `<div class="empty">—</div>`}</div>
        <span class="small muted">${LANG === "zh" ? "中国时间" : "Время Китая"}</span>
      </section>
    </div>`;
  }
  function photoAttachment(id, remove = "") {
    const url = blobUrl(id);
    return `<div class="photo-attachment">
      <a href="${url}" target="_blank" rel="noopener" aria-label="${esc(t("preview"))}"><img src="${url}" alt="" loading="lazy"></a>
      <a class="small" href="${url}" download>${esc(t("download"))}</a>
      ${remove}
    </div>`;
  }
  function photoPicker(id, files, label, max) {
    if (files?.length) {
      return `<div class="f wide"><span class="small muted">${esc(label)}</span><div class="row"><span style="overflow-wrap:anywhere">${files.map(file => esc(file.name)).join(", ")}</span><button type="button" class="link small" data-act="clear-photos" data-id="${id}" ${S.busy ? "disabled" : ""}>${esc(t("clearPhotos"))}</button></div></div>`;
    }
    return `<div class="f wide"><label for="${id}">${esc(label)}</label><input id="${id}" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" ${max > 1 ? "multiple" : ""}></div>`;
  }
  function optCard(o, r) {
    const note = LANG === "ru" && o.noteRu ? o.noteRu : o.note;
    const tTitle = LANG === "ru" && o.titleRu ? o.titleRu : o.title;
    const canDel = r.status === "work" && (account.role === "owner" || (account.role === "cn" && r.takenBy === account.id));
    const needTr = LANG === "ru" && !o.titleRu && /[一-鿿]/.test((o.title || "") + (o.note || ""));
    return `<div class="opt">
      ${o.photo ? photoAttachment(o.photo, canDel ? `<button type="button" class="link small" data-act="delete-option-photo" data-id="${esc(o.id)}" data-photo="${esc(o.photo)}" ${S.busy ? "disabled" : ""}>${esc(t("deletePhoto"))}</button>` : "") : `<div class="noimg">—</div>`}
      <div style="display:grid;gap:3px;min-width:0">
        <span class="t">${esc(tTitle)}</span>
        <span class="small">${[o.price ? `${esc(t("optPrice"))}: <b>${esc(o.price)}</b>` : "", o.moq ? `${esc(t("optMoq"))}: <b>${esc(o.moq)}</b>` : "", o.lead ? `${esc(t("optLead"))}: <b>${esc(o.lead)}</b>` : ""].filter(Boolean).join(" · ")}</span>
        ${note ? `<span class="small" style="white-space:pre-wrap">${esc(note)}</span>` : ""}
        ${o.link ? (/^https?:\/\//.test(o.link) ? `<a href="${esc(o.link)}" target="_blank" rel="noopener">${esc(o.link)}</a>` : `<span class="small">${esc(o.link)}</span>`) : ""}
        <span class="small muted">${esc(nameOf(o.createdBy))} · ${esc(fmtTime(o.createdAt))}</span>
        <div class="row">${needTr && CAN_TRANSLATE ? `<button class="link small" data-act="tr-opt" data-id="${esc(o.id)}" ${S.trBusy ? "disabled" : ""}>${esc(S.trBusy === o.id ? TX.ru.translating : TX.ru.translate)}</button>` : ""}${canDel ? `<button class="link small" data-act="del-opt" data-id="${esc(o.id)}" style="color:var(--neg)">${esc(t("del"))}</button>` : ""}</div>
      </div>
    </div>`;
  }
  function optForm() {
    const f = S.form;
    return `<form class="card" data-form="opt" novalidate>
      <div class="row"><h2>${esc(t("addOpt").replace("+ ", ""))}</h2><span class="spacer"></span><button type="button" class="link" data-act="close-opt">${esc(t("close"))}</button></div>
      <div class="grid">
        <div class="f wide"><label for="o-title">${esc(t("optTitle"))}</label><input id="o-title" data-bind="form.title" value="${esc(f.title)}" autocomplete="off"></div>
        <div class="f"><label for="o-price">${esc(t("optPrice"))}</label><input id="o-price" data-bind="form.price" value="${esc(f.price)}" autocomplete="off"></div>
        <div class="f"><label for="o-moq">${esc(t("optMoq"))}</label><input id="o-moq" data-bind="form.moq" value="${esc(f.moq)}" autocomplete="off"></div>
        <div class="f"><label for="o-lead">${esc(t("optLead"))}</label><input id="o-lead" data-bind="form.lead" value="${esc(f.lead)}" autocomplete="off"></div>
        <div class="f wide"><label for="o-link">${esc(t("optLink"))}</label><input id="o-link" data-bind="form.link" value="${esc(f.link)}" autocomplete="off"></div>
        <div class="f wide"><label for="o-note">${esc(t("optNote"))}</label><textarea id="o-note" data-bind="form.note">${esc(f.note)}</textarea></div>
        ${photoPicker("o-photo", f.files, t("optPhoto"), 1)}
      </div>
      <div class="row"><button type="button" class="btn" data-act="save-opt" ${S.busy ? "disabled" : ""}>${esc(t("save"))}</button><span class="status ${S.msg?.where === "opt" ? S.msg.cls : ""}" role="status">${S.msg?.where === "opt" ? esc(S.msg.text) : ""}</span></div>
    </form>`;
  }
  function whyForm() {
    const k = S.why.kind;
    return `<div class="f"><label for="why">${esc(t(k === "rework" ? "reworkWhy" : "rejectWhy"))}</label><textarea id="why" data-bind="why.text">${esc(S.why.text)}</textarea>
      <div class="row"><button class="btn ${k === "bad" ? "bad" : ""}" data-act="review" data-v="${k}">${esc(t(k === "rework" ? "rework" : "reject"))}</button><button class="btn quiet" data-act="why-close">${esc(t("cancel"))}</button></div></div>`;
  }

  /* ---------- отчёт ---------- */
  function periodStart() { const p = S.rep.period; const today0 = Date.parse(dayKey(Date.now()) + "T00:00:00+08:00"); return p === "today" ? today0 : p === "d7" ? today0 - 6 * DAY : today0 - 29 * DAY; }
  function reportPage() {
    const from = periodStart();
    const ev = S.events.filter(e => e.ts >= from);
    const people = [...new Set(S.events.filter(e => e.type === "taken").map(e => e.uid))];
    const ruPeople = [...new Set(S.reqs.map(r => r.createdBy).filter(Boolean))];
    /* по каждому, кто ищет в Китае */
    const cnRows = people.map(uid => {
      const taken = ev.filter(e => e.uid === uid && e.type === "taken");
      const deliv = ev.filter(e => e.uid === uid && e.type === "delivered");
      const takeT = taken.map(e => { const r = S.reqs.find(x => x.id === e.reqId); const prev = S.events.filter(x => x.reqId === e.reqId && (x.type === "created" || x.type === "reworked") && x.ts <= e.ts).sort((a, b) => b.ts - a.ts)[0]; return prev ? e.ts - prev.ts : NaN; }).filter(isFinite);
      const searchT = deliv.map(e => { const prev = S.events.filter(x => x.reqId === e.reqId && x.type === "taken" && x.ts <= e.ts).sort((a, b) => b.ts - a.ts)[0]; return prev ? e.ts - prev.ts : NaN; }).filter(isFinite);
      const reviewed = ev.filter(e => ["accepted", "rejected", "reworked"].includes(e.type) && S.reqs.find(r => r.id === e.reqId)?.takenBy === uid);
      const okFirst = reviewed.filter(e => e.type === "accepted" && !(S.reqs.find(r => r.id === e.reqId)?.reworks)).length;
      const rework = reviewed.filter(e => e.type === "reworked").length;
      return { uid, taken: taken.length, deliv: deliv.length, takeT: avg(takeT), searchT: avg(searchT), okFirst, reviewed: reviewed.filter(e => e.type !== "reworked").length, rework };
    });
    const ruRows = ruPeople.map(uid => {
      const created = ev.filter(e => e.uid === uid && e.type === "created").length;
      const revT = ev.filter(e => e.uid === uid && ["accepted", "rejected", "reworked"].includes(e.type)).map(e => { const prev = S.events.filter(x => x.reqId === e.reqId && x.type === "delivered" && x.ts <= e.ts).sort((a, b) => b.ts - a.ts)[0]; return prev ? e.ts - prev.ts : NaN; }).filter(isFinite);
      return { uid, created, revT: avg(revT) };
    });
    const now = { q: S.reqs.filter(r => r.status === "new" || r.status === "rework").length, w: S.reqs.filter(r => r.status === "work").length, rv: S.reqs.filter(r => r.status === "review").length };
    const late = S.reqs.filter(isLate);
    if (!S.rep.day) S.rep.day = dayKey(Date.now());
    const participants = [...new Set([...people, ...ruPeople])];
    if (!participants.includes(S.rep.person)) S.rep.person = participants[0] || "";
    return `<div class="list">
      <section class="card"><h2>${esc(t("nowT"))}</h2>
        <div class="kpis">
          <div class="kpi"><span class="k">${esc(t("inQueue"))}</span><span class="v">${now.q}</span></div>
          <div class="kpi"><span class="k">${esc(t("inWork"))}</span><span class="v">${now.w}</span></div>
          <div class="kpi"><span class="k">${esc(t("toReview"))}</span><span class="v">${now.rv}</span></div>
          <div class="kpi"><span class="k">${esc(t("lateList"))}</span><span class="v ${late.length ? "neg" : "pos"}">${late.length}</span></div>
        </div>
        ${late.length ? `<div class="list">${late.map(card).join("")}</div>` : ""}
      </section>
      <section class="card">
        <div class="row"><h2>${esc(t("cn"))}</h2><span class="spacer"></span><div class="filters">${["today", "d7", "d30"].map(k => `<button class="chip" data-act="period" data-v="${k}" aria-pressed="${S.rep.period === k}">${esc(t(k))}</button>`).join("")}</div></div>
        ${cnRows.length ? cnRows.map(x => `<div style="display:grid;gap:8px"><b>${esc(nameOf(x.uid))}</b><div class="kpis">
          <div class="kpi"><span class="k">${esc(t("rTaken"))}</span><span class="v">${x.taken}</span></div>
          <div class="kpi"><span class="k">${esc(t("rDelivered"))}</span><span class="v">${x.deliv}</span></div>
          <div class="kpi"><span class="k">${esc(t("rTakeT"))}</span><span class="v">${esc(dur(x.takeT))}</span></div>
          <div class="kpi"><span class="k">${esc(t("rSearchT"))}</span><span class="v">${esc(dur(x.searchT))}</span></div>
          <div class="kpi"><span class="k">${esc(t("rOk"))}</span><span class="v">${x.reviewed ? `${x.okFirst} / ${x.reviewed}` : "—"}</span><span class="x">оценено заявок</span></div>
          <div class="kpi"><span class="k">${esc(t("rRework"))}</span><span class="v ${x.rework ? "warn" : ""}">${x.rework}</span></div>
        </div></div>`).join("") : `<div class="empty">${esc(t("noSearches"))}</div>`}
        ${ruRows.length ? `<div class="tbl"><table><thead><tr><th>${esc(t("ru"))}</th><th class="num">${esc(t("rCreated"))}</th><th class="num">${esc(t("rReviewT"))}</th></tr></thead><tbody>
          ${ruRows.map(x => `<tr><td><b>${esc(nameOf(x.uid))}</b></td><td class="num">${x.created}</td><td class="num">${esc(dur(x.revT))}</td></tr>`).join("")}
        </tbody></table></div>` : ""}
      </section>
      ${dayCard(participants)}
    </div>`;
  }
  function dayCard(all) {
    const uid = S.rep.person, day = S.rep.day;
    const ev = S.events.filter(e => e.uid === uid && dayKey(e.ts) === day).sort((a, b) => a.ts - b.ts);
    const per = Array(24).fill(0); ev.forEach(e => per[hourOf(e.ts)]++);
    let gap = 0, gFrom = 0, gTo = 0; for (let i = 1; i < ev.length; i++) { const g = ev[i].ts - ev[i - 1].ts; if (g > gap) { gap = g; gFrom = ev[i - 1].ts; gTo = ev[i].ts; } }
    return `<section class="card"><h2>${esc(t("dayT"))}</h2><p class="sub">${esc(t("dayHint"))}</p>
      <div class="grid"><div class="f"><label for="d-person">${esc(t("people"))}</label><select id="d-person" data-act="d-person">${all.map(u => `<option value="${esc(u)}" ${u === uid ? "selected" : ""}>${esc(nameOf(u))}</option>`).join("")}</select></div>
      <div class="f"><label for="d-day">Дата / 日期</label><input id="d-day" type="date" data-act="d-day" value="${esc(day)}"></div></div>
      <div class="hours">${per.map(n => `<div class="c ${n >= 2 ? "on" : n ? "on2" : ""}" title="${n}">${n ? `<span>${n}</span>` : ""}</div>`).join("")}</div>
      <div class="hlab">${per.map((_, h) => `<span>${h % 3 === 0 ? h : ""}</span>`).join("")}</div>
      ${ev.length ? `<dl class="kv"><dt>${esc(t("first"))}</dt><dd><b>${esc(fmtHM(ev[0].ts))}</b></dd><dt>${esc(t("last"))}</dt><dd><b>${esc(fmtHM(ev[ev.length - 1].ts))}</b></dd>${ev.length > 1 ? `<dt>${esc(t("gap"))}</dt><dd><b class="${gap > 2 * H ? "warn" : ""}">${esc(dur(gap))}</b> · ${esc(fmtHM(gFrom))}–${esc(fmtHM(gTo))}</dd>` : ""}</dl>
        <div class="log">${ev.map(e => { const r = S.reqs.find(x => x.id === e.reqId); return `<div class="e"><span class="t">${esc(fmtHM(e.ts))}</span><span>${esc(t(e.type))} — <button class="link" data-act="open-from-rep" data-id="${esc(e.reqId)}">${esc((r && reqTitle(r)) || "—")}</button></span></div>`; }).join("")}</div>`
        : `<div class="empty">${esc(t("noActs"))}</div>`}
    </section>`;
  }

  /* ================================================================== */
  /*  Действия                                                           */
  /* ================================================================== */
  async function uploadFiles(files) {
    if (!S.assets || !files?.length) return [];
    const ids = [];
    try {
      for (const file of files) ids.push((await S.assets.upload(file)).id);
      return ids;
    } catch (error) {
      await Promise.allSettled(ids.map(id => S.assets.delete(id)));
      throw error;
    }
  }
  function openReq(id) {
    if (S.optUnsub) { try { S.optUnsub(); } catch (e) {} S.optUnsub = null; }
    S.open = id; S.opts = []; S.form = null; S.why = null; S.msg = null;
    if (id) S.optUnsub = S.db.collection(`requests/${id}/options`).onSnapshot(snap => { S.opts = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {});
    render(true); window.scrollTo(0, 0);
  }
  async function transition(request, update) {
    await S.db.doc("requests/" + request.id).update(update, { status: request.status, optCount: request.optCount ?? null });
    S.msg = null;
  }
  async function act(fn, where) { if (S.busy) return; S.busy = true; render(true); try { await fn(); } catch (e) { S.msg = { where, cls: "err", text: t("errSave") }; } finally { S.busy = false; render(true); } }

  const HANDLERS = {
    new: () => { S.oform = { title: "", code: "", qty: "", price: "", details: "", link: "" }; S.msg = null; render(true); setTimeout(() => byId("n-what")?.focus(), 30); },
    "close-new": () => { S.oform = null; render(true); },
    filter: (b, v) => { S.filter = v; render(true); },
    open: (b) => openReq(b.dataset.id),
    "open-from-rep": (b) => { S.tab = "queue"; buildTabs(); openReq(b.dataset.id); },
    back: () => openReq(null),
    create: () => {
      const f = S.oform; if (!f.title.trim()) { S.msg = { where: "new", cls: "err", text: t("errWhat") }; render(true); return; }
      act(async () => {
        if (f.files?.length) { S.msg = { where: "new", cls: "", text: t("upload") }; render(true); }
        const photos = await uploadFiles(f.files);
        const ref = S.db.collection("requests").doc();
        await ref.create({ title: f.title.trim().slice(0, 200), code: f.code.trim().slice(0, 60), qty: f.qty.trim().slice(0, 80), price: f.price.trim().slice(0, 80), details: f.details.trim().slice(0, 2000), link: f.link.trim().slice(0, 500), photos });
        S.oform = null; S.msg = null;
      }, "new");
    },
    take: () => act(() => {
      const r = S.reqs.find(x => x.id === S.open);
      return transition(r, { status: "work" });
    }, "req"),
    "add-opt": () => { S.form = { title: "", price: "", moq: "", lead: "", link: "", note: "" }; S.msg = null; render(true); setTimeout(() => byId("o-title")?.focus(), 30); },
    "close-opt": () => { S.form = null; render(true); },
    "save-opt": () => {
      const f = S.form; if (!f.title.trim()) { S.msg = { where: "opt", cls: "err", text: t("errOpt") }; render(true); return; }
      const id = S.open;
      act(async () => {
        const [photo] = await uploadFiles(f.files);
        await S.db.collection(`requests/${id}/options`).doc().create({ title: f.title.trim().slice(0, 200), price: f.price.trim().slice(0, 60), moq: f.moq.trim().slice(0, 60), lead: f.lead.trim().slice(0, 60), link: f.link.trim().slice(0, 500), note: f.note.trim().slice(0, 1500), photo: photo || null });
        S.form = null; S.msg = { where: "req", cls: "ok", text: t("saved") };
      }, "opt");
    },
    "clear-photos": (b) => {
      if (S.busy) return;
      const form = b.dataset.id === "n-photos" ? S.oform : S.form;
      if (form) form.files = [];
      render(true);
    },
    "delete-request-photo": (b) => act(async () => {
      const r = S.reqs.find(x => x.id === S.open);
      const id = b.dataset.photo;
      if (!r?.photos?.includes(id)) return;
      await S.db.doc("requests/" + r.id).update({ photos: r.photos.filter(photo => photo !== id) }, { photos: r.photos });
      S.assets.delete(id).catch(() => {});
      S.msg = null;
    }, "req"),
    "delete-option-photo": (b) => act(async () => {
      const id = b.dataset.photo;
      const option = S.opts.find(x => x.id === b.dataset.id);
      if (option?.photo !== id) return;
      await S.db.doc(`requests/${S.open}/options/${option.id}`).update({ photo: null }, { photo: id });
      S.assets.delete(id).catch(() => {});
      S.msg = null;
    }, "req"),
    "del-opt": (b) => act(async () => {
      const r = S.reqs.find(x => x.id === S.open);
      const option = S.opts.find(x => x.id === b.dataset.id);
      await S.db.doc(`requests/${r.id}/options/${option.id}`).delete();
      if (option.photo) S.assets.delete(option.photo).catch(() => {});
    }, "req"),
    deliver: () => {
      if (!S.opts.length) { S.msg = { where: "req", cls: "err", text: t("errNoOpt") }; render(true); return; }
      const r = S.reqs.find(x => x.id === S.open);
      act(() => transition(r, { status: "review" }), "req");
    },
    why: (b, v) => { S.why = { kind: v, text: "" }; render(true); setTimeout(() => byId("why")?.focus(), 30); },
    "why-close": () => { S.why = null; render(true); },
    review: (b, v) => {
      const text = S.why?.text?.trim() || "";
      if (v === "rework" && !text) { byId("why")?.focus(); return; }
      act(async () => {
        const r = S.reqs.find(x => x.id === S.open);
        await transition(r, v === "done" ? { status: v } : { status: v, comment: text });
        S.why = null; S.msg = null;
      }, "req");
    },
    "cancel-req": () => act(() => transition(S.reqs.find(x => x.id === S.open), { status: "off" }), "req"),
    period: (b, v) => { S.rep.period = v; render(true); },
    "tr-req": () => translate("req"),
    "tr-comment": () => translate("comment"),
    "tr-opt": (b) => translate("opt", b.dataset.id)
  };

  async function translate(kind, optId) {
    if (!CAN_TRANSLATE || S.trBusy) return;
    const r = S.reqs.find(x => x.id === S.open); if (!r) return;
    const option = kind === "opt" ? S.opts.find(x => x.id === optId) : null;
    if (kind === "opt" && !option) return;
    S.msg = null;
    S.trBusy = kind === "opt" ? optId : kind; render(true);
    let translator;
    try {
      translator = await window.Translator.create({
        sourceLanguage: option ? "zh" : "ru",
        targetLanguage: option ? "ru" : "zh",
      });
      if (kind === "req") {
        const title = await translator.translate(r.title);
        const details = r.details ? await translator.translate(r.details) : "";
        await S.db.doc("requests/" + r.id).update({ titleZh: title.slice(0, 300), detailsZh: details.slice(0, 3000) });
      } else if (kind === "comment") {
        const text = await translator.translate(r.comment);
        await S.db.doc("requests/" + r.id).update({ commentZh: text.slice(0, 1000) }, { comment: r.comment });
      } else {
        const title = await translator.translate(option.title);
        const note = option.note ? await translator.translate(option.note) : "";
        await S.db.doc(`requests/${r.id}/options/${optId}`).update({ titleRu: title.slice(0, 300), noteRu: note.slice(0, 2000) });
      }
    } catch (e) { S.msg = { where: "req", cls: "err", text: t("trNo") }; }
    finally { translator?.destroy(); S.trBusy = ""; render(true); }
  }

  function bindEvents() {
    root.addEventListener("click", e => {
      const tab = e.target.closest("[data-tab]"); if (tab) { S.tab = tab.dataset.tab; S.msg = null; buildTabs(); if (S.tab !== "queue") openReq(null); else render(true); return; }
      const lb = e.target.closest("[data-lang]"); if (lb) { LANG = lb.dataset.lang; try { localStorage.setItem("tw-search-lang", LANG); } catch (er) {} buildTabs(); render(true); return; }
      const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return;
      const h = HANDLERS[b.dataset.act]; if (h) { e.preventDefault(); h(b, b.dataset.v); }
    });
    root.addEventListener("input", e => {
      const el = e.target, bind = el.dataset.bind; if (!bind) return;
      const [obj, key] = bind.split("."); if (S[obj]) S[obj][key] = el.value;
    });
    root.addEventListener("change", e => {
      const el = e.target;
      if (el.id === "n-photos" || el.id === "o-photo") {
        const isRequest = el.id === "n-photos";
        const form = isRequest ? S.oform : S.form;
        if (form) form.files = [...el.files].slice(0, isRequest ? 6 : 1);
        render(true);
        return;
      }
      if (el.dataset.act === "d-person") { S.rep.person = el.value; render(true); }
      else if (el.dataset.act === "d-day") { S.rep.day = el.value || dayKey(Date.now()); render(true); }
    });
    root.addEventListener("submit", e => e.preventDefault());
    minuteTimer = setInterval(() => render(), 60000); /* «ждёт N мин» и «без ответа > 24 ч» обновляются сами */
  }

  boot().catch((error) => {
    if (!signal.aborted) { setStatus(""); gate("Не удалось открыть поиск", error.message || "Обновите страницу."); }
  });
  return () => { clearTimeout(loadTimer); clearInterval(minuteTimer); document.documentElement.lang = "ru"; };
}

(async function(){
  const $ = (sel) => document.querySelector(sel);
  const weekSelect = $("#weekSelect");
  const daySelect = $("#daySelect");
  const search = $("#search");
  const pdfFrame = $("#pdfFrame");

  const metaWeek = $("#metaWeek");
  const metaDay = $("#metaDay");
  const metaScripture = $("#metaScripture");
  const metaCatechism = $("#metaCatechism");
  const reflectionBlock = $("#reflectionBlock");

  const notes = $("#notes");
  const prayer = $("#prayer");
  const markDoneBtn = $("#markDoneBtn");
  const clearDoneBtn = $("#clearDoneBtn");
  const todayBtn = $("#todayBtn");

  const exportBtn = $("#exportBtn");
  const importBtn = $("#importBtn");
  const importFile = $("#importFile");

  const toast = $("#toast");

  function showToast(msg){
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 1600);
  }

  // Tabs
  document.querySelectorAll(".tab").forEach(t => {
    t.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(x => x.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(x => x.classList.remove("active"));
      t.classList.add("active");
      $("#panel-" + t.dataset.tab).classList.add("active");
    });
  });

  // Load days data
  const data = await fetch("assets/days.json").then(r => r.json());
  const days = data.days || [];

  const byWeek = new Map();
  for (const d of days){
    const w = String(d.week);
    if (!byWeek.has(w)) byWeek.set(w, []);
    byWeek.get(w).push(d);
  }

  // Persistence keys
  const storeKey = (d) => `resurrection_notes_w${d.week}_d${d.day}`;
  const doneKey  = (d) => `resurrection_done_w${d.week}_d${d.day}`;

  function getSelected(){
    const w = weekSelect.value;
    const d = daySelect.value;
    const list = byWeek.get(w) || [];
    return list.find(x => String(x.day) === d) || list[0];
  }

  function setPdfToDay(d){
    // best-effort: PDF "page=" can't be mapped perfectly without a page index,
    // but we CAN use internal search via #page approx if day numbers align with pages.
    // We'll compute a reasonable guess: page 1 cover, then each "Day" is roughly 1 block.
    // The PDF is 37 pages for 60 days, so many days share pages.
    // We'll just open the PDF without page, and rely on browser search.
    const hash = ""; // keep simple and reliable
    pdfFrame.src = `assets/manual.pdf${hash}`;
  }

  function populateWeeks(){
    weekSelect.innerHTML = "";
    [...byWeek.keys()].sort((a,b)=>Number(a)-Number(b)).forEach(w => {
      const opt = document.createElement("option");
      opt.value = w;
      opt.textContent = `Week ${w}`;
      weekSelect.appendChild(opt);
    });
  }

  function populateDaysForWeek(week){
    daySelect.innerHTML = "";
    const list = (byWeek.get(week) || []).slice().sort((a,b)=>a.day-b.day);
    list.forEach(d => {
      const opt = document.createElement("option");
      opt.value = String(d.day);
      // show done marker
      const done = localStorage.getItem(doneKey(d)) === "1";
      opt.textContent = `Day ${d.day}${done ? " ✓" : ""}`;
      daySelect.appendChild(opt);
    });
  }

  function renderDay(d){
    metaWeek.textContent = `Week ${d.week}`;
    metaDay.textContent = `Day ${d.day}`;
    metaScripture.textContent = d.scripture ? `Scripture: ${d.scripture}` : "Scripture: —";
    metaCatechism.textContent = d.catechism ? `Catechism: ${d.catechism}` : "Catechism: —";

    // Reflection questions
    reflectionBlock.innerHTML = "";
    if (d.reflection && d.reflection.length){
      const h = document.createElement("div");
      h.className = "small";
      h.style.marginBottom = "8px";
      h.textContent = "Reflection questions:";
      reflectionBlock.appendChild(h);

      const ul = document.createElement("ul");
      ul.style.margin = "0";
      ul.style.paddingLeft = "18px";
      d.reflection.forEach(q => {
        const li = document.createElement("li");
        li.textContent = q;
        ul.appendChild(li);
      });
      reflectionBlock.appendChild(ul);
    } else {
      const p = document.createElement("div");
      p.className = "small";
      p.textContent = "Reflection questions not detected in parsing (still in PDF).";
      reflectionBlock.appendChild(p);
    }

    // Load notes
    const saved = JSON.parse(localStorage.getItem(storeKey(d)) || "{}");
    notes.value = saved.notes || "";
    prayer.value = saved.prayer || "";

    setPdfToDay(d);
  }

  function saveCurrent(){
    const d = getSelected();
    const payload = { notes: notes.value, prayer: prayer.value, updated: new Date().toISOString() };
    localStorage.setItem(storeKey(d), JSON.stringify(payload));
  }

  notes.addEventListener("input", saveCurrent);
  prayer.addEventListener("input", saveCurrent);

  weekSelect.addEventListener("change", () => {
    populateDaysForWeek(weekSelect.value);
    const d = getSelected();
    renderDay(d);
    // keep URL state
    history.replaceState({}, "", `#w=${d.week}&d=${d.day}`);
  });

  daySelect.addEventListener("change", () => {
    const d = getSelected();
    renderDay(d);
    history.replaceState({}, "", `#w=${d.week}&d=${d.day}`);
  });

  markDoneBtn.addEventListener("click", () => {
    const d = getSelected();
    localStorage.setItem(doneKey(d), "1");
    populateDaysForWeek(String(d.week));
    daySelect.value = String(d.day);
    showToast("Marked done.");
  });

  clearDoneBtn.addEventListener("click", () => {
    const d = getSelected();
    localStorage.removeItem(doneKey(d));
    populateDaysForWeek(String(d.week));
    daySelect.value = String(d.day);
    showToast("Unmarked.");
  });

  todayBtn.addEventListener("click", () => {
    // find first not-done day
    const all = days.slice().sort((a,b)=>a.week-b.week || a.day-b.day);
    const next = all.find(x => localStorage.getItem(doneKey(x)) !== "1") || all[0];
    if (!next) return;
    weekSelect.value = String(next.week);
    populateDaysForWeek(String(next.week));
    daySelect.value = String(next.day);
    renderDay(next);
    history.replaceState({}, "", `#w=${next.week}&d=${next.day}`);
    showToast("Jumped to next unfinished.");
  });

  // Search filter: jump to best match
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    const scored = days.map(d => {
      const hay = `${d.week} ${d.day} ${d.scripture} ${d.catechism}`.toLowerCase();
      let score = 0;
      if (hay.includes(q)) score += 10;
      // tiny boosts for specific matches
      if (String(d.day) === q) score += 8;
      if (`week ${d.week}` === q) score += 8;
      return { d, score };
    }).sort((a,b)=>b.score-a.score);
    if (scored[0].score <= 0) return;
    const best = scored[0].d;
    weekSelect.value = String(best.week);
    populateDaysForWeek(String(best.week));
    daySelect.value = String(best.day);
    renderDay(best);
    history.replaceState({}, "", `#w=${best.week}&d=${best.day}`);
  });

  // Export / Import
  exportBtn.addEventListener("click", () => {
    const exportObj = { exported: new Date().toISOString(), data: {} };
    for (const d of days){
      const k = storeKey(d);
      const v = localStorage.getItem(k);
      if (v) exportObj.data[k] = JSON.parse(v);
      const dk = doneKey(d);
      if (localStorage.getItem(dk) === "1") exportObj.data[dk] = "1";
    }
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "resurrection-notes-export.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported.");
  });

  importBtn.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files && importFile.files[0];
    if (!file) return;
    const txt = await file.text();
    try{
      const obj = JSON.parse(txt);
      const data = obj.data || {};
      for (const [k,v] of Object.entries(data)){
        if (typeof v === "string") localStorage.setItem(k, v);
        else localStorage.setItem(k, JSON.stringify(v));
      }
      showToast("Imported.");
      // re-render current day to refresh done markers
      populateDaysForWeek(weekSelect.value);
      daySelect.value = String(getSelected().day);
      renderDay(getSelected());
    }catch(e){
      showToast("Import failed (bad JSON).");
    }finally{
      importFile.value = "";
    }
  });

  // Init from URL hash if present
  populateWeeks();
  const hash = location.hash || "";
  const m = hash.match(/w=(\d+).*d=(\d+)/);
  const initWeek = m ? m[1] : ([...byWeek.keys()].sort((a,b)=>Number(a)-Number(b))[0] || "1");
  weekSelect.value = initWeek;
  populateDaysForWeek(initWeek);
  const initDay = m ? m[2] : (daySelect.options[0]?.value || "1");
  daySelect.value = initDay;

  renderDay(getSelected());

  // Service worker for offline
  if ("serviceWorker" in navigator){
    try{
      await navigator.serviceWorker.register("./sw.js");
    }catch(e){}
  }
})();
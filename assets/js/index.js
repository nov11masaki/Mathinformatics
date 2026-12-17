/**
 * トップページ（index.html）のレンダリング・横断検索・フィルタ制御
 */
(async function () {
  const {
    initTheme,
    escapeHtml,
    formatDate,
    fetchManifest,
    renderHeaderNav,
    setupPreviewModal,
    renderMaterialCardHtml,
  } = window.APP_COMMON;

  initTheme();
  await window.APP_AUTH.requireAuth();
  renderHeaderNav(null);
  const modal = setupPreviewModal();

  const subjectGridEl = document.getElementById("subjectGrid");
  const recentListEl = document.getElementById("recentList");
  const recentEmptyEl = document.getElementById("recentEmpty");
  const statTotalEl = document.getElementById("statTotal");
  const statUpdatedEl = document.getElementById("statUpdated");
  const footerGeneratedEl = document.getElementById("footerGenerated");
  const categoryFilterEl = document.getElementById("categoryFilter");
  const globalSearchInput = document.getElementById("globalSearchInput");
  const globalSearchClear = document.getElementById("globalSearchClear");
  const searchResultsPanel = document.getElementById("searchResultsPanel");
  const searchResultsCount = document.getElementById("searchResultsCount");
  const searchResultsList = document.getElementById("searchResultsList");

  let manifest = null;
  let allItems = [];
  let itemById = new Map();
  let activeCategory = "all";

  function bindPreviewButtons(container) {
    if (!container || !modal) return;
    container.querySelectorAll("[data-preview-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = itemById.get(btn.getAttribute("data-preview-id"));
        if (item) modal.open(item);
      });
    });
  }

  function renderSubjects() {
    const subjects = window.SITE_CONFIG.subjects.filter(
      (s) => activeCategory === "all" || s.category === activeCategory
    );

    subjectGridEl.innerHTML = subjects
      .map((subject) => {
        const data = manifest?.subjects?.[subject.id] || {
          materialCount: 0,
          latestUpdatedAt: null,
          units: [],
        };

        const displayUnits = (data.units || []).filter((u) => u.id !== "_general").slice(0, 4);
        const remainingUnits = Math.max(
          0,
          (data.units || []).filter((u) => u.id !== "_general").length - displayUnits.length
        );

        const chipsHtml =
          displayUnits.length > 0
            ? `<div class="unit-chips">
                ${displayUnits
                  .map((u) => `<span class="unit-chip">${escapeHtml(u.name)}</span>`)
                  .join("")}
                ${remainingUnits > 0 ? `<span class="unit-chip">+${remainingUnits}単元</span>` : ""}
              </div>`
            : "";

        return `
          <a
            class="subject-card"
            href="./subject.html?id=${encodeURIComponent(subject.id)}"
            style="--subject-accent:${subject.accent};--subject-accent-soft:${subject.accentSoft};"
          >
            <div class="subject-card-top">
              <span class="subject-symbol">${escapeHtml(subject.symbol)}</span>
              <span class="subject-count-pill">資料 ${data.materialCount}件</span>
            </div>
            <h3 class="subject-card-name">${escapeHtml(subject.name)}</h3>
            <p class="subject-card-desc">${escapeHtml(subject.description)}</p>
            ${chipsHtml}
            <div class="subject-card-footer">
              <span>更新: ${escapeHtml(formatDate(data.latestUpdatedAt))}</span>
              <span class="subject-card-arrow">開く →</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function renderRecent() {
    const recent = manifest?.recentItems || [];
    if (recent.length === 0) {
      recentListEl.innerHTML = "";
      recentEmptyEl.classList.remove("is-hidden");
      return;
    }
    recentEmptyEl.classList.add("is-hidden");
    recentListEl.innerHTML = recent
      .slice(0, 8)
      .map((item) => renderMaterialCardHtml(item, { showSubjectBadge: true }))
      .join("");
    bindPreviewButtons(recentListEl);
  }

  function runGlobalSearch(rawQuery) {
    const query = rawQuery.trim().toLowerCase();
    globalSearchClear.classList.toggle("is-visible", query.length > 0);

    if (!query) {
      searchResultsPanel.classList.add("is-hidden");
      searchResultsList.innerHTML = "";
      return;
    }

    const terms = query.split(/\s+/).filter(Boolean);
    const matched = allItems.filter((item) => {
      const subject = window.APP_COMMON.getSubjectConfig(item.subjectId);
      const haystack = [
        subject?.name || "",
        item.unitName || "",
        item.subfolder || "",
        item.title || "",
        item.fileName || "",
        item.description || "",
        ...(item.tags || []),
      ]
        .join(" ")
        .toLowerCase();

      return terms.every((t) => haystack.includes(t));
    });

    searchResultsPanel.classList.remove("is-hidden");
    searchResultsCount.textContent = `「${rawQuery.trim()}」の検索結果：${matched.length}件`;

    if (matched.length === 0) {
      searchResultsList.innerHTML = `
        <div class="empty-state">
          <h3>一致する資料が見つかりませんでした</h3>
          <p>別のキーワード（単元名・プリント名・科目名など）でお試しください。</p>
        </div>
      `;
      return;
    }

    searchResultsList.innerHTML = matched
      .slice(0, 30)
      .map((item) => renderMaterialCardHtml(item, { showSubjectBadge: true }))
      .join("");
    bindPreviewButtons(searchResultsList);
  }

  categoryFilterEl?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-category]");
    if (!btn) return;
    activeCategory = btn.getAttribute("data-category");
    categoryFilterEl.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
    });
    renderSubjects();
  });

  globalSearchInput?.addEventListener("input", (e) => {
    runGlobalSearch(e.target.value);
  });

  globalSearchClear?.addEventListener("click", () => {
    globalSearchInput.value = "";
    runGlobalSearch("");
    globalSearchInput.focus();
  });

  try {
    manifest = await fetchManifest();
    allItems = Object.values(manifest.subjects || {}).flatMap((s) => s.items || []);
    itemById = new Map(allItems.map((item) => [item.id, item]));

    statTotalEl.textContent = `${manifest.totalMaterials || 0}件`;
    const latestOverall = manifest.recentItems?.[0]?.updatedAt || manifest.generatedAt;
    statUpdatedEl.textContent = formatDate(latestOverall);
    if (footerGeneratedEl) {
      footerGeneratedEl.textContent = `最終インデックス更新: ${formatDate(manifest.generatedAt)}`;
    }

    renderSubjects();
    renderRecent();
  } catch (err) {
    console.error(err);
    renderSubjects();
    recentEmptyEl.classList.remove("is-hidden");
    recentEmptyEl.innerHTML = `
      <h3>資料データの読み込みに失敗しました</h3>
      <p>ローカルで直接 HTML ファイルを開いている場合は、簡易サーバー（<code>python3 -m http.server</code>）経由で開いてください。</p>
    `;
  }
})();

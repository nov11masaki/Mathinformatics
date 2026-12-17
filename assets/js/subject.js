/**
 * 科目詳細ページ（subject.html）のレンダリング・単元切替・フィルタ・検索
 */
(async function () {
  const {
    initTheme,
    escapeHtml,
    formatDate,
    getSubjectConfig,
    fetchManifest,
    renderHeaderNav,
    setupPreviewModal,
    renderMaterialCardHtml,
  } = window.APP_COMMON;

  initTheme();
  await window.APP_AUTH.requireAuth();
  const modal = setupPreviewModal();

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get("id") || "math-1";
  const subjectConfig = getSubjectConfig(requestedId) || window.SITE_CONFIG.subjects[0];
  const subjectId = subjectConfig.id;

  document.title = `${subjectConfig.name} | ${window.SITE_CONFIG.siteTitle}`;
  renderHeaderNav(subjectId);

  const switcherEl = document.getElementById("subjectSwitcher");
  const breadcrumbCurrentEl = document.getElementById("breadcrumbCurrent");
  const bannerSymbolEl = document.getElementById("subjectSymbol");
  const bannerTitleEl = document.getElementById("subjectTitle");
  const bannerDescEl = document.getElementById("subjectDesc");
  const metricCountEl = document.getElementById("metricCount");
  const metricUnitsEl = document.getElementById("metricUnits");
  const unitNavEl = document.getElementById("unitNav");
  const materialsContainerEl = document.getElementById("materialsContainer");
  const searchInputEl = document.getElementById("subjectSearchInput");
  const typeSelectEl = document.getElementById("typeFilterSelect");
  const sortSelectEl = document.getElementById("sortSelect");
  const footerGeneratedEl = document.getElementById("footerGenerated");

  // 科目スイッチャー描画
  switcherEl.innerHTML = window.SITE_CONFIG.subjects
    .map(
      (s) => `
      <a
        class="switcher-pill ${s.id === subjectId ? "is-active" : ""}"
        href="./subject.html?id=${encodeURIComponent(s.id)}"
        style="--subject-accent:${s.accent};"
      >${escapeHtml(s.name)}</a>`
    )
    .join("");

  // バナー初期描画
  breadcrumbCurrentEl.textContent = subjectConfig.name;
  bannerSymbolEl.textContent = subjectConfig.symbol;
  bannerSymbolEl.style.background = subjectConfig.accentSoft;
  bannerSymbolEl.style.color = subjectConfig.accent;
  bannerTitleEl.textContent = subjectConfig.name;
  bannerDescEl.textContent = subjectConfig.description;

  let subjectData = { materialCount: 0, unitCount: 0, units: [], items: [] };
  let itemById = new Map();
  let selectedUnit = "all";
  let searchQuery = "";
  let selectedType = "all";
  let sortMode = "default";

  function bindPreviewButtons(container) {
    if (!container || !modal) return;
    container.querySelectorAll("[data-preview-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = itemById.get(btn.getAttribute("data-preview-id"));
        if (item) modal.open(item);
      });
    });
  }

  function renderUnitNav() {
    const units = subjectData.units || [];
    const totalCount = subjectData.materialCount || 0;

    const allBtn = `
      <button type="button" class="unit-nav-btn ${selectedUnit === "all" ? "is-active" : ""}" data-unit="all">
        <span class="unit-nav-label">
          <span class="unit-code">ALL</span>
          <span class="unit-name-text">すべての単元</span>
        </span>
        <span class="unit-count">${totalCount}</span>
      </button>
    `;

    const unitBtns = units
      .map(
        (u) => `
        <button type="button" class="unit-nav-btn ${selectedUnit === u.id ? "is-active" : ""}" data-unit="${escapeHtml(
          u.id
        )}">
          <span class="unit-nav-label">
            ${u.code ? `<span class="unit-code">${escapeHtml(u.code)}</span>` : ""}
            <span class="unit-name-text" title="${escapeHtml(u.name)}">${escapeHtml(u.name)}</span>
          </span>
          <span class="unit-count">${u.count}</span>
        </button>
      `
      )
      .join("");

    unitNavEl.innerHTML = allBtn + unitBtns;

    unitNavEl.querySelectorAll("button[data-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedUnit = btn.getAttribute("data-unit");
        renderUnitNav();
        renderMaterials();
      });
    });
  }

  function getFilteredItems() {
    const query = searchQuery.trim().toLowerCase();
    const terms = query ? query.split(/\s+/).filter(Boolean) : [];

    let list = (subjectData.items || []).filter((item) => {
      if (selectedUnit !== "all" && item.unitId !== selectedUnit) return false;
      if (selectedType !== "all" && item.type !== selectedType) return false;
      if (terms.length > 0) {
        const haystack = [
          item.unitName,
          item.subfolder,
          item.title,
          item.fileName,
          item.description,
          ...(item.tags || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!terms.every((t) => haystack.includes(t))) return false;
      }
      return true;
    });

    if (sortMode === "newest") {
      list = [...list].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    } else if (sortMode === "title") {
      list = [...list].sort((a, b) => (a.title || "").localeCompare(b.title || "", "ja"));
    }

    return list;
  }

  function renderEmptyBox(unitId) {
    const folderHint =
      unitId && unitId !== "all" && unitId !== "_general"
        ? `materials/${subjectId}/${unitId}/`
        : `materials/${subjectId}/`;

    const hasFilters = Boolean(searchQuery.trim()) || selectedType !== "all";
    if (hasFilters) {
      return `
        <div class="empty-state">
          <h3>条件に一致する資料がありません</h3>
          <p>検索キーワードやファイル種別の絞り込みを解除してお試しください。</p>
        </div>
      `;
    }

    return `
      <div class="empty-state">
        <h3>この場所にはまだ資料が登録されていません</h3>
        <p>
          リポジトリの <code>${escapeHtml(folderHint)}</code> フォルダに PDF やスライド等の資料を追加して GitHub へプッシュすると、自動的にここへ表示されます。
        </p>
      </div>
    `;
  }

  function renderMaterials() {
    const items = getFilteredItems();

    if (items.length === 0) {
      materialsContainerEl.innerHTML = renderEmptyBox(selectedUnit);
      return;
    }

    // 標準順＆全単元表示のときは単元ごとにグルーピングして見やすく表示
    if (selectedUnit === "all" && sortMode === "default" && !searchQuery.trim() && selectedType === "all") {
      const units = subjectData.units || [];
      const sectionsHtml = units
        .map((unit) => {
          const unitItems = items.filter((it) => it.unitId === unit.id);
          if (unitItems.length === 0) return "";
          return `
            <section class="unit-section">
              <div class="unit-section-head">
                <h2 class="unit-section-title">
                  ${unit.code ? `<span class="unit-code">${escapeHtml(unit.code)}</span>` : ""}
                  <span>${escapeHtml(unit.name)}</span>
                </h2>
                <span class="unit-count">${unitItems.length}件</span>
              </div>
              <div class="material-list">
                ${unitItems.map((it) => renderMaterialCardHtml(it)).join("")}
              </div>
            </section>
          `;
        })
        .join("");

      materialsContainerEl.innerHTML = sectionsHtml || renderEmptyBox("all");
      bindPreviewButtons(materialsContainerEl);
      return;
    }

    materialsContainerEl.innerHTML = `
      <div class="material-list">
        ${items.map((it) => renderMaterialCardHtml(it)).join("")}
      </div>
    `;
    bindPreviewButtons(materialsContainerEl);
  }

  searchInputEl?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderMaterials();
  });

  typeSelectEl?.addEventListener("change", (e) => {
    selectedType = e.target.value;
    renderMaterials();
  });

  sortSelectEl?.addEventListener("change", (e) => {
    sortMode = e.target.value;
    renderMaterials();
  });

  try {
    const manifest = await fetchManifest();
    subjectData = manifest.subjects?.[subjectId] || subjectData;
    itemById = new Map((subjectData.items || []).map((item) => [item.id, item]));

    metricCountEl.textContent = `${subjectData.materialCount || 0}件`;
    metricUnitsEl.textContent = `${subjectData.unitCount || 0}単元`;
    if (footerGeneratedEl) {
      footerGeneratedEl.textContent = `最終インデックス更新: ${formatDate(manifest.generatedAt)}`;
    }

    renderUnitNav();
    renderMaterials();
  } catch (err) {
    console.error(err);
    materialsContainerEl.innerHTML = `
      <div class="empty-state">
        <h3>資料データの読み込みに失敗しました</h3>
        <p>ローカル確認時は <code>python3 -m http.server</code> などでサーバーを起動してからアクセスしてください。</p>
      </div>
    `;
  }
})();

/**
 * 共通ユーティリティ・テーマ制御・manifest読込・プレビューモーダル制御
 */
(function () {
  const THEME_KEY = "axiom-portal-theme";

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("themeToggle");
    if (btn) {
      btn.setAttribute("aria-label", theme === "dark" ? "ライトモードに切替" : "ダークモードに切替");
      btn.innerHTML =
        theme === "dark"
          ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>`
          : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`;
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initial = saved || (prefersDark ? "dark" : "light");
    applyTheme(initial);

    const btn = document.getElementById("themeToggle");
    if (btn) {
      btn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        const next = current === "dark" ? "light" : "dark";
        localStorage.setItem(THEME_KEY, next);
        applyTheme(next);
      });
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(isoString) {
    if (!isoString) return "未更新";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString).slice(0, 10);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}/${m}/${d}`;
  }

  function getSubjectConfig(subjectId) {
    return (window.SITE_CONFIG?.subjects || []).find((s) => s.id === subjectId) || null;
  }

  function getFileTypeInfo(type) {
    const map = window.SITE_CONFIG?.fileTypes || {};
    return map[type] || map.other || { label: "その他", badgeClass: "badge-other" };
  }

  function getGeoGebraEmbedUrl(url) {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (!parsed.hostname.toLowerCase().includes("geogebra.org")) return null;
      const match = parsed.pathname.match(/\/(?:m|classic|graphing|3d|geometry)\/([A-Za-z0-9]+)/);
      if (match && match[1]) {
        return `https://www.geogebra.org/material/iframe/id/${match[1]}/border/888888/sfsb/true/smb/false/stb/false/stbh/false/ai/false/asb/false/sri/true/rc/false/ld/false/sdz/true/ctl/false`;
      }
      if (parsed.pathname.includes("/material/iframe/")) {
        return url;
      }
    } catch {
      return null;
    }
    return null;
  }

  function getPreviewUrl(item) {
    if (!item) return null;
    if (!item.isExternal) {
      if (item.type === "pdf" || item.type === "image" || item.type === "simulation") {
        return item.url;
      }
      return null;
    }
    if (item.type === "geogebra") {
      return getGeoGebraEmbedUrl(item.url);
    }
    return null;
  }

  function isPreviewable(item) {
    return Boolean(getPreviewUrl(item));
  }

  async function fetchManifest() {
    const res = await fetch("./data/manifest.json", { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`manifest.json の読み込みに失敗しました (HTTP ${res.status})`);
    }
    return await res.json();
  }

  function renderHeaderNav(activeSubjectId) {
    const nav = document.getElementById("headerNav");
    if (!nav) return;
    const subjects = window.SITE_CONFIG?.subjects || [];
    nav.innerHTML = subjects
      .map(
        (s) =>
          `<a href="./subject.html?id=${encodeURIComponent(s.id)}" class="${
            s.id === activeSubjectId ? "is-active" : ""
          }">${escapeHtml(s.shortName)}</a>`
      )
      .join("");
  }

  // プレビューモーダル制御
  function setupPreviewModal() {
    const backdrop = document.getElementById("previewModal");
    if (!backdrop) return null;

    const titleEl = document.getElementById("modalTitle");
    const subEl = document.getElementById("modalSub");
    const bodyEl = document.getElementById("modalBody");
    const openLinkEl = document.getElementById("modalOpenNewTab");
    const downloadLinkEl = document.getElementById("modalDownload");
    const closeBtn = document.getElementById("modalClose");

    function close() {
      backdrop.classList.remove("is-open");
      backdrop.setAttribute("aria-hidden", "true");
      bodyEl.innerHTML = "";
      document.body.style.overflow = "";
    }

    function open(item) {
      const previewUrl = getPreviewUrl(item);
      if (!item || !previewUrl) return;

      const subject = getSubjectConfig(item.subjectId);
      const typeInfo = getFileTypeInfo(item.type);

      titleEl.textContent = item.title;
      subEl.textContent = [
        subject ? subject.name : item.subjectId,
        item.unitName,
        typeInfo.label,
        item.sizeLabel,
        formatDate(item.updatedAt),
      ]
        .filter(Boolean)
        .join(" / ");

      openLinkEl.href = item.url;
      if (item.isExternal) {
        downloadLinkEl.classList.add("is-hidden");
      } else {
        downloadLinkEl.classList.remove("is-hidden");
        downloadLinkEl.href = item.url;
        if (item.fileName) {
          downloadLinkEl.setAttribute("download", item.fileName);
        } else {
          downloadLinkEl.removeAttribute("download");
        }
      }

      if (item.type === "image") {
        bodyEl.innerHTML = `<img class="modal-image" src="${escapeHtml(previewUrl)}" alt="${escapeHtml(item.title)}">`;
      } else {
        bodyEl.innerHTML = `<iframe class="modal-iframe" src="${escapeHtml(previewUrl)}" title="${escapeHtml(item.title)}" allowfullscreen></iframe>`;
      }

      backdrop.classList.add("is-open");
      backdrop.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }

    closeBtn?.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdrop.classList.contains("is-open")) {
        close();
      }
    });

    return { open, close };
  }

  function renderMaterialCardHtml(item, options = {}) {
    const { showSubjectBadge = false } = options;
    const typeInfo = getFileTypeInfo(item.type);
    const subject = getSubjectConfig(item.subjectId);
    const canPreview = isPreviewable(item);

    const subjectBadgeHtml =
      showSubjectBadge && subject
        ? `<a class="subject-mini-badge" href="./subject.html?id=${encodeURIComponent(
            subject.id
          )}" style="background:${subject.accentSoft};color:${subject.accent};">${escapeHtml(subject.name)}</a>`
        : "";

    const subfolderHtml = item.subfolder
      ? `<span>・</span><span>${escapeHtml(item.subfolder)}</span>`
      : "";

    const tagsHtml =
      item.tags && item.tags.length > 0
        ? `<div class="material-tags">${item.tags
            .map((tag) => `<span class="tag-chip">#${escapeHtml(tag)}</span>`)
            .join("")}</div>`
        : "";

    const descHtml = item.description
      ? `<p class="material-desc">${escapeHtml(item.description)}</p>`
      : "";

    const titleHtml = canPreview
      ? `<button type="button" class="material-title material-title-link" data-preview-id="${escapeHtml(
          item.id
        )}" style="background:none;border:none;padding:0;text-align:left;color:inherit;">${escapeHtml(
          item.title
        )}</button>`
      : `<a class="material-title material-title-link" href="${escapeHtml(
          item.url
        )}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>`;

    let actionsHtml = "";
    if (item.isExternal) {
      const openLabel =
        item.type === "geogebra"
          ? "GeoGebraを開く ↗"
          : item.type === "simulation"
          ? "教材を開く ↗"
          : "開く ↗";
      actionsHtml = `
        ${
          canPreview
            ? `<button type="button" class="btn btn-primary btn-sm" data-preview-id="${escapeHtml(
                item.id
              )}">埋め込み表示</button>`
            : ""
        }
        <a class="btn ${canPreview ? "" : "btn-primary "}btn-sm" href="${escapeHtml(
          item.url
        )}" target="_blank" rel="noopener noreferrer">${openLabel}</a>
      `;
    } else {
      const previewLabel = item.type === "simulation" ? "動かす" : "プレビュー";
      actionsHtml = `
        ${
          canPreview
            ? `<button type="button" class="btn btn-primary btn-sm" data-preview-id="${escapeHtml(
                item.id
              )}">${previewLabel}</button>`
            : ""
        }
        <a class="btn btn-sm" href="${escapeHtml(
          item.url
        )}" target="_blank" rel="noopener noreferrer">別タブ</a>
        <a class="btn ${canPreview ? "" : "btn-primary "}btn-sm" href="${escapeHtml(
          item.url
        )}" download="${escapeHtml(item.fileName || "")}">保存</a>
      `;
    }

    return `
      <article class="material-card">
        <div class="material-main">
          <div class="material-meta-row">
            ${subjectBadgeHtml}
            <span class="type-badge ${escapeHtml(typeInfo.badgeClass)}">${escapeHtml(typeInfo.label)}</span>
            <span>${escapeHtml(item.unitName)}</span>
            ${subfolderHtml}
            <span>・</span>
            <span>${escapeHtml(item.sizeLabel)}</span>
            <span>・</span>
            <time datetime="${escapeHtml(item.updatedAt)}">${escapeHtml(formatDate(item.updatedAt))}</time>
          </div>
          ${titleHtml}
          ${descHtml}
          ${tagsHtml}
        </div>
        <div class="material-actions">
          ${actionsHtml}
        </div>
      </article>
    `;
  }

  window.APP_COMMON = {
    initTheme,
    escapeHtml,
    formatDate,
    getSubjectConfig,
    getFileTypeInfo,
    isPreviewable,
    fetchManifest,
    renderHeaderNav,
    setupPreviewModal,
    renderMaterialCardHtml,
  };
})();

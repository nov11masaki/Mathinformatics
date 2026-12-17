/**
 * 管理者コンソール（admin.html）
 * GitHub REST API (Contents API / Git Trees API) を使って、ブラウザ上から
 * 科目・単元を指定してファイルアップロード・GeoGebra/外部リンク追加・削除を行います。
 */
(async function () {
  const { initTheme, escapeHtml } = window.APP_COMMON;

  initTheme();
  await window.APP_AUTH.requireAuth();

  const CONN_SESSION_KEY = "axiom-admin-conn-session-v1";
  const CONN_LOCAL_KEY = "axiom-admin-conn-local-v1";
  const REPO_PREF_KEY = "axiom-admin-repo-pref-v1";

  const loginCard = document.getElementById("adminLoginCard");
  const loginForm = document.getElementById("adminLoginForm");
  const loginStatus = document.getElementById("adminLoginStatus");
  const connectBtn = document.getElementById("adminConnectBtn");
  const repoOwnerInput = document.getElementById("repoOwner");
  const repoNameInput = document.getElementById("repoName");
  const repoBranchInput = document.getElementById("repoBranch");
  const tokenInput = document.getElementById("githubToken");
  const rememberTokenEl = document.getElementById("rememberToken");

  const workspace = document.getElementById("adminWorkspace");
  const connectedRepoLabel = document.getElementById("connectedRepoLabel");
  const connectedUserLabel = document.getElementById("connectedUserLabel");
  const actionsLink = document.getElementById("actionsLink");
  const disconnectBtn = document.getElementById("adminDisconnectBtn");

  // Upload Tab
  const uploadForm = document.getElementById("uploadForm");
  const uploadSubjectEl = document.getElementById("uploadSubject");
  const uploadUnitEl = document.getElementById("uploadUnit");
  const uploadNewUnitWrap = document.getElementById("uploadNewUnitWrap");
  const uploadNewUnitName = document.getElementById("uploadNewUnitName");
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const fileQueueEl = document.getElementById("fileQueue");
  const uploadCustomTitle = document.getElementById("uploadCustomTitle");
  const uploadTags = document.getElementById("uploadTags");
  const uploadDesc = document.getElementById("uploadDesc");
  const uploadSubmitBtn = document.getElementById("uploadSubmitBtn");
  const uploadDestPreview = document.getElementById("uploadDestPreview");
  const uploadStatus = document.getElementById("uploadStatus");

  // Link Tab
  const linkForm = document.getElementById("linkForm");
  const linkSubjectEl = document.getElementById("linkSubject");
  const linkUnitEl = document.getElementById("linkUnit");
  const linkNewUnitWrap = document.getElementById("linkNewUnitWrap");
  const linkNewUnitName = document.getElementById("linkNewUnitName");
  const linkTitle = document.getElementById("linkTitle");
  const linkType = document.getElementById("linkType");
  const linkUrl = document.getElementById("linkUrl");
  const linkDesc = document.getElementById("linkDesc");
  const linkTags = document.getElementById("linkTags");
  const linkSubmitBtn = document.getElementById("linkSubmitBtn");
  const linkStatus = document.getElementById("linkStatus");

  // Manage Tab
  const manageSubjectEl = document.getElementById("manageSubject");
  const manageRefreshBtn = document.getElementById("manageRefreshBtn");
  const manageStatus = document.getElementById("manageStatus");
  const manageListEl = document.getElementById("manageList");

  let conn = null; // { owner, repo, branch, token, userLogin }
  let selectedFiles = [];
  let cachedUnitsBySubject = new Map();

  // ---- ユーティリティ ----
  function showStatus(el, type, message) {
    el.className = `admin-status is-${type}`;
    el.textContent = message;
    el.classList.remove("is-hidden");
  }

  function hideStatus(el) {
    el.classList.add("is-hidden");
  }

  function encodeGitHubPath(path) {
    return path
      .split("/")
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join("/");
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const clean = (b64 || "").replace(/\s/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const idx = result.indexOf(",");
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error(`ファイルの読み込みに失敗しました: ${file.name}`));
      reader.readAsDataURL(file);
    });
  }

  function parseTags(str) {
    return (str || "")
      .split(/[,、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function sanitizeFolderName(name) {
    return (name || "").trim().replace(/[\\/]/g, "_").replace(/^\.+/, "");
  }

  function guessRepoFromLocation() {
    const host = window.location.hostname;
    if (host.endsWith(".github.io")) {
      const owner = host.replace(/\.github\.io$/, "");
      const pathParts = window.location.pathname.split("/").filter(Boolean);
      const repo = pathParts.length > 0 && !pathParts[0].endsWith(".html") ? pathParts[0] : `${owner}.github.io`;
      return { owner, repo };
    }
    return null;
  }

  // ---- GitHub REST API ラッパー ----
  async function ghRequest(endpoint, options = {}) {
    if (!conn) throw new Error("GitHub に未接続です");
    const url = endpoint.startsWith("http") ? endpoint : `https://api.github.com${endpoint}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${conn.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });

    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.message || `GitHub API エラー (HTTP ${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function getContentIfExists(path) {
    try {
      return await ghRequest(
        `/repos/${conn.owner}/${conn.repo}/contents/${encodeGitHubPath(path)}?ref=${encodeURIComponent(conn.branch)}`
      );
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }

  async function putFileContent(path, base64Content, commitMessage) {
    const existing = await getContentIfExists(path);
    const body = {
      message: commitMessage,
      content: base64Content,
      branch: conn.branch,
      ...(existing && existing.sha ? { sha: existing.sha } : {}),
    };
    return await ghRequest(`/repos/${conn.owner}/${conn.repo}/contents/${encodeGitHubPath(path)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }

  async function deleteFileContent(path, sha, commitMessage) {
    return await ghRequest(`/repos/${conn.owner}/${conn.repo}/contents/${encodeGitHubPath(path)}`, {
      method: "DELETE",
      body: JSON.stringify({
        message: commitMessage,
        sha,
        branch: conn.branch,
      }),
    });
  }

  async function fetchSubjectUnits(subjectId) {
    const unitNames = new Set();
    try {
      const entries = await getContentIfExists(`materials/${subjectId}`);
      if (Array.isArray(entries)) {
        entries.forEach((entry) => {
          if (entry.type === "dir" && !entry.name.startsWith(".") && !entry.name.startsWith("_")) {
            unitNames.add(entry.name);
          }
        });
      }
    } catch {
      // ignore
    }

    const sorted = Array.from(unitNames).sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
    cachedUnitsBySubject.set(subjectId, sorted);
    return sorted;
  }

  // ---- セレクトボックス初期化 ----
  function populateSubjectSelects() {
    const optionsHtml = window.SITE_CONFIG.subjects
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}（${escapeHtml(s.category)}）</option>`)
      .join("");
    uploadSubjectEl.innerHTML = optionsHtml;
    linkSubjectEl.innerHTML = optionsHtml;
    manageSubjectEl.innerHTML = optionsHtml;
  }

  async function populateUnitSelect(subjectId, selectEl, newUnitWrap) {
    selectEl.innerHTML = `<option value="">読み込み中…</option>`;
    const units = await fetchSubjectUnits(subjectId);
    const options = [
      ...units.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`),
      `<option value="_general">全般・その他（科目フォルダ直下）</option>`,
      `<option value="__new__">＋ 新しい単元フォルダを作成する</option>`,
    ];
    selectEl.innerHTML = options.join("");
    newUnitWrap.classList.add("is-hidden");
    updateUploadDestPreview();
  }

  function resolveUnitDir(selectEl, newUnitInput) {
    const val = selectEl.value;
    if (val === "__new__") {
      const clean = sanitizeFolderName(newUnitInput.value);
      if (!clean) throw new Error("新しい単元フォルダ名を入力してください。");
      return clean;
    }
    if (val === "_general") return "";
    return val;
  }

  function updateUploadDestPreview() {
    const subjectId = uploadSubjectEl.value;
    const unitVal = uploadUnitEl.value;
    let folder = `materials/${subjectId}/`;
    if (unitVal === "__new__") {
      const clean = sanitizeFolderName(uploadNewUnitName.value) || "<新しい単元名>";
      folder += `${clean}/`;
    } else if (unitVal && unitVal !== "_general") {
      folder += `${unitVal}/`;
    }
    uploadDestPreview.textContent = `保存先: ${folder}`;
  }

  // ---- 接続管理 ----
  function restoreSavedConnection() {
    const guessed = guessRepoFromLocation();
    let pref = null;
    try {
      pref = JSON.parse(localStorage.getItem(REPO_PREF_KEY) || "null");
    } catch {
      pref = null;
    }

    repoOwnerInput.value = pref?.owner || guessed?.owner || "";
    repoNameInput.value = pref?.repo || guessed?.repo || "";
    repoBranchInput.value = pref?.branch || "main";

    let saved = null;
    try {
      saved =
        JSON.parse(sessionStorage.getItem(CONN_SESSION_KEY) || "null") ||
        JSON.parse(localStorage.getItem(CONN_LOCAL_KEY) || "null");
    } catch {
      saved = null;
    }

    if (saved && saved.owner && saved.repo && saved.token) {
      repoOwnerInput.value = saved.owner;
      repoNameInput.value = saved.repo;
      repoBranchInput.value = saved.branch || "main";
      tokenInput.value = saved.token;
      verifyAndActivateConnection(saved, false);
    }
  }

  async function verifyAndActivateConnection(candidate, persistLocal) {
    conn = { ...candidate };
    connectBtn.disabled = true;
    showStatus(loginStatus, "info", "GitHub リポジトリの書き込み権限を確認しています…");

    try {
      const repoInfo = await ghRequest(`/repos/${conn.owner}/${conn.repo}`);
      if (repoInfo.permissions && repoInfo.permissions.push === false) {
        throw new Error("このトークンにはリポジトリへの書き込み（Contents: Read and write）権限がありません。");
      }

      let userLogin = "";
      try {
        const me = await ghRequest("/user");
        userLogin = me?.login || "";
      } catch {
        // Fine-grained PAT では /user が 403 の場合もあるため許容
      }
      conn.userLogin = userLogin;

      localStorage.setItem(
        REPO_PREF_KEY,
        JSON.stringify({ owner: conn.owner, repo: conn.repo, branch: conn.branch })
      );
      sessionStorage.setItem(CONN_SESSION_KEY, JSON.stringify(conn));
      if (persistLocal) {
        localStorage.setItem(CONN_LOCAL_KEY, JSON.stringify(conn));
      } else {
        localStorage.removeItem(CONN_LOCAL_KEY);
      }

      hideStatus(loginStatus);
      loginCard.classList.add("is-hidden");
      workspace.classList.remove("is-hidden");

      connectedRepoLabel.textContent = `接続先: ${conn.owner}/${conn.repo} (${conn.branch})`;
      connectedUserLabel.textContent = userLogin ? `認証アカウント: @${userLogin}` : "管理者トークン認証済み";
      actionsLink.href = `https://github.com/${encodeURIComponent(conn.owner)}/${encodeURIComponent(conn.repo)}/actions`;

      await Promise.all([
        populateUnitSelect(uploadSubjectEl.value, uploadUnitEl, uploadNewUnitWrap),
        populateUnitSelect(linkSubjectEl.value, linkUnitEl, linkNewUnitWrap),
      ]);
      await loadManageList();
    } catch (err) {
      conn = null;
      showStatus(loginStatus, "error", `接続に失敗しました: ${err.message}`);
    } finally {
      connectBtn.disabled = false;
    }
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const owner = repoOwnerInput.value.trim();
    const repo = repoNameInput.value.trim();
    const branch = repoBranchInput.value.trim() || "main";
    const token = tokenInput.value.trim();
    if (!owner || !repo || !token) {
      showStatus(loginStatus, "error", "リポジトリ情報とトークンをすべて入力してください。");
      return;
    }
    await verifyAndActivateConnection({ owner, repo, branch, token }, rememberTokenEl.checked);
  });

  disconnectBtn.addEventListener("click", () => {
    conn = null;
    sessionStorage.removeItem(CONN_SESSION_KEY);
    localStorage.removeItem(CONN_LOCAL_KEY);
    tokenInput.value = "";
    workspace.classList.add("is-hidden");
    loginCard.classList.remove("is-hidden");
    showStatus(loginStatus, "info", "管理者セッションを切断しました。");
  });

  // ---- タブ切替 ----
  document.querySelectorAll(".admin-tabs button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll(".admin-tabs button[data-tab]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      ["upload", "link", "manage"].forEach((name) => {
        document.getElementById(`tab-${name}`)?.classList.toggle("is-hidden", name !== target);
      });
      if (target === "manage" && conn) {
        loadManageList();
      }
    });
  });

  // ---- ファイルキューUI ----
  function renderFileQueue() {
    if (selectedFiles.length === 0) {
      fileQueueEl.innerHTML = "";
      return;
    }
    fileQueueEl.innerHTML = selectedFiles
      .map((f, idx) => {
        const sizeStr =
          f.size < 1024 * 1024
            ? `${(f.size / 1024).toFixed(1)} KB`
            : `${(f.size / (1024 * 1024)).toFixed(2)} MB`;
        return `
          <div class="file-queue-item">
            <span><strong>${escapeHtml(f.name)}</strong>（${sizeStr}）</span>
            <button type="button" class="btn btn-sm" data-remove-idx="${idx}">除外</button>
          </div>
        `;
      })
      .join("");

    fileQueueEl.querySelectorAll("[data-remove-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-remove-idx"));
        selectedFiles.splice(idx, 1);
        renderFileQueue();
      });
    });
  }

  function addFiles(fileList) {
    Array.from(fileList || []).forEach((f) => {
      if (!selectedFiles.some((existing) => existing.name === f.name && existing.size === f.size)) {
        selectedFiles.push(f);
      }
    });
    renderFileQueue();
  }

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", (e) => {
    addFiles(e.target.files);
    fileInput.value = "";
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("is-dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("is-dragover");
    addFiles(e.dataTransfer.files);
  });

  // 科目・単元連動
  uploadSubjectEl.addEventListener("change", () => {
    populateUnitSelect(uploadSubjectEl.value, uploadUnitEl, uploadNewUnitWrap);
  });
  uploadUnitEl.addEventListener("change", () => {
    uploadNewUnitWrap.classList.toggle("is-hidden", uploadUnitEl.value !== "__new__");
    updateUploadDestPreview();
  });
  uploadNewUnitName.addEventListener("input", updateUploadDestPreview);

  linkSubjectEl.addEventListener("change", () => {
    populateUnitSelect(linkSubjectEl.value, linkUnitEl, linkNewUnitWrap);
  });
  linkUnitEl.addEventListener("change", () => {
    linkNewUnitWrap.classList.toggle("is-hidden", linkUnitEl.value !== "__new__");
  });

  // ---- タブ1: ファイルアップロード実行 ----
  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!conn) return;
    if (selectedFiles.length === 0) {
      showStatus(uploadStatus, "error", "アップロードするファイルを1つ以上選択してください。");
      return;
    }

    let unitDir = "";
    try {
      unitDir = resolveUnitDir(uploadUnitEl, uploadNewUnitName);
    } catch (err) {
      showStatus(uploadStatus, "error", err.message);
      return;
    }

    const subjectId = uploadSubjectEl.value;
    const customTitle = uploadCustomTitle.value.trim();
    const desc = uploadDesc.value.trim();
    const tags = parseTags(uploadTags.value);
    const hasMetaOverrides = Boolean((selectedFiles.length === 1 && customTitle) || desc || tags.length > 0);

    uploadSubmitBtn.disabled = true;
    try {
      const uploadedRelKeys = [];
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        showStatus(uploadStatus, "info", `アップロード中 (${i + 1}/${selectedFiles.length}): ${file.name} …`);
        const relInsideSubject = unitDir ? `${unitDir}/${file.name}` : file.name;
        const fullPath = `materials/${subjectId}/${relInsideSubject}`;
        const base64 = await fileToBase64(file);
        await putFileContent(fullPath, base64, `資料追加: ${fullPath}`);
        uploadedRelKeys.push(relInsideSubject);
      }

      // 説明文・タグ・表示タイトルがあれば meta.json を更新
      if (hasMetaOverrides) {
        showStatus(uploadStatus, "info", "メタデータ（説明・タグ）を保存中…");
        const metaPath = `materials/${subjectId}/meta.json`;
        const existingMeta = await getContentIfExists(metaPath);
        let metaObj = { files: {}, links: [] };
        if (existingMeta && existingMeta.content) {
          try {
            metaObj = JSON.parse(base64ToUtf8(existingMeta.content));
          } catch {
            metaObj = { files: {}, links: [] };
          }
        }
        if (!metaObj.files || typeof metaObj.files !== "object") metaObj.files = {};

        uploadedRelKeys.forEach((relKey) => {
          const prev = metaObj.files[relKey] || {};
          metaObj.files[relKey] = {
            ...prev,
            ...(selectedFiles.length === 1 && customTitle ? { title: customTitle } : {}),
            ...(desc ? { description: desc } : {}),
            ...(tags.length > 0 ? { tags } : {}),
          };
        });

        await putFileContent(
          metaPath,
          utf8ToBase64(JSON.stringify(metaObj, null, 2) + "\n"),
          `メタデータ更新: ${metaPath}`
        );
      }

      const count = selectedFiles.length;
      selectedFiles = [];
      renderFileQueue();
      uploadCustomTitle.value = "";
      uploadTags.value = "";
      uploadDesc.value = "";
      uploadNewUnitName.value = "";

      await populateUnitSelect(subjectId, uploadUnitEl, uploadNewUnitWrap);
      showStatus(
        uploadStatus,
        "success",
        `${count}件のファイルをアップロードしました！GitHub Actions が自動でサイトを更新します（反映まで約30秒〜1分）。`
      );
    } catch (err) {
      showStatus(uploadStatus, "error", `アップロード中にエラーが発生しました: ${err.message}`);
    } finally {
      uploadSubmitBtn.disabled = false;
    }
  });

  // ---- タブ2: GeoGebra・外部リンク追加 ----
  linkForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!conn) return;

    let unitDir = "";
    try {
      unitDir = resolveUnitDir(linkUnitEl, linkNewUnitName);
    } catch (err) {
      showStatus(linkStatus, "error", err.message);
      return;
    }

    const subjectId = linkSubjectEl.value;
    const title = linkTitle.value.trim();
    const url = linkUrl.value.trim();
    const explicitType = linkType.value.trim();
    const description = linkDesc.value.trim();
    const tags = parseTags(linkTags.value);

    if (!title || !url) {
      showStatus(linkStatus, "error", "タイトルとURLを入力してください。");
      return;
    }

    const linksPath = unitDir
      ? `materials/${subjectId}/${unitDir}/links.json`
      : `materials/${subjectId}/links.json`;

    linkSubmitBtn.disabled = true;
    showStatus(linkStatus, "info", `リンクを保存中 (${linksPath})…`);

    try {
      const existing = await getContentIfExists(linksPath);
      let list = [];
      if (existing && existing.content) {
        try {
          const parsed = JSON.parse(base64ToUtf8(existing.content));
          list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.links) ? parsed.links : [];
        } catch {
          list = [];
        }
      }

      const newEntry = {
        title,
        url,
        ...(explicitType ? { type: explicitType } : {}),
        ...(description ? { description } : {}),
        ...(tags.length > 0 ? { tags } : {}),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      list.push(newEntry);

      await putFileContent(
        linksPath,
        utf8ToBase64(JSON.stringify(list, null, 2) + "\n"),
        `リンク追加: ${title}`
      );

      linkTitle.value = "";
      linkUrl.value = "";
      linkType.value = "";
      linkDesc.value = "";
      linkTags.value = "";
      linkNewUnitName.value = "";

      await populateUnitSelect(subjectId, linkUnitEl, linkNewUnitWrap);
      showStatus(
        linkStatus,
        "success",
        `「${title}」を追加しました！GitHub Actions が自動で公開サイトを更新します（反映まで約30秒〜1分）。`
      );
    } catch (err) {
      showStatus(linkStatus, "error", `リンク追加に失敗しました: ${err.message}`);
    } finally {
      linkSubmitBtn.disabled = false;
    }
  });

  // ---- タブ3: 配置済み資料の管理・削除 ----
  async function loadManageList() {
    if (!conn) return;
    const subjectId = manageSubjectEl.value;
    showStatus(manageStatus, "info", "GitHub から最新の配置ファイルを取得しています…");
    manageListEl.innerHTML = "";

    try {
      const branchData = await ghRequest(`/repos/${conn.owner}/${conn.repo}/branches/${encodeURIComponent(conn.branch)}`);
      const treeSha = branchData?.commit?.commit?.tree?.sha;
      const treeData = await ghRequest(`/repos/${conn.owner}/${conn.repo}/git/trees/${treeSha}?recursive=1`);

      const prefix = `materials/${subjectId}/`;
      const entries = (treeData.tree || []).filter((item) => {
        if (item.type !== "blob" || !item.path.startsWith(prefix)) return false;
        const rel = item.path.slice(prefix.length);
        const parts = rel.split("/");
        if (parts.some((p) => p.startsWith(".") || p.startsWith("_"))) return false;
        if (parts[parts.length - 1].toLowerCase() === "meta.json") return false;
        return true;
      });

      hideStatus(manageStatus);

      if (entries.length === 0) {
        manageListEl.innerHTML = `
          <div class="empty-state">
            <h3>この科目にはまだファイルが登録されていません</h3>
            <p>「ファイルをアップロード」または「GeoGebra・リンクを追加」タブから追加できます。</p>
          </div>
        `;
        return;
      }

      entries.sort((a, b) => a.path.localeCompare(b.path, "ja", { numeric: true }));

      manageListEl.innerHTML = entries
        .map((entry) => {
          const rel = entry.path.slice(prefix.length);
          const isLinksJson = rel.endsWith("links.json");
          const sizeStr =
            entry.size < 1024
              ? `${entry.size} B`
              : entry.size < 1024 * 1024
              ? `${(entry.size / 1024).toFixed(1)} KB`
              : `${(entry.size / (1024 * 1024)).toFixed(2)} MB`;

          return `
            <article class="material-card">
              <div class="material-main">
                <div class="material-meta-row">
                  <span class="type-badge ${isLinksJson ? "badge-link" : "badge-doc"}">${
            isLinksJson ? "リンク集 (links.json)" : "ファイル"
          }</span>
                  <span>${sizeStr}</span>
                </div>
                <div class="material-title">${escapeHtml(rel)}</div>
              </div>
              <div class="material-actions">
                <button
                  type="button"
                  class="btn btn-sm btn-danger"
                  data-delete-path="${escapeHtml(entry.path)}"
                  data-delete-sha="${escapeHtml(entry.sha)}"
                >削除</button>
              </div>
            </article>
          `;
        })
        .join("");

      manageListEl.querySelectorAll("[data-delete-path]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const path = btn.getAttribute("data-delete-path");
          const sha = btn.getAttribute("data-delete-sha");
          if (!window.confirm(`本当に削除しますか？\n\n${path}`)) return;

          btn.disabled = true;
          showStatus(manageStatus, "info", `削除中: ${path} …`);
          try {
            await deleteFileContent(path, sha, `資料削除: ${path}`);
            showStatus(manageStatus, "success", `削除しました: ${path}（約1分で公開サイトに反映されます）`);
            await loadManageList();
          } catch (err) {
            btn.disabled = false;
            showStatus(manageStatus, "error", `削除に失敗しました: ${err.message}`);
          }
        });
      });
    } catch (err) {
      showStatus(manageStatus, "error", `一覧の取得に失敗しました: ${err.message}`);
    }
  }

  manageSubjectEl.addEventListener("change", loadManageList);
  manageRefreshBtn.addEventListener("click", loadManageList);

  populateSubjectSelects();
  restoreSavedConnection();
})();

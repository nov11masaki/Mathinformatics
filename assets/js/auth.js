/**
 * クライアントサイド・アクセスパスワードゲート（有効期限付き）
 * 認証完了までコンテンツを非表示にし、解除後は一定時間（デフォルト24時間）保持します。
 */
(function () {
  const EXPECTED_HASH = "5aa748e7ff4455773175431ba4baf2b06162cf5caf1040a59cb174c46da459e5";
  const STORAGE_KEY = "axiom-portal-auth-v2";
  const AUTH_TTL_HOURS = 24;
  const AUTH_TTL_MS = AUTH_TTL_HOURS * 60 * 60 * 1000;

  // 純JS SHA-256（HTTPS以外の環境や古いブラウザでも確実に動作）
  function sha256Hex(message) {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(message);

    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    const h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];

    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;

    const view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        hh = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h[0] = (h[0] + a) >>> 0;
      h[1] = (h[1] + b) >>> 0;
      h[2] = (h[2] + c) >>> 0;
      h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0;
      h[5] = (h[5] + f) >>> 0;
      h[6] = (h[6] + g) >>> 0;
      h[7] = (h[7] + hh) >>> 0;
    }

    return h.map((v) => v.toString(16).padStart(8, "0")).join("");
  }

  function readValidRecord(storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const record = JSON.parse(raw);
      if (
        record &&
        record.hash === EXPECTED_HASH &&
        typeof record.expiresAt === "number" &&
        Date.now() < record.expiresAt
      ) {
        return record;
      }
      storage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    return null;
  }

  function isAuthenticated() {
    return Boolean(readValidRecord(sessionStorage) || readValidRecord(localStorage));
  }

  function saveAuth(persist) {
    const payload = JSON.stringify({
      hash: EXPECTED_HASH,
      expiresAt: Date.now() + AUTH_TTL_MS,
    });
    try {
      sessionStorage.setItem(STORAGE_KEY, payload);
      if (persist) {
        localStorage.setItem(STORAGE_KEY, payload);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  function markUnlocked() {
    document.documentElement.setAttribute("data-auth", "unlocked");
    const gate = document.getElementById("authGate");
    if (gate) gate.classList.add("is-hidden");
  }

  function lockNow() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  }

  function ensureGateElement() {
    let gate = document.getElementById("authGate");
    if (gate) return gate;

    const title = window.SITE_CONFIG?.siteTitle || "Axiom";
    const subtitle = window.SITE_CONFIG?.siteSubtitle || "数学・情報 授業資料ポータル";

    gate = document.createElement("div");
    gate.id = "authGate";
    gate.className = "auth-gate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-labelledby", "authGateTitle");
    gate.innerHTML = `
      <div class="auth-card" id="authCard">
        <div class="auth-brand">
          <span class="brand-mark" aria-hidden="true">Ax</span>
          <div>
            <h1 class="auth-title" id="authGateTitle">${title}</h1>
            <p class="auth-subtitle">${subtitle}</p>
          </div>
        </div>
        <p class="auth-desc">
          授業資料を閲覧するにはアクセスパスワードを入力してください。一度解除すると最大 ${AUTH_TTL_HOURS} 時間そのまま閲覧できます。
        </p>
        <form id="authForm" class="auth-form" novalidate>
          <label class="auth-label" for="authPassword">パスワード</label>
          <div class="auth-input-wrap">
            <input
              id="authPassword"
              class="auth-input"
              type="password"
              autocomplete="current-password"
              placeholder="パスワードを入力"
              required
            >
            <button
              type="button"
              id="authToggleVisibility"
              class="auth-eye-btn"
              aria-label="パスワードを表示"
              title="表示切替"
            >表示</button>
          </div>
          <label class="auth-remember">
            <input type="checkbox" id="authRemember" checked>
            <span>${AUTH_TTL_HOURS}時間ログイン状態を保持する（共有PCではオフ）</span>
          </label>
          <p id="authError" class="auth-error is-hidden" role="alert">
            パスワードが正しくありません。もう一度ご確認ください。
          </p>
          <button type="submit" class="btn btn-primary auth-submit">ログインして資料を見る</button>
        </form>
      </div>
    `;
    document.body.appendChild(gate);
    return gate;
  }

  function bindEvents() {
    const lockBtn = document.getElementById("lockBtn");
    if (lockBtn) {
      lockBtn.addEventListener("click", lockNow);
    }
    // タブ復帰時に有効期限切れなら自動再ロック
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && document.documentElement.getAttribute("data-auth") === "unlocked") {
        if (!isAuthenticated()) {
          window.location.reload();
        }
      }
    });
  }

  function requireAuth() {
    bindEvents();

    if (isAuthenticated()) {
      markUnlocked();
      return Promise.resolve(true);
    }

    document.documentElement.setAttribute("data-auth", "locked");
    const gate = ensureGateElement();
    gate.classList.remove("is-hidden");

    const form = gate.querySelector("#authForm");
    const card = gate.querySelector("#authCard");
    const input = gate.querySelector("#authPassword");
    const toggleBtn = gate.querySelector("#authToggleVisibility");
    const rememberEl = gate.querySelector("#authRemember");
    const errorEl = gate.querySelector("#authError");

    setTimeout(() => input?.focus(), 30);

    toggleBtn?.addEventListener("click", () => {
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      toggleBtn.textContent = showing ? "表示" : "隠す";
      toggleBtn.setAttribute("aria-label", showing ? "パスワードを表示" : "パスワードを隠す");
    });

    return new Promise((resolve) => {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const candidate = (input.value || "").trim();
        const hash = sha256Hex(candidate);

        if (hash === EXPECTED_HASH) {
          errorEl.classList.add("is-hidden");
          saveAuth(Boolean(rememberEl?.checked));
          markUnlocked();
          resolve(true);
        } else {
          errorEl.classList.remove("is-hidden");
          card.classList.remove("is-shake");
          void card.offsetWidth;
          card.classList.add("is-shake");
          input.select();
        }
      });
    });
  }

  window.APP_AUTH = {
    requireAuth,
    lockNow,
    isAuthenticated,
    AUTH_TTL_HOURS,
  };
})();

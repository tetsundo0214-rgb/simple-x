import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

const supabase = createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);

const els = {
  authView: $("auth-view"),
  mainView: $("main-view"),
  userInfo: $("user-info"),
  userTag: $("user-tag"),
  logoutBtn: $("logout-btn"),
  tabLogin: $("tab-login"),
  tabSignup: $("tab-signup"),
  authForm: $("auth-form"),
  email: $("email"),
  password: $("password"),
  authSubmit: $("auth-submit"),
  authMessage: $("auth-message"),
  postForm: $("post-form"),
  postContent: $("post-content"),
  postSubmit: $("post-submit"),
  charCounter: $("char-counter"),
  postMessage: $("post-message"),
  timeline: $("timeline"),
};

let mode = "login";
let currentUser = null;
let realtimeChannel = null;

function setMessage(el, text, kind) {
  el.textContent = text || "";
  el.className = "message" + (kind ? " " + kind : "");
}

function shortId(uuid) {
  return uuid ? uuid.replace(/-/g, "").slice(0, 8) : "????????";
}

function avatarLetter(uuid) {
  return uuid ? uuid[0].toUpperCase() : "?";
}

function relativeTime(iso) {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - then);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}秒前`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}分前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}時間前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}日前`;
  return new Date(iso).toLocaleDateString("ja-JP");
}

// ---------- Auth ----------
function setMode(next) {
  mode = next;
  els.tabLogin.classList.toggle("active", mode === "login");
  els.tabSignup.classList.toggle("active", mode === "signup");
  els.tabLogin.setAttribute("aria-selected", mode === "login");
  els.tabSignup.setAttribute("aria-selected", mode === "signup");
  els.authSubmit.textContent = mode === "login" ? "ログイン" : "サインアップ";
  els.password.autocomplete = mode === "login" ? "current-password" : "new-password";
  setMessage(els.authMessage, "");
}

els.tabLogin.addEventListener("click", () => setMode("login"));
els.tabSignup.addEventListener("click", () => setMode("signup"));

els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = els.email.value.trim();
  const password = els.password.value;
  els.authSubmit.disabled = true;
  setMessage(els.authMessage, mode === "login" ? "ログイン中..." : "登録中...");

  try {
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.session) {
        setMessage(
          els.authMessage,
          "確認メールを送信しました。メール内のリンクをクリックしてログインしてください。",
          "success"
        );
        els.authSubmit.disabled = false;
        return;
      }
    }
  } catch (err) {
    setMessage(els.authMessage, err.message || "認証エラーが発生しました", "error");
    els.authSubmit.disabled = false;
  }
});

els.logoutBtn.addEventListener("click", async () => {
  await supabase.auth.signOut();
});

// ---------- Posts ----------
function renderPosts(posts) {
  if (!posts || posts.length === 0) {
    els.timeline.innerHTML = '<li class="empty-state">まだ投稿がありません。最初の投稿をしてみましょう。</li>';
    return;
  }
  els.timeline.innerHTML = posts
    .map((p) => {
      const isMine = currentUser && p.user_id === currentUser.id;
      const tag = isMine ? "あなた" : `#${shortId(p.user_id)}`;
      return `
        <li data-id="${p.id}">
          <div class="avatar" aria-hidden="true">${avatarLetter(p.user_id)}</div>
          <div class="post-body">
            <div class="post-meta">
              <span class="post-author${isMine ? " you" : ""}">${tag}</span>
              <span class="post-time">·  ${relativeTime(p.created_at)}</span>
              ${isMine ? '<button class="delete-btn" type="button" data-action="delete">削除</button>' : ""}
            </div>
            <p class="post-content">${escapeHtml(p.content)}</p>
          </div>
        </li>
      `;
    })
    .join("");
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

async function loadPosts() {
  const { data, error } = await supabase
    .from("posts")
    .select("id, user_id, content, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    setMessage(els.postMessage, `読み込みエラー: ${error.message}`, "error");
    return;
  }
  renderPosts(data);
}

els.timeline.addEventListener("click", async (e) => {
  const btn = e.target.closest('button[data-action="delete"]');
  if (!btn) return;
  const li = btn.closest("li");
  const id = li?.dataset.id;
  if (!id) return;
  if (!confirm("この投稿を削除しますか？")) return;
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) {
    setMessage(els.postMessage, `削除エラー: ${error.message}`, "error");
    return;
  }
  li.remove();
  if (!els.timeline.querySelector("li")) renderPosts([]);
});

els.postContent.addEventListener("input", () => {
  const len = els.postContent.value.length;
  els.charCounter.textContent = `${len} / 280`;
  els.charCounter.classList.toggle("warn", len >= 240 && len < 280);
  els.charCounter.classList.toggle("over", len >= 280);
});

els.postForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const content = els.postContent.value.trim();
  if (!content || !currentUser) return;
  els.postSubmit.disabled = true;
  setMessage(els.postMessage, "");
  const { error } = await supabase
    .from("posts")
    .insert({ user_id: currentUser.id, content });
  els.postSubmit.disabled = false;
  if (error) {
    setMessage(els.postMessage, `投稿エラー: ${error.message}`, "error");
    return;
  }
  els.postContent.value = "";
  els.charCounter.textContent = "0 / 280";
  els.charCounter.classList.remove("warn", "over");
  await loadPosts();
});

// ---------- Realtime ----------
function subscribeRealtime() {
  if (realtimeChannel) return;
  realtimeChannel = supabase
    .channel("posts-realtime")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "posts" },
      () => loadPosts()
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "posts" },
      () => loadPosts()
    )
    .subscribe();
}

function unsubscribeRealtime() {
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

// ---------- View switching ----------
function showAuthView() {
  currentUser = null;
  els.authView.hidden = false;
  els.mainView.hidden = true;
  els.userInfo.hidden = true;
  els.email.value = "";
  els.password.value = "";
  unsubscribeRealtime();
}

async function showMainView(user) {
  currentUser = user;
  els.authView.hidden = true;
  els.mainView.hidden = false;
  els.userInfo.hidden = false;
  els.userTag.textContent = user.email || `#${shortId(user.id)}`;
  setMessage(els.authMessage, "");
  setMessage(els.postMessage, "");
  await loadPosts();
  subscribeRealtime();
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (session?.user) {
    showMainView(session.user);
  } else {
    showAuthView();
  }
});

(async () => {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) {
    await showMainView(data.session.user);
  } else {
    showAuthView();
  }
})();

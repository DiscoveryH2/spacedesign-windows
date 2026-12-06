const HOST = "dev.space.spacedesign";
const $ = (s) => document.querySelector(s);
let tab = null, platform = "web", connected = false;

const native = (msg) => new Promise((resolve) => {
  chrome.runtime.sendNativeMessage(HOST, msg, (res) => {
    if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message, offline: true });
    else resolve(res || { ok: false, error: "没有收到回复" });
  });
});
const run = async (file) => {
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [file] });
  return r && r.result;
};
const step = (name, state) => { const li = document.querySelector(`[data-s="${name}"]`); if (li) li.className = state; };
const say = (text, cls = "") => { const m = $("#msg"); m.textContent = text; m.className = "msg " + cls; };

// 小程序、APP 风格多半在手机尺寸的页面里，按页面宽度给个默认值
function guessPlatform(width) { return width && width < 560 ? "app" : "web"; }

document.querySelectorAll("#seg button").forEach((b) => b.onclick = () => {
  platform = b.dataset.p;
  document.querySelectorAll("#seg button").forEach((x) => x.classList.toggle("on", x === b));
});

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $("#title").textContent = tab?.title || "未命名页面";
  try { $("#host").textContent = new URL(tab.url).hostname; } catch (e) {}
  if (!tab || !/^https?:|^file:/.test(tab.url || "")) {
    $("#shotEmpty").textContent = "浏览器自带的页面不能提取";
    say("打开一个普通网页再试。", "err");
    return;
  }
  chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 60 }, (url) => {
    if (url) { $("#shot").src = url; $("#shotEmpty").hidden = true; }
  });
  try {
    const w = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.innerWidth });
    const p = guessPlatform(w?.[0]?.result);
    if (p !== "web") document.querySelector(`#seg [data-p="${p}"]`).click();
  } catch (e) {}
  const pong = await native({ type: "ping" });
  connected = !!pong.ok;
  if (connected) {
    $("#ver").textContent = "已连接 · v" + pong.version;
    $("#fork").disabled = false; $("#extract").disabled = false;
  } else {
    $("#ver").textContent = "未连接";
    $("#help").hidden = false;
  }
}

// 两个动作共用一套步骤：Fork 只要源码和截图，提取还要先读配色字体
const STEPS = {
  fork: [["source", "保存完整页面"], ["shot", "截图"], ["send", "存进我的设计"]],
  extract: [["sample", "读取配色、字体和组件"], ["source", "保存页面源码"], ["shot", "截图"], ["send", "生成风格 Skill"]],
};
const busy = (on) => { $("#fork").disabled = on; $("#extract").disabled = on; };

async function go(kind) {
  busy(true);
  $("#steps").innerHTML = STEPS[kind].map(([k, t]) => `<li data-s="${k}">${t}</li>`).join("");
  $("#steps").hidden = false;
  say("");
  try {
    let sample = null;
    if (kind === "extract") {
      step("sample", "doing");
      sample = await run("inject/sampler.js");
      if (!sample) throw new Error("没有读到页面样式，刷新页面后再试");
      step("sample", "done");
    }
    step("source", "doing");
    const pageFullHTML = await run("inject/full.js").catch(() => null);
    const pageHTML = kind === "extract" ? await run("inject/snapshot.js").catch(() => null) : null;
    if (kind === "fork" && !pageFullHTML) throw new Error("没有读到页面源码，刷新页面后再试");
    step("source", "done"); step("shot", "doing");
    const screenshot = await new Promise((r) => chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }, (u) => r(u || null)));
    step("shot", "done"); step("send", "doing");
    const res = await native({ type: kind, sample, pageHTML, pageFullHTML, screenshot, title: tab.title, url: tab.url, platform });
    if (!res.ok) throw new Error(res.offline ? "没连上 SpaceDesign，请先打开 App" : res.error);
    step("send", "done");
    say(kind === "fork" ? "已存进我的设计，App 会自动打开。" : "已交给 SpaceDesign，风格 Skill 正在生成，App 会自动打开。", "ok");
  } catch (e) {
    document.querySelectorAll("#steps .doing").forEach((li) => li.className = "");
    say(e.message || String(e), "err");
  }
  busy(false);
}
$("#fork").onclick = () => go("fork");
$("#extract").onclick = () => go("extract");

init();
// QuizletJS - client-side helper for Quizlet Live.
// Uses only data the page has already received.
(() => {
  if (window.QuizletJS && typeof window.QuizletJS.destroy === "function") window.QuizletJS.destroy();

  const VERSION = "0.1.0";
  const SETTLE_MS = 150;

  let destroyed = false;
  let autoOn = false;
  let delayMs = 0;
  let seen = null;
  let menuHost = null;
  let refreshMenu = () => {};
  let loopTimer = null;
  let refreshTimer = null;
  // Questions already answered (by this script or by you), so none is answered twice.
  const handled = new Set();

  const rootFiber = () => {
    const holders = [document.getElementById("__next"), document.getElementById("root"), document.body];
    for (const holder of holders) {
      if (!holder) continue;
      const key = Object.keys(holder).find(k => k.startsWith("__reactContainer$"));
      if (!key) continue;
      const host = holder[key];
      return host && host.stateNode && host.stateNode.current ? host.stateNode.current : host;
    }
    return null;
  };

  const walk = visit => {
    const start = rootFiber();
    if (!start) return;
    const stack = [start];
    while (stack.length) {
      const fiber = stack.pop();
      if (visit(fiber.memoizedProps, fiber)) return;
      if (fiber.sibling) stack.push(fiber.sibling);
      if (fiber.child) stack.push(fiber.child);
    }
  };

  const cardText = (card, label) => {
    const sides = (card && card.cardSides) || [];
    const side = sides.find(s => s.label === label) || sides[label === "word" ? 0 : 1];
    const media = (side && side.media) || [];
    const text = media.map(m => m.plainText).filter(Boolean).join(" ").trim();
    return text || (media.length ? "[image]" : "");
  };

  // Two components matter: the game screen (team, streak, players) and, inside it,
  // the question with its choices and submit handler.
  const readLive = () => {
    let game = null;
    let view = null;
    walk(p => {
      if (p && p.currentQuestion && Array.isArray(p.currentAnswerOptions)) {
        if (typeof p.onSubmitAnswer === "function") view = p;
        else if (p.currentTeam) game = p;
      }
      return Boolean(game && view);
    });
    if (!game || !view) return null;
    const question = view.currentQuestion;
    const options = view.options || game.options || {};
    const choices = view.currentAnswerOptions;
    return {
      game,
      view,
      question,
      choices,
      options,
      teams: options.isIndividual === false,
      // Your choice holding the right card; -1 when a teammate has it.
      mine: choices.findIndex(c => c.id === question.id),
      prompt: cardText(question, options.promptWith || "definition"),
      answer: cardText(question, options.answerWith || "word"),
      // A card is asked at most once per streak; a wrong answer starts a new streak,
      // and a new game gets a new team id.
      key: [game.gameId, game.currentTeam.id, game.streakNum, question.id].join(":"),
    };
  };

  const holderName = info => {
    const { currentTeam, streakNum, players } = info.game;
    const streak = currentTeam && currentTeam.streak && currentTeam.streak[streakNum];
    const hands = (streak && streak.cardAssignments) || {};
    const id = Object.keys(hands).find(k => hands[k].includes(info.question.id));
    const player = id && Object.values(players || {}).find(p => String(p.id) === id);
    return (player && player.username) || "A teammate";
  };

  const submit = info => {
    if (info.mine < 0 || handled.has(info.key)) return false;
    handled.add(info.key);
    try {
      info.view.onSubmitAnswer(info.question.id);
    } catch (error) {
      // The handler threw, so nothing went out: allow another try.
      handled.delete(info.key);
      console.warn("QuizletJS: could not submit", error);
      return false;
    }
    return true;
  };

  const tick = () => {
    if (destroyed || !autoOn) return;
    const info = readLive();
    if (!info) {
      seen = null;
      return;
    }
    const now = Date.now();
    if (!seen || seen.key !== info.key) seen = { key: info.key, at: now };
    if (now - seen.at < Math.max(delayMs, SETTLE_MS)) return;
    submit(info);
  };

  const setAuto = (enabled, delay) => {
    if (typeof delay === "number" && delay >= 0) delayMs = delay;
    autoOn = Boolean(enabled);
    seen = null;
    clearInterval(loopTimer);
    loopTimer = autoOn ? setInterval(tick, 100) : null;
    return autoOn;
  };

  const stateText = info => {
    if (!info) return { text: "No question", tone: "muted" };
    if (handled.has(info.key)) return { text: "Sent", tone: "muted" };
    if (info.mine < 0) return { text: holderName(info) + " has it", tone: "warn" };
    return { text: autoOn ? "Answering" : "You have it", tone: "good" };
  };

  // If you pick a choice yourself, Auto Answer leaves that question alone.
  const onPick = event => {
    if (menuHost && event.composedPath().includes(menuHost)) return;
    const info = readLive();
    if (!info) return;
    const texts = info.choices.map(c => cardText(c, info.options.answerWith || "word"));
    let node = event.target;
    for (let i = 0; node && node.nodeType === 1 && i < 6; i += 1, node = node.parentElement) {
      if (texts.includes((node.textContent || "").trim())) {
        handled.add(info.key);
        return;
      }
    }
  };

  const onKey = event => {
    if (event.altKey && event.code === "KeyB") api.menu.toggle();
  };

  const emit = name => menuHost && menuHost.dispatchEvent(new CustomEvent("quizletjs-" + name));

  const api = {
    version: VERSION,
    live: {
      autoAnswer: (enabled = true, delay) => setAuto(enabled, delay),
      answerNow: () => {
        const info = readLive();
        if (!info) return { sent: false, reason: "no question on screen" };
        if (info.mine < 0) return { sent: false, reason: holderName(info) + " has it", answer: info.answer };
        if (!submit(info)) return { sent: false, reason: "already answered" };
        return { sent: true, answer: info.answer };
      },
      status: () => ({ autoAnswer: autoOn, delayMs }),
    },
    answers: {
      inspect: () => {
        const info = readLive();
        if (!info) return { ok: false, error: "no question on screen" };
        return {
          ok: true,
          mode: info.teams ? "teams" : "individual",
          prompt: info.prompt,
          answer: info.answer,
          choices: info.choices.map(c => cardText(c, info.options.answerWith || "word")),
          yours: info.mine >= 0,
        };
      },
    },
    menu: {
      show: () => emit("show"),
      hide: () => emit("hide"),
      toggle: () => emit("toggle"),
    },
    destroy: () => {
      destroyed = true;
      clearInterval(loopTimer);
      clearInterval(refreshTimer);
      window.removeEventListener("click", onPick, true);
      window.removeEventListener("keydown", onKey);
      if (menuHost) menuHost.remove();
      menuHost = null;
      if (window.QuizletJS === api) delete window.QuizletJS;
    },
  };

  const MENU_CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
    [hidden] { display: none !important; }
    .wrap { position: fixed; right: 12px; bottom: 12px; width: min(300px, calc(100vw - 24px)); z-index: 2147483000; color: #fafafa; }
    .panel { display: flex; flex-direction: column; max-height: calc(100vh - 24px); background: #18181b; border: 2px solid #27272a; border-radius: 12px; overflow: hidden; }
    .head { display: flex; flex: none; align-items: center; justify-content: space-between; padding: 8px 10px 8px 14px; background: #4255ff; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    .title { font-size: 18px; font-weight: 800; }
    .ver { margin-left: 8px; font-size: 12px; font-weight: 700; }
    .controls { display: flex; gap: 8px; }
    .icon-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: #303ccc; color: #fafafa; cursor: pointer; }
    .content { min-height: 0; overflow-y: auto; padding: 8px 14px 12px; }
    .section-head { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 30px; padding: 4px 2px; background: none; border: 0; color: #fafafa; font-size: 12px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; cursor: pointer; }
    .chev { display: grid; place-items: center; color: #a1a1aa; transition: transform 0.15s; }
    .section-head[aria-expanded="false"] .chev { transform: rotate(-90deg); }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 46px; padding: 3px 2px; }
    .label { font-size: 14px; font-weight: 800; }
    .sub { margin-top: 1px; font-size: 11.5px; font-weight: 600; line-height: 1.3; color: #a1a1aa; }
    .switch { position: relative; flex: none; width: 46px; height: 26px; border: 0; border-radius: 999px; background: #3f3f46; cursor: pointer; transition: background 0.15s; }
    .switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fafafa; transition: transform 0.15s; }
    .switch[aria-checked="true"] { background: #23b26d; }
    .switch[aria-checked="true"]::after { transform: translateX(20px); }
    .field { width: 72px; min-height: 34px; padding: 4px 8px; border: 2px solid #27272a; border-radius: 8px; background: #09090b; color: #fafafa; font-size: 14px; font-weight: 700; outline: none; }
    .field:focus { border-color: #4255ff; }
    .info { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; padding: 0 2px 8px; font-size: 13px; }
    .info dt { font-weight: 700; color: #a1a1aa; }
    .info dd { margin: 0; text-align: right; font-weight: 800; overflow-wrap: anywhere; }
    .good { color: #23b26d; }
    .warn { color: #ffc000; }
    .muted { color: #a1a1aa; }
    .btn { width: 100%; min-height: 40px; border: 0; border-bottom: 4px solid rgba(0, 0, 0, 0.28); border-radius: 8px; background: #4255ff; color: #fafafa; font-size: 13px; font-weight: 800; cursor: pointer; }
    .btn:active { transform: translateY(2px); border-bottom-width: 2px; }
    .status { margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: #09090b; font-size: 12.5px; font-weight: 700; color: #a1a1aa; overflow-wrap: anywhere; }
    .pill { position: fixed; left: 12px; bottom: 12px; z-index: 2147483000; display: none; min-height: 44px; padding: 10px 16px; border: 0; border-radius: 10px; background: #4255ff; color: #ffffff; font-size: 16px; font-weight: 800; cursor: pointer; }
    .min .panel { display: none; }
    .min .pill { display: block; }
  `;

  const svg = paths =>
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + "</svg>";

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const button = (className, label) => {
    const node = el("button", className, label);
    node.type = "button";
    return node;
  };

  const buildMenu = () => {
    const host = el("div");
    host.id = "quizletjs-menu";
    const shadow = host.attachShadow({ mode: "open" });
    const style = el("style", "", MENU_CSS);
    const wrap = el("div", "wrap");
    const panel = el("div", "panel");
    const updaters = [];
    const status = el("div", "status", "Ready");
    status.setAttribute("aria-live", "polite");
    const setStatus = text => {
      status.textContent = text;
    };
    const refresh = () => updaters.forEach(fn => {
      try {
        fn();
      } catch {
        return;
      }
    });

    const head = el("div", "head");
    const titleBox = el("div");
    titleBox.append(el("span", "title", "QuizletJS"), el("span", "ver", "v" + VERSION));
    const minBtn = button("icon-btn");
    minBtn.setAttribute("aria-label", "Minimize");
    minBtn.innerHTML = svg('<path d="M5 12h14"/>');
    const closeBtn = button("icon-btn");
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.innerHTML = svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');
    const controls = el("div", "controls");
    controls.append(minBtn, closeBtn);
    head.append(titleBox, controls);

    const toggleRow = (label, hint, get, set) => {
      const row = el("div", "row");
      const text = el("div");
      text.append(el("div", "label", label), el("div", "sub", hint));
      const sw = button("switch");
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-label", label);
      const sync = () => sw.setAttribute("aria-checked", String(Boolean(get())));
      sw.addEventListener("click", () => {
        set(!get());
        setStatus(label + (get() ? " on" : " off"));
        refresh();
      });
      row.append(text, sw);
      updaters.push(sync);
      sync();
      return row;
    };

    const delayRow = () => {
      const row = el("div", "row");
      const text = el("div");
      text.append(el("div", "label", "Delay"), el("div", "sub", "Seconds to wait before answering"));
      const input = el("input", "field");
      input.type = "number";
      input.min = "0";
      input.step = "0.5";
      input.value = String(delayMs / 1000);
      input.setAttribute("aria-label", "Delay in seconds");
      input.addEventListener("change", () => {
        delayMs = Math.max(0, Number(input.value) || 0) * 1000;
        input.value = String(delayMs / 1000);
        setStatus("Delay " + input.value + "s");
      });
      // Keep Quizlet's keyboard shortcuts from seeing what you type here.
      input.addEventListener("keydown", event => event.stopPropagation());
      row.append(text, input);
      return row;
    };

    const infoList = entries => {
      const dl = el("dl", "info");
      entries.forEach(([label, read]) => {
        const dd = el("dd");
        dl.append(el("dt", "", label), dd);
        const sync = () => {
          const value = read(readLive());
          dd.textContent = value.text;
          dd.className = value.tone || "";
        };
        updaters.push(sync);
        sync();
      });
      return dl;
    };

    const actionButton = (label, run) => {
      const node = button("btn", label);
      node.addEventListener("click", () => {
        try {
          setStatus(run());
        } catch (error) {
          setStatus("Error: " + error.message);
        }
        refresh();
      });
      return node;
    };

    const section = (title, nodes) => {
      const box = el("div");
      const header = button("section-head");
      header.setAttribute("aria-expanded", "true");
      const chev = el("span", "chev");
      chev.innerHTML = svg('<path d="m6 9 6 6 6-6"/>');
      header.append(el("span", "", title), chev);
      const body = el("div");
      body.append(...nodes);
      header.addEventListener("click", () => {
        body.hidden = !body.hidden;
        header.setAttribute("aria-expanded", String(!body.hidden));
      });
      box.append(header, body);
      return box;
    };

    const content = el("div", "content");
    content.append(
      section("Live", [
        toggleRow("Auto Answer", "Answers once, only when the card is yours", () => autoOn, v => setAuto(v)),
        delayRow(),
        actionButton("Answer Now", () => {
          const result = api.live.answerNow();
          return result.sent ? "Answered: " + result.answer : "Not sent: " + result.reason;
        }),
      ]),
      section("Question", [
        infoList([
          ["Mode", info => (info ? { text: info.teams ? "Teams" : "Individual" } : { text: "-", tone: "muted" })],
          ["Prompt", info => (info ? { text: info.prompt } : { text: "-", tone: "muted" })],
          ["Answer", info => (info ? { text: info.answer, tone: "good" } : { text: "-", tone: "muted" })],
          ["Status", stateText],
        ]),
      ]),
      status,
    );

    panel.append(head, content);
    const pill = button("pill", "QuizletJS");
    pill.setAttribute("aria-label", "Open QuizletJS");
    wrap.append(panel, pill);
    shadow.append(style, wrap);

    const setMin = value => wrap.classList.toggle("min", value);
    minBtn.addEventListener("click", () => setMin(true));
    closeBtn.addEventListener("click", () => api.destroy());
    pill.addEventListener("click", () => setMin(false));
    host.addEventListener("quizletjs-show", () => setMin(false));
    host.addEventListener("quizletjs-hide", () => setMin(true));
    host.addEventListener("quizletjs-toggle", () => setMin(!wrap.classList.contains("min")));

    let drag = null;
    head.addEventListener("pointerdown", event => {
      if (event.target.closest("button")) return;
      const rect = wrap.getBoundingClientRect();
      drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      if (head.setPointerCapture) head.setPointerCapture(event.pointerId);
    });
    head.addEventListener("pointermove", event => {
      if (!drag) return;
      const x = Math.min(Math.max(0, event.clientX - drag.dx), window.innerWidth - wrap.offsetWidth);
      const y = Math.min(Math.max(0, event.clientY - drag.dy), window.innerHeight - wrap.offsetHeight);
      Object.assign(wrap.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
    });
    const endDrag = () => {
      drag = null;
    };
    head.addEventListener("pointerup", endDrag);
    head.addEventListener("pointercancel", endDrag);

    refreshMenu = refresh;
    return host;
  };

  window.QuizletJS = api;
  menuHost = buildMenu();
  document.body.appendChild(menuHost);
  window.addEventListener("click", onPick, true);
  window.addEventListener("keydown", onKey);
  refreshTimer = setInterval(() => refreshMenu(), 400);
})();

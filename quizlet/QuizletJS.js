// QuizletJS - client-side helper for Quizlet Live.
// Uses only data the page has already received.
(() => {
  if (window.QuizletJS && typeof window.QuizletJS.destroy === "function") window.QuizletJS.destroy();

  const VERSION = "0.2.0";
  const SETTLE_MS = 150;
  const SETTINGS_KEY = "quizletjs-settings";
  const MISSED_KEY = "quizletjs-missed";
  const MAX_MISSED = 300;
  const UPCOMING = 3;
  const TABS = [["play", "Play"], ["game", "Game"], ["review", "Review"]];
  const HIGHLIGHT = { outline: "4px solid #23b26d", outlineOffset: "-4px" };

  let destroyed = false;
  let seen = null;
  let menuHost = null;
  let refreshMenu = () => {};
  let loopTimer = null;
  let refreshTimer = null;
  let store = null;
  let storeFoundAt = 0;
  let lastTeamId = null;
  // The tile Highlight has outlined, with its own outline to put back.
  let lit = null;
  // Questions already answered (by this script or by you), so none is answered twice.
  const handled = new Set();

  const readJSON = (key, fallback) => {
    try {
      const value = JSON.parse(window.localStorage.getItem(key));
      return value === null || value === undefined ? fallback : value;
    } catch {
      return fallback;
    }
  };

  const writeJSON = (key, value) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      return;
    }
  };

  // Remembered between runs: Auto Answer, Highlight, Delay and the open tab.
  const settings = { autoAnswer: false, highlight: false, delayMs: 0, tab: "play" };
  const savedSettings = readJSON(SETTINGS_KEY, null);
  if (savedSettings && typeof savedSettings === "object") {
    settings.autoAnswer = savedSettings.autoAnswer === true;
    settings.highlight = savedSettings.highlight === true;
    if (Number.isFinite(savedSettings.delayMs) && savedSettings.delayMs >= 0) settings.delayMs = savedSettings.delayMs;
    if (TABS.some(([key]) => key === savedSettings.tab)) settings.tab = savedSettings.tab;
  }
  const saveSettings = () => writeJSON(SETTINGS_KEY, settings);

  // Your team's wrong answers, kept between runs so you can review them after the game.
  const isMiss = m => Boolean(m) && typeof m.key === "string" && typeof m.prompt === "string" && typeof m.answer === "string";
  const storedMissed = readJSON(MISSED_KEY, []);
  const missed = Array.isArray(storedMissed) ? storedMissed.filter(isMiss).slice(-MAX_MISSED) : [];
  const missedKeys = new Set(missed.map(m => m.key));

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

  const oneLine = text => String(text ?? "").replace(/\s+/g, " ").trim();

  const cardText = (card, label) => {
    const sides = (card && card.cardSides) || [];
    const side = sides.find(s => s.label === label) || sides[label === "word" ? 0 : 1];
    const media = (side && side.media) || [];
    const text = media.map(m => m.plainText).filter(Boolean).join(" ").trim();
    return text || (media.length ? "[image]" : "");
  };

  const sidesOf = options => ({
    prompt: (options && options.promptWith) || "definition",
    answer: (options && options.answerWith) || "word",
  });

  // A team's streaks; a wrong answer ends one and starts the next.
  const streaksOf = team => Object.values((team && team.streak) || {}).filter(Boolean);

  const playerName = (players, id) => {
    const player = Object.values(players || {}).find(p => p && String(p.id) === String(id));
    return (player && player.username) || "";
  };

  // Two components matter: the game screen (team, streak, players) and, inside it,
  // the question with its choices and submit handler.
  const readLive = () => {
    let game = null;
    let view = null;
    let viewFiber = null;
    walk((p, fiber) => {
      if (p && p.currentQuestion && Array.isArray(p.currentAnswerOptions)) {
        if (typeof p.onSubmitAnswer === "function") {
          view = p;
          viewFiber = fiber;
        } else if (p.currentTeam) {
          game = p;
        }
      }
      return Boolean(game && view);
    });
    if (!game || !view) return null;
    const question = view.currentQuestion;
    const options = view.options || game.options || {};
    const sides = sidesOf(options);
    const choices = view.currentAnswerOptions;
    return {
      game,
      view,
      viewFiber,
      question,
      choices,
      options,
      sides,
      teams: options.isIndividual === false,
      // Your choice holding the right card; -1 when a teammate has it.
      mine: choices.findIndex(c => c.id === question.id),
      prompt: cardText(question, sides.prompt),
      answer: cardText(question, sides.answer),
      // A card is asked at most once per streak; a wrong answer starts a new streak,
      // and a new game gets a new team id.
      key: [game.gameId, game.currentTeam.id, game.streakNum, question.id].join(":"),
    };
  };

  // Quizlet's Redux store holds the whole set, every team's progress and the scores.
  // It stays after the game ends, when the question components are gone. It is looked
  // up again every 2 seconds in case joining another game brings a new store.
  const liveData = () => {
    const now = Date.now();
    if (now - storeFoundAt >= 2000) {
      storeFoundAt = now;
      store = null;
      walk(p => {
        if (!p || !p.store || typeof p.store.getState !== "function") return false;
        try {
          if (p.store.getState().live) store = p.store;
        } catch {
          return false;
        }
        return Boolean(store);
      });
    }
    if (!store) return null;
    try {
      return store.getState().live || null;
    } catch {
      return null;
    }
  };

  const gameState = () => {
    const live = liveData();
    return live && live.gameState ? live.gameState : null;
  };

  const cardMap = info => {
    const map = new Map();
    const add = card => {
      if (card && card.id !== undefined && card.id !== null) map.set(String(card.id), card);
    };
    const gs = gameState();
    if (gs) {
      (Array.isArray(gs.cards) ? gs.cards : []).forEach(add);
      Object.values(gs.chosenCardsById || {}).forEach(add);
    }
    if (info) {
      Object.values(info.game.chosenCardsById || {}).forEach(add);
      info.choices.forEach(add);
      add(info.question);
    }
    return map;
  };

  const holderName = info => {
    const { currentTeam, streakNum, players } = info.game;
    const streak = currentTeam && currentTeam.streak && currentTeam.streak[streakNum];
    const hands = (streak && streak.cardAssignments) || {};
    const id = Object.keys(hands).find(k => hands[k].includes(info.question.id));
    return (id && playerName(players, id)) || "A teammate";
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

  // Each answer in a streak answers the prompt at the same position, and records the
  // card that was picked, so a wrong one tells us the question, its answer and what was said.
  const trackMisses = info => {
    const team = info.game.currentTeam;
    let cards = null;
    let added = false;
    streaksOf(team).forEach((streak, s) => {
      (streak.answers || []).forEach((answer, i) => {
        if (!answer || answer.isCorrect !== false) return;
        const key = [info.game.gameId, team.id, s, i].join(":");
        if (missedKeys.has(key)) return;
        cards = cards || cardMap(info);
        const asked = streak.prompts && streak.prompts[i];
        const card = asked && cards.get(String(asked.cardId));
        if (!card) return;
        const picked = cards.get(String(answer.cardId));
        missedKeys.add(key);
        missed.push({
          key,
          prompt: cardText(card, info.sides.prompt),
          answer: cardText(card, info.sides.answer),
          said: picked ? cardText(picked, info.sides.answer) : "",
          by: info.teams ? playerName(info.game.players, answer.playerId) : "",
          at: Date.now(),
        });
        added = true;
      });
    });
    if (!added) return;
    while (missed.length > MAX_MISSED) missed.shift();
    writeJSON(MISSED_KEY, missed);
  };

  const missedGroups = () => {
    const groups = new Map();
    missed.forEach(m => {
      const id = m.prompt + "\u0000" + m.answer;
      const group = groups.get(id) || { prompt: m.prompt, answer: m.answer, times: 0, last: m };
      group.times += 1;
      if ((m.at || 0) >= (group.last.at || 0)) group.last = m;
      groups.set(id, group);
    });
    return [...groups.values()].sort((a, b) => b.times - a.times || (b.last.at || 0) - (a.last.at || 0));
  };

  const missedText = () => missedGroups().map(g => oneLine(g.prompt) + " | " + oneLine(g.answer)).join("\n");

  // The next prompts in your team's current streak.
  const upcoming = info => {
    const streak = info.game.currentTeam && info.game.currentTeam.streak && info.game.currentTeam.streak[info.game.streakNum];
    const ids = ((streak && streak.prompts) || []).map(p => String(p.cardId));
    const at = ids.indexOf(String(info.question.id));
    if (at < 0) return [];
    const cards = cardMap(info);
    return ids.slice(at + 1, at + 1 + UPCOMING)
      .map(id => cards.get(id))
      .filter(Boolean)
      .map(card => ({ prompt: cardText(card, info.sides.prompt), answer: cardText(card, info.sides.answer) }));
  };

  const titleCase = code => String(code || "Team").replace(/[_-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  const scoreboard = () => {
    const live = liveData();
    const gs = live && live.gameState;
    if (!gs || !gs.teams) return [];
    const players = Object.values(gs.players || {}).filter(Boolean);
    const me = live.ui && players.find(p => String(p.id) === String(live.ui.personId));
    const myTeam = me ? me.teamId : lastTeamId;
    const individual = !(gs.options && gs.options.isIndividual === false);
    const board = new Map((Array.isArray(gs.leaderboard) ? gs.leaderboard : []).map(e => [e.id, e]));
    return Object.values(gs.teams)
      .filter(Boolean)
      .map(team => {
        const streaks = streaksOf(team);
        const last = streaks[streaks.length - 1];
        const entry = board.get(team.id) || {};
        const members = players.filter(p => p.teamId === team.id).map(p => p.username || "Player");
        return {
          name: individual && members.length ? members[0] : titleCase(team.mascotCode),
          members: individual ? [] : members,
          size: members.length,
          done: last ? (last.answers || []).filter(a => a && a.isCorrect).length : 0,
          total: last && last.prompts ? last.prompts.length : entry.promptCount || 0,
          finished: Boolean(team.isFinished),
          time: typeof entry.completionTime === "number" ? entry.completionTime : Infinity,
          you: team.id === myTeam,
        };
      })
      // Teams nobody joined are left out.
      .filter(t => t.size > 0)
      .sort((a, b) => Number(b.finished) - Number(a.finished) || (a.finished ? a.time - b.time : 0) || b.done - a.done || a.name.localeCompare(b.name));
  };

  // The set's cards as "Question | Answer" lines, in the direction this game asks them.
  const setExport = () => {
    const gs = gameState();
    const info = readLive();
    const sides = sidesOf((info && info.options) || (gs && gs.options));
    let cards = gs && Array.isArray(gs.cards) ? gs.cards : [];
    if (!cards.length && info) cards = Object.values(info.game.chosenCardsById || {});
    const lines = [];
    let skipped = 0;
    cards.forEach(card => {
      if (!card || card.isDeleted) return;
      const q = oneLine(cardText(card, sides.prompt));
      const a = oneLine(cardText(card, sides.answer));
      if (!q || !a || q === "[image]" || a === "[image]") {
        skipped += 1;
        return;
      }
      const line = q + " | " + a;
      if (!lines.includes(line)) lines.push(line);
    });
    return { title: (gs && gs.set && gs.set.title) || "", lines, skipped, text: lines.join("\n") };
  };

  // The element for each choice: Quizlet's tile components (onClick + isDisabled) under the
  // question, in order; checked against their text, with a text search as a fallback.
  const hostNode = fiber => {
    const stack = [fiber];
    while (stack.length) {
      const f = stack.pop();
      if (f.stateNode instanceof Element) return f.stateNode;
      if (f !== fiber && f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }
    return null;
  };

  const tileByText = text => {
    if (!text || text === "[image]") return null;
    const root = document.getElementById("__next") || document.body;
    for (const node of root.querySelectorAll("*")) if (oneLine(node.textContent) === text) return node;
    return null;
  };

  const tileNodes = info => {
    const texts = info.choices.map(c => oneLine(cardText(c, info.sides.answer)));
    const nodes = [];
    const stack = info.viewFiber && info.viewFiber.child ? [info.viewFiber.child] : [];
    while (stack.length && nodes.length < texts.length) {
      const f = stack.pop();
      if (f.sibling) stack.push(f.sibling);
      const p = f.memoizedProps;
      if (p && typeof p === "object" && typeof p.onClick === "function" && "isDisabled" in p) nodes.push(hostNode(f));
      else if (f.child) stack.push(f.child);
    }
    const fits = nodes.length === texts.length
      && nodes.every((node, i) => node && (texts[i] === "[image]" || oneLine(node.textContent).includes(texts[i])));
    return fits ? nodes : texts.map(tileByText);
  };

  const setLit = node => {
    if (lit && lit.node === node) return;
    if (lit) Object.assign(lit.node.style, lit.before);
    lit = null;
    if (!node) return;
    lit = { node, before: { outline: node.style.outline, outlineOffset: node.style.outlineOffset } };
    Object.assign(node.style, HIGHLIGHT);
  };

  const updateHighlight = info => {
    let target = null;
    if (settings.highlight && info && info.mine >= 0 && !handled.has(info.key)) target = tileNodes(info)[info.mine] || null;
    setLit(target);
  };

  const quietly = fn => {
    try {
      fn();
    } catch (error) {
      console.warn("QuizletJS:", error);
    }
  };

  const tick = () => {
    if (destroyed) return;
    const info = readLive();
    if (info) {
      lastTeamId = info.game.currentTeam.id;
      quietly(() => trackMisses(info));
    }
    quietly(() => updateHighlight(info));
    if (!info || !settings.autoAnswer) {
      seen = null;
      return;
    }
    const now = Date.now();
    if (!seen || seen.key !== info.key) seen = { key: info.key, at: now };
    if (now - seen.at < Math.max(settings.delayMs, SETTLE_MS)) return;
    submit(info);
  };

  const setAuto = (enabled, delay) => {
    if (typeof delay === "number" && delay >= 0) settings.delayMs = delay;
    settings.autoAnswer = Boolean(enabled);
    seen = null;
    saveSettings();
    return settings.autoAnswer;
  };

  const setHighlight = enabled => {
    settings.highlight = Boolean(enabled);
    saveSettings();
    quietly(() => updateHighlight(readLive()));
    return settings.highlight;
  };

  const setDelay = ms => {
    settings.delayMs = Math.max(0, Number(ms) || 0);
    saveSettings();
    return settings.delayMs;
  };

  const clearMissed = () => {
    // The keys stay, so misses from a game still on screen aren't added back.
    missed.length = 0;
    writeJSON(MISSED_KEY, missed);
    return true;
  };

  const stateText = info => {
    if (!info) return { text: "No question", tone: "muted" };
    if (handled.has(info.key)) return { text: "Sent", tone: "muted" };
    if (info.mine < 0) return { text: holderName(info) + " has it", tone: "warn" };
    return { text: settings.autoAnswer ? "Answering" : "You have it", tone: "good" };
  };

  // If you pick a choice yourself, Auto Answer leaves that question alone.
  const onPick = event => {
    if (menuHost && event.composedPath().includes(menuHost)) return;
    const info = readLive();
    if (!info) return;
    const texts = info.choices.map(c => cardText(c, info.sides.answer));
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
      highlight: (enabled = true) => setHighlight(enabled),
      delay: ms => setDelay(ms),
      answerNow: () => {
        const info = readLive();
        if (!info) return { sent: false, reason: "no question on screen" };
        if (info.mine < 0) return { sent: false, reason: holderName(info) + " has it", answer: info.answer };
        if (!submit(info)) return { sent: false, reason: "already answered" };
        return { sent: true, answer: info.answer };
      },
      upcoming: () => {
        const info = readLive();
        return info ? upcoming(info) : [];
      },
      scoreboard: () => scoreboard().map(({ time, size, ...team }) => team),
      status: () => ({ autoAnswer: settings.autoAnswer, highlight: settings.highlight, delayMs: settings.delayMs }),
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
          choices: info.choices.map(c => cardText(c, info.sides.answer)),
          yours: info.mine >= 0,
        };
      },
      export: () => setExport().text,
    },
    missed: {
      list: () => missedGroups().map(g => ({ prompt: g.prompt, answer: g.answer, times: g.times, said: g.last.said, by: g.last.by })),
      export: missedText,
      clear: clearMissed,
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
      setLit(null);
      window.removeEventListener("click", onPick, true);
      window.removeEventListener("keydown", onKey);
      if (menuHost) menuHost.remove();
      menuHost = null;
      if (window.QuizletJS === api) delete window.QuizletJS;
    },
  };

  const copyText = async text => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const MENU_CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
    [hidden] { display: none !important; }
    .wrap { position: fixed; right: 12px; bottom: 12px; width: min(320px, calc(100vw - 24px)); z-index: 2147483000; color: #fafafa; }
    .panel { display: flex; flex-direction: column; max-height: calc(100vh - 24px); background: #18181b; border: 2px solid #27272a; border-radius: 12px; overflow: hidden; }
    .head { display: flex; flex: none; align-items: center; justify-content: space-between; padding: 8px 10px 8px 14px; background: #4255ff; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    .title { font-size: 18px; font-weight: 800; }
    .ver { margin-left: 8px; font-size: 12px; font-weight: 700; }
    .controls { display: flex; gap: 8px; }
    .icon-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: #303ccc; color: #fafafa; cursor: pointer; }
    .tabs { display: flex; flex: none; gap: 6px; padding: 10px 14px 0; }
    .tab { flex: 1; min-height: 32px; border: 0; border-radius: 8px; background: #27272a; color: #a1a1aa; font-size: 13px; font-weight: 800; cursor: pointer; }
    .tab:hover { color: #fafafa; }
    .tab[aria-selected="true"] { background: #4255ff; color: #ffffff; }
    .content { min-height: 0; max-height: min(400px, calc(100vh - 170px)); overflow-y: auto; padding: 6px 14px 0; scrollbar-width: thin; scrollbar-color: #3f3f46 transparent; }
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
    .list { display: flex; flex-direction: column; gap: 2px; padding: 0 0 8px; }
    .item { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding: 5px 8px; border-radius: 6px; font-size: 13px; }
    .item.mark { background: #27272a; }
    .item-main { min-width: 0; }
    .item-left { font-weight: 700; overflow-wrap: anywhere; }
    .item-right { flex: none; max-width: 50%; text-align: right; font-weight: 800; overflow-wrap: anywhere; }
    .empty { padding: 2px 2px 8px; font-size: 12.5px; font-weight: 600; color: #a1a1aa; }
    .good { color: #23b26d; }
    .warn { color: #ffc000; }
    .muted { color: #a1a1aa; }
    .buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding-bottom: 8px; }
    .buttons.one { grid-template-columns: 1fr; }
    .btn { width: 100%; min-height: 40px; border: 0; border-bottom: 4px solid rgba(0, 0, 0, 0.28); border-radius: 8px; background: #4255ff; color: #fafafa; font-size: 13px; font-weight: 800; cursor: pointer; }
    .btn.red { background: #dc2626; }
    .btn:active { transform: translateY(2px); border-bottom-width: 2px; }
    .out { width: 100%; min-height: 90px; margin: 0 0 8px; padding: 8px; border: 2px solid #27272a; border-radius: 8px; background: #09090b; color: #fafafa; font-size: 12px; font-family: ui-monospace, monospace; resize: vertical; outline: none; }
    .status { flex: none; margin: 8px 14px 12px; padding: 8px 10px; border-radius: 8px; background: #09090b; font-size: 12.5px; font-weight: 700; color: #a1a1aa; overflow-wrap: anywhere; }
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

  // Keep Quizlet's keyboard shortcuts from seeing what you type in the menu.
  const ownKeys = node => {
    node.addEventListener("keydown", event => event.stopPropagation());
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
    const status = el("div", "status", savedSettings ? "Settings restored" + (settings.autoAnswer ? ": Auto Answer on" : "") : "Ready");
    status.setAttribute("aria-live", "polite");
    const setStatus = text => {
      status.textContent = text;
    };
    const refresh = () => {
      let info = null;
      try {
        info = readLive();
      } catch {
        info = null;
      }
      updaters.forEach(fn => {
        try {
          fn(info);
        } catch {
          return;
        }
      });
    };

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
      const input = ownKeys(el("input", "field"));
      input.type = "number";
      input.min = "0";
      input.step = "0.5";
      input.value = String(settings.delayMs / 1000);
      input.setAttribute("aria-label", "Delay in seconds");
      input.addEventListener("change", () => {
        input.value = String(setDelay((Number(input.value) || 0) * 1000) / 1000);
        setStatus("Delay " + input.value + "s");
      });
      row.append(text, input);
      return row;
    };

    const infoList = entries => {
      const dl = el("dl", "info");
      entries.forEach(([label, read]) => {
        const dd = el("dd");
        dl.append(el("dt", "", label), dd);
        const sync = info => {
          const value = read(info);
          dd.textContent = value.text;
          dd.className = value.tone || "";
        };
        updaters.push(sync);
        sync(readLive());
      });
      return dl;
    };

    // Rows of { left, sub, right, tone, mark }; redrawn only when they change.
    const listView = (read, empty) => {
      const box = el("div", "list");
      let drawn = null;
      const sync = info => {
        const items = read(info);
        const message = items.length ? "" : empty(info);
        const next = JSON.stringify([items, message]);
        if (next === drawn) return;
        drawn = next;
        box.textContent = "";
        if (!items.length) box.append(el("div", "empty", message));
        items.forEach(item => {
          const row = el("div", "item" + (item.mark ? " mark" : ""));
          const main = el("div", "item-main");
          main.append(el("div", "item-left", item.left));
          if (item.sub) main.append(el("div", "sub", item.sub));
          row.append(main, el("div", "item-right " + (item.tone || ""), item.right));
          box.append(row);
        });
      };
      updaters.push(sync);
      sync(readLive());
      return box;
    };

    const actionButton = (label, run, tone = "") => {
      const node = button("btn " + tone, label);
      node.addEventListener("click", async () => {
        try {
          setStatus(await run());
        } catch (error) {
          setStatus("Error: " + error.message);
        }
        refresh();
      });
      return node;
    };

    const buttonRow = (...nodes) => {
      const row = el("div", nodes.length > 1 ? "buttons" : "buttons one");
      row.append(...nodes);
      return row;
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

    // Shown only when the browser blocks copying, so you can copy it yourself.
    const out = ownKeys(el("textarea", "out"));
    out.readOnly = true;
    out.hidden = true;
    out.setAttribute("aria-label", "Copied text");
    const copyOut = async (text, what) => {
      if (!text) return "Nothing to copy";
      if (await copyText(text)) {
        out.hidden = true;
        return "Copied " + what;
      }
      out.value = text;
      out.hidden = false;
      out.focus();
      out.select();
      return "Copy blocked: press Cmd/Ctrl+C to copy " + what + " from the box";
    };

    let clearAsk = 0;
    const playPane = el("div");
    playPane.append(
      section("Live", [
        toggleRow("Auto Answer", "Answers once, only when the card is yours", () => settings.autoAnswer, v => setAuto(v)),
        toggleRow("Highlight", "Outlines the right tile for you to click", () => settings.highlight, v => setHighlight(v)),
        delayRow(),
        buttonRow(actionButton("Answer Now", () => {
          const result = api.live.answerNow();
          return result.sent ? "Answered: " + result.answer : "Not sent: " + result.reason;
        })),
      ]),
      section("Question", [
        infoList([
          ["Mode", info => (info ? { text: info.teams ? "Teams" : "Individual" } : { text: "-", tone: "muted" })],
          ["Prompt", info => (info ? { text: info.prompt } : { text: "-", tone: "muted" })],
          ["Answer", info => (info ? { text: info.answer, tone: "good" } : { text: "-", tone: "muted" })],
          ["Status", stateText],
        ]),
      ]),
    );

    const gamePane = el("div");
    gamePane.append(
      section("Scoreboard", [
        listView(() => scoreboard().map((team, i) => ({
          left: i + 1 + ". " + team.name + (team.you ? " (you)" : ""),
          sub: team.members.join(", "),
          right: team.done + "/" + team.total + (team.finished ? " ✓" : ""),
          tone: team.finished ? "good" : "",
          mark: team.you,
        })), () => "No game found"),
      ]),
      section("Coming up", [
        listView(info => (info ? upcoming(info) : []).map(card => ({ left: card.prompt, right: card.answer, tone: "good" })),
          info => (info ? "No more questions in this run" : "No question on screen")),
      ]),
    );

    const reviewPane = el("div");
    reviewPane.append(
      section("Missed", [
        listView(() => missedGroups().map(g => ({
          left: g.prompt,
          sub: g.last.said ? (g.last.by || "You") + " said " + g.last.said : "",
          right: g.answer + (g.times > 1 ? " ×" + g.times : ""),
          tone: "good",
        })), () => "No missed cards"),
        buttonRow(
          actionButton("Copy Missed", () => copyOut(missedText(), missedGroups().length + " missed cards")),
          actionButton("Clear", () => {
            if (!missed.length) return "No missed cards";
            if (Date.now() - clearAsk > 5000) {
              clearAsk = Date.now();
              return "Click Clear again to remove " + missedGroups().length + " missed cards";
            }
            clearAsk = 0;
            clearMissed();
            return "Missed list cleared";
          }, "red"),
        ),
      ]),
      section("Set", [
        infoList([
          ["Title", () => {
            const title = setExport().title;
            return title ? { text: title } : { text: "-", tone: "muted" };
          }],
          ["Cards", () => {
            const n = setExport().lines.length;
            return n ? { text: String(n) } : { text: "-", tone: "muted" };
          }],
        ]),
        buttonRow(actionButton("Export Answers", () => {
          const set = setExport();
          if (!set.lines.length) return "No set found on this page";
          const note = set.skipped ? " (" + set.skipped + " without text left out)" : "";
          return copyOut(set.text, set.lines.length + " cards as Question | Answer" + note);
        })),
      ]),
      out,
    );

    const panes = { play: playPane, game: gamePane, review: reviewPane };
    const tabBar = el("div", "tabs");
    tabBar.setAttribute("role", "tablist");
    const tabButtons = {};
    const select = key => {
      settings.tab = key;
      saveSettings();
      TABS.forEach(([name]) => {
        panes[name].hidden = name !== key;
        tabButtons[name].setAttribute("aria-selected", String(name === key));
      });
    };
    TABS.forEach(([key, label]) => {
      const tab = button("tab", label);
      tab.setAttribute("role", "tab");
      tab.addEventListener("click", () => select(key));
      tabButtons[key] = tab;
      tabBar.append(tab);
    });
    const content = el("div", "content");
    content.append(playPane, gamePane, reviewPane);
    TABS.forEach(([name]) => {
      panes[name].hidden = name !== settings.tab;
      tabButtons[name].setAttribute("aria-selected", String(name === settings.tab));
    });

    panel.append(head, tabBar, content, status);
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
  loopTimer = setInterval(tick, 120);
  refreshTimer = setInterval(() => refreshMenu(), 400);
})();

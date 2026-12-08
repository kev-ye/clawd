// Clawd —— Claude Code 启动时那只橙色像素小怪，搬到桌面上陪你写代码。
//
// 造型直接取自终端里的方块字符（每个字符 = 2×2 个象限）：
//    ▐▛███▜▌
//   ▝▜█████▛▘
//     ▘▘ ▝▝
// 解出来是 16 列 × 5 行的象限网格。每个象限画成 2×4 个「细像素」（宽:高 = 1:2，和终端字符一样），
// 所有动作都按细像素对齐移动，保持像素画的感觉。
//
// 原生外壳只负责把「按键 / 鼠标 / 点击 / 设置」喂进来（window.cat.*）。
// 浏览器里直接打开 index.html 也能调试（见文件末尾）。
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const OFF_Y = 40;   // 场景在 viewBox 里整体下移的量（上方留给气泡）
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  // ---------- 像素网格 ----------
  const FP = 7;                    // 一个细像素的边长
  const QW = FP * 2, QH = FP * 4;  // 一个象限
  const X0 = 48, Y0 = 132;         // 象限 (0,0) 的左上角
  const snap = (v) => Math.round(v / FP) * FP;
  const snapHalf = (v) => Math.round(v / (FP / 2)) * (FP / 2);
  const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

  // 身体：第 0~3 行，第 2~13 列。终端里第 1 行第 4、11 列是眼睛的「洞」；
  // 桌面背景不一定是黑的，所以身体画成实心，眼睛另外用深色像素画在上面
  const BODY_ROWS = [[2, 13], [2, 13], [2, 13], [2, 13]];
  const EYE_COLS = [4, 11];
  const LEG_COLS = [3, 5, 10, 12];
  const BODY_PATH = (() => {
    let d = '';
    BODY_ROWS.forEach(([a, b], r) => {
      for (let c = a; c <= b; c++) {
        d += rect(X0 + c * QW, Y0 + r * QH, QW, QH);
      }
    });
    return d;
  })();
  // 腿：每条腿是第 4 行象限的上半（▘ / ▝ 只占一个象限）
  // lift = [左边两条腿抬起的高度, 右边两条腿抬起的高度]
  const legsPath = (lift) => LEG_COLS.map((c, i) => rect(X0 + c * QW, Y0 + 4 * QH - lift[i < 2 ? 0 : 1], QW, QH)).join('');
  const STAND = 5 * FP;   // 站起来时身体抬高多少（腿就露出来了）
  const EYE_C = EYE_COLS.map((c) => ({ x: X0 + c * QW + QW / 2, y: Y0 + QH + QH / 2 }));
  // 手：第 2 行最外侧两个象限（▝▜ 和 ▛▘）
  const HAND_REST = [{ x: X0 + QW, y: Y0 + 2 * QH + QH / 2 }, { x: X0 + 14 * QW + QW, y: Y0 + 2 * QH + QH / 2 }];
  const SHOULDER = [{ x: X0 + 2 * QW, y: HAND_REST[0].y }, { x: X0 + 14 * QW, y: HAND_REST[1].y }];
  const HOVER = [{ x: 74, y: 229 }, { x: 246, y: 229 }];   // 打字时手悬在键盘上方
  const MOUSE_HOLD = { x: 276, y: 258 };

  // 眼睛的表情：每个字符串是一行细像素，X 是黑色。以眼洞中心为中心对齐
  const EYE_SHAPES = {
    open: ['XX', 'XX', 'XX', 'XX'],
    blink: ['XX'],
    big: ['XXX', 'XXX', 'XXX', 'XXX', 'XXX'],
    happy: ['.XX.', 'X..X'],
    sleep: ['XXXX'],
    angryL: ['X..', 'XX.', 'XXX', 'XXX'],
    angryR: ['..X', '.XX', 'XXX', 'XXX'],
  };
  const bitmap = (rows, cx, cy, px, pyScale = 1) => {
    const w = rows[0].length * px, h = rows.length * px * pyScale;
    const x0 = snapHalf(cx - w / 2), y0 = snapHalf(cy - h / 2);
    let d = '';
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === 'X') d += rect(x0 + c * px, y0 + r * px * pyScale, px, px * pyScale);
    });
    return d;
  };

  // ---------- 台词：跟随系统语言 ----------
  const I18N = {
    zh: {
      click: ['嗨！', '在呢', '有什么我能帮忙的？', '让我想想…', '你说得完全正确！', '要不要补个测试？', '（眨眼）', '这段代码不错', '我看着呢，继续', '先别 push，等我看一眼'],
      pet: ['嘿嘿', '好痒', '再来一下', '（开心地晃）'],
      wake: ['！我在！', '没睡，在压缩上下文', '开工了？', '上下文已恢复'],
      fast: ['等等我！', '跟不上了！', '慢点慢点', '手速好快！'],
      idle: ['记得喝水', '起来动一动', '看会儿远处', '坐直一点', '要不要 commit 一下？'],
      night: ['这么晚了还不睡？', '夜深了，明天再写吧', '再陪你一会儿'],
      secure: ['我不看', '密码时间，捂眼！'],
      angry: ['慢点！！', '触发限流了！', '我的小手要冒烟了！', '你在跟谁吵架？', '429 按键过多', '键盘：救命'],
      calm: ['呼……', '好吧，原谅你了', '冷却完成'],
      milestone: (n) => `今天已经敲了 ${n} 下\n厉害！`,
      hello: '嗨，我来陪你写代码～', back: '我回来啦', needPerm: '需要「辅助功能」权限\n才能跟着你打字',
      permOk: '权限到位，开工！', watching: '我看着呢，继续',
    },
    en: {
      click: ['Hi!', "I'm here", 'How can I help?', 'Let me think…', "You're absolutely right!", 'Maybe add a test?', '(blinks)', 'Nice code', "I'm watching, keep going", "Don't push yet, let me look"],
      pet: ['Hehe', 'That tickles', 'One more', '(happy wiggle)'],
      wake: ["! I'm here!", 'Not asleep, just compacting', 'Back to work?', 'Context restored'],
      fast: ['Wait for me!', "Can't keep up!", 'Slow down, slow down', 'So fast!'],
      idle: ['Drink some water', 'Get up and stretch', 'Look at something far away', 'Sit up straight', 'Maybe commit?'],
      night: ["It's late. Not sleeping?", 'Ship it tomorrow', "I'll stay a bit longer"],
      secure: ["I'm not looking", 'Password time, eyes covered!'],
      angry: ['Slow down!!', 'You hit the rate limit!', 'My little arms are smoking!', 'Who are you arguing with?', '429 Too Many Keys', 'Keyboard: send help'],
      calm: ['Phew…', 'Okay, forgiven', 'Cooldown complete'],
      milestone: (n) => `${n} keys today\nNice!`,
      hello: "Hi! Let's code together~", back: "I'm back", needPerm: 'I need Accessibility access\nto type along with you',
      permOk: "Access granted, let's go!", watching: "I'm watching, keep going",
    },
    fr: {
      click: ['Salut !', 'Je suis là', 'Je peux aider ?', 'Je réfléchis…', 'Tu as tout à fait raison !', 'Un petit test, peut-être ?', '(cligne des yeux)', 'Joli code', 'Je regarde, continue', 'Attends avant de push, je jette un œil'],
      pet: ['Hihi', 'Ça chatouille', 'Encore une fois', '(se dandine de joie)'],
      wake: ['! Je suis là !', 'Je dormais pas, je compactais', 'On reprend ?', 'Contexte restauré'],
      fast: ['Attends-moi !', "J'arrive pas à suivre !", 'Doucement, doucement', 'Quelle vitesse !'],
      idle: ["Pense à boire de l'eau", 'Lève-toi un peu', 'Regarde au loin un moment', 'Redresse le dos', 'Un petit commit ?'],
      night: ['Il est tard, tu ne dors pas ?', 'On finira demain', 'Je reste encore un peu'],
      secure: ['Je regarde pas', 'Mot de passe : yeux cachés !'],
      angry: ['Doucement !!', 'Limite de débit atteinte !', 'Mes petits bras fument !', 'Tu te disputes avec qui ?', '429 Trop de touches', 'Le clavier : au secours'],
      calm: ['Ouf…', "D'accord, pardonné", 'Refroidissement terminé'],
      milestone: (n) => `Déjà ${n} touches aujourd'hui\nBravo !`,
      hello: 'Salut ! On code ensemble ?', back: 'Me revoilà', needPerm: "Il me faut l'accès « Accessibilité »\npour taper avec toi",
      permOk: 'Accès reçu, au boulot !', watching: 'Je regarde, continue',
    },
  };
  const pickLang = (l) => (/^zh/i.test(l) ? 'zh' : /^fr/i.test(l) ? 'fr' : 'en');
  let LINES = I18N[pickLang(navigator.language || 'en')];

  // ---------- 键盘 ----------
  // macOS 虚拟键码 -> [行, 列]；行 0-2 每行 10 键（字母区），行 3 是空格
  const KEYMAP = {
    12: [0, 0], 13: [0, 1], 14: [0, 2], 15: [0, 3], 17: [0, 4], 16: [0, 5], 32: [0, 6], 34: [0, 7], 31: [0, 8], 35: [0, 9],
    0: [1, 0], 1: [1, 1], 2: [1, 2], 3: [1, 3], 5: [1, 4], 4: [1, 5], 38: [1, 6], 40: [1, 7], 37: [1, 8], 41: [1, 9],
    6: [2, 0], 7: [2, 1], 8: [2, 2], 9: [2, 3], 11: [2, 4], 45: [2, 5], 46: [2, 6], 43: [2, 7], 47: [2, 8], 44: [2, 9],
    18: [0, 0], 19: [0, 1], 20: [0, 2], 21: [0, 3], 23: [0, 4], 22: [0, 5], 26: [0, 6], 28: [0, 7], 25: [0, 8], 29: [0, 9],
    48: [0, 0], 53: [0, 0], 51: [0, 9], 36: [1, 9], 76: [1, 9], 49: [3, 0],
  };
  // 键盘按透视画：后排窄、前排宽。ROWS 是每排键帽的宽度（单位 u，一排共 15u）
  const KB = { cx: 148, top: 239.5, bot: 286.5, topHW: 76, botHW: 96 };
  const ROWS = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
    [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
  ];
  const keyEls = {}, keyCenters = {};
  (function buildKeys() {
    const g = $('keys');
    const rowY = (v) => KB.top + (KB.bot - KB.top) * Math.pow(v, 1.1);
    const px = (u, y) => KB.cx + (u / 15 * 2 - 1) * (KB.topHW + (KB.botHW - KB.topHW) * (y - KB.top) / (KB.bot - KB.top));
    const poly = (cls, u0, u1, y0, y1) => {
      const p = document.createElementNS(NS, 'polygon');
      p.setAttribute('class', cls);
      p.setAttribute('points', [[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(([u, y]) => `${px(u, y).toFixed(1)},${y.toFixed(1)}`).join(' '));
      return p;
    };
    ROWS.forEach((row, r) => {
      const y0 = rowY(r / 5) + 1.3, y1 = rowY((r + 1) / 5) - 2.6;
      let u = 0;
      row.forEach((w, i) => {
        const u0 = u + 0.1, u1 = u + w - 0.1;
        u += w;
        const k = document.createElementNS(NS, 'g');
        k.setAttribute('class', 'key' + ((r === 0 && i === 0) || (r === 2 && i === row.length - 1) ? ' accent' : ''));
        k.appendChild(poly('key-side', u0, u1, y0 + 1.8, y1 + 1.8));
        k.appendChild(poly('key-top', u0, u1, y0, y1));
        g.appendChild(k);
        const id = r + ':' + i, ym = (y0 + y1) / 2;
        keyEls[id] = k;
        keyCenters[id] = { x: px((u0 + u1) / 2, ym), y: ym };
      });
    });
  })();
  const keyId = (r, c) => (r === 3 ? '4:3' : (r + 1) + ':' + (c + 1));
  const keyPos = (r, c) => keyCenters[keyId(r, c)];

  // ---------- 状态 ----------
  const SLEEP_AFTER = 75_000;
  const spring = (hz, damping) => ({ x: 0, v: 0, w: hz * 2 * Math.PI, d: damping });
  function stepSpring(sp, target, dt) {
    let n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    while (n--) {
      sp.v += (sp.w * sp.w * (target - sp.x) - 2 * sp.d * sp.w * sp.v) * h;
      sp.x += sp.v * h;
    }
    return sp.x;
  }
  const S = {
    hands: HAND_REST.map((p) => ({ x: p.x, y: p.y, tx: p.x, ty: p.y, until: 0 })),
    mouse: { x: 160, y: -200 },
    lastActive: performance.now(),
    lastKey: 0, keyTimes: [], combo: 0, comboPop: 0, nextHand: 0,
    pet: 0, lastHeart: 0, lastZ: 0, lastSteam: 0,
    surprisedUntil: 0, nextBlink: performance.now() + 2500, blinkUntil: 0,
    secure: false, forced: null,
    jumpY: 0, jumpV: 0,
    temper: 5, rage: 0, hurry: false, angry: false, angerK: 0, shake: 0, nextAngryLine: 0, stomp: [0, 0],
    mouseUntil: 0, clickUntil: 0, mp: { x: 0, y: 0 }, typingUntil: 0,
    nextChatter: performance.now() + 240_000,
    sp: { lean: spring(2.4, 0.4), dip: spring(4.5, 0.42), stand: spring(3.2, 0.45) },
    particles: [], sound: true, lastFrame: 0,
  };

  // ---------- 气泡 ----------
  let bubbleTimer = 0;
  function say(text, ms = 2600) {
    const b = $('bubble');
    b.textContent = text;
    b.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => b.classList.remove('show'), ms);
  }

  // ---------- 像素粒子 ----------
  const GLYPHS = {
    '♥': ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'],
    '✦': ['..X..', '..X..', 'XXXXX', '..X..', '..X..'],
    '★': ['..X..', '..X..', 'XXXXX', '..X..', '..X..'],
    '♪': ['...XX', '...X.', '...X.', '.XXX.', 'XXX..'],
    'z': ['XXXX', '..X.', '.X..', 'XXXX'],
    '!': ['X', 'X', 'X', '.', 'X'],
    '💦': ['.X.', 'XXX', 'XXX', '.X.'],
    '~': ['.XX.', 'XXXX', '.XX.'],
  };
  function spawn(text, x, y, opt = {}) {
    const el = document.createElementNS(NS, 'path');
    const rows = GLYPHS[text] || GLYPHS['✦'];
    const px = Math.max(2, Math.round((opt.size || 15) / 5));
    el.setAttribute('d', bitmap(rows, 0, 0, px));
    el.setAttribute('fill', text === '💦' ? '#6cb4e0' : (opt.color || '#d77757'));
    $('particles').appendChild(el);
    S.particles.push({
      el, x, y,
      vx: opt.vx ?? (Math.random() - 0.5) * 0.6, vy: opt.vy ?? -0.7, g: opt.g ?? 0,
      life: 0, max: opt.max || 80, wobble: opt.wobble ?? 0.4, seed: Math.random() * 6.28,
    });
  }
  function stepParticles() {
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const p = S.particles[i];
      p.life++;
      p.vy += p.g;
      p.x += p.vx + Math.sin(p.life * 0.12 + p.seed) * p.wobble;
      p.y += p.vy;
      const k = p.life / p.max;
      // 位置也按像素对齐，粒子跳着走，像老游戏
      p.el.setAttribute('transform', `translate(${snapHalf(p.x)} ${snapHalf(p.y)})`);
      p.el.setAttribute('opacity', k < 0.1 ? 1 : (k > 0.7 ? (Math.floor((1 - k) / 0.3 * 4) / 4) : 1));
      if (p.life >= p.max) { p.el.remove(); S.particles.splice(i, 1); }
    }
  }

  // ---------- 声音：8-bit 风的短音，全部现场合成 ----------
  let ac = null;
  function audio() {
    if (!S.sound) return null;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function notes(seq, type = 'square', vol = 0.06) {
    const a = audio(); if (!a) return;
    let t = a.currentTime;
    for (const [hz, len, slideTo] of seq) {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(hz, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + len + 0.02);
      t += len * 0.9;
    }
  }
  let lastBlip = 0;
  const blipHi = () => { lastBlip = performance.now(); notes([[660, 0.07], [990, 0.11]]); };
  const blipPet = () => { lastBlip = performance.now(); notes([[880, 0.06], [1175, 0.06], [1320, 0.12]], 'triangle', 0.08); };
  const blipWake = () => notes([[520, 0.05, 1400]], 'square', 0.05);
  const chime = () => notes([[784, 0.09], [988, 0.09], [1319, 0.22]], 'triangle', 0.09);
  const grumble = () => notes([[180, 0.12, 120], [150, 0.18, 90]], 'sawtooth', 0.05);

  // ---------- 输入 ----------
  function onKey(code, count) {
    const now = performance.now();
    const asleep = now - S.lastActive > SLEEP_AFTER;
    S.lastActive = now;
    if (asleep) {
      S.surprisedUntil = now + 900;
      S.jumpV = -4.5;
      spawn('!', 236, 120, { color: '#d77757', size: 20, vy: -0.5, max: 45, wobble: 0 });
      say(pick(LINES.wake), 1800);
      blipWake();
    }

    let rc = KEYMAP[code];
    let side;
    if (rc) side = rc[0] === 3 ? S.nextHand : (rc[1] < 5 ? 0 : 1);
    else { side = S.nextHand; rc = [(Math.random() * 3) | 0, side * 5 + ((Math.random() * 5) | 0)]; }
    S.nextHand = 1 - side;
    const kp = keyPos(rc[0], rc[1]);
    const h = S.hands[side];
    h.tx = rc[0] === 3 ? (side === 0 ? 132 : 166) : kp.x;
    h.ty = kp.y;
    h.until = now + 95;
    S.typingUntil = now + 750;
    // 每敲一下，身体往出手那边歪一下、往下点一下
    S.sp.lean.v += (side ? 1 : -1) * (S.angry ? 130 : S.hurry ? 110 : 80);
    S.sp.dip.v += S.angry ? 90 : S.hurry ? 70 : 55;
    if (S.angry) S.shake = 1;

    const el = keyEls[keyId(rc[0], rc[1])];
    if (el) { el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 120); }

    S.combo = now - S.lastKey < 1500 ? S.combo + 1 : 1;
    S.lastKey = now;
    S.comboPop = 1;
    S.keyTimes.push(now);
    while (S.keyTimes.length && now - S.keyTimes[0] > 1000) S.keyTimes.shift();
    if (S.hurry || S.angry) S.stomp[side] = now;   // 站着打字时，出手那边的脚跟着跺一下

    if (count && (count === 100 || count % 500 === 0)) {
      say(LINES.milestone(count), 3200);
      S.jumpV = -6.5;
      chime();
      for (let i = 0; i < 7; i++) {
        spawn(pick(['✦', '♪', '♥']), 80 + Math.random() * 160, 90 + Math.random() * 40,
          { color: pick(['#d77757', '#f0c05a', '#8fb8de']), size: 15, vy: -1.2 - Math.random(), max: 70 });
      }
    }
  }

  const inBody = (x, y) => x > X0 + 2 * QW - 4 && x < X0 + 14 * QW + 4 && y > Y0 - 4 && y < Y0 + 4 * QH;

  // 光标在动（鼠标或触控板都一样）：右手去握桌上的小鼠标；在身上来回蹭算「摸摸」
  function onMouse(x, y) {
    y -= OFF_Y;
    const m = S.mouse;
    const d = Math.hypot(x - m.x, y - m.y);
    if (d > 0.4 && m.y > -150) {
      S.mouseUntil = performance.now() + 900;
      S.mp.x = clamp(S.mp.x + (x - m.x) * 0.03, -5, 5);
      S.mp.y = clamp(S.mp.y + (y - m.y) * 0.03, -4, 4);
    }
    if (inBody(x, y) && inBody(m.x, m.y) && d < 60) {
      S.pet = Math.min(4, S.pet + d * 0.016);
      if (S.pet > 1) S.lastActive = performance.now();
    }
    m.x = x; m.y = y;
  }

  function onClick(x, y) {
    y -= OFF_Y;
    S.lastActive = performance.now();
    if (y > 236) { onKey(-1, 0); setTimeout(() => onKey(-1, 0), 90); return; }
    S.jumpV = -5.5;
    blipHi();
    say(pick(LINES.click), 2000);
    spawn('♥', x, Math.min(y, 130), { size: 15 });
  }

  // ---------- 渲染 ----------
  const el = {
    clawd: $('clawd'), body: $('body'), legs: $('legs'), eyes: $('eyes'), blush: $('blush'),
    arms: $('arms'), anger: $('anger'), combo: $('combo'),
    mouseBody: $('mouseBody'), mb: [$('mbL'), $('mbR')],
  };
  el.body.setAttribute('d', BODY_PATH);
  el.blush.setAttribute('d', EYE_C.map((e, i) => rect(e.x + (i ? 7 : -21), e.y + 21, 14, 7)).join(''));
  // 生气符号（漫画里的「💢」）：四个往外张开的折角围成一个十字
  el.anger.setAttribute('d', bitmap(['..X.X..', '..X.X..', 'XX...XX', '.......', 'XX...XX', '..X.X..', '..X.X..'], 0, 0, 4));

  function mood(now) {
    if (S.forced) return S.forced;
    if (S.secure) return 'cover';
    if (now < S.surprisedUntil) return 'surprised';
    if (S.angry) return 'angry';
    if (S.hurry) return 'hurry';
    if (S.pet > 1) return 'happy';
    if (now - S.lastActive > SLEEP_AFTER) return 'sleep';
    return 'idle';
  }

  // 一条像素手臂：从肩膀到手，沿途按细像素网格铺方块，末端是手
  function armPath(sx, sy, hx, hy) {
    const steps = Math.max(1, Math.round(Math.hypot(hx - sx, hy - sy) / FP));
    let d = '';
    for (let k = 0; k <= steps; k++) {
      const x = snap(sx + (hx - sx) * k / steps), y = snap(sy + (hy - sy) * k / steps);
      d += rect(x - 10.5, y - 10.5, 21, 21);
    }
    return d + rect(snap(hx) - 14, snap(hy) - 14, 28, 28);
  }

  let prevMood = 'idle', lastEyes = '';
  function frame(now) {
    const t = now / 1000;
    const dt = Math.min(0.05, (now - (S.lastFrame || now)) / 1000) || 0.016;
    S.lastFrame = now;
    const m = mood(now);

    if (m !== prevMood) {
      if (m === 'happy') { if (now - lastBlip > 3000) blipPet(); if (Math.random() < 0.5) say(pick(LINES.pet), 2200); }
      if (m === 'cover') say(pick(LINES.secure), 2000);
      if (m === 'angry') { say(pick(LINES.angry), 2200); grumble(); S.jumpV = -4.5; S.nextAngryLine = now + 3800; }
      if (m === 'hurry' && prevMood !== 'angry') { say(pick(LINES.fast), 1800); blipWake(); }
      if (prevMood === 'angry' && m !== 'cover' && m !== 'hurry') say(pick(LINES.calm), 2200);
      prevMood = m;
    }

    // 打太快就攒火：最近一秒的按键数 ≥ 门槛（默认 5 下，菜单里可调）就开始攒，越快攒得越快。
    // 火气到 0.7 先「着急」站起来，到 1.8 就生气。词和词之间的短停顿只让火气慢慢消，完全停手才消得快
    while (S.keyTimes.length && now - S.keyTimes[0] > 1000) S.keyTimes.shift();
    const rate = S.keyTimes.length;
    const gain = rate >= S.temper ? 0.7 + (rate - S.temper) * 0.3 : (rate >= 2 ? -0.3 : -0.9);
    S.rage = clamp(S.rage + gain * dt, 0, 4);
    if (!S.hurry && S.rage >= 0.7) S.hurry = true;
    if (S.hurry && S.rage <= 0.2) S.hurry = false;
    if (!S.angry && S.rage >= 1.8) S.angry = true;
    if (S.angry && S.rage <= 0.8) S.angry = false;
    if (m === 'angry' && now > S.nextAngryLine) { S.nextAngryLine = now + 3800; say(pick(LINES.angry), 2000); }
    S.angerK += ((m === 'angry' ? 1 : 0) - S.angerK) * 0.12;

    // 粒子：摸摸冒爱心、睡觉冒 z、生气冒烟
    S.pet *= 0.985;
    if (m === 'happy' && now - S.lastHeart > 440) {
      S.lastHeart = now;
      spawn(pick(['♥', '✦', '♪']), 100 + Math.random() * 120, 120, { size: 13, color: pick(['#d77757', '#f0c05a', '#8fb8de']) });
    }
    if (m === 'sleep' && now - S.lastZ > 1300) {
      S.lastZ = now;
      spawn('z', 236, 126, { color: '#8aa4d6', size: 12 + Math.random() * 8, vx: 0.35, vy: -0.45, max: 110, wobble: 0.25 });
    }
    if (m === 'angry' && now - S.lastSteam > 260) {
      S.lastSteam = now;
      const left = Math.random() < 0.5;
      spawn('~', left ? 86 : 234, 128, { color: '#b9b4ac', size: 15, vx: left ? -0.5 : 0.5, vy: -1.1, max: 45, wobble: 0.1 });
    }
    if (m === 'idle' && now > S.nextChatter) {
      S.nextChatter = now + 200_000 + Math.random() * 200_000;
      const h = new Date().getHours();
      say(pick(h >= 23 || h < 5 ? LINES.night : LINES.idle), 3200);
    }

    // 身体：跳、呼吸（每秒跳一格）、打字时左右晃 + 往下点、动鼠标时往鼠标那边挪、生气时抖
    S.jumpV += 0.55; S.jumpY += S.jumpV;
    if (S.jumpY > 0) { S.jumpY = 0; S.jumpV = 0; }
    const typing = (now < S.typingUntil || m === 'hurry' || m === 'angry') && m !== 'cover' && m !== 'sleep';
    const mousing = now < S.mouseUntil && !typing && m !== 'cover' && m !== 'sleep';
    const lean = stepSpring(S.sp.lean, mousing ? 9 + S.mp.x * 0.6 : 0, dt);
    const dip = stepSpring(S.sp.dip, 0, dt);
    S.shake *= 0.86;
    const breathe = m === 'sleep' ? (Math.sin(t * 1.4) > 0 ? FP / 2 : 0) : (Math.sin(t * 2.4) > 0.6 ? FP / 2 : 0);
    const standing = m === 'hurry' || m === 'angry';
    const stand = stepSpring(S.sp.stand, standing ? -STAND : 0, dt);
    const crouch = typing && !standing ? FP / 2 : 0;
    const bx = snapHalf(lean * 0.6 + (S.shake > 0.1 ? (Math.floor(now / 45) % 2 ? 1 : -1) * S.shake * 4 : 0));
    const by = snapHalf(S.jumpY + stand + (standing ? 0 : breathe) + crouch + Math.max(0, dip) * 0.4 + (m === 'sleep' ? FP / 2 : 0));
    const lift = S.stomp.map((at) => (now - at < 90 ? FP : 0));
    el.legs.setAttribute('d', legsPath(lift));
    el.clawd.setAttribute('transform', `translate(${bx} ${by})`);
    document.documentElement.style.setProperty('--anger', S.angerK.toFixed(3));

    // 眼睛
    if (now > S.nextBlink) { S.blinkUntil = now + 120; S.nextBlink = now + 2200 + Math.random() * 3800; }
    const blinking = now < S.blinkUntil;
    let look = { x: 0, y: 0 };
    if (m === 'idle' || m === 'surprised' || m === 'angry') {
      const dx = S.mouse.x - 160, dy = S.mouse.y - EYE_C[0].y;
      look = { x: Math.abs(dx) > 40 ? Math.sign(dx) * FP : 0, y: dy < -60 ? -FP : (dy > 80 ? FP / 2 : 0) };
    }
    if (mousing) look = { x: FP, y: FP / 2 };
    if (typing && m !== 'angry' && m !== 'hurry') look = { x: 0, y: FP / 2 };   // 打字时低头看键盘
    const shapeFor = (i) => {
      if (m === 'happy') return EYE_SHAPES.happy;
      if (m === 'sleep' || m === 'cover') return EYE_SHAPES.sleep;
      if (blinking) return EYE_SHAPES.blink;
      if (m === 'surprised' || m === 'hurry') return EYE_SHAPES.big;
      if (m === 'angry') return i ? EYE_SHAPES.angryR : EYE_SHAPES.angryL;
      return EYE_SHAPES.open;
    };
    const eyeKey = `${m}|${blinking}|${look.x}|${look.y}`;
    if (eyeKey !== lastEyes) {
      lastEyes = eyeKey;
      el.eyes.setAttribute('d', EYE_C.map((e, i) => {
        const shape = shapeFor(i);
        const yOff = shape === EYE_SHAPES.blink || shape === EYE_SHAPES.sleep ? FP : 0;
        return bitmap(shape, e.x + look.x, e.y + look.y + yOff, FP);
      }).join(''));
    }
    el.blush.style.opacity = m === 'happy' ? 1 : 0;
    el.anger.style.display = S.angerK > 0.4 ? 'inline' : 'none';
    if (S.angerK > 0.4) el.anger.setAttribute('transform', `translate(${X0 + 13 * QW + 6 + bx} ${Y0 - 10 + by}) scale(${Math.floor(t * 5) % 2 ? 1.25 : 1})`);

    // 小鼠标跟着光标挪一点，停下后慢慢回位
    if (now > S.mouseUntil) { S.mp.x *= 0.95; S.mp.y *= 0.95; }
    el.mouseBody.setAttribute('transform', `translate(${S.mp.x.toFixed(2)} ${S.mp.y.toFixed(2)})`);

    // 手：捂眼 / 敲键 / 握鼠标 / 悬在键盘上 / 放在身体两侧
    let arms = '';
    S.hands.forEach((h, i) => {
      let tx, ty;
      if (m === 'cover') { tx = EYE_C[i].x + bx; ty = EYE_C[i].y + by; }
      else if (now < h.until) { tx = h.tx; ty = h.ty; }
      else if (i === 1 && mousing) { tx = MOUSE_HOLD.x + S.mp.x; ty = MOUSE_HOLD.y + S.mp.y + (now < S.clickUntil ? 3 : 0); }
      else if (typing) { tx = HOVER[i].x + bx; ty = HOVER[i].y + (standing ? Math.max(by, -FP * 2) : by); }
      else { tx = HAND_REST[i].x + bx; ty = HAND_REST[i].y + by + (m === 'happy' ? (Math.floor(t * 5) % 2 ? -FP : 0) : 0); }
      const k = m === 'cover' ? 0.3 : (now < h.until ? (standing ? 0.8 : 0.65) : 0.35);
      h.x += (tx - h.x) * k; h.y += (ty - h.y) * k;
      arms += armPath(SHOULDER[i].x + bx, SHOULDER[i].y + by, h.x, h.y);
    });
    el.arms.setAttribute('d', arms);
    el.arms.classList.toggle('front', m === 'cover');   // 手挡在身体前面时深一点，不然看不出来

    // 连击数
    if (now - S.lastKey > 1500) S.combo = 0;
    S.comboPop *= 0.82;
    if (S.combo >= 15) {
      el.combo.textContent = '×' + S.combo;
      el.combo.setAttribute('font-size', (14 + S.comboPop * 4).toFixed(1));
      el.combo.style.display = '';
    } else el.combo.style.display = 'none';

    stepParticles();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- 对外接口（原生外壳调用） ----------
  window.cat = {
    key: onKey,
    mouse: onMouse,
    click: onClick,
    say,
    sayKey(k, ms) { if (typeof LINES[k] === 'string') say(LINES[k], ms); },
    setLang(l) { LINES = I18N[pickLang(l)]; },
    setSound(on) { S.sound = !!on; },
    setTemper(n) { S.temper = clamp(+n || 5, 3, 9); },   // 每秒几下算「太快」
    setSecure(on) { S.secure = !!on; if (on) S.lastActive = performance.now(); },
    setSkin() {}, setStyle() {},   // 旧版本的接口，保留空实现
    // 全局鼠标点击（0 左键 / 1 右键）：小鼠标对应按键亮一下，右手按下去
    mouseButton(b) {
      const now = performance.now();
      S.mouseUntil = now + 900;
      S.clickUntil = now + 120;
      const btn = el.mb[b ? 1 : 0];
      btn.classList.add('on');
      clearTimeout(btn._t);
      btn._t = setTimeout(() => btn.classList.remove('on'), 140);
    },
    // 截图 / 调试用
    demo(state) {
      S.forced = ['type', 'mouse', 'burst', 'fast', 'angry', 'hurry'].includes(state) ? null : (state || null);
      if (state === 'happy') for (let i = 0; i < 4; i++) spawn(['♥', '✦', '♪', '♥'][i], 100 + i * 38, 110 - (i % 2) * 20, { size: 15, color: ['#d77757', '#f0c05a', '#8fb8de', '#d77757'][i] });
      if (state === 'sleep') { spawn('z', 236, 110, { color: '#8aa4d6', size: 18 }); spawn('z', 250, 90, { color: '#8aa4d6', size: 12 }); }
      if (state === 'type') { S.combo = 41; onKey(3, 0); setTimeout(() => onKey(38, 0), 1450); S.typingUntil = performance.now() + 60_000; say(LINES.watching, 5000); }
      if (state === 'mouse') { this.mouseButton(0); S.mouseUntil = performance.now() + 60_000; S.clickUntil = 0; }
      if (state === 'angry' || state === 'hurry') {
        // 着急：火气停在「着急」和「生气」两道线之间（0.7~1.8）；生气：火气拉满
        const level = state === 'angry' ? 4 : 1.2;
        S.hurry = true; S.rage = level;
        if (state === 'angry') { S.angry = true; S.angerK = 1; }
        const codes = [0, 38, 2, 40, 1, 37, 3, 4];
        let i = 0;
        setInterval(() => { S.rage = level; onKey(codes[i++ % codes.length], 0); }, 110);
      }
      if (state === 'burst' || state === 'fast') {   // burst ≈ 5.9 下/秒；fast ≈ 6.7 下/秒（中间偶尔停一下，像在打空格换词）
        const codes = [0, 38, 2, 40, 1, 37, 49, 3, 4];
        let i = 0;
        const gap = state === 'fast' ? 150 : 170;
        const tick = () => { onKey(codes[i++ % codes.length], 0); setTimeout(tick, i % 7 === 0 ? gap * 2 : gap); };
        tick();
      }
    },
  };

  // 浏览器里直接打开时的兜底：用页面自己的键盘 / 鼠标事件驱动
  if (!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.native)) {
    const CODE = { KeyQ: 12, KeyW: 13, KeyE: 14, KeyR: 15, KeyT: 17, KeyY: 16, KeyU: 32, KeyI: 34, KeyO: 31, KeyP: 35,
      KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyG: 5, KeyH: 4, KeyJ: 38, KeyK: 40, KeyL: 37,
      KeyZ: 6, KeyX: 7, KeyC: 8, KeyV: 9, KeyB: 11, KeyN: 45, KeyM: 46, Space: 49, Enter: 36, Backspace: 51 };
    let n = 0;
    const toView = (e) => [e.clientX / innerWidth * 320, e.clientY / innerHeight * 340];
    addEventListener('keydown', (e) => { if (!e.repeat) onKey(CODE[e.code] ?? -1, ++n); });
    addEventListener('mousemove', (e) => onMouse(...toView(e)));
    addEventListener('click', (e) => onClick(...toView(e)));
    addEventListener('mousedown', (e) => window.cat.mouseButton(e.button === 2 ? 1 : 0));
    document.body.style.background = '#e8e6dc';
  }
})();

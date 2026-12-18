// The kill-order pips and height tick share a small canvas in the bot-order HUD.
(() => {
  if (window.__aimAngleAids) return;
  const LEVEL_DEG = 0.6, RANGE_DEG = 6, TICK_HALF = 14, MAX_PIPS = 12;
  const WIDTH = 160, HEIGHT = 96;
  const css = document.createElement("style");
  css.textContent = `
.al-bot-order-aim,.al-bot-order-badge{display:none!important}
.aim-pa{position:absolute;left:50%;top:50%;width:${WIDTH}px;height:${HEIGHT}px;transform:translate(-50%,-50%);pointer-events:none;contain:strict;z-index:2}`;
  document.head.append(css);

  let canvas, context, owner, last = "";
  function build(root) {
    canvas?.remove();
    canvas = document.createElement("canvas");
    canvas.className = "aim-pa";
    canvas.setAttribute("aria-hidden", "true");
    context = canvas.getContext("2d");
    root.append(canvas);
    owner = root;
    last = "";
  }

  window.__aimAngleAids = (order, _hud, root) => {
    if (!root) return;
    if (owner !== root || !canvas?.isConnected) build(root);
    if (!context) return;
    const count = order?.ready && order.numbersOn ? order.total | 0 : 0;
    const total = count >= 2 && count <= MAX_PIPS ? count : 0;
    const done = Math.max(0, Math.min(total, total - (order?.left | 0)));
    const aim = order?.aim;
    const degrees = order?.ready && aim?.shown && aim.distH > 0.5 && Number.isFinite(aim.deltaM)
      ? Math.atan2(aim.deltaM, aim.distH) * 180 / Math.PI : null;
    const level = degrees !== null && Math.abs(degrees) < LEVEL_DEG;
    const offset = degrees === null ? null : Math.round(-Math.max(-1, Math.min(1, degrees / RANGE_DEG)) * TICK_HALF);
    const ratio = devicePixelRatio || 1;
    const key = [total, done, level, offset, ratio].join("/");
    if (key === last) return;
    last = key;
    const width = Math.round(WIDTH * ratio), height = Math.round(HEIGHT * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(ratio, 0, 0, ratio, width / 2, height / 2);
    context.clearRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT);
    for (let i = 0; i < total; i++) {
      context.beginPath();
      context.arc((i - (total - 1) / 2) * 11, 29, 3, 0, 2 * Math.PI);
      context.fillStyle = i < done ? "rgba(255,255,255,.85)" : "rgba(0,0,0,.25)";
      context.fill();
      if (i >= done) {
        context.strokeStyle = "rgba(255,255,255,.7)";
        context.stroke();
      }
    }
    if (offset === null) return;
    context.fillStyle = "rgba(255,255,255,.45)";
    context.fillRect(16, -1, 3, 2);
    context.fillStyle = "rgba(0,0,0,.6)";
    context.fillRect(19, offset - 2, 10, 4);
    context.fillStyle = level ? "#4ade80" : "#fbbf24";
    context.fillRect(20, offset - 1, 8, 2);
  };
})();

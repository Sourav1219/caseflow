// Six hourly booking profiles on parallel baselines. The text table offers the same values.
function drawLandscape(canvas, selected) {
  const ctx = canvas.getContext("2d");
  const box = canvas.getBoundingClientRect();
  if (!ctx || !box.width) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  ctx.setTransform(canvas.width / 540, 0, 0, canvas.height / 225, 0, 0);
  const style = getComputedStyle(document.documentElement);
  const ink = (name) => style.getPropertyValue("--" + name).trim();
  const pale = ink("on-inverse-body"),
    deep = ink("inverse"),
    line = ink("on-inverse-line"),
    accent = ink("on-inverse-accent");
  const x = (day, t) => 29 + 50 * t + 15 * day;
  const y = (day, t) => 165 - 13 * day + 2.6 * t;
  function trace(points, color, width = 1) {
    ctx.beginPath();
    points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function label(value, a, b, color, align = "center", size = 11) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = size + 'px "JetBrains Mono",monospace';
    ctx.fillText(value, a, b);
  }
  const center = (day, t, height) => [x(day, t + 0.5), y(day, t + 0.5) - height * 8];
  ctx.clearRect(0, 0, 540, 225);
  if (box.width < 430) {
    // Keep labels readable on small screens by enlarging the selected day's profile.
    const values = bookings[selected],
      top = Math.max(...values),
      peak = values.indexOf(top);
    const xSlot = (i) => 36 + (i + 0.5) * 58;
    const baseline = 161,
      points = values.map((n, i) => [xSlot(i), baseline - n * 14]);
    trace(
      [
        [34, baseline],
        [504, baseline],
      ],
      pale,
    );
    for (let layer = 1; layer < 9; layer++) {
      const scaled = values.map((n, i) => [xSlot(i), baseline - (n * 14 * layer) / 9]);
      ctx.globalAlpha = 0.3 + layer / 40;
      trace([[34, baseline], ...scaled, [504, baseline]], accent, 1.2);
    }
    ctx.globalAlpha = 1;
    trace([[34, baseline], ...points, [504, baseline]], accent, 2.6);
    const [px, py] = points[peak];
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    label(top + " booked", px, py - 14, accent, "center", 20);
    for (const i of [0, 2, 4, 6]) label(clockLabel(i + 9), xSlot(i), baseline + 27, pale, "center", 19);
    return;
  }
  for (let i = 0; i <= 8; i++)
    trace(
      [
        [x(0, i), y(0, i)],
        [x(5, i), y(5, i)],
      ],
      line,
    );
  for (let day = 5; day >= 0; day--) {
    const values = bookings[day],
      active = day === selected;
    const ridge = [
      [x(day, 0), y(day, 0)],
      ...values.map((v, t) => center(day, t, v)),
      [x(day, 8), y(day, 8)],
    ];
    ctx.beginPath();
    ridge.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.closePath();
    ctx.fillStyle = deep;
    ctx.fill();
    // Parallel engraved strokes retain the actual straight-line profile at the top edge.
    for (let level = 1; level < 7; level++) {
      ctx.globalAlpha = active ? 0.48 : 0.28;
      trace(
        [ridge[0], ...values.map((v, t) => center(day, t, (v * level) / 7)), ridge.at(-1)],
        active ? accent : pale,
        0.75,
      );
    }
    ctx.globalAlpha = 1;
    trace(ridge, active ? accent : pale, active ? 2.15 : 1.1);
    trace([ridge[0], ridge.at(-1)], active ? accent : line);
    label(
      days[day][0].slice(0, 3).toUpperCase(),
      x(day, 8) + 9,
      y(day, 8) + 3,
      active ? accent : pale,
      "left",
      10,
    );
    if (active) {
      const max = Math.max(...values),
        hour = values.indexOf(max),
        [mx, my] = center(day, hour, max);
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    }
  }
  for (const t of [0, 2, 4, 6, 8]) {
    trace(
      [
        [x(0, t), y(0, t) + 4],
        [x(0, t), y(0, t) + 8],
      ],
      pale,
    );
    label(clockLabel(t + 9).slice(0, 2), x(0, t), y(0, t) + 22, pale);
  }
}

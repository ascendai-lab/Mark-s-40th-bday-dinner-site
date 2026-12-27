/** Light confetti that drifts down behind the words. It holds still for people who ask for less motion. */
const COLORS = ['#c7932f', '#e0b04a', '#f3dfae', '#fdf5e3'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)]!;

const piece = () => ({
  x: Math.random(),
  y: Math.random() ** 1.25,
  size: 0.7 + Math.random() * 0.8,
  speed: 10 + Math.random() * 18,
  angle: Math.random() * 6.3,
  spin: Math.random() * 1.6 - 0.8,
  flip: Math.random() * 6.3,
  flipSpeed: 0.8 + Math.random() * 1.6,
  color: pick(),
  shape: Math.random(),
});

function start(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pieces: ReturnType<typeof piece>[] = [];
  let width = 0;
  let height = 0;
  let running = false;
  let last = 0;

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    for (const p of pieces) {
      const turn = Math.abs(Math.cos(p.flip));
      ctx.save();
      ctx.translate(p.x * width + Math.sin(p.flip * 0.6) * 7, p.y * height);
      ctx.rotate(p.angle);
      ctx.scale(p.size, p.size);
      ctx.globalAlpha = 0.6 + 0.4 * turn;
      ctx.fillStyle = ctx.strokeStyle = p.color;
      ctx.beginPath();
      if (p.shape < 0.82) ctx.scale(1, 0.25 + 0.75 * turn);
      if (p.shape < 0.55) {
        ctx.fillRect(-3, -5, 6, 10);
      } else if (p.shape < 0.82) {
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.moveTo(0, -11);
        ctx.bezierCurveTo(8, -5, -8, 4, 1, 11);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  const step = (now: number) => {
    if (!running) return;
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const p of pieces) {
      p.y += (p.speed * p.size * seconds) / height;
      p.angle += p.spin * seconds;
      p.flip += p.flipSpeed * seconds;
      if (p.y > 1.03) Object.assign(p, piece(), { y: -0.03 });
    }
    draw();
    requestAnimationFrame(step);
  };

  new ResizeObserver(() => {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const count = Math.min(110, Math.round((width * height) / 7600));
    while (pieces.length < count) pieces.push(piece());
    pieces.length = count;
    draw();
  }).observe(canvas);

  if (calm) return;
  // Only move while it can be seen, to spare phone batteries.
  new IntersectionObserver((entries) => {
    const seen = entries[entries.length - 1]!.isIntersecting;
    if (seen && !running) {
      last = performance.now();
      requestAnimationFrame(step);
    }
    running = seen;
  }).observe(canvas);
}

document.querySelectorAll<HTMLCanvasElement>('.confetti').forEach(start);

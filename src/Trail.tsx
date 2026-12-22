import { useEffect, useRef } from "react";
export function Trail({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const target = canvas?.getContext("2d");
    if (!canvas || !target) return;
    const ctx = target;
    const paint = () => {
      const W = Math.max(320, Math.round(canvas.clientWidth / 2.6)),
        H = 190;
      canvas.width = W;
      canvas.height = H;
      let seed = 315;
      const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      function box(x: number, y: number, w: number, h: number, c: string) {
        ctx.fillStyle = c;
        ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
      }
      const tones = dark
        ? [
            "#141e37",
            "#1a2948",
            "#253960",
            "#35497a",
            "#40558b",
            "#324776",
            "#233966",
            "#192b54",
            "#101c39",
            "#10192d",
          ]
        : [
            "#ecf4ff",
            "#dceaff",
            "#c9ddff",
            "#adcbff",
            "#8eb3fa",
            "#7199ef",
            "#527de0",
            "#335dc1",
            "#214394",
            "#152e70",
          ];
      if (dark)
        for (let k = 0; k < 95; k++)
          box(random() * W, random() * 130, 1, 1, "#637fbd");
      function cloud(x: number, y: number, s: number) {
        for (let i = -s; i < s; i++) {
          const h = Math.max(
            0,
            Math.floor(
              ((Math.sin((i / s) * 3.14 + 1.5) * 0.36 +
                0.36 +
                Math.sin(i * 0.34) * 0.18 +
                Math.cos(i * 0.63) * 0.08) *
                s *
                0.45) /
                2,
            ) * 2,
          );
          box(x + i, y - h, 1, h, tones[0]);
          if (h > 1) box(x + i, y - 1, 1, 1, tones[1]);
        }
        box(x - s - 5, y + 2, s * 0.85, 1, tones[1]);
        box(x + s + 2, y - 1, 4, 1, tones[1]);
      }
      cloud(W * 0.072, 54, 23);
      cloud(W * 0.22, 34, 13);
      cloud(W * 0.93, 36, 20);
      cloud(W * 0.76, 63, 11);
      const sun = W * 0.866;
      for (let i = -13; i <= 13; i++) {
        const r = Math.round(
          (Math.sqrt(170 - i * i) * H ** -1 * canvas.clientHeight * W) /
            canvas.clientWidth,
        );
        box(
          sun - r,
          74 + i,
          r * 2,
          1,
          dark ? "#ffe5b5" : i < 2 ? "#ffd080" : "#ffb467",
        );
      }
      cloud(W * 0.93, 86, 23);
      function pine(x: number, y: number, h: number, c: string) {
        box(x, y - h, 1, h, c);
        for (let j = 2; j < h * 0.91; j++) {
          const r = Math.floor(
            j * 0.27 * (1 - (Math.floor(j / 3) % 3) * 0.13) + random() * 0.9,
          );
          box(x - r, y - h + j, 2 * r + 1, 1, c);
        }
      }
      for (let side = 0; side < 2; side++) {
        ctx.save();
        if (side) {
          ctx.translate(W, 0);
          ctx.scale(-1, 1);
        }
        for (let layer = 0; layer < 5; layer++) {
          const colors = [1, 2, 4, 6, 8],
            c = tones[colors[layer]],
            shade = tones[colors[layer] + 1];
          const slope = [0.31, 0.34, 0.49, 0.59, 0.68][layer],
            base = [99, 106, 121, 135, 151][layer];
          const ridge = (x: number) =>
            Math.floor(
              base +
                (x * slope * 535) / W +
                Math.sin(x * 0.08 + layer * 2 + side) * 5 +
                Math.sin(x * 0.19 + layer) * 1.5 -
                (layer === 1
                  ? Math.max(0, 22 - Math.abs(x - W * 0.105) * 0.9)
                  : 0) -
                (layer === 3
                  ? Math.max(0, 21 - Math.abs(x - W * 0.105) * 0.55)
                  : 0),
            );
          for (let x = 0; x < W * 0.55; x++) {
            const y = ridge(x) + Math.round(random() * 1.5);
            box(x, y, 1, H - y, c);
            if (layer < 2 && y < 135)
              for (let j = 0; j < 2; j++) {
                const ny = y + random() * 16;
                box(x, ny, 1, random() * 6, random() > 0.55 ? shade : tones[0]);
              }
            if (layer > 0 && random() < 0.44)
              pine(x, y + 2, 3 + Math.floor(random() * layer * 2), c);
            if (layer >= 2 && random() < 0.18)
              pine(x, y + 14, 5 + Math.floor(random() * layer * 3), shade);
          }
        }
        for (let i = 0; i < 16; i++) {
          const x = random() * W * 0.16;
          pine(
            x,
            181 + random() * 14,
            14 + random() * 38 * (1 - x / (W * 0.17)),
            tones[9],
          );
        }
        pine(5, 175, 60, tones[9]);
        pine(W * 0.047, 187, 54, tones[9]);
        ctx.restore();
      }
      function route(points: number[][]) {
        ctx.strokeStyle = dark ? "#acc9ff" : "#244fc9";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(points[0][0] * W, points[0][1]);
        for (const [x, y] of points.slice(1)) ctx.lineTo(x * W, y);
        ctx.stroke();
        for (const [x, y] of points.filter((_, i) => i % 2 === 0)) {
          ctx.fillStyle = "#305bfa";
          ctx.beginPath();
          ctx.arc(x * W, y, 3.2, 0, 7);
          ctx.fill();
          box(x * W - 1, y - 1, 2, 2, "white");
        }
      }
      route([
        [0.063, 115],
        [0.117, 121],
        [0.157, 138],
        [0.211, 143],
        [0.248, 164],
      ]);
      route([
        [0.746, 166],
        [0.79, 147],
        [0.832, 141],
        [0.864, 123],
        [0.9, 117],
      ]);
      const flag = Math.floor(0.9 * W);
      box(flag, 99, 1, 17, tones[9]);
      box(flag + 1, 99, 10, 6, "#ff664a");
      box(flag + 7, 100, 6, 6, "#f64b32");
      for (const [x, y] of [
        [0.135, 72],
        [0.154, 66],
        [0.174, 76],
        [0.786, 87],
        [0.807, 82],
      ]) {
        box(x * W, y, 2, 1, tones[7]);
        box(x * W + 2, y + 1, 1, 1, tones[7]);
        box(x * W + 3, y, 2, 1, tones[7]);
      }
    };
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [dark]);
  return <canvas aria-label="Mountain trail" className="landscape" ref={ref} />;
}

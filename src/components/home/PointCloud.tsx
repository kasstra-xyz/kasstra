"use client";

import { useEffect, useRef, useState } from "react";
import { buildShapes, openingOffset, spring } from "@/lib/cloud";

/*
 * The point cloud behind the seven chapters. It listens on the window, so text and panels above it never block the pointer.
 * Each point is projected here, pushed out of the circle around the pointer, and drawn by WebGL as one draw call.
 */

const VERTEX = `attribute vec3 p;uniform vec2 view;uniform float size;varying float a;void main(){gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0.,1.);gl_PointSize=size;a=clamp(.65+.2*p.z,.3,1.);}`;
const FRAGMENT = `precision mediump float;uniform float alpha;varying float a;void main(){gl_FragColor=vec4(vec3(a*alpha),a*alpha);}`;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mixed = (a: number, b: number, t: number) => a + (b - a) * t;

export function PointCloud() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.parentElement;
    const story = canvas?.closest<HTMLElement>("[data-story]");
    if (!canvas || !stage || !story) return;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) {
      const t = requestAnimationFrame(() => setOff(true));
      return () => cancelAnimationFrame(t);
    }

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const COUNT = matchMedia("(max-width: 767px)").matches ? 1800 : 4200;
    const shapes = buildShapes(COUNT);
    const out = new Float32Array(COUNT * 3);
    const move = new Float32Array(COUNT * 4); // offset x, y, speed x, y

    let uView: WebGLUniformLocation | null = null;
    let uSize: WebGLUniformLocation | null = null;
    let uAlpha: WebGLUniformLocation | null = null;
    const setup = () => {
      const program = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(program, s);
      }
      gl.linkProgram(program);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, out.byteLength, gl.DYNAMIC_DRAW);
      const p = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 0, 0);
      uView = gl.getUniformLocation(program, "view");
      uSize = gl.getUniformLocation(program, "size");
      uAlpha = gl.getUniformLocation(program, "alpha");
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
    };
    setup();

    let w = 0;
    let h = 0;
    let dpr = 1;
    let below = 0; // narrow screens: where the headline ends, measured from the top of the story
    const headline = story.querySelector("h1");
    const resize = () => {
      w = stage.clientWidth;
      h = stage.clientHeight;
      if (headline) below = headline.getBoundingClientRect().bottom - story.getBoundingClientRect().top;
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    // x, y: where the pointer is. px, py: where the opening is. open: how far it has opened, 0 to 1.
    const pointer = { x: 0, y: 0, px: 0, py: 0, on: false, open: 0 };
    let chapter = 0; // follows the scroll position with a short delay
    let first = true;
    let visible = true;
    let frame = 0;
    let last = 0;
    let time = 0;
    let shown = COUNT;
    let slow = 0;
    let farthest = 0; // largest offset of any point in the last frame

    const draw = (dt: number, moving: boolean) => {
      const box = story.getBoundingClientRect();
      const wanted = clamp(-box.top / Math.max(1, box.height - h), 0, 1) * (shapes.length - 1);
      if (first || !moving) chapter = wanted;
      else chapter += (wanted - chapter) * (1 - Math.exp((-dt * 16.67) / 220));
      first = false;

      const k = Math.min(shapes.length - 2, Math.floor(chapter));
      // Each shape holds around its own chapter and changes in between.
      const t = smooth(clamp((chapter - k - 0.2) / 0.6, 0, 1));
      const from = shapes[k];
      const to = shapes[k + 1];

      const small = w < 768;
      const lead = 1 - smooth(clamp((chapter - 0.15) / 0.6, 0, 1)); // 1 on the first screen, 0 afterwards
      const cx = w * mixed(0.5, w < 1024 ? 0.5 : 0.26, lead);
      // Narrow screens: the ball sits in the gap under the headline (see .hero h1 in globals.css) and scrolls with it.
      const narrow = w < 1024;
      const ballUnit = narrow ? Math.min(h * 0.13, w * 0.22) : Math.min(h * 0.22, w * 0.23);
      const ballY = narrow ? below + 18 + ballUnit * 1.5 + Math.min(0, box.top) : h * 0.48;
      const cy = mixed(h * (small ? 0.42 : 0.5), ballY, lead);
      const unit = mixed(small ? Math.min(h * 0.12, w * 0.24) : Math.min(h * 0.145, w * 0.12), ballUnit, lead);

      // The ball turns freely; the other shapes sway around their front, so they stay readable.
      const ball = Math.max(lead, smooth(clamp((chapter - 5.2) / 0.7, 0, 1)));
      const turn = mixed(Math.sin(time * 0.35) * 0.45 + 0.4, 0.24 + time * 0.11, ball);
      const lean = mixed(0.2, 0.11 * Math.sin(time * 0.16), ball);
      const [cosY, sinY, cosX, sinX] = [Math.cos(turn), Math.sin(turn), Math.cos(lean), Math.sin(lean)];

      const reach = small ? 85 : 140;
      const hole = small ? mixed(38, 48, lead) : mixed(58, 78, lead);
      const live = moving && (pointer.open > 0.002 || farthest > 0.05);
      let peak = 0;
      for (let i = 0; i < shown; i++) {
        const j = i * 3;
        const m = i * 4;
        const x0 = from[j] + (to[j] - from[j]) * t;
        const y0 = from[j + 1] + (to[j + 1] - from[j + 1]) * t;
        const z0 = from[j + 2] + (to[j + 2] - from[j + 2]) * t;
        const x1 = x0 * cosY + z0 * sinY;
        const z1 = z0 * cosY - x0 * sinY;
        const y1 = y0 * cosX - z1 * sinX;
        const z = z1 * cosX + y0 * sinX;
        const scale = unit * (1 + z * 0.035);
        const x = cx + x1 * scale;
        const y = cy - y1 * scale;
        if (live) {
          let tx = 0;
          let ty = 0;
          if (pointer.open > 0.002) {
            const dx = x - pointer.px;
            const dy = y - pointer.py;
            const d = Math.hypot(dx, dy) || 0.001;
            const push = openingOffset(d, hole, reach) * pointer.open;
            tx = (dx / d) * push;
            ty = (dy / d) * push;
          }
          [move[m], move[m + 2]] = spring(move[m], move[m + 2], tx, dt);
          [move[m + 1], move[m + 3]] = spring(move[m + 1], move[m + 3], ty, dt);
          peak = Math.max(peak, Math.abs(move[m]), Math.abs(move[m + 1]));
        }
        out[j] = x + move[m];
        out[j + 1] = y + move[m + 1];
        out[j + 2] = z / 1.5;
      }
      if (live) farthest = peak;

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uView, w, h);
      gl.uniform1f(uSize, 1.7 * dpr);
      gl.uniform1f(uAlpha, small ? mixed(0.75, 1, lead) : 1);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, out);
      gl.drawArrays(gl.POINTS, 0, shown);
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const ms = last ? now - last : 16.67;
      last = now;
      const dt = Math.min(ms, 50) / 16.67;
      time += Math.min(ms, 50) / 1000;
      const ease = 1 - Math.pow(0.72, dt);
      pointer.px += (pointer.x - pointer.px) * ease;
      pointer.py += (pointer.y - pointer.py) * ease;
      pointer.open += ((pointer.on ? 1 : 0) - pointer.open) * (1 - Math.pow(0.84, dt));
      draw(dt, true);
      // Fewer points on a machine that cannot keep up.
      slow = ms > 24 && ms < 200 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 45 && shown > 1400) {
        shown = Math.floor(shown * 0.78);
        slow = 0;
      }
    };
    const start = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (document.hidden || !visible || gl.isContextLost()) return;
      frame = requestAnimationFrame(still.matches ? () => draw(1, false) : loop);
    };

    const onMove = (e: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
      pointer.on = pointer.y >= 0 && pointer.y <= box.height && pointer.x >= 0 && pointer.x <= box.width;
      if (pointer.on && pointer.open < 0.02) {
        pointer.px = pointer.x;
        pointer.py = pointer.y;
      }
    };
    const onLeave = () => {
      pointer.on = false;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointer.on = false;
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frame);
    };
    const onRestored = () => {
      setup();
      resize();
      start();
    };
    const onScroll = () => {
      if (still.matches) start();
    };

    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    seen.observe(stage);
    const sized = new ResizeObserver(() => {
      resize();
      start();
    });
    sized.observe(stage);
    resize();
    start();
    const root = document.documentElement;
    const passive = { passive: true };
    window.addEventListener("pointermove", onMove, passive);
    window.addEventListener("pointerdown", onMove, passive);
    window.addEventListener("pointerup", onUp, passive);
    window.addEventListener("pointercancel", onUp, passive);
    window.addEventListener("blur", onLeave);
    window.addEventListener("scroll", onScroll, passive);
    root.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", start);
    still.addEventListener("change", start);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("scroll", onScroll);
      root.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", start);
      still.removeEventListener("change", start);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="cloud" aria-hidden="true" hidden={off} data-testid="cloud" />
      {off ? <StillGlobe /> : null}
    </>
  );
}

/** Drawn when the browser has no WebGL. */
function StillGlobe() {
  return (
    <svg className="cloud-still" viewBox="0 0 400 400" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeDasharray="0.1 5">
      {[150, 138, 112, 76, 34].map((rx) => (
        <ellipse key={rx} cx="200" cy="200" rx={rx} ry="150" />
      ))}
      {[-110, -60, 0, 60, 110].map((y) => (
        <ellipse key={y} cx="200" cy={200 + y} rx={Math.sqrt(22500 - y * y)} ry="16" />
      ))}
      <ellipse cx="200" cy="200" rx="190" ry="70" transform="rotate(-28 200 200)" />
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { PointCloud } from "@/components/home/PointCloud";
import { ArrowDown } from "@/components/site/Icons";

/** Seven chapters over one point cloud. `children` are the chapters, already rendered on the server. */
export function Story({ names, children }: { names: string[]; children: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const chapters = Array.from(el.querySelectorAll<HTMLElement>(".chapter"));
    let tick = 0;
    const read = () => {
      tick = 0;
      const box = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - innerHeight)));
      const n = Math.round(p * (names.length - 1));
      chapters.forEach((c, i) => {
        c.classList.toggle("on", i === n);
        c.classList.toggle("past", i < n);
      });
      setAt(n);
    };
    const queue = () => (tick ||= requestAnimationFrame(read));
    read();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(tick);
      removeEventListener("scroll", queue);
      removeEventListener("resize", queue);
    };
  }, [names.length]);

  const next = () => {
    const el = root.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY;
    const step = (el.offsetHeight - innerHeight) / (names.length - 1);
    scrollTo({ top: at === names.length - 1 ? top + el.offsetHeight : top + step * (at + 1) });
  };

  return (
    <section ref={root} className="story" data-story data-at={at} aria-label="How KASSTRA works, in seven parts">
      <div className="stage"><PointCloud /></div>
      <div className="bar-hold">
        <div className="story-bar">
          <div className="wrap">
            <button type="button" onClick={next} aria-label={`Part ${at + 1} of ${names.length}: ${names[at]}. Go to the next part`}>
              <span className="n">0{at + 1} / 0{names.length}</span>
              <span className="name">{names[at]}</span>
              <ArrowDown size={11} />
            </button>
          </div>
        </div>
      </div>
      <div className="pin">{children}</div>
    </section>
  );
}

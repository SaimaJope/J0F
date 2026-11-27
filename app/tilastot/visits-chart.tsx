"use client";

import { useId, useState } from "react";
import type { SeriesPoint } from "../../lib/stats/report";
import { formatNumber, pageviewsText, visitorsText } from "./format";

type View = "days" | "weeks" | "months";

const views: Array<{ id: View; label: string; range: string; table: string }> = [
  { id: "days", label: "Päivät", range: "Viimeiset 30 päivää", table: "Päivä" },
  { id: "weeks", label: "Viikot", range: "Viimeiset 12 viikkoa", table: "Viikko" },
  { id: "months", label: "Kuukaudet", range: "Viimeiset 12 kuukautta", table: "Kuukausi" }
];

// Chart roles. The bar teal is the logo hue with enough chroma to read as a
// colour (validated: lightness band, chroma floor and 3:1 on white).
const SERIES = "#00809a";
const GRID = "#dbe2e3";
const BASELINE = "#0b1f24";
const SELECTED = "#eef4f5";

// Width of the plot in SVG units; it stretches to the container. Bars are a
// fixed share of the plot (1/48), so they keep one width in every view.
const W = 1000;
const BAR = W / 48;

function niceTicks(max: number): number[] {
  const top = Math.max(max, 4);
  const rough = top / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough && Number.isInteger(s)) ?? power * 10;
  const ticks: number[] = [];
  for (let value = 0; value < top + step; value += step) {
    ticks.push(value);
    if (value >= top) break;
  }
  return ticks;
}

export function VisitsChart({
  series
}: {
  series: Record<View, SeriesPoint[]>;
}) {
  const [view, setView] = useState<View>("days");
  const points = series[view];
  const [selected, setSelected] = useState(points.length - 1);
  const id = useId();

  const meta = views.find((item) => item.id === view)!;
  const index = Math.min(selected, points.length - 1);
  const point = points[index];

  const ticks = niceTicks(Math.max(...points.map((p) => p.visitors)));
  const top = ticks[ticks.length - 1];
  const slot = W / points.length;

  function choose(next: View) {
    setView(next);
    setSelected(series[next].length - 1);
  }

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = Math.floor(((event.clientX - box.left) / box.width) * points.length);
    setSelected(Math.max(0, Math.min(points.length - 1, at)));
  }

  function step(event: React.KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: points.length - 1
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setSelected(Math.max(0, Math.min(points.length - 1, moves[event.key])));
  }

  const describe = (p: SeriesPoint) =>
    `${p.title}${p.current ? " tähän mennessä" : ""}: ${visitorsText(p.visitors)}, ${pageviewsText(p.pageviews)}`;

  return (
    <figure aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h2 id={`${id}-title`} className="text-heading font-medium text-ink">
            Kävijät ajan mukaan
          </h2>
          <p className="mt-1 text-small text-muted">{meta.range}</p>
        </div>

        <div role="group" aria-label="Näytä jakso" className="flex border border-rule">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === view}
              onClick={() => choose(item.id)}
              className="min-h-[44px] border-l border-rule px-4 text-small font-medium text-body transition-colors duration-200 first:border-l-0 hover:text-ink aria-pressed:bg-ink aria-pressed:text-white sm:px-5"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Readout: the latest period by default, any bar on touch, hover or
          arrow keys. */}
      <div className="mt-8 flex min-h-[4.75rem] flex-col justify-end border-t border-ink pt-5" aria-hidden>
        <p className="text-figure text-ink">
          {formatNumber(point.visitors)}
          <span className="ml-2 text-base tracking-normal text-body">
            {point.visitors === 1 ? "kävijä" : "kävijää"}
          </span>
        </p>
        <p className="mt-1 text-small text-muted">
          {point.title}
          {point.current ? " tähän mennessä" : ""} · {pageviewsText(point.pageviews)}
        </p>
      </div>

      <div className="relative mt-6 pl-10 pt-2 sm:pl-12">
        <div className="relative h-[200px] sm:h-[260px] lg:h-[300px]">
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute right-full mr-3 -translate-y-1/2 text-[0.8125rem] leading-none tabular-nums text-muted"
              style={{ top: `${100 - (tick / top) * 100}%` }}
            >
              {formatNumber(tick)}
            </span>
          ))}

          <svg
            aria-hidden
            viewBox={`0 0 ${W} 100`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <rect x={index * slot} y={0} width={slot} height={100} fill={SELECTED} />
            {ticks.slice(1).map((tick) => (
              <line
                key={tick}
                x1={0}
                x2={W}
                y1={100 - (tick / top) * 100}
                y2={100 - (tick / top) * 100}
                stroke={GRID}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {points.map((p, i) => {
              const height = (p.visitors / top) * 100;
              return (
                <rect
                  key={p.key}
                  x={i * slot + (slot - BAR) / 2}
                  y={100 - height}
                  width={BAR}
                  height={height}
                  fill={SERIES}
                  fillOpacity={p.current ? 0.45 : 1}
                />
              );
            })}
            <line
              x1={0}
              x2={W}
              y1={100}
              y2={100}
              stroke={BASELINE}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div
            role="slider"
            tabIndex={0}
            aria-label={`Kävijät, ${meta.range.toLowerCase()}`}
            aria-valuemin={1}
            aria-valuemax={points.length}
            aria-valuenow={index + 1}
            aria-valuetext={describe(point)}
            onPointerDown={pick}
            onPointerMove={pick}
            onKeyDown={step}
            className="absolute inset-0 cursor-crosshair touch-pan-y focus-visible:outline-offset-4"
          />
        </div>

        <div aria-hidden className="relative mt-3 h-5 text-[0.8125rem] leading-5 tabular-nums text-muted">
          {points.map((p, i) => {
            if (!p.tick) return null;
            const tone = i === index ? "font-medium text-ink" : "";
            const centred = (
              <span
                key={p.key}
                className={`absolute -translate-x-1/2 whitespace-nowrap ${tone} ${
                  p.tickNarrow && i < points.length - 1 ? "" : "hidden sm:block"
                }`}
                style={{ left: `${((i + 0.5) * 100) / points.length}%` }}
              >
                {p.label}
              </span>
            );
            if (i < points.length - 1) return centred;
            // On phones the last label ends at the plot's edge instead of
            // hanging past it.
            return [
              centred,
              <span key={`${p.key}-end`} className={`absolute right-0 whitespace-nowrap sm:hidden ${tone}`}>
                {p.label}
              </span>
            ];
          })}
        </div>
      </div>

      <figcaption className="sr-only">
        {meta.range}. Viimeisin jakso on vielä kesken.
      </figcaption>

      <div className="sr-only">
      <table>
        <caption>Kävijät ja sivunkatselut, {meta.range.toLowerCase()}</caption>
        <thead>
          <tr>
            <th scope="col">{meta.table}</th>
            <th scope="col">Kävijät</th>
            <th scope="col">Sivunkatselut</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">
                {p.title}
                {p.current ? " (tähän mennessä)" : ""}
              </th>
              <td>{p.visitors}</td>
              <td>{p.pageviews}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

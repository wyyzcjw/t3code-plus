import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { type CSSProperties, useRef, useLayoutEffect, useEffectEvent } from "react";
import type { EffortSliderStep, SpeedTierId } from "./composer.logic";
import {
  mountEffortSlider,
  T3_BURST_SPARKS,
  T3_STARFIELD,
  T3_FAST_MOTES,
  type SliderSelection,
} from "./effortMotion";
import "./effortMotion.css";

const infinityPath =
  "M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z";

export function EffortSlider(props: {
  label: string;
  steps: readonly EffortSliderStep[];
  index: number;
  disabled: boolean;
  persistent: EffortSliderStep | undefined;
  locked: boolean;
  speedTier: SpeedTierId;
  onSelectIndex: SliderSelection["onSelectIndex"];
}) {
  const row = useRef<HTMLDivElement>(null);
  const motion = useRef<ReturnType<typeof mountEffortSlider> | null>(null);
  const count = props.steps.length;

  const fastMul = props.speedTier === "ultrafast" ? 1.8 : props.speedTier === "fast" ? 1 : 0;
  const selection = useEffectEvent(() => ({
    count,
    index: props.index,
    cosmic: props.locked,
    disabled: props.disabled,
    fastActive: fastMul > 0,
    onSelectIndex: props.onSelectIndex,
  }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the controller owns pointer capture, canvas resources and the measured track
  useLayoutEffect(() => {
    if (!row.current) return;
    const controller = mountEffortSlider(row.current, selection());
    motion.current = controller;
    return () => {
      controller.destroy();
      motion.current = null;
    };
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keep the imperative slider in sync with model and keyboard changes
  useLayoutEffect(() => {
    motion.current?.update(selection());
  });
  const max = count > 1 && props.index === count - 1;
  const position = (i: number) =>
    count <= 1 ? "calc(100% - 13px)" : `calc(13px + (100% - 26px) * ${i / (count - 1)})`;
  const left = `var(--t3e-x, ${props.locked ? "calc(100% + 22px)" : position(props.index)})`;
  return (
    <div ref={row} data-e4-slider-row="" data-plus-effort-slider="true" data-cosmic={props.locked}>
      <div
        role="slider"
        data-e4-slider-track=""
        className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        tabIndex={props.disabled ? -1 : 0}
        aria-disabled={props.disabled || undefined}
        aria-label={props.label}
        aria-valuemin={0}
        aria-valuemax={count - 1}
        aria-valuenow={props.index}
        aria-valuetext={props.locked ? props.persistent?.label : props.steps[props.index]?.label}
        data-warm={count >= 5 && props.index === count - 2 && !props.locked}
        data-max={max}
        data-cosmic={props.locked}
        data-fast-mode={fastMul > 0 || undefined}
      >
        {count > 1 &&
          props.steps.map((step, i) => (
            <span
              key={step.id}
              data-e4-effort-tick=""
              data-filled={i <= props.index}
              data-active={i === props.index}
              aria-hidden="true"
              style={{ left: position(i) }}
            />
          ))}
        <div
          data-e4-slider-fill=""
          data-plus-slider-fill="true"
          data-empty={!props.locked && count > 1 && props.index === 0}
          style={{ width: left }}
          aria-hidden="true"
        >
          <span data-e4-slider-fill-ultra="">
            <canvas data-e4-aurora-canvas="" />
          </span>
          <span data-e4-slider-stars="">
            {T3_STARFIELD.map(([x, y, r, o, sc, wx, wy, wd, td, dl]) => (
              <i
                key={x}
                data-e4-star=""
                style={
                  {
                    left: x + "%",
                    top: y + "%",
                    "--r": r + "px",
                    "--o": o,
                    "--sc": sc,
                    "--wx": wx + "px",
                    "--wy": wy + "px",
                    "--wd": wd + "s",
                    "--td": td + "s",
                    "--dl": dl + "s",
                  } as CSSProperties
                }
              />
            ))}
          </span>
          {fastMul > 0 && (
            <span data-e4-fast-motes="">
              {T3_FAST_MOTES.map(([y, r, o, sc, d, del]) => (
                <span
                  key={y}
                  data-e4-fast-mote-path=""
                  style={
                    {
                      top: y + "%",
                      "--o": o,
                      "--fd": d / fastMul + "s",
                      "--fdel": del / fastMul + "s",
                    } as CSSProperties
                  }
                >
                  <i
                    data-e4-fast-mote=""
                    style={{ "--r": r + "px", "--sc": sc } as CSSProperties}
                  />
                </span>
              ))}
            </span>
          )}
        </div>
        <div data-e4-slider-thumb="" style={{ left }} />
        {max && !props.locked && (
          <span data-e4-max-burst="" aria-hidden="true">
            {T3_BURST_SPARKS.map(([x, y, delay]) => (
              <i
                key={x}
                data-e4-max-spark=""
                style={
                  { "--x": x + "px", "--y": y + "px", "--delay": delay + "ms" } as CSSProperties
                }
              />
            ))}
          </span>
        )}
      </div>
      <canvas data-e4-orbit-canvas="" aria-hidden="true" />
      {props.persistent && (
        <>
          <svg
            data-e4-lenses-svg=""
            width="28"
            height="28"
            viewBox="-14 -14 28 28"
            aria-hidden="true"
          >
            <path d="" />
          </svg>
          <SharedTooltipTrigger
            label={props.persistent.label}
            render={
              <button
                type="button"
                role="switch"
                aria-checked={props.locked}
                data-checked={props.locked}
                aria-label={props.persistent.label}
                disabled={props.disabled}
                data-e4-cosmic-btn=""
                className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              />
            }
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={infinityPath} />
              <path d={infinityPath} pathLength={100} data-e4-infinity-ink="" />
            </svg>
          </SharedTooltipTrigger>
        </>
      )}
    </div>
  );
}

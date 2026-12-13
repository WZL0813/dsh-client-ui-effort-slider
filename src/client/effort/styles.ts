/**
 * The slider's stylesheet, shipped as a string.
 *
 * It is rendered INSIDE the injected container as a `<style>` element instead of
 * being pushed into `document.head` at module-evaluation time. Two reasons:
 *
 * - A global sheet depends on the tag's lifecycle: if anything removes it, or it
 *   lands in a tree that does not reach the portalled menu, every rule silently
 *   stops applying and the card collapses (labels flow inline, the fire canvas
 *   loses its 32px track). Rendering it with the component makes the sheet live
 *   exactly as long as the card does.
 * - No `document.head` access at factory time keeps the bundle free of
 *   boot-order assumptions.
 *
 * Class names carry the `efs-` prefix so they cannot collide with host styles,
 * and every rule is scoped by one of them.
 */
export const EFFORT_CSS = `
.efs-status{display:inline-block;color:#aaa0c0;font-family:Georgia,'Palatino Linotype',serif;font-style:italic;font-weight:700;text-transform:uppercase;transition:color .4s cubic-bezier(.25,.46,.45,.94),text-shadow .4s cubic-bezier(.25,.46,.45,.94);vertical-align:middle}
.efs-statusGlow{color:#c084fc;text-shadow:0 0 14px rgba(168,85,247,.7)}
.efs-level0{color:rgba(200,130,160,.75)}
.efs-level1{color:rgba(200,170,130,.75)}
.efs-level2{color:rgba(130,170,200,.75)}
.efs-level3{color:rgba(192,132,252,.95);text-shadow:0 0 10px rgba(168,85,247,.7)}
.efs-level4{color:#d8b4fe;text-shadow:0 0 12px rgba(168,85,247,1)}
.efs-levelLabels{position:relative;height:15px;margin-bottom:4px}
.efs-levelLabel{position:absolute;top:0;transform:translateX(-50%);font-size:10px;font-weight:700;color:#6a6080;letter-spacing:.04em;text-transform:uppercase;transition:color .15s}
.efs-levelLabelActive{color:#c084fc}
.efs-trackWrapper{position:relative;height:32px;border-radius:8px;overflow:hidden;border:1px solid rgba(168,85,247,.08);background:#08050e;isolation:isolate}
.efs-trackBg{position:absolute;inset:0;background:linear-gradient(135deg,#0c0518,#06030c);z-index:0}
.efs-dotsLayer{position:absolute;inset:0;pointer-events:none;z-index:1}
.efs-dot{position:absolute;width:4px;height:4px;border-radius:50%;background:rgba(168,85,247,.25);top:50%;transform:translateY(-50%);transition:background .15s,box-shadow .15s}
.efs-dotActive{background:#c084fc;box-shadow:0 0 8px rgba(168,85,247,.9)}
.efs-fire{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;mix-blend-mode:screen;z-index:2}
.efs-range{position:absolute;inset:0;width:100%;height:100%;background:transparent;-webkit-appearance:none;appearance:none;cursor:pointer;z-index:5;outline:none;margin:0;padding:0}
.efs-range::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:8px;background:linear-gradient(145deg,#e8e0f0 0%,#c8b8e0 50%,#b8a8d8 100%);border:none;box-shadow:0 2px 8px rgba(0,0,0,.4),0 0 0 1px rgba(168,85,247,.15),inset 0 1px 0 rgba(255,255,255,.5);cursor:grab;transition:box-shadow .5s cubic-bezier(.25,.46,.45,.94),transform .35s cubic-bezier(.34,1.56,.64,1)}
.efs-range::-webkit-slider-thumb:active{cursor:grabbing;transform:scale(.92);box-shadow:0 1px 4px rgba(0,0,0,.5),0 0 0 1px rgba(168,85,247,.25)}
.efs-rangeGlow::-webkit-slider-thumb{box-shadow:0 2px 8px rgba(0,0,0,.4),0 0 0 1px rgba(168,85,247,.3),0 0 20px rgba(168,85,247,.35),0 0 40px rgba(168,85,247,.15),inset 0 1px 0 rgba(255,255,255,.5)}
.efs-rangeGlow::-webkit-slider-thumb:active{box-shadow:0 1px 4px rgba(0,0,0,.5),0 0 0 1px rgba(168,85,247,.4),0 0 24px rgba(168,85,247,.4),0 0 48px rgba(168,85,247,.2)}
.efs-range::-moz-range-thumb{width:26px;height:26px;border-radius:7px;background:linear-gradient(145deg,#e8e0f0 0%,#c8b8e0 50%,#b8a8d8 100%);border:none;box-shadow:0 2px 8px rgba(0,0,0,.4),0 0 0 1px rgba(168,85,247,.15);cursor:grab}
.efs-range::-moz-range-thumb:active{cursor:grabbing;transform:scale(.95)}
.efs-range::-moz-range-track{background:transparent;border:none;height:32px}
.efs-pointLight{position:absolute;width:150px;height:150px;transform:translate(-50%,-50%);pointer-events:none;z-index:3;border-radius:50%;background:radial-gradient(circle,rgba(168,85,247,.2) 0%,rgba(168,85,247,.06) 30%,rgba(168,85,247,.015) 55%,transparent 70%);opacity:0;transition:opacity .25s cubic-bezier(.25,.46,.45,.94)}
.efs-pointLightOn{opacity:1}
.efs-emptyOverlay{font-size:13px;color:#6a6080;padding:10px 0 2px;font-weight:600;letter-spacing:.02em;text-align:center}
`

/** One class name in this plugin's own namespace. */
export function efs(name: string): string {
  return `efs-${name}`
}

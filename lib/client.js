window.__ModuleLoader__.load({
	id: "@wzl0813/dsh-client-ui-effort-slider",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_dom_client = require("react-dom/client");
		let react_jsx_runtime = require("react/jsx-runtime");
		// src/client/effort/api.ts
		/**
		* Model-directory adapter for the effort slider, across host generations.
		*
		* The model menu moved its data three times, so this module resolves the verbs
		* the slider needs by *capability*, one generation at a time, newest first:
		*
		* | generation | read the directory | write the effort |
		* | --- | --- | --- |
		* | 0.3.x | `ctx.modelDirectories.directoryFor(id)` (`store` + `load()`) | the same directory's `select()` |
		* | 0.3.x (no service) | `ctx.remote.models.catalog()` | `ctx.remote.session.selectModel()` |
		* | 0.1.5 – 0.2.x | `ctx.remote.session.modelCatalog()` | `ctx.remote.session.selectModel()` |
		* | <= 0.1.4 | `ctx.connection.api.sessions.models()` | `…selectModel()` |
		*
		* Whichever generation answers is remembered as {@link EffortApi.mode}, so the
		* slider keeps working on an old client after an upgrade and on a new client
		* without touching anything: the same bundle switches by itself.
		*
		* Two Cordis rules drive the shape of this file:
		*
		* - A service listed in the plugin's `inject` is a HARD dependency: a missing
		*   one parks the whole plugin forever. So only services present across every
		*   supported generation are hard dependencies; everything newer is picked up
		*   through `ctx.inject([...], child => …)`, which simply never activates on a
		*   host that lacks it.
		* - A remote namespace is itself a service key. Reading `ctx.remote.models`
		*   without `remote.models` in the injection list throws
		*   `cannot get property "remote.models" without inject`, which is why the new
		*   namespaces are only ever touched inside such a child injection.
		*/
		/**
		* Unwrap any generation's answer into one shape.
		* @param response - the raw carrier.
		* @returns the normalized outcome.
		*/
		function carrierOf(response) {
			const source = response?.result ?? response;
			return {
				ok: source?.ok === true,
				value: source?.value,
				error: source?.error
			};
		}
		/**
		* Start watching the client for the newest generation it supports.
		*
		* Each optional capability is opened as a child injection, so a host that lacks
		* it is unaffected: the child never activates and the slider falls back a
		* generation. Nothing here blocks plugin activation.
		* @param ctx - the plugin context.
		* @returns the live host probe.
		*/
		function createEffortHost(ctx) {
			let directories;
			let remoteModels;
			let remoteSession;
			let legacySessions;
			const open = (deps, bind, clear) => {
				try {
					ctx.inject(deps, (child) => {
						bind(child);
						return () => {
							clear();
						};
					});
				} catch (error) {
					console.warn(`[effort-slider] optional inject ${deps.join("+")} failed:`, error);
				}
			};
			open(["remote", "remote.session"], (child) => {
				remoteSession = child.remote?.session;
			}, () => {
				remoteSession = void 0;
			});
			open(["remote", "remote.models"], (child) => {
				remoteModels = child.remote?.models;
			}, () => {
				remoteModels = void 0;
			});
			open(["modelDirectories"], (child) => {
				directories = child.modelDirectories;
			}, () => {
				directories = void 0;
			});
			open(["connection"], (child) => {
				legacySessions = child.connection?.api?.sessions;
			}, () => {
				legacySessions = void 0;
			});
			const resolve = (sessionId) => {
				if (directories !== void 0 && typeof directories.directoryFor === "function") {
					let directory;
					try {
						directory = directories.directoryFor(sessionId);
					} catch (error) {
						console.warn("[effort-slider] directoryFor failed:", error);
					}
					if (directory !== void 0) return {
						mode: "model-directories",
						models: async () => {
							let state = directory.store.getSnapshot();
							if ((state.status === "idle" || state.groups === void 0 || state.groups.length === 0) && typeof directory.load === "function") {
								try {
									await directory.load();
								} catch (error) {
									console.warn("[effort-slider] directory load failed:", error);
								}
								state = directory.store.getSnapshot();
							}
							return {
								ok: true,
								value: {
									groups: state.groups ?? [],
									current: state.current ?? null
								}
							};
						},
						selectModel: (request) => typeof directory.select === "function" ? directory.select({
							provider: request.provider,
							model: request.model,
							reasoningEffort: request.reasoningEffort
						}) : Promise.resolve({
							ok: false,
							error: {
								code: "unsupported",
								message: "directory has no select()"
							}
						})
					};
				}
				if (remoteModels !== void 0 && typeof remoteModels.catalog === "function" && remoteSession !== void 0 && typeof remoteSession.selectModel === "function") {
					const session = remoteSession;
					return {
						mode: "remote-models",
						models: () => remoteModels.catalog(),
						selectModel: (request) => session.selectModel(request)
					};
				}
				if (remoteSession !== void 0 && typeof remoteSession.modelCatalog === "function" && typeof remoteSession.selectModel === "function") {
					const session = remoteSession;
					return {
						mode: "remote-session",
						models: () => session.modelCatalog(),
						selectModel: (request) => session.selectModel(request)
					};
				}
				if (legacySessions !== void 0 && typeof legacySessions.models === "function" && typeof legacySessions.selectModel === "function") {
					const api = legacySessions;
					return {
						mode: "connection-api",
						models: (request) => api.models(request),
						selectModel: (request) => api.selectModel(request)
					};
				}
			};
			const mode = () => {
				if (directories !== void 0 && typeof directories.directoryFor === "function") return "model-directories";
				if (remoteModels !== void 0 && typeof remoteModels.catalog === "function" && remoteSession !== void 0 && typeof remoteSession.selectModel === "function") return "remote-models";
				if (remoteSession !== void 0 && typeof remoteSession.modelCatalog === "function" && typeof remoteSession.selectModel === "function") return "remote-session";
				if (legacySessions !== void 0 && typeof legacySessions.models === "function" && typeof legacySessions.selectModel === "function") return "connection-api";
			};
			return {
				mode,
				resolve
			};
		}
		/**
		* The session's own model choice: the durable `modelSelection` projection's
		* `next` (then `lastUsed`), falling back to the directory default — the same
		* precedence the official picker uses.
		*
		* Only the pre-0.3 generations need this: their catalog is session-independent.
		* @param ctx - the plugin context.
		* @param sessionId - the owning session.
		* @param value - the freshly loaded directory value.
		* @returns the effective selection, or null when nothing is known.
		*/
		function currentSelectionOf(ctx, sessionId, value) {
			try {
				const projected = (ctx.get("sessions")?.binding?.(sessionId)?.session?.projections?.faceOf?.("modelSelection"))?.getSnapshot?.();
				const picked = projected?.next ?? projected?.lastUsed;
				if (picked !== void 0 && picked !== null) return picked;
			} catch (error) {
				console.warn("[effort-slider] projection read failed:", error);
			}
			return value.current ?? value.default ?? null;
		}
		/**
		* Load the per-session model directory once per surface mount.
		* @param api - the resolved verbs, or undefined when the host offers none.
		* @param ctx - the plugin context.
		* @param sessionId - the owning session.
		* @returns the directory, or null while it is unavailable.
		*/
		function useEffortDirectory(api, ctx, sessionId) {
			const [directory, setDirectory] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				let alive = true;
				setDirectory(null);
				if (api === void 0) return () => {
					alive = false;
				};
				api.models({ sessionId }).then((response) => {
					const { ok, value, error } = carrierOf(response);
					console.log("[effort-slider] models:", api.mode, ok ? `ok groups=${value?.groups?.length} current=${JSON.stringify(value?.current ?? value?.default)}` : `fail ${error?.code}: ${error?.message}`);
					if (alive && ok && value !== void 0) setDirectory({
						groups: value.groups ?? [],
						current: value.current ?? currentSelectionOf(ctx, sessionId, value)
					});
				}).catch((error) => {
					console.warn("[effort-slider] models threw:", error);
				});
				return () => {
					alive = false;
				};
			}, [
				api,
				ctx,
				sessionId
			]);
			return directory;
		}
		// src/client/effort/styles.ts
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
		const EFFORT_CSS = `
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
`;
		/** One class name in this plugin's own namespace. */
		function efs(name) {
			return `efs-${name}`;
		}
		// src/client/effort/shaders.ts
		/** WebGL2 fire shaders (ported from the reference effort-card demo). */
		const VERT = `#version 300 es
  layout(location=0) in vec2 a_pos;
  out vec2 v_uv;
  void main(){ v_uv=a_pos*0.5+0.5; gl_Position=vec4(a_pos,0.0,1.0); }
`;
		const FRAG_SIM = `#version 300 es
  precision highp float;
  in vec2 v_uv; out vec4 fc;
  uniform float u_time, u_slider, u_elapsed, u_style;
  uniform sampler2D u_back;
  float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  void main(){
    vec2 uv=v_uv;
    vec2 g=uv*vec2(72.0,6.0);
    vec2 id=floor(g);
    vec2 cf=fract(g);
    float h=hash(id);
    vec2 ap=abs(cf-0.5);
    float cell=smoothstep(0.34,0.22,max(ap.x*0.9,ap.y));
    vec3 prev=texture(u_back,uv).rgb;
    float fade_mask = smoothstep(0.0, 0.4, uv.x);
    vec3 decay = prev * 0.90 * fade_mask;
    float intensity = smoothstep(0.0, 0.2, u_slider) * mix(0.08, 1.0, pow(u_slider, 0.55));
    float t=u_time;
    float cellDelay = h * 1.2;
    float cellAge   = max(u_elapsed - cellDelay, 0.0);
    float ignited   = step(0.001, cellAge);
    float cellSpd   = 0.85 + h * 0.30;
    float eased = 1.0 - pow(1.0 - clamp(cellAge / 2.5, 0.0, 1.0), 3.0);
    float dist  = eased * u_slider * cellSpd * ignited;
    float cellOff = (h - 0.5) * 0.05;
    float front   = max(u_slider - dist - cellOff, 0.02);
    float tail    = max(u_slider - front, 0.001);
    float inZ   = step(front - 0.003, uv.x) * step(uv.x, u_slider + 0.003);
    float dn    = clamp(max(u_slider - uv.x, 0.0) / tail, 0.0, 1.0);
    float bright = pow(1.0 - dn, 0.65);
    bright = max(bright, 0.04 * ignited) * inZ;
    bright *= 1.0 - smoothstep(0.94, 1.05, dn);
    float es = mix(0.15, 0.5, min(u_elapsed / 1.0, 1.0));
    float vy = abs(uv.y - 0.5) * 2.0;
    float vf = pow(max(1.0 - vy * vy * 0.45, 0.0), 0.75);
    float ts = mix(0.85, 1.0, min(u_elapsed / 1.5, 1.0));
    float f1 = sin(uv.x * 30.0 + t * 15.0 * ts + h * 6.28);
    float f2 = sin(uv.x * 17.0 + t * 8.0 * ts + h * 3.14);
    float f3 = sin(uv.x * 52.0 + t * 25.0 * ts + h * 10.0);
    float flame = smoothstep(0.08, 0.92, (f1 + f2 * 0.5 + f3 * 0.25) * 0.35 + 0.5);
    float r1 = sin(dn * 16.0 - t * 5.0 * ts + h * 3.0);
    float r2 = sin(dn * 8.0 - t * 2.5 * ts + h * 5.0);
    float rhythm = smoothstep(-0.15, 0.55, r1) * (r2 * 0.5 + 0.5);
    rhythm = pow(max(rhythm, 0.0), 1.2);
    float avgSpd = dist / max(cellAge, 0.001);
    float age    = max(cellAge - max(u_slider - uv.x, 0.0) / max(avgSpd, 0.001), 0.0);
    float flash  = step(0.0, age) * exp(-age * 3.2);
    float sp  = fract(t * (0.38 + h * 0.15) + h * 7.0);
    float sX  = u_slider - sp * tail;
    float sY  = 0.5 + sin(sp * 11.0 + h * 6.28) * 0.28;
    float spark = smoothstep(0.014, 0.0, abs(uv.x - sX))
                * smoothstep(0.18, 0.0, abs(uv.y - sY))
                * (1.0 - sp) * (1.0 - sp) * es;
    float energy = bright * vf * (flame * 0.42 + rhythm * 0.38)
                 + flash * bright * vf * 0.55
                 + spark * (0.7 + u_style * 0.7) * inZ;
    energy *= es * intensity;
    float edgeBase = exp(-pow((uv.x - front) * 18.0, 2.0));
    float ef1 = sin(uv.x * 45.0 + t * 20.0 * ts + h * 6.28) * 0.5 + 0.5;
    float ef2 = sin(uv.x * 28.0 + t * 11.0 * ts + h * 3.14) * 0.5 + 0.5;
    float edge = edgeBase * (0.25 + ef1 * ef2 * 1.5) * 1.6 * intensity * es;
    float leadD    = front - uv.x;
    float leadZone = smoothstep(0.07, 0.0, leadD) * step(0.0, leadD) * vf;
    float h2       = hash(id + vec2(99.0, 33.0));
    float leadF    = sin(leadD * 100.0 + t * 20.0 * ts + h2 * 6.28) * 0.5 + 0.5;
    float leadSpark = leadZone * step(0.6, h2) * leadF * intensity * es * 0.5;
    float total = energy + edge + leadSpark;
    // u_style 0 = 紫色（Flash），1 = 金色（Pro）。整条火苗的色相、亮度与
    // 滑块处的光晕都随之切换。
    vec3 ember = mix(vec3(0.28, 0.10, 0.58), vec3(0.62, 0.18, 0.02), u_style);
    vec3 wpur  = mix(vec3(0.62, 0.32, 1.0), vec3(1.00, 0.60, 0.10), u_style);
    vec3 wht   = vec3(1.0, 0.96, 0.99);
    vec3 cyan  = vec3(0.18, 0.76, 1.0);
    float temp = 1.0 - dn;
    vec3 col   = mix(ember, wpur, temp);
    col        = mix(col, wht, pow(temp, 4.5));
    col       *= total * (1.0 + u_style * 0.45);
    float rim  = u_style * exp(-pow((uv.x - u_slider) * 5.0, 2.0)) * vf * intensity * es;
    col += cyan * rim * 0.30;
    float pulse = sin(t * 2.8) * 0.15 + 1.0;
    float core  = exp(-pow((uv.x - u_slider) * 16.0, 2.0));
    col += wht * core * 2.2 * pulse * intensity * es * (1.0 + u_style * 0.6);
    col += wpur * exp(-pow((uv.x - u_slider) * 3.5, 2.0)) * 0.12 * intensity * es;
    col *= cell;
    col *= fade_mask;
    fc = vec4(min(decay + col, vec3(1.5)), 1.0);
  }
`;
		const FRAG_BLUR = `#version 300 es
  precision highp float;
  in vec2 v_uv; out vec4 fc;
  uniform sampler2D u_tex;
  uniform vec2 u_dir, u_res;
  uniform float u_ext;
  vec3 s(vec2 uv){
    vec3 c=texture(u_tex,uv).rgb;
    return u_ext>0.5 && dot(c,vec3(0.2126,0.7152,0.0722))<0.3 ? vec3(0.0) : c;
  }
  void main(){
    vec2 o=u_dir*1.8/u_res;
    vec3 r=s(v_uv)*0.227027;
    r+=s(v_uv+o)*0.194595;    r+=s(v_uv-o)*0.194595;
    r+=s(v_uv+o*2.0)*0.121622;r+=s(v_uv-o*2.0)*0.121622;
    r+=s(v_uv+o*3.0)*0.054054;r+=s(v_uv-o*3.0)*0.054054;
    fc=vec4(r,1.0);
  }
`;
		const FRAG_COMP = `#version 300 es
  precision highp float;
  in vec2 v_uv; out vec4 fc;
  uniform sampler2D u_scene, u_glow;
  void main(){
    vec3 s=texture(u_scene,v_uv).rgb;
    vec3 g=texture(u_glow,v_uv).rgb;
    fc=vec4(1.0-exp(-(s+g*1.2+s*g*0.35)*1.15),1.0);
  }
`;
		// src/client/effort/useWebglFire.ts
		/**
		* WebGL2 fire effect for the effort slider track (ported from the reference
		* effort-card demo): a three-pass simulation (ignition -> blur -> composite)
		* whose front edge follows the slider value. React adaptation: the slider and
		* active flags are read through refs that render keeps fresh, so the effect
		* runs a single mount-time loop without re-initialising on value changes.
		*/
		/**
		* Start the fire loop on the given canvas.
		* @param canvasRef - the track canvas.
		* @param getSlider - returns the current slider position in 0..1.
		* @param getActive - whether the fire should burn (panel open).
		* @param getStyle - returns the palette bias: 0 purple (Flash), 1 gold (Pro).
		*/
		function useWebglFire(canvasRef, getSlider, getActive, getStyle) {
			const sliderRef = (0, react.useRef)(0);
			const activeRef = (0, react.useRef)(false);
			const styleRef = (0, react.useRef)(0);
			sliderRef.current = getSlider();
			activeRef.current = getActive();
			styleRef.current = (getStyle ?? (() => 0))();
			const ensureLoopRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				const canvasOrNull = canvasRef.current;
				if (canvasOrNull === null) {
					console.warn("[effort-slider] fire: canvas not found");
					return;
				}
				const canvas = canvasOrNull;
				const glOrNull = canvas.getContext("webgl2", {
					preserveDrawingBuffer: false,
					antialias: false
				});
				if (glOrNull === null) {
					console.warn("[effort-slider] fire: webgl2 context unavailable (browser GPU/hardware acceleration off?)");
					return;
				}
				const gl = glOrNull;
				let rafId = null;
				let resizeObserver = null;
				let resizeDebounce;
				let loopRunning = false;
				let idleFrames = 0;
				let startTime = null;
				let springValue = .7;
				let springVelocity = 0;
				let lastSpringTime = 0;
				const MAX_IDLE = 180;
				const SPRING_STIFFNESS = 7;
				const SPRING_DAMP = .55;
				let simProg = null;
				let blurProg = null;
				let compProg = null;
				let vao = null;
				let vbo = null;
				let programsReady = false;
				let simA = null;
				let simB = null;
				let blurH = null;
				let blurV = null;
				const U = {};
				const onContextLost = (e) => e.preventDefault();
				const onContextRestored = () => {
					programsReady = false;
					compilePrograms();
					if (programsReady) {
						resize();
						if (sliderRef.current > 0) ensureLoop();
					}
				};
				function compileShader(type, src) {
					const sh = gl.createShader(type);
					if (sh === null) return null;
					gl.shaderSource(sh, src);
					gl.compileShader(sh);
					if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
						gl.deleteShader(sh);
						return null;
					}
					return sh;
				}
				function linkProgram(vsSrc, fsSrc) {
					const v = compileShader(gl.VERTEX_SHADER, vsSrc);
					const f = compileShader(gl.FRAGMENT_SHADER, fsSrc);
					if (v === null || f === null) return null;
					const p = gl.createProgram();
					if (p === null) return null;
					gl.attachShader(p, v);
					gl.attachShader(p, f);
					gl.bindAttribLocation(p, 0, "a_pos");
					gl.linkProgram(p);
					gl.deleteShader(v);
					gl.deleteShader(f);
					if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
					return p;
				}
				function compilePrograms() {
					simProg = linkProgram(VERT, FRAG_SIM);
					blurProg = linkProgram(VERT, FRAG_BLUR);
					compProg = linkProgram(VERT, FRAG_COMP);
					if (simProg === null || blurProg === null || compProg === null) return;
					vao = gl.createVertexArray();
					gl.bindVertexArray(vao);
					vbo = gl.createBuffer();
					gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
					gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
						-1,
						-1,
						1,
						-1,
						-1,
						1,
						-1,
						1,
						1,
						-1,
						1,
						1
					]), gl.STATIC_DRAW);
					gl.enableVertexAttribArray(0);
					gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
					U.simTime = gl.getUniformLocation(simProg, "u_time");
					U.simSlider = gl.getUniformLocation(simProg, "u_slider");
					U.simElapsed = gl.getUniformLocation(simProg, "u_elapsed");
					U.simStyle = gl.getUniformLocation(simProg, "u_style");
					U.simBack = gl.getUniformLocation(simProg, "u_back");
					U.blurDir = gl.getUniformLocation(blurProg, "u_dir");
					U.blurExt = gl.getUniformLocation(blurProg, "u_ext");
					U.blurTex = gl.getUniformLocation(blurProg, "u_tex");
					U.blurRes = gl.getUniformLocation(blurProg, "u_res");
					U.compScene = gl.getUniformLocation(compProg, "u_scene");
					U.compGlow = gl.getUniformLocation(compProg, "u_glow");
					programsReady = true;
				}
				function makeFBO() {
					const fbo = gl.createFramebuffer();
					const tex = gl.createTexture();
					if (fbo === null || tex === null) return null;
					gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
					gl.bindTexture(gl.TEXTURE_2D, tex);
					gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
					gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
					gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
					gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
					gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
					gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
					gl.clearColor(0, 0, 0, 1);
					gl.clear(gl.COLOR_BUFFER_BIT);
					return {
						fbo,
						tex
					};
				}
				function createFBOs() {
					simA = makeFBO();
					simB = makeFBO();
					blurH = makeFBO();
					blurV = makeFBO();
				}
				function destroyFBO(entry) {
					if (entry === null) return;
					gl.deleteFramebuffer(entry.fbo);
					gl.deleteTexture(entry.tex);
				}
				function destroyFBOs() {
					destroyFBO(simA);
					simA = null;
					destroyFBO(simB);
					simB = null;
					destroyFBO(blurH);
					blurH = null;
					destroyFBO(blurV);
					blurV = null;
				}
				function destroyPrograms() {
					if (simProg !== null) gl.deleteProgram(simProg);
					if (blurProg !== null) gl.deleteProgram(blurProg);
					if (compProg !== null) gl.deleteProgram(compProg);
					if (vao !== null) gl.deleteVertexArray(vao);
					if (vbo !== null) gl.deleteBuffer(vbo);
					simProg = blurProg = compProg = null;
					vao = null;
					vbo = null;
					programsReady = false;
				}
				function resize() {
					const rect = canvas.getBoundingClientRect();
					const w = rect.width || canvas.clientWidth || 132;
					const h = rect.height || canvas.clientHeight || 30;
					if (!w || !h) return;
					const dpr = window.devicePixelRatio || 1;
					canvas.width = Math.round(w * dpr);
					canvas.height = Math.round(h * dpr);
					destroyFBOs();
					createFBOs();
				}
				function ensureLoop() {
					if (simA === null || simB === null) {
						resize();
						if (simA === null || simB === null) return;
					}
					if (loopRunning) {
						idleFrames = 0;
						return;
					}
					loopRunning = true;
					idleFrames = 0;
					startTime = performance.now();
					lastSpringTime = performance.now();
					springValue = sliderRef.current;
					springVelocity = 0;
					gl.bindFramebuffer(gl.FRAMEBUFFER, simA.fbo);
					gl.clear(gl.COLOR_BUFFER_BIT);
					gl.bindFramebuffer(gl.FRAMEBUFFER, simB.fbo);
					gl.clear(gl.COLOR_BUFFER_BIT);
					rafId = requestAnimationFrame(render);
				}
				ensureLoopRef.current = ensureLoop;
				function renderFrame(t) {
					const now = performance.now();
					const dt = Math.min((now - lastSpringTime) / 1e3, .05);
					lastSpringTime = now;
					const target = sliderRef.current;
					if (springValue < target) {
						const force = (target - springValue) * SPRING_STIFFNESS;
						springVelocity += force * dt;
						springVelocity *= 1 - SPRING_DAMP * dt * 6;
						springValue += springVelocity * dt;
						if (springValue > target) {
							springValue = target;
							springVelocity = 0;
						}
					} else {
						springValue = target;
						springVelocity = 0;
					}
					if (sliderRef.current <= 0 && !activeRef.current) {
						if (++idleFrames > MAX_IDLE) {
							loopRunning = false;
							rafId = null;
							return;
						}
						return;
					}
					idleFrames = 0;
					const elapsed = startTime !== null ? (now - startTime) / 1e3 : 0;
					gl.viewport(0, 0, canvas.width, canvas.height);
					if (simB !== null && simProg !== null && blurProg !== null && compProg !== null && blurH !== null && blurV !== null && simA !== null) {
						gl.bindFramebuffer(gl.FRAMEBUFFER, simB.fbo);
						gl.useProgram(simProg);
						gl.uniform1f(U.simTime, t * .001);
						gl.uniform1f(U.simSlider, springValue);
						gl.uniform1f(U.simElapsed, elapsed);
						gl.uniform1f(U.simStyle, styleRef.current);
						gl.activeTexture(gl.TEXTURE0);
						gl.bindTexture(gl.TEXTURE_2D, simA.tex);
						gl.uniform1i(U.simBack, 0);
						gl.drawArrays(gl.TRIANGLES, 0, 6);
						gl.useProgram(blurProg);
						gl.uniform2f(U.blurRes, canvas.width, canvas.height);
						gl.bindFramebuffer(gl.FRAMEBUFFER, blurH.fbo);
						gl.uniform2f(U.blurDir, 1, 0);
						gl.uniform1f(U.blurExt, 1);
						gl.bindTexture(gl.TEXTURE_2D, simB.tex);
						gl.uniform1i(U.blurTex, 0);
						gl.drawArrays(gl.TRIANGLES, 0, 6);
						gl.bindFramebuffer(gl.FRAMEBUFFER, blurV.fbo);
						gl.uniform2f(U.blurDir, 0, 1);
						gl.uniform1f(U.blurExt, 0);
						gl.bindTexture(gl.TEXTURE_2D, blurH.tex);
						gl.drawArrays(gl.TRIANGLES, 0, 6);
						gl.bindFramebuffer(gl.FRAMEBUFFER, null);
						gl.useProgram(compProg);
						gl.activeTexture(gl.TEXTURE0);
						gl.bindTexture(gl.TEXTURE_2D, simB.tex);
						gl.uniform1i(U.compScene, 0);
						gl.activeTexture(gl.TEXTURE1);
						gl.bindTexture(gl.TEXTURE_2D, blurV.tex);
						gl.uniform1i(U.compGlow, 1);
						gl.drawArrays(gl.TRIANGLES, 0, 6);
						const tmp = simA;
						simA = simB;
						simB = tmp;
					}
				}
				function render(t) {
					renderFrame(t);
					if (loopRunning) rafId = requestAnimationFrame(render);
				}
				canvas.addEventListener("webglcontextlost", onContextLost);
				canvas.addEventListener("webglcontextrestored", onContextRestored);
				compilePrograms();
				if (programsReady) {
					console.log(`[effort-slider] fire: gl ready (canvas ${canvas.clientWidth}x${canvas.clientHeight})`);
					resizeObserver = new ResizeObserver(() => {
						window.clearTimeout(resizeDebounce);
						resizeDebounce = window.setTimeout(resize, 80);
					});
					resizeObserver.observe(canvas);
					resize();
					console.log(`[effort-slider] fire: buffer ${canvas.width}x${canvas.height}`);
					if (sliderRef.current > 0) ensureLoop();
					else console.warn("[effort-slider] fire: skipped start, slider=0");
				} else console.warn("[effort-slider] fire: shader/program compile failed");
				return () => {
					if (rafId !== null) cancelAnimationFrame(rafId);
					resizeObserver?.disconnect();
					window.clearTimeout(resizeDebounce);
					loopRunning = false;
					destroyFBOs();
					destroyPrograms();
					canvas.removeEventListener("webglcontextlost", onContextLost);
					canvas.removeEventListener("webglcontextrestored", onContextRestored);
					ensureLoopRef.current = null;
				};
			}, [canvasRef]);
			(0, react.useEffect)(() => {
				if (sliderRef.current > 0) ensureLoopRef.current?.();
			});
		}
		// src/client/effort/InlineEffortSection.tsx
		/**
		* inline reasoning-effort slider.
		*
		* Injected at the bottom of the official model menu: the same glow card, WebGL
		* fire track, glowing thumb and drag point-light as {@link EffortPanel}, sized
		* to sit under the model list. The official「推理等级」row is hidden only once
		* this surface reports a usable directory, so a host that offers neither API
		* keeps the stock control instead of losing both.
		*/
		/**
		* The inline effort card.
		* @param props - session, verbs, context and the ready notification.
		*/
		function InlineEffortSection(props) {
			const { sessionId, api, ctx, onUsable } = props;
			const directory = useEffortDirectory(api, ctx, sessionId);
			const [dragging, setDragging] = (0, react.useState)(false);
			const [rawValue, setRawValue] = (0, react.useState)(0);
			const disabled = directory === null;
			const rawCurrent = directory?.current ?? null;
			const fallback = directory !== null && directory.groups.length > 0 && directory.groups[0].models.length > 0 ? {
				provider: directory.groups[0].id,
				model: directory.groups[0].models[0].id
			} : null;
			const current = rawCurrent ?? fallback;
			const model = (current === null ? void 0 : directory?.groups.find((entry) => entry.id === current.provider))?.models.find((entry) => entry.id === current?.model);
			const efforts = model?.reasoning?.efforts ?? [];
			const usable = !disabled && current !== null && efforts.length >= 2;
			const currentEffortId = current?.reasoningEffort ?? model?.reasoning?.defaultEffort;
			const rawIndex = currentEffortId === void 0 ? -1 : efforts.findIndex((level) => level.id === currentEffortId);
			const step100 = efforts.length > 1 ? 100 / (efforts.length - 1) : 100;
			const initialRaw = usable && rawIndex >= 0 ? rawIndex * step100 : 0;
			(0, react.useEffect)(() => {
				setRawValue(initialRaw);
				setDragging(false);
			}, [directory]);
			(0, react.useEffect)(() => {
				if (usable) onUsable();
			}, [usable, onUsable]);
			const displayIndex = usable ? Math.round(rawValue / step100) : 0;
			const level = efforts[displayIndex];
			const slider100 = usable ? rawValue : 0;
			const slider01 = usable ? .15 + rawValue / 100 * .85 : 0;
			const isPro = /pro/i.test(current?.model ?? "");
			const fireRef = (0, react.useRef)(null);
			useWebglFire(fireRef, () => slider01, () => true, () => isPro ? 1 : 0);
			const maskP = Math.max(slider100 - 1.5, 0);
			const maskFade = Math.min(slider100 + 1.5, 100);
			const fireStyle = usable ? {
				maskImage: `linear-gradient(to right, black 0%, black ${maskP}%, transparent ${maskFade}%)`,
				WebkitMaskImage: `linear-gradient(to right, black 0%, black ${maskP}%, transparent ${maskFade}%)`,
				opacity: 1
			} : { opacity: 0 };
			const pointLightStyle = {
				left: `${slider100}%`,
				top: "50%"
			};
			const proPointLightStyle = isPro ? {
				...pointLightStyle,
				background: "radial-gradient(circle, rgba(255, 192, 90, 0.25) 0%, rgba(255, 176, 58, 0.09) 30%, rgba(255, 176, 58, 0.03) 55%, transparent 70%)"
			} : pointLightStyle;
			/** 写入当前档位到会话（供拖动中节流调用）。 */
			const writeEffort = (v) => {
				if (!usable || current === null) return;
				const idx = Math.round(v / step100);
				const effort = efforts[idx];
				if (effort === void 0) return;
				api.selectModel({
					sessionId,
					provider: current.provider,
					model: current.model,
					reasoningEffort: effort.id
				}).then((response) => {
					const { ok, error } = carrierOf(response);
					if (!ok) console.warn("[effort-slider] selectModel failed:", error?.code, error?.message);
				}).catch(() => {});
			};
			const lastWriteRef = (0, react.useRef)(0);
			const onInput = (event) => {
				if (!usable) return;
				const v = Number(event.target.value);
				setRawValue(v);
				const now = performance.now();
				if (now - lastWriteRef.current >= 16) {
					lastWriteRef.current = now;
					writeEffort(v);
				}
			};
			/** 松手/失焦/键盘结束时吸附到最近档位并补发一次确认。 */
			const commit = (event) => {
				if (!usable) return;
				const v = Number(event.target.value);
				const idx = Math.round(v / step100);
				setRawValue(idx * step100);
				setDragging(false);
				writeEffort(v);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-effort-inline": "true",
				style: {
					display: "flex",
					flexDirection: "column",
					gap: "6px",
					padding: "10px 12px 8px",
					borderTop: "1px solid var(--dsw-alias-border-l2,#2a3350)"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: EFFORT_CSS }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "8px"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								fontSize: "12px",
								fontWeight: 600,
								letterSpacing: ".02em",
								color: "var(--dsw-alias-label-secondary,#9aa4c0)"
							},
							children: "推理等级"
						}), usable && level !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: `${efs("status")} ${efs(`level${displayIndex}`)} ${displayIndex === efforts.length - 1 ? efs("statusGlow") : ""}`,
							children: level.name
						}, level.name) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: efs("status"),
							children: "—"
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { style: {
						borderBottom: "1px dashed var(--dsw-alias-border-l2,#2a3350)",
						margin: "1px 0 4px"
					} }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: efs("levelLabels"),
						children: efforts.map((entry, labelIndex) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: `${efs("levelLabel")}${labelIndex === displayIndex ? ` ${efs("levelLabelActive")}` : ""}`,
							style: { left: `${10 + labelIndex / Math.max(efforts.length - 1, 1) * 80}%` },
							children: labelIndex === 0 ? "Off" : labelIndex === efforts.length - 1 ? "Max" : entry.name
						}, entry.id))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: efs("trackWrapper"),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: efs("trackBg") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: efs("dotsLayer"),
								children: efforts.map((_, dotIndex) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: `${efs("dot")}${dotIndex === displayIndex ? ` ${efs("dotActive")}` : ""}`,
									style: { left: `${10 + dotIndex / Math.max(efforts.length - 1, 1) * 80}%` }
								}, dotIndex))
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("canvas", {
								ref: fireRef,
								className: efs("fire"),
								style: fireStyle
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: `${efs("pointLight")}${dragging ? ` ${efs("pointLightOn")}` : ""}`,
								style: proPointLightStyle
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "range",
								min: 0,
								max: 100,
								step: 1,
								value: usable ? rawValue : 0,
								disabled: !usable,
								className: `${efs("range")}${dragging ? ` ${efs("rangeGlow")}` : ""}`,
								onInput,
								onPointerDown: () => setDragging(true),
								onPointerUp: commit,
								onPointerLeave: () => setDragging(false),
								onBlur: commit
							})
						]
					}),
					!usable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: efs("emptyOverlay"),
						children: disabled ? "模型目录加载中…" : "当前模型不提供多档推理等级"
					})
				]
			});
		}
		// src/client/index.ts
		/**
		* Hard dependencies only: the services every supported client (0.1.5 through
		* 0.3.x) provides. Anything newer — `remote.models`, `modelDirectories` — and
		* the retired `connection` are opened as OPTIONAL child injections inside
		* `createEffortHost`, because a hard `inject` on a service a host lacks parks
		* the plugin forever and the slider would silently vanish.
		*
		* The remote namespaces are themselves service keys: `remote` and
		* `remote.session` must both be declared here, or reading `.session` throws
		* `cannot get property "remote.session" without inject`.
		*/
		const inject = [
			"sessions",
			"remote",
			"remote.session",
			"uiSession"
		];
		/**
		* 当前会话 id，按宿主代次取。
		*
		* 0.1.7 起 `sessions.list` 的快照不再带 `current`（改成 `ids` + `byId`），当前会话
		* 改由 `ctx.uiSession.adapter.current` 这个绑定源给出，键名是 `key`。更早的宿主只有
		* 旧字段，所以两代都试一遍；都拿不到就返回 undefined，调用方保留官方入口。
		* @param ctx - 插件上下文。
		* @returns 当前会话 id，或 undefined。
		*/
		function currentSessionId(ctx) {
			try {
				const key = ctx.get("uiSession")?.adapter?.current?.getSnapshot?.()?.key;
				if (typeof key === "string" && key !== "") return key;
			} catch (error) {
				console.warn("[effort-slider] uiSession read failed:", error);
			}
			try {
				const current = ctx.get("sessions")?.list?.getSnapshot?.()?.current;
				if (typeof current === "string" && current !== "") return current;
			} catch (error) {
				console.warn("[effort-slider] session list read failed:", error);
			}
		}
		/**
		* 注册滑块：监听模型菜单出现，注入滑块区。
		* @param ctx - 客户端根上下文。
		*/
		function apply(ctx) {
			const body = document.body;
			const inlineRoots = /* @__PURE__ */ new Set();
			const host = createEffortHost(ctx);
			/** 这个菜单是不是官方模型菜单的**根面板**（同时有「模型」和「推理等级」两行）。 */
			const isModelRootPane = (menu) => {
				for (const cell of menu.querySelectorAll("button[role=\"menuitem\"]")) {
					const text = (cell.textContent ?? "").trim();
					if (text.startsWith("推理等级") || text.startsWith("Effort")) return true;
				}
				return false;
			};
			/** 隐藏官方「推理等级」入口 cell（二级菜单），仅在滑块确认可用后调用。 */
			const hideOfficialEffortCells = (menu) => {
				for (const cell of menu.querySelectorAll("button[role=\"menuitem\"]")) {
					const text = (cell.textContent ?? "").trim();
					if (text.startsWith("推理等级") || text.startsWith("Effort")) cell.style.display = "none";
				}
			};
			/**
			* 让官方模型卡按「含滑块区」的新高度重新落位。官方在 useLayoutEffect 里用
			* menu.offsetHeight 量好位置，而滑块区是 MutationObserver 事后挂进 DOM 的，
			* 那次测量看不到它 —— 卡片会按旧高度落位、底部溢出。官方监听 window resize
			* 重算，这里派发一次人工 resize 即可（同帧再补一帧，等 React 渲染完）。
			*/
			const nudgeMenuPlacement = () => {
				const fire = () => {
					try {
						window.dispatchEvent(new Event("resize"));
					} catch {}
				};
				fire();
				try {
					requestAnimationFrame(fire);
				} catch {}
			};
			/** 往一个模型菜单里注入滑块区（已注入则只补隐藏官方入口）。 */
			const mountInlineEffort = (menu) => {
				const existing = menu.querySelector("[data-effort-inline]");
				if (existing !== null) {
					if (existing.dataset.effortInline === "usable") hideOfficialEffortCells(menu);
					return;
				}
				const sessionId = currentSessionId(ctx);
				if (sessionId === void 0) return;
				const api = host.resolve(sessionId);
				if (api === void 0) {
					console.warn("[effort-slider] no model directory API on this client; host mode:", host.mode() ?? "none");
					return;
				}
				console.log("[effort-slider] host mode:", api.mode);
				const container = document.createElement("div");
				container.dataset.effortInline = "";
				menu.appendChild(container);
				nudgeMenuPlacement();
				const root = (0, react_dom_client.createRoot)(container);
				root.render((0, react.createElement)(InlineEffortSection, {
					sessionId,
					api,
					ctx,
					onUsable: () => {
						container.dataset.effortInline = "usable";
						hideOfficialEffortCells(menu);
						nudgeMenuPlacement();
					}
				}));
				inlineRoots.add(root);
			};
			const observer = new MutationObserver(() => {
				for (const menu of document.querySelectorAll("[role=\"menu\"], [data-model-menu]")) {
					if (!menu.hasAttribute("aria-busy") && !menu.hasAttribute("data-model-menu")) continue;
					if (!(menu.querySelector("[data-effort-inline]") !== null) && !isModelRootPane(menu)) continue;
					mountInlineEffort(menu);
				}
			});
			observer.observe(body, {
				childList: true,
				subtree: true
			});
			ctx.effect(() => () => {
				observer.disconnect();
				for (const root of inlineRoots) root.unmount();
				inlineRoots.clear();
				for (const el of document.querySelectorAll("[data-effort-inline]")) el.remove();
			}, "ui-effort-slider: inline reasoning slider");
		}
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map
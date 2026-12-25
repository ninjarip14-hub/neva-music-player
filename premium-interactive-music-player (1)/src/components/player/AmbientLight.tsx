"use client";
import { useEffect, useRef } from "react";
import { motionAllowed } from "@/lib/hooks";
import { light, stepLight } from "@/lib/theme/light";

const VERTEX = "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";

/** Three soft lights around the cover. The grain hides banding in the dark gradients. */
const FRAGMENT = `
precision highp float;
const float CEILING = .085;
uniform vec2 uSize, uLamp;
uniform vec3 uBg, uA, uB, uC;
uniform float uTime, uLevel, uGlow;

float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float spot(vec2 p, vec2 at, float k) { vec2 d = p - at; return exp(-dot(d, d) * k); }

void main() {
  float wide = uSize.x / uSize.y;
  vec2 p = vec2((gl_FragCoord.x / uSize.x - .5) * wide, gl_FragCoord.y / uSize.y - .5);
  vec2 lamp = vec2((uLamp.x - .5) * wide, uLamp.y - .5);
  float t = uTime;

  float a = spot(p, lamp + .12 * vec2(sin(t * .17), cos(t * .13)), 2.3) * (.86 + .4 * uLevel);
  float b = spot(p, lamp + vec2(-.78 + .16 * sin(t * .11 + 1.), .42 + .12 * cos(t * .16)), 1.7) * .85;
  float c = spot(p, lamp + vec2(.34 + .14 * cos(t * .12 + 2.), -.55 + .12 * sin(t * .15)), 2.6) * .8;

  vec3 color = 1. - (1. - uBg) * (1. - uA * a * uGlow) * (1. - uB * b * uGlow) * (1. - uC * c * uGlow);
  // Whatever the cover, the room never gets brighter than text can be read on.
  float y = dot(color * color, vec3(.2126, .7152, .0722));
  color *= sqrt(CEILING * (1. - exp(-y / CEILING)) / max(y, .0001));
  color += (grain(gl_FragCoord.xy) - .5) * 2. / 255.;
  gl_FragColor = vec4(color, 1.);
}`;

function compile(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

export default function AmbientLight() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    const program = gl && compile(gl);
    if (!gl || !program) {
      canvas.hidden = true; // the CSS gradient underneath takes over
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const at = {
      size: u("uSize"), lamp: u("uLamp"), bg: u("uBg"), a: u("uA"), b: u("uB"), c: u("uC"),
      time: u("uTime"), level: u("uLevel"), glow: u("uGlow"),
    };

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let frame = 0;
    let drawn = 0;
    let clock = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - drawn < 30) return; // this light moves slowly; 30 fps is plenty
      stepLight(now);
      if (motionAllowed()) clock += Math.min(0.1, (now - drawn) / 1000);
      drawn = now;
      gl.uniform2f(at.size, canvas.width, canvas.height);
      gl.uniform2f(at.lamp, light.lamp[0], light.lamp[1]);
      gl.uniform3fv(at.bg, light.now.bg);
      gl.uniform3fv(at.a, light.now.l1);
      gl.uniform3fv(at.b, light.now.l2);
      gl.uniform3fv(at.c, light.now.l3);
      gl.uniform1f(at.time, clock);
      gl.uniform1f(at.level, light.level);
      gl.uniform1f(at.glow, light.glow * 1.25);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    frame = requestAnimationFrame(tick);

    const onLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      canvas.hidden = true;
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, []);

  return (
    <div className="ambient" aria-hidden>
      <canvas ref={canvasRef} />
    </div>
  );
}

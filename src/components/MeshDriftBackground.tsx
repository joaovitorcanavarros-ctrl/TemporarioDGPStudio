import { memo, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Streamlined mesh drift shader: preserves the exact 4-color midnight/indigo/violet
// palette, drift motion, contrast/saturation/brightness, vignette, and film grain
// without unused noise/OKLab/cursor branches or redundant 5-tap blur passes.
const FRAGMENT_SHADER_SOURCE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[4];
uniform vec3 u_scene; // resolution.xy, time

float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 res = u_scene.xy;
  float t = u_scene.z;
  vec2 screenUv = gl_FragCoord.xy / res;
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);

  p = p * 1.26 + vec2(-0.11, 0.16) + 0.18 * vec2(sin(t * 0.31), cos(t * 0.23));

  const float seed = 1265.0;
  const float radius = 0.5725; // 0.45 + 0.35 * 0.35

  vec3 acc = u_colors[0] * 0.15;
  float total = 0.15;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 c = vec2(
      sin(t * (0.21 + fi * 0.071) + fi * 2.4 + seed),
      cos(t * (0.17 + fi * 0.093) + fi * 1.7)
    ) * radius;
    vec2 d = p - c;
    float w = exp(-dot(d, d) * 6.0);
    acc += u_colors[i] * w;
    total += w;
  }

  vec3 col = acc / total;

  // Contrast (1.06), saturation (0.94), brightness (-0.035)
  col = (col - 0.5) * 1.06 + 0.5;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 0.94) - 0.035;

  // Vignette (0.58)
  float vd = length(screenUv - 0.5) * 1.41421356;
  col *= 1.0 - 0.58 * smoothstep(0.35, 1.0, vd);

  // Subtle film grain (0.034)
  col += (grainHash(gl_FragCoord.xy + vec2(21505.0, 39215.0)) - 0.5) * 0.034;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Azul meia-noite (#050916), Azul escuro (#0B1A3D), Roxo escuro (#2B1652), Lilás contido (#563F8F)
const U_COLORS = new Float32Array([
  0.020, 0.035, 0.086,
  0.043, 0.102, 0.239,
  0.169, 0.086, 0.322,
  0.337, 0.247, 0.561,
]);

const FULLSCREEN_TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3]);

// Soft gradient blobs look identical when bilinearly upscaled by the GPU while
// reducing fragment shader workload by >30x compared to Retina 2x DPR.
const RENDER_SCALE = 0.35;
const MAX_CANVAS_WIDTH = 640;
const MAX_CANVAS_HEIGHT = 360;
const FRAME_INTERVAL_MS = 1000 / 24;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("WebGL shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

interface MeshDriftBackgroundProps {
  className?: string;
}

const MeshDriftBackground = memo(function MeshDriftBackground({
  className,
}: MeshDriftBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const contextOptions: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    };

    const gl = (canvas.getContext("webgl", contextOptions) ||
      canvas.getContext("experimental-webgl", contextOptions)) as WebGLRenderingContext | null;
    if (!gl) return;

    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let program: WebGLProgram | null = null;
    let vertexShader: WebGLShader | null = null;
    let fragmentShader: WebGLShader | null = null;
    let positionBuffer: WebGLBuffer | null = null;

    let locColors: WebGLUniformLocation | null = null;
    let locScene: WebGLUniformLocation | null = null;

    let rafId: number | null = null;
    let lastDrawTime = 0;
    let lastTickTime: number | null = null;
    let elapsedSeconds = 0;
    let contextLost = false;
    let disposed = false;

    const destroyPipeline = () => {
      if (positionBuffer) {
        gl.deleteBuffer(positionBuffer);
        positionBuffer = null;
      }
      if (program) {
        gl.deleteProgram(program);
        program = null;
      }
      if (vertexShader) {
        gl.deleteShader(vertexShader);
        vertexShader = null;
      }
      if (fragmentShader) {
        gl.deleteShader(fragmentShader);
        fragmentShader = null;
      }
    };

    const initPipeline = (): boolean => {
      destroyPipeline();

      vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
      fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
      if (!vertexShader || !fragmentShader) {
        destroyPipeline();
        return false;
      }

      program = gl.createProgram();
      if (!program) {
        destroyPipeline();
        return false;
      }

      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error("WebGL program link error:", gl.getProgramInfoLog(program));
        destroyPipeline();
        return false;
      }

      gl.useProgram(program);

      positionBuffer = gl.createBuffer();
      if (!positionBuffer) {
        destroyPipeline();
        return false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRIANGLE, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      locColors =
        gl.getUniformLocation(program, "u_colors[0]") ??
        gl.getUniformLocation(program, "u_colors");
      locScene = gl.getUniformLocation(program, "u_scene");

      if (locColors) gl.uniform3fv(locColors, U_COLORS);

      return true;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(
        1,
        Math.min(MAX_CANVAS_WIDTH, Math.round(rect.width * RENDER_SCALE))
      );
      const height = Math.max(
        1,
        Math.min(MAX_CANVAS_HEIGHT, Math.round(rect.height * RENDER_SCALE))
      );
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (!contextLost) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const drawFrame = () => {
      if (disposed || contextLost || !program) return;
      gl.useProgram(program);
      if (locScene) {
        gl.uniform3f(locScene, canvas.width, canvas.height, elapsedSeconds * 0.75);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTickTime = null;
    };

    const tick = (now: number) => {
      if (disposed || contextLost || document.hidden || reducedMotionQuery?.matches) {
        stopLoop();
        return;
      }

      rafId = window.requestAnimationFrame(tick);

      if (now - lastDrawTime < FRAME_INTERVAL_MS) {
        return;
      }

      const dt =
        lastTickTime === null
          ? FRAME_INTERVAL_MS / 1000
          : Math.max(0, Math.min((now - lastTickTime) / 1000, 0.15));
      lastTickTime = now;
      lastDrawTime = now;
      elapsedSeconds += dt;

      drawFrame();
    };

    const startLoop = () => {
      if (disposed || contextLost || document.hidden || reducedMotionQuery?.matches) return;
      if (rafId === null) {
        lastTickTime = null;
        lastDrawTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleReducedMotionChange = () => {
      if (reducedMotionQuery?.matches) {
        stopLoop();
        drawFrame();
      } else {
        startLoop();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    };

    const handleContextRestored = () => {
      contextLost = false;
      if (initPipeline()) {
        resize();
        drawFrame();
        startLoop();
      }
    };

    if (!initPipeline()) return;
    resize();
    drawFrame();
    startLoop();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      drawFrame();
    });
    resizeObserver.observe(container);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    reducedMotionQuery?.addEventListener?.("change", handleReducedMotionChange);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery?.removeEventListener?.("change", handleReducedMotionChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      destroyPipeline();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#040814] transform-gpu",
        className
      )}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 block h-full w-full"
      />
    </div>
  );
});

export default MeshDriftBackground;

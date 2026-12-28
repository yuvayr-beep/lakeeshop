export interface CropBounds {
  uMin: number;
  vMin: number;
  uSize: number;
  vSize: number;
}

export interface ChromaKeyOptions {
  defaultCrop: CropBounds;
  similarity?: number;
  smoothness?: number;
  spill?: number;
  lumaWeight?: number;
  /** Optional normalized region (uMin, vMin, uMax, vMax) to ignore during crop & force transparent (e.g. corner watermark) */
  maskRect?: { uMin: number; vMin: number; uMax: number; vMax: number };
  padXRatio?: number;
  padTopRatio?: number;
  padBottomRatio?: number;
}

export interface SantaCartMotionState {
  active: boolean;
  x: number;
  width: number;
  height: number;
}

export const santaCartMotion: SantaCartMotionState = {
  active: false,
  x: 0,
  width: 0,
  height: 0,
};

const VERTEX_SHADER_SRC = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  uniform vec4 u_cropRect;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = u_cropRect.xy + a_texCoord * u_cropRect.zw;
  }
`;

// YCbCr + luminance-aware chroma-key with edge despill and optional corner mask
const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  uniform sampler2D u_texture;
  uniform vec3 u_keyColor;
  uniform float u_similarity;
  uniform float u_smoothness;
  uniform float u_spill;
  uniform float u_lumaWeight;
  uniform vec4 u_maskRect;
  varying vec2 v_texCoord;

  vec2 rgbToCbCr(vec3 c) {
    float cb = 0.5 - 0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
    float cr = 0.5 + 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
    return vec2(cb, cr);
  }

  float rgbToLuma(vec3 c) {
    return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  }

  void main() {
    if (
      u_maskRect.z > u_maskRect.x &&
      v_texCoord.x >= u_maskRect.x &&
      v_texCoord.x <= u_maskRect.z &&
      v_texCoord.y >= u_maskRect.y &&
      v_texCoord.y <= u_maskRect.w
    ) {
      discard;
    }

    vec4 tex = texture2D(u_texture, v_texCoord);
    vec3 rgb = tex.rgb;

    float maxRB = max(rgb.r, rgb.b);
    float greenExcess = rgb.g - maxRB;

    vec2 pixCbCr = rgbToCbCr(rgb);
    vec2 keyCbCr = rgbToCbCr(u_keyColor);
    float chromaDist = distance(pixCbCr, keyCbCr);

    float pixY = rgbToLuma(rgb);
    float keyY = rgbToLuma(u_keyColor);
    float lumaDist = abs(pixY - keyY) * u_lumaWeight;

    float combinedDist = length(vec2(chromaDist, lumaDist));

    float rawMask = smoothstep(u_similarity, u_similarity + u_smoothness, combinedDist);
    float greenGate = smoothstep(0.03, 0.09, greenExcess);
    float alpha = mix(1.0, rawMask, greenGate);

    float edgeFactor = (1.0 - smoothstep(0.0, 0.96, alpha)) +
      (1.0 - smoothstep(u_similarity, u_similarity + u_smoothness * 2.1, combinedDist)) * 0.65;
    float spillWeight = clamp(edgeFactor * greenGate * u_spill, 0.0, 1.0);
    float despillGreen = min(rgb.g, maxRB * 1.03 + 0.02);
    rgb.g = mix(rgb.g, despillGreen, spillWeight);

    if (alpha < 0.02) {
      discard;
    }
    gl_FragColor = vec4(rgb, alpha);
  }
`;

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
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) * 0.5;
}

function rgbToCbCrJs(r: number, g: number, b: number): [number, number] {
  const cb = 0.5 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 0.5 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return [cb, cr];
}

function rgbToLumaJs(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function analyzeFrameMatteAndCrop(
  video: HTMLVideoElement,
  sampleCanvas: HTMLCanvasElement,
  options: ChromaKeyOptions
): { keyColor: [number, number, number]; crop: CropBounds } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const sw = 192;
  const sh = Math.max(64, Math.round((sw * vh) / vw));
  sampleCanvas.width = sw;
  sampleCanvas.height = sh;
  const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;

  sctx.drawImage(video, 0, 0, sw, sh);
  const img = sctx.getImageData(0, 0, sw, sh).data;

  const sampleCoords: Array<[number, number]> = [
    [4, 4],
    [sw - 5, 4],
    [4, Math.floor(sh * 0.35)],
    [sw - 5, Math.floor(sh * 0.35)],
    [4, Math.floor(sh * 0.7)],
    [sw - 5, Math.floor(sh * 0.7)],
    [Math.floor(sw * 0.15), 4],
    [Math.floor(sw * 0.85), 4],
  ];

  const rVals: number[] = [];
  const gVals: number[] = [];
  const bVals: number[] = [];

  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * sw + sx) * 4;
    const r = img[idx] / 255;
    const g = img[idx + 1] / 255;
    const b = img[idx + 2] / 255;
    if (g > r && g > b) {
      rVals.push(r);
      gVals.push(g);
      bVals.push(b);
    }
  }

  const keyColor: [number, number, number] =
    rVals.length > 0 ? [median(rVals), median(gVals), median(bVals)] : [0.08, 0.75, 0.18];

  const [keyCb, keyCr] = rgbToCbCrJs(keyColor[0], keyColor[1], keyColor[2]);
  const keyY = rgbToLumaJs(keyColor[0], keyColor[1], keyColor[2]);
  const lumaWeight = options.lumaWeight ?? 0.48;
  const mask = options.maskRect;

  let minX = sw;
  let maxX = -1;
  let minY = sh;
  let maxY = -1;

  for (let y = 0; y < sh; y++) {
    const v = y / sh;
    for (let x = 0; x < sw; x++) {
      const u = x / sw;
      if (mask && u >= mask.uMin && u <= mask.uMax && v >= mask.vMin && v <= mask.vMax) {
        continue;
      }
      const idx = (y * sw + x) * 4;
      const r = img[idx] / 255;
      const g = img[idx + 1] / 255;
      const b = img[idx + 2] / 255;
      const greenExcess = g - Math.max(r, b);
      const [cb, cr] = rgbToCbCrJs(r, g, b);
      const chromaDist = Math.hypot(cb - keyCb, cr - keyCr);
      const lumaDist = Math.abs(rgbToLumaJs(r, g, b) - keyY) * lumaWeight;
      const combined = Math.hypot(chromaDist, lumaDist);

      const isForeground = greenExcess <= 0.06 || combined > 0.21;
      if (isForeground) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { keyColor, crop: options.defaultCrop };
  }

  const padX = Math.max(2, Math.round((maxX - minX) * (options.padXRatio ?? 0.06)));
  const padTop = Math.max(2, Math.round((maxY - minY) * (options.padTopRatio ?? 0.05)));
  const padBottom = Math.round((maxY - minY) * (options.padBottomRatio ?? 0));

  const x0 = Math.max(0, minX - padX);
  const x1 = Math.min(sw, maxX + padX + 1);
  const y0 = Math.max(0, minY - padTop);
  const y1 = Math.min(sh, maxY + padBottom + 1);

  return {
    keyColor,
    crop: {
      uMin: x0 / sw,
      vMin: y0 / sh,
      uSize: (x1 - x0) / sw,
      vSize: (y1 - y0) / sh,
    },
  };
}

export interface ChromaKeyRenderer {
  render: (video: HTMLVideoElement, crop: CropBounds, keyColor: [number, number, number]) => void;
}

export function createChromaKeyRenderer(
  canvas: HTMLCanvasElement,
  options: ChromaKeyOptions
): ChromaKeyRenderer | null {
  const similarity = options.similarity ?? 0.145;
  const smoothness = options.smoothness ?? 0.085;
  const spill = options.spill ?? 0.72;
  const lumaWeight = options.lumaWeight ?? 0.48;
  const mask = options.maskRect ?? { uMin: 2, vMin: 2, uMax: -1, vMax: -1 };

  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
  });

  if (gl) {
    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (vert && frag) {
      const program = gl.createProgram();
      if (program) {
        gl.attachShader(program, vert);
        gl.attachShader(program, frag);
        gl.linkProgram(program);
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program);

          const posBuffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
            gl.STATIC_DRAW
          );
          const posLoc = gl.getAttribLocation(program, 'a_position');
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

          const texBuffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]),
            gl.STATIC_DRAW
          );
          const texLoc = gl.getAttribLocation(program, 'a_texCoord');
          gl.enableVertexAttribArray(texLoc);
          gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 0, 0);

          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

          const uCropLoc = gl.getUniformLocation(program, 'u_cropRect');
          const uKeyLoc = gl.getUniformLocation(program, 'u_keyColor');
          const uSimLoc = gl.getUniformLocation(program, 'u_similarity');
          const uSmoothLoc = gl.getUniformLocation(program, 'u_smoothness');
          const uSpillLoc = gl.getUniformLocation(program, 'u_spill');
          const uLumaLoc = gl.getUniformLocation(program, 'u_lumaWeight');
          const uMaskLoc = gl.getUniformLocation(program, 'u_maskRect');

          return {
            render(video, crop, keyColor) {
              gl.viewport(0, 0, canvas.width, canvas.height);
              gl.clearColor(0, 0, 0, 0);
              gl.clear(gl.COLOR_BUFFER_BIT);

              gl.useProgram(program);
              gl.bindTexture(gl.TEXTURE_2D, texture);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

              gl.uniform4f(uCropLoc, crop.uMin, crop.vMin, crop.uSize, crop.vSize);
              gl.uniform3f(uKeyLoc, keyColor[0], keyColor[1], keyColor[2]);
              gl.uniform1f(uSimLoc, similarity);
              gl.uniform1f(uSmoothLoc, smoothness);
              gl.uniform1f(uSpillLoc, spill);
              gl.uniform1f(uLumaLoc, lumaWeight);
              gl.uniform4f(uMaskLoc, mask.uMin, mask.vMin, mask.uMax, mask.vMax);

              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            },
          };
        }
      }
    }
  }

  const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx2d) return null;

  return {
    render(video, crop, keyColor) {
      const sx = Math.floor(crop.uMin * video.videoWidth);
      const sy = Math.floor(crop.vMin * video.videoHeight);
      const sw = Math.max(1, Math.floor(crop.uSize * video.videoWidth));
      const sh = Math.max(1, Math.floor(crop.vSize * video.videoHeight));

      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const frame = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
      const d = frame.data;
      const [keyCb, keyCr] = rgbToCbCrJs(keyColor[0], keyColor[1], keyColor[2]);
      const keyY = rgbToLumaJs(keyColor[0], keyColor[1], keyColor[2]);
      const cw = canvas.width;
      const ch = canvas.height;

      for (let i = 0; i < d.length; i += 4) {
        const px = (i / 4) % cw;
        const py = Math.floor(i / 4 / cw);
        const u = crop.uMin + (px / cw) * crop.uSize;
        const v = crop.vMin + (py / ch) * crop.vSize;
        if (u >= mask.uMin && u <= mask.uMax && v >= mask.vMin && v <= mask.vMax) {
          d[i + 3] = 0;
          continue;
        }

        const r = d[i] / 255;
        const g = d[i + 1] / 255;
        const b = d[i + 2] / 255;
        const maxRB = Math.max(r, b);
        const greenExcess = g - maxRB;
        if (greenExcess <= 0.03) continue;

        const [cb, cr] = rgbToCbCrJs(r, g, b);
        const chromaDist = Math.hypot(cb - keyCb, cr - keyCr);
        const lumaDist = Math.abs(rgbToLumaJs(r, g, b) - keyY) * lumaWeight;
        const dist = Math.hypot(chromaDist, lumaDist);
        if (dist < similarity) {
          d[i + 3] = 0;
        } else if (dist < similarity + smoothness) {
          const t = (dist - similarity) / smoothness;
          d[i + 3] = Math.round(d[i + 3] * t * t * (3 - 2 * t));
          d[i + 1] = Math.min(d[i + 1], Math.round((maxRB * 1.03 + 0.02) * 255));
        }
      }
      ctx2d.putImageData(frame, 0, 0);
    },
  };
}

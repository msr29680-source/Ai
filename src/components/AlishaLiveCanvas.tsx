import React, { useEffect, useRef, useState } from 'react';
import { ALISHA_SCENE_ASSET } from './AlishaPortrait';

interface AlishaLiveCanvasProps {
  amplitudeRef: React.MutableRefObject<number>;
  isSpeaking: boolean;
  emotion?: string;
  previewTalking?: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2((a_pos.x + 1.0) * 0.5, (1.0 - a_pos.y) * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

// Frame crop inside 1168x1346 PNG: x=[24..1144], y=[146..1064]
// All landmark coordinates below are verified in cropped [0..1] UV space.
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform float u_time;
  uniform float u_jaw;
  uniform float u_lipSpread;
  uniform float u_blink;
  uniform float u_smile;
  uniform float u_headX;
  uniform float u_headY;
  uniform float u_headRot;
  uniform float u_breath;

  vec4 sampleFrame(vec2 fuv) {
    vec2 c = clamp(fuv, 0.001, 0.999);
    vec2 texUv = vec2(
      0.020548 + c.x * 0.958904,
      0.108470 + c.y * 0.682021
    );
    return texture2D(u_tex, texUv);
  }

  vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
    vec2 d = p - pivot;
    float s = sin(angle);
    float c = cos(angle);
    return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  }

  void main() {
    // 1. Subtle chest/shoulder breathing
    vec2 uv = v_uv;
    float torsoMask = smoothstep(0.60, 0.92, uv.y) * smoothstep(0.14, 0.35, uv.x) * (1.0 - smoothstep(0.75, 0.96, uv.x));
    uv.y += u_breath * torsoMask;

    // 2. Smooth Gaussian-masked living head sway, tilt & speaking nod
    // Keeps bedroom shelves, neon Saturn, cat plushie, and wall quote stationary
    vec2 headCenter = vec2(0.495, 0.425);
    vec2 headDist = (uv - headCenter) / vec2(0.245, 0.315);
    float headWeight = exp(-1.85 * dot(headDist, headDist));
    headWeight *= (1.0 - smoothstep(0.58, 0.78, uv.y));

    vec2 headPivot = vec2(0.495, 0.60);
    vec2 rotatedUv = rotateAround(uv, headPivot, u_headRot * headWeight);
    rotatedUv -= vec2(u_headX, u_headY) * headWeight;

    // 3. Natural curved eyelid blinking (samples real upper eyelid skin & lashes)
    vec2 p = rotatedUv;
    float eyeYOffset = 0.0;

    for (int i = 0; i < 2; i++) {
      vec2 ec = (i == 0) ? vec2(0.4036, 0.3791) : vec2(0.5545, 0.3813);
      float skinTop = (i == 0) ? 0.3475 : 0.3485;
      float lashLine = (i == 0) ? 0.3532 : 0.3542;
      vec2 ed = (p - ec) / vec2(0.036, 0.023);
      float inEye = exp(-2.2 * dot(ed, ed));
      float lidClose = clamp(u_blink, 0.0, 1.0) * inEye;
      if (lidClose > 0.002) {
        float relEyeY = clamp((p.y - (ec.y - 0.018)) / 0.034, 0.0, 1.0);
        // Gentle downward almond curve for closed lashes
        float archOffset = (1.0 - min(1.0, ed.x * ed.x)) * 0.002;
        float closedSampleY = mix(skinTop, lashLine, pow(relEyeY, 1.45)) - archOffset;
        float targetY = mix(p.y, closedSampleY, lidClose * 0.96);
        eyeYOffset += (targetY - p.y);
      }
    }
    p.y += eyeYOffset;

    // 4. Precise Lip-Sync & Jaw Articulation
    float mouthCx = 0.4661;
    float mouthHalfW = 0.0435 * (1.0 + u_lipSpread * 0.06);
    float t = (p.x - mouthCx) / mouthHalfW;
    float tClamped = clamp(t, -1.0, 1.0);
    float seamY = 0.5436 + 0.0032 * tClamped - 0.0085 * tClamped * tClamped;

    // Gentle smile lift at corners
    float cornerFactor = smoothstep(0.35, 1.0, abs(tClamped));
    seamY -= u_smile * 0.0026 * cornerFactor;

    // Mouth aperture profile pinned cleanly at corners
    float lateralEnv = pow(max(0.0, cos(tClamped * 1.570796)), 1.35);
    float gUpper = u_jaw * 0.0036 * lateralEnv;
    float gLower = u_jaw * 0.0145 * lateralEnv;

    float upperEdge = seamY - gUpper;
    float lowerEdge = seamY + gLower;

    // Continuous smooth horizontal taper beyond corners (zero discontinuity)
    float xFade = smoothstep(1.42, 0.88, abs(t));

    vec2 lipUv = p;
    float inCavity = 0.0;
    float cavityDepth = 0.0;
    float upperToothMask = 0.0;

    if (u_jaw > 0.008 && xFade > 0.005) {
      if (p.y < upperEdge) {
        float distUp = upperEdge - p.y;
        float upFalloff = exp(-pow(distUp / 0.018, 2.0));
        lipUv.y += gUpper * upFalloff * xFade;
      } else if (p.y > lowerEdge) {
        float distDown = p.y - lowerEdge;
        float downFalloff = exp(-pow(distDown / 0.022, 2.0));
        lipUv.y -= gLower * downFalloff * xFade;
      } else if (abs(t) < 0.98) {
        float innerSpan = max(0.0005, lowerEdge - upperEdge);
        float relY = (p.y - upperEdge) / innerSpan;
        float edgeFeather = smoothstep(0.0, 0.14, relY) * smoothstep(1.0, 0.84, relY) * smoothstep(1.0, 0.80, abs(t));
        inCavity = edgeFeather;
        cavityDepth = 1.0 - smoothstep(0.1, 0.85, relY);

        float teethVis = smoothstep(0.28, 0.72, u_jaw);
        float teethBand = smoothstep(0.16, 0.28, relY) * smoothstep(0.55, 0.36, relY) * smoothstep(0.72, 0.22, abs(t));
        upperToothMask = teethVis * teethBand * edgeFeather;
      }
    }

    // Subtle horizontal lip compression/spread near mouth corners
    if (abs(t) < 1.35 && abs(p.y - seamY) < 0.032) {
      float lipZone = exp(-pow((p.y - seamY) / 0.018, 2.0)) * smoothstep(1.35, 0.80, abs(t));
      lipUv.x -= (p.x - mouthCx) * u_lipSpread * 0.055 * lipZone;
    }

    vec4 col = sampleFrame(lipUv);

    if (inCavity > 0.005) {
      vec3 deepOral = mix(vec3(0.22, 0.05, 0.10), vec3(0.11, 0.02, 0.05), cavityDepth);
      float tongueZone = smoothstep(0.58, 0.92, (p.y - upperEdge) / max(0.0005, lowerEdge - upperEdge)) * smoothstep(0.65, 0.1, abs(t));
      deepOral = mix(deepOral, vec3(0.46, 0.17, 0.24), tongueZone * 0.45);
      vec3 softTeeth = vec3(0.84, 0.74, 0.77);
      vec3 cavityColor = mix(deepOral, softTeeth, upperToothMask * 0.72);
      col.rgb = mix(col.rgb, cavityColor, inCavity * 0.94);
    }

    gl_FragColor = col;
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function AlishaLiveCanvas({
  amplitudeRef,
  isSpeaking,
  emotion = 'warm',
  previewTalking = false,
}: AlishaLiveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const emotionRef = useRef(emotion);
  const previewRef = useRef(previewTalking);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    emotionRef.current = emotion;
  }, [emotion]);

  useEffect(() => {
    previewRef.current = previewTalking;
  }, [previewTalking]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) {
      setWebglFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFallback(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setWebglFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setWebglFallback(true);
      return;
    }
    gl.useProgram(prog);

    // Full-screen quad
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // Load texture
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // 1x1 placeholder pixel while image loads
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([16, 8, 32, 255]));

    let imageLoaded = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      imageLoaded = true;
    };
    img.src = ALISHA_SCENE_ASSET;

    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uJaw = gl.getUniformLocation(prog, 'u_jaw');
    const uLipSpread = gl.getUniformLocation(prog, 'u_lipSpread');
    const uBlink = gl.getUniformLocation(prog, 'u_blink');
    const uSmile = gl.getUniformLocation(prog, 'u_smile');
    const uHeadX = gl.getUniformLocation(prog, 'u_headX');
    const uHeadY = gl.getUniformLocation(prog, 'u_headY');
    const uHeadRot = gl.getUniformLocation(prog, 'u_headRot');
    const uBreath = gl.getUniformLocation(prog, 'u_breath');

    let raf = 0;
    let smoothAmp = 0;
    let smoothSpread = 0;
    let smoothSmile = 0.35;
    let nextBlinkAt = performance.now() + 2100;
    let blinkStart = -1;
    let blinkDur = 175;
    let doubleBlinkPending = false;

    const render = (nowMs: number) => {
      const t = nowMs * 0.001;
      const micAmp = amplitudeRef.current || 0;
      const demoAmp = previewRef.current
        ? 0.42 + 0.34 * Math.max(0, Math.sin(t * 7.8) * Math.cos(t * 4.3))
        : 0;
      const rawAmp = Math.max(micAmp, demoAmp);
      const speaking = isSpeakingRef.current || previewRef.current || rawAmp > 0.025;

      // Natural syllabic modulation during speech
      const syllableEnv = speaking
        ? 0.68 + 0.32 * (Math.sin(t * 19.2) * 0.65 + Math.cos(t * 11.7) * 0.35)
        : 0;
      const targetJaw = speaking ? Math.min(1.0, Math.max(0.08, rawAmp * 1.48) * syllableEnv) : 0;

      // Fast attack, smooth natural release
      const rate = targetJaw > smoothAmp ? 0.44 : 0.18;
      smoothAmp += (targetJaw - smoothAmp) * rate;

      // Lip corner rounding / spread across vowels while speaking
      const targetSpread = speaking ? Math.sin(t * 8.4) * 0.75 + Math.cos(t * 5.1) * 0.25 : 0;
      smoothSpread += (targetSpread - smoothSpread) * 0.16;

      // Gentle smile or cute pout based on emotional tone
      const em = emotionRef.current;
      const targetSmile =
        em === 'pouty' || em === 'upset'
          ? -0.45
          : em === 'happy' || em === 'affectionate'
          ? 0.85
          : em === 'warm'
          ? 0.55
          : em === 'curious'
          ? 0.3
          : 0.2;
      smoothSmile += (targetSmile - smoothSmile) * 0.06;

      // Natural randomized eye blink schedule
      let blinkVal = 0;
      if (blinkStart < 0 && nowMs >= nextBlinkAt) {
        blinkStart = nowMs;
        doubleBlinkPending = Math.random() < 0.18;
      }
      if (blinkStart >= 0) {
        const p = (nowMs - blinkStart) / blinkDur;
        if (p >= 1) {
          blinkStart = -1;
          if (doubleBlinkPending) {
            doubleBlinkPending = false;
            nextBlinkAt = nowMs + 140;
          } else {
            nextBlinkAt = nowMs + 2800 + Math.random() * 2600;
          }
        } else {
          blinkVal = p < 0.42 ? Math.sin((p / 0.42) * Math.PI * 0.5) : Math.cos(((p - 0.42) / 0.58) * Math.PI * 0.5);
        }
      }

      // Expressive living head sway, tilt, and gentle speaking nod
      const speechBoost = speaking ? 1.0 + smoothAmp * 0.95 : 0.72;
      const headX = (Math.sin(t * 0.85) * 0.0052 + Math.sin(t * 2.1) * 0.0022 * smoothAmp) * speechBoost;
      const headY =
        (Math.cos(t * 1.15) * 0.0042 + Math.sin(t * 4.6) * 0.0055 * smoothAmp) * speechBoost;
      const headRot =
        (Math.sin(t * 0.72) * 0.026 + Math.cos(t * 2.6) * 0.020 * smoothAmp) * speechBoost;
      const breath = Math.sin(t * 1.45) * 0.0055;

      if (imageLoaded) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform1f(uTime, t);
        gl.uniform1f(uJaw, smoothAmp);
        gl.uniform1f(uLipSpread, smoothSpread);
        gl.uniform1f(uBlink, blinkVal);
        gl.uniform1f(uSmile, smoothSmile);
        gl.uniform1f(uHeadX, headX);
        gl.uniform1f(uHeadY, headY);
        gl.uniform1f(uHeadRot, headRot);
        gl.uniform1f(uBreath, breath);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [amplitudeRef]);

  if (webglFallback) {
    return (
      <div className="relative w-full h-full overflow-hidden">
        <img
          src={ALISHA_SCENE_ASSET}
          alt="Alisha Nur Live Video"
          referrerPolicy="no-referrer"
          className="absolute left-1/2 top-1/2 max-w-none h-auto pointer-events-none select-none"
          style={{
            width: '104.35%',
            transform: 'translate(-50%, -44.95%)',
          }}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={1120}
      height={918}
      className="w-full h-full block object-cover select-none"
    />
  );
}

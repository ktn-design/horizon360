"use client";

// Fond vert : efface le vert derriere le guide pour ne garder que sa silhouette.
// Le calcul se fait sur la carte graphique (WebGL) chez celui qui regarde : la video envoyee
// reste une video normale. Meme formule a l'ecran (creerDetourage) et dans le casque
// (DETOURAGE_FRAGMENT, lib/visiteVR.ts).

// « vert » = combien le vert depasse le rouge et le bleu. Au-dessus de SEUIL_HAUT : fond efface ;
// en dessous de SEUIL_BAS : on garde ; entre les deux : bord adouci. Le reflet vert sur les
// bords (cheveux, epaules) est retire.
export const DETOURAGE_FRAGMENT = `
precision mediump float;
uniform sampler2D map;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  float autres = max(c.r, c.b);
  float vert = c.g - autres;
  float a = 1.0 - smoothstep(0.06, 0.2, vert);
  if (a < 0.03) discard;
  vec3 couleur = vec3(c.r, min(c.g, autres + 0.04), c.b);
  gl_FragColor = vec4(couleur, a);
}
`;

const SOMMETS = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = vec2((position.x + 1.0) * 0.5, (1.0 - position.y) * 0.5);
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export interface Detourage {
  canvas: HTMLCanvasElement;
  // Largeur / hauteur de la video (0 tant qu'elle n'a pas demarre).
  proportion: () => number;
  arreter: () => void;
}

export function creerDetourage(video: HTMLVideoElement): Detourage {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 2;
  const gl = canvas.getContext("webgl", { premultipliedAlpha: false, alpha: true });
  let actif = true;
  if (!gl) return { canvas, proportion: () => 0, arreter: () => {} };

  function shader(type: number, source: string) {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, source);
    gl!.compileShader(s);
    return s;
  }
  const programme = gl.createProgram()!;
  gl.attachShader(programme, shader(gl.VERTEX_SHADER, SOMMETS));
  gl.attachShader(programme, shader(gl.FRAGMENT_SHADER, DETOURAGE_FRAGMENT));
  gl.linkProgram(programme);
  gl.useProgram(programme);
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(programme, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.clearColor(0, 0, 0, 0);

  function dessiner() {
    if (!actif) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      // Pleine qualite de la video recue (480p, 720p ou 1080p, choisie par le guide).
      const h = Math.min(1920, video.videoHeight); // telephone tenu droit : 1920 de haut en 1080p
      const w = Math.round((h * video.videoWidth) / video.videoHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl!.viewport(0, 0, w, h);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, video);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    }
    requestAnimationFrame(dessiner);
  }
  requestAnimationFrame(dessiner);

  return {
    canvas,
    proportion: () => (video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 0),
    arreter: () => {
      actif = false;
      gl.deleteTexture(texture);
      gl.deleteBuffer(tampon);
      gl.deleteProgram(programme);
    },
  };
}

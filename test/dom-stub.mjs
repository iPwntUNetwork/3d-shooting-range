/* Minimal DOM stub so the scene graph can be built in Node for smoke tests. */
function makeCtx() {
  const grad = { addColorStop() {} };
  return {
    canvas: null,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "",
    lineJoin: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    filter: "",
    shadowBlur: 0,
    shadowColor: "",
    fillRect() {},
    clearRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    clip() {},
    drawImage() {},
    fillText() {},
    strokeText() {},
    setTransform() {},
    transform() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    arcTo() {},
    createRadialGradient() {
      return grad;
    },
    createLinearGradient() {
      return grad;
    },
    createPattern() {
      return null;
    },
    createImageData(w, h) {
      return { data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h };
    },
    getImageData(x, y, w, h) {
      return { data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h };
    },
    putImageData() {},
    measureText() {
      return { width: 10 };
    },
  };
}

function makeCanvas() {
  const canvas = {
    width: 1,
    height: 1,
    style: {},
    getContext() {
      return makeCtx();
    },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    toDataURL() {
      return "data:,";
    },
  };
  return canvas;
}

globalThis.document = {
  createElement(tag) {
    if (String(tag).toLowerCase() === "canvas") return makeCanvas();
    return { style: {}, appendChild() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} };
  },
  createElementNS() {
    return makeCanvas();
  },
  body: { appendChild() {}, addEventListener() {}, removeEventListener() {} },
};

globalThis.window = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  addEventListener() {},
  removeEventListener() {},
  matchMedia() {
    return { matches: false, addEventListener() {}, removeEventListener() {} };
  },
};

if (!globalThis.navigator) globalThis.navigator = { userAgent: "node" };
if (!globalThis.requestAnimationFrame) {
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 0);
  globalThis.cancelAnimationFrame = () => {};
}

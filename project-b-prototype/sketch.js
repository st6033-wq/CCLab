let art = {};
let loadErrors = [];

let scene = "ready";
let startedAt = 0;
let touchTime = 0;
let turnTime = 0;

let sharedMs = 0;
let farewellAt = 0;
let inkPosition;

const TOGETHER_TIME = 30000;
const FOLLOW_DELAY = 350;

let frames = [
  "ink-1",
  "ink-2",
  "ink-3",
  "ink-4",
  "handB-open0",
  "handB-open1",
  "handB-open2",
  "handB-open3",
  "handB-open4"
];

let frameTime = [
  600, 450, 450, 650,
  450, 300, 300, 350, 600
];

//hand tracking

let model;
let camera;
let stream;

let starting = false;
let tracking = false;
let cameraMessage = "";

let showPreview = false;
let latestHand;
let lastSeen = 0;

let poses = [];
let pendingPose = "";
let pendingSince = 0;
let currentPose = "1";

let player;
let companion;


function preload() {
  let names = [...frames, "handA-reachOut"];

  for (let side of ["A", "B"]) {
    for (
      let pose of [
        "1", "stretch", "bend", "fist",
        "'30", "'60", "'90"
      ]
    ) {
      names.push("hand" + side + "-" + pose);
    }
  }

  art.paper = loadImage(
    "assets/background.jpg",
    undefined,
    () => loadErrors.push("background.jpg")
  );

  for (let name of names) {
    art[name] = loadImage(
      "assets/" + name + ".PNG",
      undefined,
      () => loadErrors.push(name + ".PNG")
    );
  }
}

function setup() {
  let canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent("canvas-root");

  pixelDensity(1);
  textFont("Georgia");
  textAlign(CENTER, CENTER);

  resetExperience();
}

function resetExperience() {
  scene = "ready";
  sharedMs = 0;
  touchTime = 0;

  poses = [];
  latestHand = undefined;

  currentPose = "1";
  pendingPose = "";
  pendingSince = 0;

  player = new SpriteHand();
  companion = new SpriteHand();

  inkPosition = undefined;
}

//main drawing

function draw() {
  background("#eee7d8");

  if (loadErrors.length) {
    caption(
      "Missing images\n" + loadErrors.join("\n"),
      height / 2
    );
    return;
  }

  let paper = art.paper;

  let s = max(
    width / paper.width,
    height / paper.height
  );

  image(
    paper,
    (width - paper.width * s) / 2,
    (height - paper.height * s) / 2,
    paper.width * s,
    paper.height * s
  );

  if (scene === "ready") {
    drawReady();
  } else if (scene === "opening") {
    drawOpening();
  } else if (scene === "reach") {
    drawReach();
  } else if (scene === "turn") {
    drawTurn();
  } else if (scene === "play") {
    drawPlay();
  } else if (
    scene === "farewell" ||
    scene === "ending"
  ) {
    drawFarewell();
  }

  if (showPreview && scene !== "ready") {
    drawPreview();
  }
}

function sprite(
  name,
  x,
  y,
  size = 1,
  rotation = 0,
  opacity = 255
) {
  let picture = art[name];

  if (!picture || !picture.width) return;

  let h = min(height * 0.95, width * 1.05) * size;

  push();

  translate(x, y);
  rotate(rotation);

  imageMode(CENTER);
  blendMode(MULTIPLY);
  tint(255, opacity);

  image(
    picture,
    0,
    0,
    h * picture.width / picture.height,
    h
  );

  pop();
}

function caption(message, y = height * 0.88) {
  push();

  noStroke();
  fill(33, 76, 65);

  textSize(constrain(width * 0.016, 15, 22));
  textLeading(29);

  text(message, width / 2, y);

  pop();
}

//begining scene

function drawReady() {
  push();

  fill("#294f47");
  noStroke();
  textSize(constrain(width * 0.07, 42, 86));

  text("What Stays", width / 2, height * 0.33);

  pop();

  caption(
    "Use your RIGHT hand.\n" +
    "Move, spread your fingers, or make a fist.",
    height * 0.48
  );

  push();

  rectMode(CENTER);

  stroke(58, 105, 91, 160);
  fill(68, 126, 111, 18);

  rect(
    width / 2,
    height * 0.65,
    180,
    54,
    3
  );

  noStroke();
  fill("#294f47");
  textSize(21);

  text("Begin", width / 2, height * 0.65);

  pop();

  caption(
    "Camera access is needed. Your camera image stays hidden.",
    height * 0.82
  );
}

//begining animation

function drawOpening() {
  let elapsed = millis() - startedAt;
  let boundary = 0;

  for (let i = 0; i < frames.length; i++) {
    if (elapsed < boundary + frameTime[i]) {
      sprite(
        frames[i],
        width / 2,
        height / 2
      );

      return;
    }

    boundary += frameTime[i];
  }

  scene = "reach";
}

function handVisible() {
  return (
    tracking &&
    latestHand &&
    poses.length > 0 &&
    millis() - lastSeen < 650
  );
}

function cameraHint() {
  return cameraMessage || (
    tracking
      ? "Raise your RIGHT hand in front of the camera."
      : "Click to enable the camera.\nThen raise your RIGHT hand."
  );
}

//tender glow

function glow(x, y, r, amount = 1) {
  push();

  noStroke();

  let gradient = drawingContext.createRadialGradient(
    x, y, 0,
    x, y, r
  );

  gradient.addColorStop(
    0,
    "rgba(68,195,156," + 0.38 * amount + ")"
  );

  gradient.addColorStop(
    0.45,
    "rgba(78,181,164," + 0.20 * amount + ")"
  );

  gradient.addColorStop(
    1,
    "rgba(78,181,164,0)"
  );

  drawingContext.fillStyle = gradient;

  drawingContext.fillRect(
    x - r,
    y - r,
    r * 2,
    r * 2
  );

  pop();
}

//reaching + touching

function drawReach() {
  let tx = width / 2;
  let ty = height * 0.45;

  sprite("handB-open4", tx, ty);

  if (!handVisible()) {
    if (millis() - lastSeen > 650) {
      touchTime = 0;
    }

    caption(cameraHint());
    return;
  }

  let pose = poses[poses.length - 1];

  player.update(pose);

  sprite(
    "handA-reachOut",
    player.x,
    player.y,
    player.size
  );

  let near = dist(
    player.x,
    player.y,
    tx,
    ty
  ) < min(width, height) * 0.24;

  if (near) {
    if (!touchTime) {
      touchTime = millis();
    }

    let progress = constrain(
      (millis() - touchTime) / 500,
      0,
      1
    );

    glow(
      (player.x + tx) / 2,
      (player.y + ty) / 2,
      100,
      progress
    );

    caption("Keep your hand here.");

    if (progress >= 1) {
      companion.update(pose, true);

      turnTime = millis();
      touchTime = 0;

      scene = "turn";
    }
  } else {
    touchTime = 0;

    caption(
      "Move your drawn hand toward the waiting hand.\n" +
      "Keep your RIGHT hand in view."
    );
  }
}

//transition

function drawTurn() {
  let t = constrain(
    (millis() - turnTime) / 900,
    0,
    1
  );

  sprite(
    "handA-reachOut",
    player.x,
    player.y,
    player.size,
    0,
    255 * (1 - t)
  );

  sprite(
    "handB-open4",
    width / 2,
    height * 0.45,
    1,
    0,
    255 * (1 - t)
  );

  sprite(
    "handA-1",
    player.x,
    player.y,
    player.size,
    0,
    255 * t
  );

  sprite(
    "handB-1",
    companion.x - 25,
    companion.y - 15,
    companion.size,
    0,
    255 * t
  );

  glow(player.x, player.y, 100, 0.7);

  if (t >= 1) {
    scene = "play";
  }
}

//acompanying + intreaction

function updatePlayer() {
  if (handVisible()) {
    player.update(poses[poses.length - 1]);
  }
}

function drawPlay() {
  let visible = handVisible();

  updatePlayer();

  if (visible) {
    if (!companion.ready) {
      companion.update(
        poses[poses.length - 1],
        true
      );
    }

    let delayed;

    for (let pose of poses) {
      if (pose.time <= millis() - FOLLOW_DELAY) {
        delayed = pose;
      }
    }

    if (delayed) {
      companion.update(delayed);
    }

    //when no hand
    if (!document.hidden) {
      sharedMs += min(deltaTime, 100);
    }
  }

  drawStableHand(companion, "B", -25, -15);
  drawStableHand(player, "A", 0, 0);

  //when retouch
  if (
    player.ready &&
    companion.ready &&
    dist(
      player.x,
      player.y,
      companion.x - 25,
      companion.y - 15
    ) < min(width, height) * 0.16
  ) {
    glow(
      (player.x + companion.x - 25) / 2,
      (player.y + companion.y - 15) / 2,
      85,
      0.5
    );
  }

  drawTrace();

  caption(
    visible
      ? "It follows you. Try moving, spreading your fingers, or making a fist.\n" +
      "Use your RIGHT hand.     V · tracking view     R · restart"
      : cameraHint()
  );

  if (sharedMs >= TOGETHER_TIME) {
    inkPosition = {
      x: companion.x - 25,
      y: companion.y - 15,
      size: companion.size
    };

    farewellAt = millis();
    scene = "farewell";
  }
}

function drawStableHand(
  hand,
  side,
  dx = 0,
  dy = 0,
  opacity = 255
) {
  let x = hand.ready && Number.isFinite(hand.x)
    ? hand.x
    : width / 2;

  let y = hand.ready && Number.isFinite(hand.y)
    ? hand.y
    : height * 0.45;

  let size = Number.isFinite(hand.size)
    ? constrain(hand.size, 0.7, 1.3)
    : 1;

  let rotation = Number.isFinite(hand.rotation)
    ? hand.rotation
    : 0;

  let name = "hand" + side + "-" + hand.pose;

  if (!art[name] || !art[name].width) {
    name = "hand" + side + "-1";
  }

  sprite(
    name,
    x + dx,
    y + dy,
    size,
    rotation,
    opacity
  );
}

//green glow
function drawTrace() {
  if (!player.ready) return;

  push();

  translate(player.x, player.y);
  rotate(player.rotation);

  let y = min(
    height * 0.95,
    width * 1.05
  ) * player.size * 0.12;

  glow(
    0,
    y,
    42 * player.size,
    0.6
  );

  noFill();
  stroke(53, 143, 118, 115);
  strokeWeight(1.5);

  bezier(
    -15, y + 4,
    -5, y - 7,
    8, y + 10,
    18, y - 2
  );

  pop();
}

//farewell

function drawFarewell() {
  updatePlayer();

  let t = constrain(
    (millis() - farewellAt) / 5000,
    0,
    1
  );

  //fading out
  let fade = t * t * (3 - 2 * t);

  let ink = inkPosition || {
    x: width / 2,
    y: height * 0.45,
    size: 1
  };

  drawStableHand(
    companion,
    "B",
    -25,
    -15,
    255 * (1 - fade)
  );

  sprite(
    "ink-4",
    ink.x,
    ink.y,
    ink.size,
    0,
    255 * fade
  );

  drawStableHand(player, "A");
  drawTrace();

  if (t < 1) {
    caption("Stay for a moment.");
  } else {
    scene = "ending";

    caption(
      "Their touch stays with you.\n" +
      "R · begin again"
    );
  }
}

//hand position/size

class SpriteHand {
  constructor() {
    this.x = width / 2;
    this.y = height * 0.45;

    this.size = 1;
    this.rotation = 0;
    this.pose = "1";

    this.ready = false;
  }

  update(target, instant = false) {
    if (
      !target ||
      !Number.isFinite(target.nx) ||
      !Number.isFinite(target.ny)
    ) {
      return;
    }

    let speed = instant || !this.ready
      ? 1
      : 0.45;

    this.x = lerp(
      this.x,
      target.nx * width,
      speed
    );

    this.y = lerp(
      this.y,
      target.ny * height,
      speed
    );

    if (Number.isFinite(target.size)) {
      this.size = lerp(
        this.size,
        target.size,
        speed
      );
    }

    if (Number.isFinite(target.rotation)) {
      this.rotation = lerp(
        this.rotation,
        target.rotation,
        speed
      );
    }

    this.pose = target.pose || "1";
    this.ready = true;
  }
}

//gesture definition
function classify(hand) {
  let p = hand.keypoints;

  let length = max(
    1,
    dist(
      p[0].x, p[0].y,
      p[9].x, p[9].y
    )
  );

  let extended = 0;

  for (let base of [5, 9, 13, 17]) {
    let tip = p[base + 3];
    let joint = p[base + 1];

    let tipDistance = dist(
      p[0].x, p[0].y,
      tip.x, tip.y
    );

    let jointDistance = dist(
      p[0].x, p[0].y,
      joint.x, joint.y
    );

    if (tipDistance > jointDistance * 1.12) {
      extended++;
    }
  }

  let name = "1";

  if (extended <= 1) {
    name = "fist";
  } else if (extended < 4) {
    name = "bend";
  } else {
    let angle = palmTurn(hand);

    if (angle > 75) {
      name = "'90";
    } else if (angle > 45) {
      name = "'60";
    } else if (angle > 25) {
      name = "'30";
    } else {
      let spread = dist(
        p[8].x, p[8].y,
        p[20].x, p[20].y
      ) / length;

      if (spread > 1.05) {
        name = "stretch";
      }
    }
  }

  return {
    name,
    extended,
    length
  };
}

function palmTurn(hand) {
  let p = hand.keypoints3D;

  if (!p || p.length < 21) return 0;

  let a = {
    x: p[5].x - p[0].x,
    y: p[5].y - p[0].y,
    z: p[5].z - p[0].z
  };

  let b = {
    x: p[17].x - p[0].x,
    y: p[17].y - p[0].y,
    z: p[17].z - p[0].z
  };

  let nx = a.y * b.z - a.z * b.y;
  let ny = a.z * b.x - a.x * b.z;
  let nz = a.x * b.y - a.y * b.x;

  let magnitude = Math.hypot(nx, ny, nz);

  if (magnitude < 0.000001) return 0;

  return Math.acos(
    Math.min(1, Math.abs(nz) / magnitude)
  ) * 180 / Math.PI;
}

//saving pose

function savePose(hand) {
  let p = hand.keypoints;
  let result = classify(hand);

  if (pendingPose !== result.name) {
    pendingPose = result.name;
    pendingSince = millis();
  }

  if (millis() - pendingSince > 140) {
    currentPose = pendingPose;
  }

  let cx = (p[0].x + p[9].x) / 2;
  let cy = (p[0].y + p[9].y) / 2;

  poses.push({
    time: millis(),

    nx: constrain(
      1 - cx / camera.width,
      0.05,
      0.95
    ),

    ny: constrain(
      cy / camera.height,
      0.08,
      0.92
    ),

    size: constrain(
      result.length / camera.height * 5,
      0.7,
      1.3
    ),

    rotation: constrain(
      Math.atan2(
        p[9].y - p[0].y,
        -(p[9].x - p[0].x)
      ) + Math.PI / 2,
      -1,
      1
    ),

    pose: currentPose,
    extended: result.extended
  });

  while (
    poses.length > 1 &&
    poses[0].time < millis() - 1800
  ) {
    poses.shift();
  }
}

//camera model

async function enableCamera() {
  if (starting || tracking) return;

  starting = true;
  cameraMessage = "Loading the hand model…";

  try {
    if (typeof ml5 === "undefined") {
      throw new Error(
        "ml5 did not load. Check your connection."
      );
    }

    if (!navigator.mediaDevices) {
      throw new Error(
        "Open this page with Live Server."
      );
    }

    model = ml5.handPose({
      maxHands: 1
    });

    await model.ready;

    cameraMessage =
      "Allow camera access in your browser.";

    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 }
      },
      audio: false
    });

    camera = document.createElement("video");
    camera.muted = true;
    camera.playsInline = true;

    let ready = new Promise((resolve, reject) => {
      camera.onloadedmetadata = resolve;

      camera.onerror = () => {
        reject(
          new Error("The camera video failed.")
        );
      };
    });

    camera.srcObject = stream;

    await ready;

    camera.width = camera.videoWidth;
    camera.height = camera.videoHeight;

    await camera.play();

    tracking = true;
    cameraMessage = "";
    showPreview = true;

    detectNext();
  } catch (error) {
    tracking = false;

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    cameraMessage =
      error.message + " Click to retry.";

    console.error(error);
  } finally {
    starting = false;
  }
}

async function detectNext() {
  if (!tracking) return;

  try {
    let results = await model.detect(camera);

    latestHand = results[0];

    if (latestHand) {
      lastSeen = millis();
      savePose(latestHand);
    } else {
      poses = [];
    }

    if (tracking) {
      requestAnimationFrame(detectNext);
    }
  } catch (error) {
    tracking = false;

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    cameraMessage =
      "Detection failed: " +
      error.message +
      " Click to retry.";

    console.error(error);
  }
}

//hande tracking window

function drawPreview() {
  if (!tracking || !camera) return;

  let w = min(240, width * 0.3);
  let h = w * camera.height / camera.width;

  push();

  translate(width, 0);
  scale(-1, 1);

  noStroke();
  fill(238, 232, 217, 235);
  rect(0, 0, w, h);

  if (handVisible()) {
    fill(0, 220, 120);

    for (let point of latestHand.keypoints) {
      circle(
        point.x * w / camera.width,
        point.y * h / camera.height,
        4
      );
    }
  }

  pop();

  push();

  noStroke();
  fill("#214f44");
  rect(width - w, h, w, 25);

  fill(255);
  textSize(13);
  textAlign(LEFT, CENTER);

  text(
    handVisible()
      ? "Detected · " + currentPose
      : "No hand detected",
    width - w + 8,
    h + 12
  );

  pop();
}

//mouse interaction

function mousePressed() {
  if (scene === "ready") {
    let insideButton =
      abs(mouseX - width / 2) <= 90 &&
      abs(mouseY - height * 0.65) <= 27;

    if (!insideButton) return;

    startedAt = millis();
    scene = "opening";

    if (!tracking && !starting) {
      enableCamera();
    }

    return;
  }

  if (!tracking && !starting) {
    enableCamera();
  }
}

function keyPressed() {
  if (key === "v" || key === "V") {
    showPreview = !showPreview;
  }

  if (key === "r" || key === "R") {
    resetExperience();
  }
}

function windowResized() {
  let oldWidth = width;
  let oldHeight = height;

  resizeCanvas(windowWidth, windowHeight);

  for (let hand of [player, companion]) {
    if (hand) {
      hand.x *= width / oldWidth;
      hand.y *= height / oldHeight;
    }
  }

  if (inkPosition) {
    inkPosition.x *= width / oldWidth;
    inkPosition.y *= height / oldHeight;
  }

  touchTime = 0;
}

window.addEventListener("pagehide", () => {
  tracking = false;

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }
});
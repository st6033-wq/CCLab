let art = {};
let loadErrors = [];

let scene = "ready";

let startedAt = 0;
let touchTime = 0;
let turnTime = 0;

let sharedMs = 0;
let farewellAt = 0;
let inkPosition;

let generation = 0;
let rebirth = null;

const TOGETHER_TIME = 30000;
const FOLLOW_DELAY = 350;

let openingFrames = [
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

let frameTimes = [
  600, 450, 450, 650,
  450, 300, 300, 350, 600
];

//handtracking

let handModel;
let camera;
let cameraStream;

let startingCamera = false;
let tracking = false;
let cameraMessage = "";

let showPreview = false;

let latestHand;
let lastSeen = 0;

let poseHistory = [];

let pendingPose = "";
let pendingSince = 0;
let currentPose = "1";

let player;
let companion;

//loading

function preload() {
  loadPicture("paper", "background.jpg");

  for (let i = 0; i < openingFrames.length; i++) {
    let name = openingFrames[i];
    loadPicture(name, name + ".PNG");
  }

  loadPicture("handA-reachOut", "handA-reachOut.PNG");

  let poseNames = [
    "1", "stretch", "bend", "fist",
    "'30", "'60", "'90"
  ];

  for (let i = 0; i < poseNames.length; i++) {
    let pose = poseNames[i];

    loadPicture(
      "handA-" + pose,
      "handA-" + pose + ".PNG"
    );

    loadPicture(
      "handB-" + pose,
      "handB-" + pose + ".PNG"
    );
  }

  loadPicture("handA-thumb", "thumbA.PNG");
  loadPicture("handB-thumb", "thumbB.PNG");

  loadPicture("handA-ye", "yeA.PNG");
  loadPicture("handB-ye", "yeB.PNG");

  loadPicture("youngReach", "reachOut.PNG");

  loadGestureSounds();
}

function loadPicture(name, filename) {
  art[name] = loadImage(
    "assets/" + filename,

    function () {
      // 图片加载完成
    },

    function () {
      loadErrors.push(filename);
    }
  );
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
  clearGestureAudio(0.2);

  scene = "ready";

  sharedMs = 0;
  touchTime = 0;

  generation = 0;
  rebirth = null;
  inkPosition = undefined;

  poseHistory = [];
  latestHand = undefined;
  lastSeen = 0;

  currentPose = "1";
  pendingPose = "";
  pendingSince = 0;

  player = new SpriteHand();
  companion = new SpriteHand();
}

//maindrawing

function draw() {
  background("#eee7d8");

  if (loadErrors.length > 0) {
    caption(
      "Missing images\n" + loadErrors.join("\n"),
      height / 2
    );
    return;
  }

  drawPaper();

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

  updateGestureAudio();
}

function drawPaper() {
  let picture = art.paper;

  let pictureScale = max(
    width / picture.width,
    height / picture.height
  );

  image(
    picture,
    (width - picture.width * pictureScale) / 2,
    (height - picture.height * pictureScale) / 2,
    picture.width * pictureScale,
    picture.height * pictureScale
  );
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

  let h = min(
    height * 0.95,
    width * 1.05
  ) * size;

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

//starting

function drawReady() {
  push();

  noStroke();
  fill("#294f47");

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

//opening animation

function drawOpening() {
  let elapsed = millis() - startedAt;
  let boundary = 0;

  for (let i = 0; i < openingFrames.length; i++) {
    if (elapsed < boundary + frameTimes[i]) {
      sprite(
        openingFrames[i],
        width / 2,
        height / 2
      );
      return;
    }

    boundary += frameTimes[i];
  }

  scene = "reach";
}

//tracking condition

function handVisible() {
  return (
    tracking &&
    latestHand &&
    poseHistory.length > 0 &&
    millis() - lastSeen < 650
  );
}

function cameraHint() {
  if (cameraMessage !== "") {
    return cameraMessage;
  }

  if (tracking) {
    return "Raise your RIGHT hand in front of the camera.";
  }

  return (
    "Click to enable the camera.\n" +
    "Then raise your RIGHT hand."
  );
}

//glowing

function glow(x, y, radius, amount = 1) {
  push();

  noStroke();

  for (let i = 20; i >= 1; i--) {
    let diameter = radius * 2 * i / 20;

    fill(
      68,
      185,
      150,
      5 * amount
    );

    circle(x, y, diameter);
  }

  pop();
}

//reaching out and touching

function drawReach() {
  let targetX = width / 2;
  let targetY = height * 0.45;

  sprite(
    "handB-open4",
    targetX,
    targetY
  );

  if (!handVisible()) {
    if (millis() - lastSeen > 650) {
      touchTime = 0;
    }

    caption(cameraHint());
    return;
  }

  let pose = poseHistory[poseHistory.length - 1];

  player.update(pose);

  sprite(
    "handA-reachOut",
    player.x,
    player.y,
    player.size
  );

  let distance = dist(
    player.x,
    player.y,
    targetX,
    targetY
  );

  let contactRadius = min(width, height) * 0.24;

  if (distance < contactRadius) {
    if (touchTime === 0) {
      touchTime = millis();
    }

    let progress = constrain(
      (millis() - touchTime) / 500,
      0,
      1
    );

    glow(
      (player.x + targetX) / 2,
      (player.y + targetY) / 2,
      100,
      progress
    );

    caption("Keep your hand here.");

    if (progress >= 1) {
      companion.update(pose, true);

      touchTime = 0;
      turnTime = millis();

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
//transition after touching

function drawTurn() {
  let progress = constrain(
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
    255 * (1 - progress)
  );

  sprite(
    "handB-open4",
    width / 2,
    height * 0.45,
    1,
    0,
    255 * (1 - progress)
  );

  sprite(
    "handA-1",
    player.x,
    player.y,
    player.size,
    0,
    255 * progress
  );

  sprite(
    "handB-1",
    companion.x - 25,
    companion.y - 15,
    companion.size,
    0,
    255 * progress
  );

  glow(player.x, player.y, 100, 0.7);

  if (progress >= 1) {
    scene = "play";
  }
}

//accompanying interaction

function updatePlayer() {
  if (handVisible()) {
    let newest = poseHistory[poseHistory.length - 1];
    player.update(newest);
  }
}

function drawPlay() {
  let visible = handVisible();

  updatePlayer();

  if (visible) {
    if (!companion.ready) {
      companion.update(
        poseHistory[poseHistory.length - 1],
        true
      );
    }

    let delayedPose;

    for (let i = 0; i < poseHistory.length; i++) {
      let pose = poseHistory[i];

      if (pose.time <= millis() - FOLLOW_DELAY) {
        delayedPose = pose;
      }
    }

    if (delayedPose) {
      companion.update(delayedPose);
    }

    if (!document.hidden) {
      sharedMs += min(deltaTime, 100);
    }
  }

  drawStableHand(companion, "B", -25, -15);
  drawStableHand(player, "A");

  if (player.ready && companion.ready) {
    let distance = dist(
      player.x,
      player.y,
      companion.x - 25,
      companion.y - 15
    );

    if (distance < min(width, height) * 0.16) {
      glow(
        (player.x + companion.x - 25) / 2,
        (player.y + companion.y - 15) / 2,
        85,
        0.5
      );
    }
  }

  drawTrace();

  let message;

  if (generation === 0) {
    message =
      "It follows you. Try moving, opening your hand, or making a fist.";
  } else {
    message =
      "Now a smaller hand follows you. Move gently and let it follow.";
  }

  if (visible) {
    caption(
      message +
      "\nRIGHT hand · Peace: cry · Thumbs up: laugh · V: tracking · R: restart"
    );
  } else {
    caption(cameraHint());
  }

  if (
    generation === 0 &&
    sharedMs >= TOGETHER_TIME
  ) {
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
  offsetX = 0,
  offsetY = 0,
  opacity = 255
) {
  let x = width / 2;
  let y = height * 0.45;

  if (hand.ready && Number.isFinite(hand.x)) {
    x = hand.x;
  }

  if (hand.ready && Number.isFinite(hand.y)) {
    y = hand.y;
  }

  let size = 1;
  let rotation = 0;

  if (Number.isFinite(hand.size)) {
    size = constrain(hand.size, 0.7, 1.3);
  }

  if (Number.isFinite(hand.rotation)) {
    rotation = hand.rotation;
  }

  let name = "hand" + side + "-" + hand.pose;

  if (!art[name] || !art[name].width) {
    name = "hand" + side + "-1";
  }

  if (side === "B" && generation === 1) {
    size *= 0.55;
  }

  sprite(
    name,
    x + offsetX,
    y + offsetY,
    size,
    rotation,
    opacity
  );
}

//remaining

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

//farewell and rebirth

function drawFarewell() {
  updatePlayer();

  let ink = inkPosition;

  if (!ink) {
    ink = {
      x: width / 2,
      y: height * 0.45,
      size: 1
    };
  }

  if (
    !rebirth ||
    rebirth.farewellAt !== farewellAt
  ) {
    rebirth = {
      farewellAt: farewellAt,
      armed: false,
      contactAt: 0,
      wakeAt: 0
    };
  }

  if (rebirth.wakeAt > 0) {
    let progress = constrain(
      (millis() - rebirth.wakeAt) / 1600,
      0,
      1
    );

    sprite(
      "ink-4",
      ink.x,
      ink.y,
      ink.size,
      0,
      255 * (1 - progress)
    );

    sprite(
      "youngReach",
      ink.x,
      ink.y,
      ink.size * lerp(0.4, 0.55, progress),
      0,
      255 * progress
    );

    drawStableHand(player, "A");
    drawTrace();

    glow(
      ink.x,
      ink.y,
      85,
      0.7 * (1 - progress)
    );

    caption("A smaller hand reaches back.");

    if (progress >= 1) {
      generation = 1;
      sharedMs = 0;

      companion = new SpriteHand();

      companion.x = ink.x + 25;
      companion.y = ink.y + 15;
      companion.size = ink.size;
      companion.pose = "1";
      companion.ready = true;

      scene = "play";
    }

    return;
  }

  let elapsed = millis() - farewellAt;

  let progress = constrain(
    elapsed / 5000,
    0,
    1
  );

  drawStableHand(
    companion,
    "B",
    -25,
    -15,
    255 * (1 - progress)
  );

  sprite(
    "ink-4",
    ink.x,
    ink.y,
    ink.size,
    0,
    255 * progress
  );

  drawStableHand(player, "A");
  drawTrace();

  if (progress < 1) {
    caption("Stay for a moment.");
    return;
  }

  scene = "ending";

  if (elapsed < 7000) {
    caption("Their touch stays with you.");
    return;
  }

  let visible = handVisible();
  let distance = Infinity;

  if (visible) {
    distance = dist(
      player.x,
      player.y,
      ink.x,
      ink.y
    );
  }

  let radius = min(width, height) * 0.22;

  if (
    !visible ||
    distance > radius * 1.25
  ) {
    rebirth.armed = true;
  }

  if (!rebirth.armed) {
    caption(
      "Move your hand away for a moment.\n" +
      "Then reach toward the ink."
    );
    return;
  }

  if (!visible) {
    rebirth.contactAt = 0;

    caption(
      "Raise your RIGHT hand.\n" +
      "Reach toward the ink."
    );
    return;
  }

  if (distance < radius) {
    if (rebirth.contactAt === 0) {
      rebirth.contactAt = millis();
    }

    let contactProgress = constrain(
      (millis() - rebirth.contactAt) / 650,
      0,
      1
    );

    glow(
      ink.x,
      ink.y,
      100,
      contactProgress
    );

    caption("Stay close.");

    if (contactProgress >= 1) {
      rebirth.wakeAt = millis();
    }
  } else {
    rebirth.contactAt = 0;

    caption(
      "Reach toward the ink.\n" +
      "Keep your RIGHT hand in view."
    );
  }
}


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

    let speed = 0.45;

    if (instant || !this.ready) {
      speed = 1;
    }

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

//gesture classification

function classify(hand) {
  let p = hand.keypoints;

  let length = max(
    1,
    dist(
      p[0].x, p[0].y,
      p[9].x, p[9].y
    )
  );

  let fingerBases = [5, 9, 13, 17];
  let fingers = [];
  let extended = 0;

  for (let i = 0; i < fingerBases.length; i++) {
    let base = fingerBases[i];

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

    let isExtended =
      tipDistance > jointDistance * 1.12;

    fingers.push(isExtended);

    if (isExtended) {
      extended++;
    }
  }

  let indexUp = fingers[0];
  let middleUp = fingers[1];
  let ringUp = fingers[2];
  let pinkyUp = fingers[3];

  let isPeace =
    indexUp &&
    middleUp &&
    !ringUp &&
    !pinkyUp &&
    dist(
      p[8].x, p[8].y,
      p[12].x, p[12].y
    ) > length * 0.25;

  // 拇指关节两侧向量的夹角
  let ax = p[2].x - p[3].x;
  let ay = p[2].y - p[3].y;

  let bx = p[4].x - p[3].x;
  let by = p[4].y - p[3].y;

  let thumbCosine =
    (ax * bx + ay * by) /
    max(
      1,
      Math.hypot(ax, ay) * Math.hypot(bx, by)
    );

  let isThumbUp =
    extended === 0 &&
    thumbCosine < -0.65 &&
    p[4].y < p[2].y - length * 0.25 &&
    dist(
      p[4].x, p[4].y,
      p[5].x, p[5].y
    ) > length * 0.55;

  let name = "1";

  if (isPeace) {
    name = "ye";
  } else if (isThumbUp) {
    name = "thumb";
  } else if (extended <= 1) {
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
    name: name,
    extended: extended,
    length: length
  };
}


function palmTurn(hand) {
  let p = hand.keypoints3D;

  if (!p || p.length < 21) {
    return 0;
  }

  let ax = p[5].x - p[0].x;
  let ay = p[5].y - p[0].y;
  let az = p[5].z - p[0].z;

  let bx = p[17].x - p[0].x;
  let by = p[17].y - p[0].y;
  let bz = p[17].z - p[0].z;

  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;

  let magnitude = Math.hypot(nx, ny, nz);

  if (
    !Number.isFinite(magnitude) ||
    magnitude < 0.000001
  ) {
    return 0;
  }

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

  let centerX = (p[0].x + p[9].x) / 2;
  let centerY = (p[0].y + p[9].y) / 2;

  poseHistory.push({
    time: millis(),

    nx: constrain(
      1 - centerX / camera.width,
      0.05,
      0.95
    ),

    ny: constrain(
      centerY / camera.height,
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

    pose: currentPose
  });

  while (
    poseHistory.length > 1 &&
    poseHistory[0].time < millis() - 1800
  ) {
    poseHistory.splice(0, 1);
  }
}

//camera model

async function enableCamera() {
  if (startingCamera || tracking) return;

  startingCamera = true;
  cameraMessage = "Loading the hand model…";

  try {
    if (typeof ml5 === "undefined") {
      throw new Error(
        "ml5 did not load. Check your connection."
      );
    }

    if (!navigator.mediaDevices) {
      throw new Error(
        "Open this page with Live Server or HTTPS."
      );
    }

    if (!handModel) {
      handModel = ml5.handPose({
        maxHands: 1
      });

      await handModel.ready;
    } else {
      await handModel.ready;
    }

    cameraMessage =
      "Allow camera access in your browser.";

    cameraStream =
      await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

    camera = document.createElement("video");

    camera.muted = true;
    camera.playsInline = true;

    let videoReady = new Promise(
      function (resolve, reject) {
        camera.onloadedmetadata = resolve;

        camera.onerror = function () {
          reject(
            new Error("The camera video failed.")
          );
        };
      }
    );

    camera.srcObject = cameraStream;

    await videoReady;

    camera.width = camera.videoWidth;
    camera.height = camera.videoHeight;

    await camera.play();

    tracking = true;
    cameraMessage = "";
    showPreview = true;

    detectNext();
  } catch (error) {
    tracking = false;

    if (cameraStream) {
      cameraStream.getTracks().forEach(
        function (track) {
          track.stop();
        }
      );
    }

    handModel = undefined;

    cameraMessage =
      error.message + " Click to retry.";

    console.error(error);
  } finally {
    startingCamera = false;
  }
}

async function detectNext() {
  if (!tracking) return;

  try {
    let results = await handModel.detect(camera);

    latestHand = results[0];

    if (latestHand) {
      lastSeen = millis();
      savePose(latestHand);
    } else {
      poseHistory = [];
    }

    if (tracking) {
      requestAnimationFrame(detectNext);
    }
  } catch (error) {
    tracking = false;
    latestHand = undefined;
    poseHistory = [];

    if (cameraStream) {
      cameraStream.getTracks().forEach(
        function (track) {
          track.stop();
        }
      );
    }

    cameraMessage =
      "Detection failed: " +
      error.message +
      " Click to retry.";

    console.error(error);
  }
}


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

    for (
      let i = 0;
      i < latestHand.keypoints.length;
      i++
    ) {
      let point = latestHand.keypoints[i];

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

  let message = "No hand detected";

  if (handVisible()) {
    message = "Detected · " + currentPose;
  }

  text(
    message,
    width - w + 8,
    h + 12
  );

  pop();
}

//keyboard

function mousePressed() {
  if (scene === "ready") {
    let insideButton =
      abs(mouseX - width / 2) <= 90 &&
      abs(mouseY - height * 0.65) <= 27;

    if (!insideButton) return;

    startGestureAudio();

    startedAt = millis();
    scene = "opening";

    if (!tracking && !startingCamera) {
      enableCamera();
    }

    return;
  }

  if (!soundEnabled) {
    startGestureAudio();
  }

  if (!tracking && !startingCamera) {
    enableCamera();
  }
}

function keyPressed() {
  if (key === "v" || key === "V") {
    showPreview = !showPreview;
  }

  if (key === "m" || key === "M") {
    toggleGestureSound();
  }

  if (key === "r" || key === "R") {
    resetExperience();
  }
}

//window

function windowResized() {
  let oldWidth = width;
  let oldHeight = height;

  resizeCanvas(windowWidth, windowHeight);

  let handList = [player, companion];

  for (let i = 0; i < handList.length; i++) {
    let hand = handList[i];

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

  if (rebirth) {
    rebirth.contactAt = 0;
  }
}

window.addEventListener("pagehide", function () {
  tracking = false;

  clearGestureAudio(0.1);

  if (cameraStream) {
    cameraStream.getTracks().forEach(
      function (track) {
        track.stop();
      }
    );
  }
});
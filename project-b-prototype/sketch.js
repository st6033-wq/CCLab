// --------------------
// 图片与场景
// --------------------

let art = {};
let loadErrors = [];

let scene = "opening";
let startedAt = 0;
let touchTime = 0;
let turnTime = 0;

// 墨团 → 拳头 → 张开手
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

// 每张开场图片停留的毫秒数
let frameTime = [
  600, 450, 450, 650,
  450, 300, 300, 350, 600
];

// --------------------
// 手部识别
// --------------------

let model;
let camera;
let stream;

let starting = false;
let tracking = false;
let cameraMessage = "";

let showPreview = false;
let latestHand;
let lastSeen = 0;

// 保存一段动作，让另一只手延迟跟随
let poses = [];

let pendingPose = "";
let pendingSince = 0;
let currentPose = "1";

let player;
let companion;

// --------------------
// 加载图片
// --------------------

function preload() {
  let names = [...frames, "handA-reachOut"];

  // 注意：'30、'60、'90 包含文件名中的单引号
  let posesToLoad = [
    "1",
    "stretch",
    "bend",
    "fist",
    "'30",
    "'60",
    "'90"
  ];

  for (let side of ["A", "B"]) {
    for (let pose of posesToLoad) {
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

// --------------------
// 初始化
// --------------------

function setup() {
  let canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent("canvas-root");

  pixelDensity(1);

  textFont("Georgia");
  textAlign(CENTER, CENTER);

  player = new SpriteHand();
  companion = new SpriteHand();

  startedAt = millis();
}

// --------------------
// 主画面
// --------------------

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

  if (scene === "opening") {
    drawOpening();
  } else if (scene === "reach") {
    drawReach();
  } else if (scene === "turn") {
    drawTurn();
  } else if (scene === "play") {
    drawPlay();
  }

  if (showPreview) {
    drawPreview();
  }
}

function drawPaper() {
  let picture = art.paper;

  let scale = max(
    width / picture.width,
    height / picture.height
  );

  image(
    picture,
    (width - picture.width * scale) / 2,
    (height - picture.height * scale) / 2,
    picture.width * scale,
    picture.height * scale
  );
}

// 显示你画的素材。
// MULTIPLY 让图片的白色底融入纸张。
function sprite(
  name,
  x,
  y,
  size = 1,
  rotation = 0,
  opacity = 255
) {
  let picture = art[name];

  if (!picture) return;

  // 如果之后觉得手整体太大或太小，调整这里的 0.95。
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

function caption(message, y = height * 0.9) {
  push();

  noStroke();
  fill(33, 76, 65);

  textSize(constrain(width * 0.016, 15, 22));
  textLeading(27);

  text(message, width / 2, y);

  pop();
}

// --------------------
// 第一阶段：开场动画
// --------------------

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

// --------------------
// 第二阶段：伸手与接触
// --------------------

function handVisible() {
  return (
    tracking &&
    latestHand &&
    poses.length > 0 &&
    millis() - lastSeen < 650
  );
}

function drawReach() {
  let targetX = width / 2;
  let targetY = height * 0.45;

  // 等待你的那只手
  sprite("handB-open4", targetX, targetY);

  if (!handVisible()) {
    // 短暂丢失识别时，保留接触进度
    if (millis() - lastSeen > 650) {
      touchTime = 0;
    }

    caption(
      cameraMessage ||
      (
        tracking
          ? "Raise one hand in front of the camera."
          : "Click to enable the camera and raise one hand."
      )
    );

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

  // 扩大接触范围，不再要求特定手势
  let contactRadius = min(width, height) * 0.24;

  let near = dist(
    player.x,
    player.y,
    targetX,
    targetY
  ) < contactRadius;

  if (near) {
    if (touchTime === 0) {
      touchTime = millis();
    }

    let progress = constrain(
      (millis() - touchTime) / 500,
      0,
      1
    );

    // 接触进度圈
    push();

    noFill();
    strokeWeight(3);

    stroke(63, 151, 139, 45);
    circle(targetX, targetY, 90);

    stroke(63, 151, 139, 210);
    arc(
      targetX,
      targetY,
      90,
      90,
      -HALF_PI,
      -HALF_PI + TWO_PI * progress
    );

    pop();

    caption("Stay here for a moment.");

    if (progress >= 1) {
      companion.update(pose, true);

      turnTime = millis();
      touchTime = 0;
      scene = "turn";
    }
  } else {
    touchTime = 0;

    caption(
      "Move your drawn hand toward the waiting hand."
    );
  }
}

// --------------------
// 第四阶段：两只手一起活动
// --------------------

function drawPlay() {
  let visible = handVisible();

  if (visible && poses.length > 0) {
    let now = poses[poses.length - 1];

    player.update(now);

    // 刚进入互动时，先让另一只手出现在对应位置
    if (!companion.ready) {
      companion.update(now, true);
    }

    let delayed;

    for (let pose of poses) {
      if (pose.time <= millis() - 350) {
        delayed = pose;
      }
    }

    if (delayed) {
      companion.update(delayed);
    }
  }

  // 始终画出两只手，不再依赖 ready 才显示。
  // 数据暂时异常时，使用默认位置和基础手势。
  drawStableHand(companion, "B", -25, -15);
  drawStableHand(player, "A", 0, 0);

  caption(
    visible
      ? "Move, open, curl or turn your hand.\nV · tracking view     R · replay"
      : (
        cameraMessage ||
        "Bring your hand back into view.\nV · tracking view"
      )
  );
}

function drawStableHand(hand, side, offsetX, offsetY) {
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

  let imageName = "hand" + side + "-" + hand.pose;

  // 找不到对应姿势时，保留基础手的图片
  if (!art[imageName] || !art[imageName].width) {
    imageName = "hand" + side + "-1";
  }

  sprite(
    imageName,
    x + offsetX,
    y + offsetY,
    size,
    rotation
  );
}

// --------------------
// 素材手：位置、大小、旋转
// --------------------

class SpriteHand {
  constructor() {
    this.x = 0;
    this.y = 0;

    this.size = 1;
    this.rotation = 0;

    this.pose = "1";
    this.ready = false;
  }

  update(target, instant = false) {
    if (!target) return;

    let speed = instant || !this.ready ? 1 : 0.45;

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

    this.size = lerp(
      this.size,
      target.size,
      speed
    );

    this.rotation = lerp(
      this.rotation,
      target.rotation,
      speed
    );

    this.pose = target.pose;
    this.ready = true;
  }

  display(side, dx, dy) {
    if (!this.ready) return;

    sprite(
      "hand" + side + "-" + this.pose,
      this.x + dx,
      this.y + dy,
      this.size,
      this.rotation
    );
  }
}

// --------------------
// 判断手势，选择对应素材
// --------------------

function classify(hand) {
  let p = hand.keypoints;

  let length = max(
    1,
    dist(p[0].x, p[0].y, p[9].x, p[9].y)
  );

  let extended = 0;

  // 食指、中指、无名指、小指
  for (let base of [5, 9, 13, 17]) {
    let tip = p[base + 3];
    let joint = p[base + 1];

    let tipDistance = dist(
      p[0].x,
      p[0].y,
      tip.x,
      tip.y
    );

    let jointDistance = dist(
      p[0].x,
      p[0].y,
      joint.x,
      joint.y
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
        p[8].x,
        p[8].y,
        p[20].x,
        p[20].y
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

// 根据三维关键点估计掌面的侧转程度。
// 这里是近似分类，不是精确测量角度。
function palmTurn(hand) {
  let p = hand.keypoints3D;

  if (!p || p.length < 21) {
    return 0;
  }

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

  if (magnitude < 0.000001) {
    return 0;
  }

  return (
    Math.acos(
      Math.min(1, Math.abs(nz) / magnitude)
    ) * 180 / Math.PI
  );
}

// --------------------
// 保存识别到的动作
// --------------------

function savePose(hand) {
  let p = hand.keypoints;
  let result = classify(hand);

  // 新手势稳定一小段时间再切图，减少闪烁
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

    // 左右镜像，让移动方向符合照镜子的感觉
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

  // 只保留最近的动作
  while (
    poses.length > 1 &&
    poses[0].time < millis() - 1800
  ) {
    poses.shift();
  }
}

// --------------------
// 开启摄像头与模型
// --------------------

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

// 每次检测完成后，才开始下一次检测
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

// --------------------
// 右上角：只显示识别点
// --------------------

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
    noStroke();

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

// --------------------
// 点击与键盘
// --------------------

function mousePressed() {
  if (
    scene !== "opening" &&
    !tracking &&
    !starting
  ) {
    enableCamera();
  }
}

function keyPressed() {
  if (key === "v" || key === "V") {
    showPreview = !showPreview;
  }

  if (key === "r" || key === "R") {
    scene = "opening";
    startedAt = millis();

    poses = [];
    touchTime = 0;

    player = new SpriteHand();
    companion = new SpriteHand();
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);

  poses = [];
  touchTime = 0;

  player = new SpriteHand();
  companion = new SpriteHand();
}

// 离开页面时关闭摄像头
window.addEventListener("pagehide", () => {
  tracking = false;

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }
});

// 第三阶段：从伸手过渡到两只手互动
function drawTurn() {
  let amount = constrain(
    (millis() - turnTime) / 900,
    0,
    1
  );

  // 伸手素材逐渐淡出
  sprite(
    "handA-reachOut",
    player.x,
    player.y,
    player.size,
    0,
    255 * (1 - amount)
  );

  sprite(
    "handB-open4",
    width / 2,
    height * 0.45,
    1,
    0,
    255 * (1 - amount)
  );

  // 立起来的两只手逐渐出现
  sprite(
    "handA-1",
    player.x,
    player.y,
    player.size,
    0,
    255 * amount
  );

  sprite(
    "handB-1",
    companion.x - 25,
    companion.y - 15,
    companion.size,
    0,
    255 * amount
  );

  // 过渡完成，进入跟随互动
  if (amount >= 1) {
    scene = "play";
  }
}
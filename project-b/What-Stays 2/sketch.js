let drawings = [];

let imageNames = [
  "ink-1",
  "ink-2",
  "ink-3",
  "ink-4",
  "fist",
  "hand-1",
  "hand-2",
  "hand-3",
  "hand-4"
];

let durations = [
  650,
  500,
  500,
  700,
  550,
  400,
  400,
  500,
  800
];

let scene = "title";
let startedAt = 0;
let finishedAt = 0;
let failedImages = [];

//Load drawings

function preload() {
  for (let i = 0; i < imageNames.length; i++) {
    let filename = imageNames[i] + ".PNG";

    drawings.push(
      loadImage(
        "assets/" + filename,
        undefined,
        function () {
          failedImages.push(filename);
        }
      )
    );
  }
}


function setup() {
  createCanvas(windowWidth, windowHeight);

  pixelDensity(1);

  textFont("Georgia");
  textAlign(CENTER, CENTER);

  describe(
    "An ink wash gradually becomes a fist, then an open hand."
  );
}


function draw() {
  background("#eee7d8");

  if (failedImages.length > 0) {
    drawMessage(
      "Could not load\n" + failedImages.join("\n"),
      height / 2,
      22,
      255
    );

    return;
  }

  if (scene === "title") {
    drawPicture(drawings[0], 255);
    drawTitle();
  } else if (scene === "playing") {
    drawAnimation();
  } else if (scene === "finished") {
    drawPicture(drawings[8], 255);

    let opacity = constrain(
      map(
        millis() - finishedAt,
        1800,
        3000,
        0,
        120
      ),
      0,
      120
    );

    drawMessage(
      "Click to replay",
      height * 0.92,
      15,
      opacity
    );
  }
}


function drawPicture(picture, opacity) {
  let pictureScale = min(
    width / picture.width,
    height / picture.height
  );

  let pictureWidth = picture.width * pictureScale;
  let pictureHeight = picture.height * pictureScale;

  let x = (width - pictureWidth) / 2;
  let y = (height - pictureHeight) / 2;

  push();

  tint(255, opacity);

  image(
    picture,
    x,
    y,
    pictureWidth,
    pictureHeight
  );

  pop();
}


function drawTitle() {
  let titleSize = constrain(width * 0.055, 32, 68);

  drawMessage(
    "What Stays",
    height * 0.25,
    titleSize,
    235
  );

  drawMessage(
    "Click to begin",
    height * 0.86,
    17,
    155
  );
}

function drawMessage(message, y, size, opacity) {
  push();

  noStroke();
  fill(36, 69, 58, opacity);

  textSize(size);
  textLeading(size * 1.4);

  text(message, width / 2, y);

  pop();
}


function drawAnimation() {
  let elapsed = millis() - startedAt;
  let frameStart = 0;
  let frameIndex = drawings.length - 1;

  for (let i = 0; i < durations.length; i++) {
    let frameEnd = frameStart + durations[i];

    if (elapsed < frameEnd) {
      frameIndex = i;
      break;
    }

    frameStart = frameEnd;
  }

  let totalDuration = 0;

  for (let i = 0; i < durations.length; i++) {
    totalDuration += durations[i];
  }

  if (elapsed >= totalDuration) {
    scene = "finished";
    finishedAt = millis();

    drawPicture(drawings[8], 255);

    return;
  }

  if (frameIndex > 0) {
    drawPicture(drawings[frameIndex - 1], 255);

    let transitionDuration = 180;

    let opacity = constrain(
      map(
        elapsed - frameStart,
        0,
        transitionDuration,
        0,
        255
      ),
      0,
      255
    );

    drawPicture(drawings[frameIndex], opacity);
  } else {
    drawPicture(drawings[0], 255);
  }
}


function beginAnimation() {
  if (failedImages.length > 0) {
    return;
  }

  startedAt = millis();
  scene = "playing";
}

function mousePressed() {
  if (scene === "title" || scene === "finished") {
    beginAnimation();
  }
}

function keyPressed() {
  if (
    (key === " " || keyCode === ENTER) &&
    scene !== "playing"
  ) {
    beginAnimation();
    return false;
  }
}


function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
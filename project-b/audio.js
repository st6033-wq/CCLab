// ====================
// 声音素材
// 每组三个音对应左、中、右
// ====================

let sounds = [];
let soundReady = [];
let soundErrors = [];
let soundStopAt = [];

let soundEnabled = false;
let soundMuted = false;

let currentSound = -1;
let currentSoundKey = "";

let candidateSoundKey = "";
let candidateSoundSince = 0;
let lastSoundChange = -1000;

let soundRegion = -1;

let soundFiles = [
    // 张手
    "cello-C2.wav",
    "cello-D3.wav",
    "cello-C4.wav",

    // 半弯
    "cello-E2.wav",
    "cello-F3.wav",
    "cello-G4.wav",

    // 握拳
    "cello-G2.wav",
    "cello-A3.wav",
    "cello-B4.wav",

    // 比耶、竖拇指
    "cry.mp3",
    "laugh.mp3"
];

// 可单独调整每个文件的音量
let soundVolumes = [
    0.8, 0.8, 0.8,
    0.8, 0.8, 0.8,
    0.8, 0.8, 0.8,
    0.8, 0.8
];

// ====================
// 在 preload() 中加载
// ====================

function loadGestureSounds() {
    for (let i = 0; i < soundFiles.length; i++) {
        soundReady[i] = false;
        soundStopAt[i] = 0;

        sounds[i] = loadSound(
            "assets/audio/" + soundFiles[i],

            function () {
                soundReady[i] = true;
            },

            function () {
                soundErrors.push(soundFiles[i]);
            }
        );
    }
}

// ====================
// 点击后解锁音频
// ====================

function startGestureAudio() {
    userStartAudio().then(function () {
        soundEnabled = true;
    }).catch(function (error) {
        soundEnabled = false;
        console.error(error);
    });
}

// ====================
// 淡出与停止
// ====================

function fadeCurrentSound(seconds) {
    if (
        currentSound >= 0 &&
        soundReady[currentSound]
    ) {
        sounds[currentSound].setVolume(
            0,
            seconds
        );

        soundStopAt[currentSound] =
            millis() + seconds * 1000;
    }

    currentSound = -1;
}

function clearGestureAudio(seconds = 0.3) {
    fadeCurrentSound(seconds);

    currentSoundKey = "";
    candidateSoundKey = "";
    candidateSoundSince = 0;

    soundRegion = -1;
    lastSoundChange = -1000;
}

// ====================
// 根据手势与分区播放
// ====================

function updateGestureAudio() {
    // 完成之前安排的淡出
    for (let i = 0; i < sounds.length; i++) {
        if (
            soundStopAt[i] > 0 &&
            millis() >= soundStopAt[i]
        ) {
            sounds[i].stop();
            soundStopAt[i] = 0;
        }
    }

    if (
        scene !== "play" ||
        !handVisible() ||
        document.hidden ||
        soundMuted ||
        !soundEnabled
    ) {
        if (currentSoundKey !== "") {
            let fadeTime = 0.3;

            if (scene === "farewell") {
                fadeTime = 2;
            }

            clearGestureAudio(fadeTime);
        }

        drawSoundGuide();
        return;
    }

    // --------------------
    // 判断左、中、右
    // --------------------

    let x = player.x / width;

    // 分区边界留一点余量，避免反复切换
    if (
        soundRegion < 0 ||
        x < soundRegion / 3 - 0.035 ||
        x > (soundRegion + 1) / 3 + 0.035
    ) {
        if (x < 1 / 3) {
            soundRegion = 0;
        } else if (x < 2 / 3) {
            soundRegion = 1;
        } else {
            soundRegion = 2;
        }
    }

    // --------------------
    // 根据手势选择数组编号
    // --------------------

    let nextSound = soundRegion;

    let shortSound = false;
    let humanSound = false;

    if (player.pose === "bend") {
        nextSound = 3 + soundRegion;
    } else if (player.pose === "fist") {
        nextSound = 6 + soundRegion;
        shortSound = true;
    } else if (player.pose === "ye") {
        nextSound = 9;
        humanSound = true;
    } else if (player.pose === "thumb") {
        nextSound = 10;
        humanSound = true;
    }

    // 人声编号不随分区改变，因此跨区不重播
    let nextKey = "sound-" + nextSound;

    if (nextKey !== candidateSoundKey) {
        candidateSoundKey = nextKey;
        candidateSoundSince = millis();
    }

    let stableEnough =
        millis() - candidateSoundSince >= 180;

    let intervalEnough =
        millis() - lastSoundChange >= 450;

    if (
        nextKey !== currentSoundKey &&
        stableEnough &&
        intervalEnough &&
        soundReady[nextSound]
    ) {
        fadeCurrentSound(0.3);

        // 重新使用这个声音时，取消之前的待停止状态
        soundStopAt[nextSound] = 0;

        sounds[nextSound].stop();
        sounds[nextSound].playMode("restart");
        sounds[nextSound].setVolume(0);

        if (humanSound) {
            sounds[nextSound].play();
        } else if (shortSound) {
            sounds[nextSound].play(
                0,
                1,
                0,
                0,
                0.95
            );
        } else {
            sounds[nextSound].loop();
        }

        sounds[nextSound].setVolume(
            soundVolumes[nextSound],
            0.2
        );

        currentSound = nextSound;
        currentSoundKey = nextKey;
        lastSoundChange = millis();
    }

    drawSoundGuide();
}

// ====================
// 声音提示
// ====================

function drawSoundGuide() {
    if (
        scene !== "reach" &&
        scene !== "play"
    ) {
        return;
    }

    push();

    noStroke();
    textAlign(CENTER, CENTER);
    textSize(13);

    let labels = ["LOW", "MID", "HIGH"];

    for (let i = 0; i < 3; i++) {
        if (i === soundRegion) {
            fill(33, 76, 65, 220);
        } else {
            fill(33, 76, 65, 100);
        }

        text(
            labels[i],
            width * (i + 0.5) / 3,
            height * 0.12
        );
    }

    fill(33, 76, 65);
    textSize(12);

    let message =
        "Change gesture or region to change the sound. M: mute.";

    if (soundMuted) {
        message =
            "Sound muted. Press M to unmute.";
    }

    if (soundErrors.length > 0) {
        message =
            "Sound missing: " +
            soundErrors.join(", ");
    }

    text(
        message,
        width / 2,
        height * 0.97
    );

    pop();
}

// ====================
// 静音
// ====================

function toggleGestureSound() {
    soundMuted = !soundMuted;

    clearGestureAudio(0.2);

    if (!soundMuted) {
        startGestureAudio();
    }
}

// 页面进入后台时收住声音
document.addEventListener(
    "visibilitychange",
    function () {
        if (document.hidden) {
            clearGestureAudio(0.2);
        }
    }
);
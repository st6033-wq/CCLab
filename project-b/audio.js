const celloFiles = {
    C2: "cello-C2.wav",
    E2: "cello-E2.wav",
    G2: "cello-G2.wav",

    D3: "cello-D3.wav",
    F3: "cello-F3.wav",
    A3: "cello-A3.wav",

    C4: "cello-C4.wav",
    G4: "cello-G4.wav",
    B4: "cello-B4.wav",

    cry: "cry.mp3",
    laugh: "laugh.mp3"
};

const gestureNotes = {
    open: ["C2", "D3", "C4"],
    bend: ["E2", "F3", "G4"],
    fist: ["G2", "A3", "B4"],

    cry: ["cry", "cry", "cry"],
    laugh: ["laugh", "laugh", "laugh"]
};

const cello = {
    context: null,
    master: null,

    buffers: {},
    levels: {},

    loading: false,
    loaded: false,
    message: "",
    muted: false,

    voices: new Set(),

    candidate: "",
    since: 0,

    current: "",
    changedAt: -Infinity,

    zone: -1,
    nextAt: 0,
    lastScene: ""
};


async function startGestureAudio() {
    try {
        if (!cello.context) {
            const Context =
                window.AudioContext ||
                window.webkitAudioContext;

            if (!Context) {
                throw new Error("Web Audio is unavailable.");
            }

            cello.context = new Context();

            cello.master = cello.context.createGain();

            // 整体音量，可在这里调整
            cello.master.gain.value = 0.65;

            cello.master.connect(
                cello.context.destination
            );
        }

        await cello.context.resume();

        if (cello.loaded || cello.loading) return;

        cello.loading = true;
        cello.message = "Loading sound…";

        let failed = [];

        await Promise.all(
            Object.entries(celloFiles).map(
                async ([note, file]) => {
                    try {
                        const response = await fetch(
                            "assets/audio/" + file
                        );

                        if (!response.ok) {
                            throw new Error(
                                file + " · HTTP " + response.status
                            );
                        }

                        const buffer =
                            await cello.context.decodeAudioData(
                                await response.arrayBuffer()
                            );

                        cello.buffers[note] = buffer;

                        // 用持续部分估计音量，平衡不同录音
                        let squares = 0;
                        let count = 0;
                        let peak = 0;

                        for (
                            let channel = 0;
                            channel < buffer.numberOfChannels;
                            channel++
                        ) {
                            const data =
                                buffer.getChannelData(channel);

                            for (let i = 0; i < data.length; i++) {
                                peak = Math.max(
                                    peak,
                                    Math.abs(data[i])
                                );
                            }

                            for (
                                let i = Math.floor(data.length * 0.2);
                                i < data.length * 0.7;
                                i += 4
                            ) {
                                squares += data[i] * data[i];
                                count++;
                            }
                        }

                        const rms = Math.sqrt(
                            squares / Math.max(1, count)
                        );

                        cello.levels[note] = Math.min(
                            4,
                            0.06 / Math.max(rms, 0.0001),
                            0.5 / Math.max(peak, 0.0001)
                        );
                    } catch (error) {
                        failed.push(file);
                        console.error(error);
                    }
                }
            )
        );

        cello.loaded = true;

        cello.message = failed.length
            ? "Sound missing: " + failed.join(", ")
            : "";
    } catch (error) {
        cello.message =
            "Sound: " + error.message +
            " Click to retry.";

        console.error(error);
    } finally {
        cello.loading = false;
    }
}


function stopGestureVoices(seconds = 0.4) {
    if (!cello.context) return;

    const now = cello.context.currentTime;

    for (const voice of cello.voices) {
        if (voice.stopping) continue;

        voice.stopping = true;

        const param = voice.gain.gain;

        if (param.cancelAndHoldAtTime) {
            param.cancelAndHoldAtTime(now);
        } else {
            const value = param.value;

            param.cancelScheduledValues(now);
            param.setValueAtTime(value, now);
        }

        param.linearRampToValueAtTime(
            0,
            now + seconds
        );

        voice.source.stop(
            now + seconds + 0.02
        );
    }
}


function playCello(note, short = false) {
    const ctx = cello.context;
    const buffer = cello.buffers[note];

    if (!ctx || !buffer) return;

    const now = ctx.currentTime;

    const isHuman =
        note === "cry" || note === "laugh";

    const offset = isHuman
        ? 0
        : buffer.duration * 0.2;

    const duration = isHuman
        ? buffer.duration
        : Math.min(
            short ? 0.95 : 4,
            buffer.duration - offset - 0.05
        );

    if (duration <= 0) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gain = ctx.createGain();

    source.connect(gain);
    gain.connect(cello.master);

    const attack = Math.min(
        isHuman ? 0.03 : short ? 0.1 : 0.35,
        duration * 0.2
    );

    const release = Math.min(
        isHuman ? 0.15 : short ? 0.45 : 0.5,
        duration * 0.3
    );

    const level = cello.levels[note] || 1;

    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
        level,
        now + attack
    );

    gain.gain.setValueAtTime(
        level,
        now + duration - release
    );

    gain.gain.linearRampToValueAtTime(
        0,
        now + duration
    );

    const voice = {
        source,
        gain,
        stopping: false
    };

    cello.voices.add(voice);

    source.onended = () => {
        source.disconnect();
        gain.disconnect();

        cello.voices.delete(voice);
    };

    source.start(
        now,
        offset,
        duration
    );

    cello.nextAt = isHuman || short
        ? Infinity
        : now + duration - release;
}



function updateGestureAudio() {
    if (scene !== cello.lastScene) {
        if (scene !== "play") {
            clearGestureAudio(
                scene === "farewell" ? 3 : 0.4
            );
        }

        cello.lastScene = scene;
    }

    if (
        cello.context &&
        cello.context.state === "running"
    ) {
        if (
            scene === "play" &&
            !document.hidden &&
            handVisible() &&
            !cello.muted
        ) {
            const nx = player.x / width;

            // 分区边界留一点余量，减少来回切换
            if (cello.zone < 0) {
                cello.zone =
                    nx < 1 / 3 ? 0 :
                        nx < 2 / 3 ? 1 : 2;
            } else if (
                nx < cello.zone / 3 - 0.035 ||
                nx > (cello.zone + 1) / 3 + 0.035
            ) {
                cello.zone =
                    nx < 1 / 3 ? 0 :
                        nx < 2 / 3 ? 1 : 2;
            }

            const group =
                player.pose === "ye" ? "cry" :
                    player.pose === "thumb" ? "laugh" :
                        player.pose === "fist" ? "fist" :
                            player.pose === "bend" ? "bend" :
                                "open";

            const isHuman =
                group === "cry" || group === "laugh";

            const key = isHuman
                ? group
                : group + ":" + cello.zone;
            const now = cello.context.currentTime;

            if (key !== cello.candidate) {
                cello.candidate = key;
                cello.since = now;
            }

            if (
                key !== cello.current &&
                now - cello.since >= 0.18 &&
                now - cello.changedAt >= 0.45
            ) {
                stopGestureVoices(0.3);

                cello.current = key;
                cello.changedAt = now;

                playCello(
                    gestureNotes[group][cello.zone],
                    group === "fist"
                );
            } else if (
                key === cello.current &&
                group !== "fist" &&
                now >= cello.nextAt
            ) {
                playCello(
                    gestureNotes[group][cello.zone]
                );
            }
        } else if (
            scene === "play" &&
            cello.current
        ) {
            clearGestureAudio(0.5);
        }
    }

    drawSoundGuide();
}


function drawSoundGuide() {
    if (
        scene !== "play" &&
        scene !== "reach"
    ) {
        return;
    }

    push();

    noStroke();
    textAlign(CENTER, CENTER);
    textSize(13);

    for (let i = 0; i < 3; i++) {
        fill(
            33, 76, 65,
            cello.zone === i ? 200 : 100
        );

        text(
            ["LOW", "MID", "HIGH"][i],
            width * (i + 0.5) / 3,
            height * 0.12
        );
    }

    fill(33, 76, 65);
    textSize(12);

    const label = cello.message || (
        cello.muted
            ? "Sound muted · M to unmute"
            : "Change gesture or region to change the sound. · M to mute"
    );

    text(
        label,
        width / 2,
        height * 0.97
    );

    pop();
}


window.addEventListener("keydown", event => {
    if (
        event.key.toLowerCase() !== "m" ||
        event.repeat
    ) {
        return;
    }

    cello.muted = !cello.muted;

    if (cello.muted) {
        clearGestureAudio(0.2);
    }
});

window.addEventListener("pointerdown", () => {
    if (
        cello.context &&
        (
            cello.context.state === "suspended" ||
            !cello.loaded
        )
    ) {
        startGestureAudio();
    }
});

document.addEventListener(
    "visibilitychange",
    () => {
        if (document.hidden) {
            clearGestureAudio(0.2);
        }
    }
);

window.addEventListener("pagehide", () => {
    clearGestureAudio(0.1);
});
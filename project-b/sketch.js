let pictures = {}, sounds = {}, missing = [];
let model, video, points, player, elder, child;
let scene = 'welcome', age = 0, active = 0, hold = 0, step = 0;
let playerName = 'Friends', address = 'Mama';
let lastSeen = -99999, wrongHand = false, distanceHint = '';
let pending = '1', pendingSince = 0, stablePose = '1';
let muted = false, trackingVisible = false, wakeReady = false;
let lastNote = -99999, lastVoice = -99999, musicKey = '';
let voicePose = '', voiceSince = 0, voicePlayed = false;
let clearWords, mistyWords;
let revealTarget = .1, revealEdge = .1, wipeStarted = false, cursorX = .1, cursorY = .45;
let celloVoices = [];
let traceX = [], traceY = [];
let RIGHT_LABEL = 'Right';
let THEME = 'What we are given lives on in what we give.';
let opening = ['ink-1', 'ink-2', 'ink-3', 'ink-4', 'handB-open0',
  'handB-open1', 'handB-open2', 'handB-open3', 'handB-open4'];
let frameTimes = [550, 450, 450, 650, 120, 100, 100, 100, 500];
let noteNames = ['C2', 'E2', 'G2', 'D3', 'F3', 'A3', 'C4', 'G4'];
let stepPoses = ['1', '1', '1', 'fist', 'stretch', 'thumb', 'down', 'ye'];
let stepX = [.22, .5, .78, .5, .5, .5, .5, .5];
let guideNotes = ['G4', 'C4', 'G2', 'A3', 'C4', 'G4', 'D3', 'C4'];
let stepWords = ['Follow me to the left.',
  'Come back to the middle.', 'Follow me to the right.',
  'Make a gentle fist.', 'Open your hand.', 'Point your thumb up: a little laughter.',
  'Point your thumb down: sadness has a voice, too.', 'Show two fingers: a little joy.'];

//loading images/sounds/hand-tracking
function preload() {
  model = ml5.handPose({ maxHands: 2, flipped: true });
  loadPicture('paper', 'background.jpg');
  loadPicture('glowing', 'glowing.PNG');
  loadPicture('reach', 'reachOut.PNG');
  loadPicture('handA-reachOut', 'handA-reachOut.PNG');
  for (let i = 0; i < opening.length; i++) loadPicture(opening[i], opening[i] + '.PNG');
  let sides = ['A', 'O', 'B'];
  let poses = ['1', 'bend', 'fist', 'stretch', "'30", "'60", "'90"];
  for (let i = 0; i < sides.length; i++) {
    for (let j = 0; j < poses.length; j++) {
      let name = 'hand' + sides[i] + '-' + poses[j]; loadPicture(name, name + '.PNG');
    }
    loadPicture('thumb' + sides[i], 'thumb' + sides[i] + '.PNG');
    loadPicture('ye' + sides[i], 'ye' + sides[i] + '.PNG');
    let ending = '.jpg'; if (sides[i] === 'A') ending = '.PNG';
    loadPicture('down' + sides[i], 'thumbDown-' + sides[i] + ending);
  }
  for (let i = 0; i < noteNames.length; i++) loadAudio(noteNames[i], 'cello-' + noteNames[i] + '.wav');
  loadAudio('cry', 'cry.mp3'); loadAudio('laugh', 'laugh.mp3'); loadAudio('ye', 'ye.mp3');
}
function loadPicture(key, file) {
  pictures[key] = loadImage('assets/' + file, undefined, function () { missing.push(file); });
}
function loadAudio(key, file) {
  sounds[key] = loadSound('assets/audio/' + file, undefined, function () { missing.push(file); });
}
function canvasHeight() {
  let panel = document.getElementById('narration');
  let reserve = 110; if (panel && !panel.hidden) reserve = panel.offsetHeight + 40;
  return max(200, windowHeight - reserve);
}
function setup() {
  createCanvas(windowWidth, canvasHeight()).parent('canvas-root'); pixelDensity(1);
  textFont('Georgia'); textAlign(CENTER, CENTER); prepareWords();
  select('#begin').mousePressed(begin);
  select('#settings-toggle').mousePressed(toggleSettings);
  select('#settings-close').mousePressed(closeSettings);
  select('#letter-open').mousePressed(openLetter);
  select('#letter-close').mousePressed(closeLetter);
  select('#mute').mousePressed(toggleSound); select('#preview').mousePressed(toggleTracking);
  select('#restart').mousePressed(restart); select('#again').mousePressed(restart);
  select('#retry').mousePressed(connectCamera); select('#continue').mousePressed(nextStep);
  select('#begin').elt.disabled = missing.length > 0;
  setText('status', 'Ready. Allow the camera after clicking Begin.');
  if (missing.length > 0) setText('status', 'Missing files: ' + missing.join(', '));
}
function begin() {
  userStartAudio();
  select('#begin').elt.disabled = true; setText('status', 'Please allow the camera…');
  connectCamera();
}
function toggleSettings() {
  let open = select('#controls').elt.hidden;
  setVisible('controls', open);
  select('#settings-toggle').elt.setAttribute('aria-expanded', String(open));
}
function closeSettings() {
  setVisible('controls', false);
  select('#settings-toggle').elt.setAttribute('aria-expanded', 'false');
}
function openLetter() { select('#letter').elt.showModal(); }
function closeLetter() { select('#letter').elt.close(); }
function connectCamera() {
  if (video) {
    model.detectStop();
    if (video.elt.srcObject) {
      let tracks = video.elt.srcObject.getTracks();
      for (let i = 0; i < tracks.length; i++) tracks[i].stop();
    }
    video.remove();
  }
  video = createCapture(VIDEO, cameraReady); video.size(640, 480); video.hide();
}
function cameraReady() {
  model.detectStart(video, gotHands);
  setVisible('welcome', false); setVisible('settings-toggle', true); setVisible('narration', true);
  closeSettings(); restart();
}
function toggleSound() {
  muted = !muted; outputVolume(muted ? 0 : 1); setText('mute', muted ? 'Sound · off' : 'Sound · on');
}
function toggleTracking() {
  trackingVisible = !trackingVisible;
  setText('preview', trackingVisible ? 'Hand guide · on' : 'Hand guide · off');
}
function restart() {
  stopSounds(); player = new Hand('A'); elder = new Hand('O'); child = new Hand('B');
  active = 0; step = 0; lastSeen = -99999; wakeReady = false; traceX = []; traceY = [];
  wrongHand = false; distanceHint = ''; pending = '1'; stablePose = '1';
  musicKey = ''; lastVoice = -99999; lastNote = -99999;
  revealTarget = .1; revealEdge = .1; wipeStarted = false; cursorX = .1; cursorY = .45;
  setVisible('ending-actions', false); closeLetter(); closeSettings(); changeScene('opening');
}
function changeScene(name) {
  scene = name; age = 0; hold = 0; voicePose = ''; voicePlayed = false; setVisible('continue', false);
}
function setVisible(id, show) { select('#' + id).elt.hidden = !show; }
function setText(id, message) {
  let element = select('#' + id).elt;
  if (element.textContent !== message) element.textContent = message;
}
function say(speaker, story, hint) {
  setText('speaker', speaker); setText('story', story); setText('hint', hint);
}
function seen() { return points && !wrongHand && millis() - lastSeen < 500; }
// Distance is advice only; it never blocks any interaction.
function usable() { return seen(); }
function hint() {
  if (wrongHand) return 'Please use your right hand.';
  if (distanceHint !== '') return distanceHint;
  return 'Keep your whole right hand in view. About 50–80 cm may feel comfortable.';
}

class Hand {
  constructor(side) {
    this.side = side; this.x = .5; this.y = .5; this.size = 1; this.pose = '1';
  }
  follow(x, y, speed) { this.x = lerp(this.x, x, speed); this.y = lerp(this.y, y, speed); }
  display(opacity = 255) {
    let name = 'hand' + this.side + '-' + this.pose;
    if (this.pose === 'thumb') name = 'thumb' + this.side;
    if (this.pose === 'down') name = 'down' + this.side;
    if (this.pose === 'ye') name = 'ye' + this.side;
    sprite(name, this.x * width, this.y * height, this.size, opacity);
  }
}
function sprite(name, x, y, size = 1, opacity = 255) {
  let picture = pictures[name]; if (!picture) return;
  let h = min(height * 1.12, width * .95) * size;
  push(); imageMode(CENTER); blendMode(MULTIPLY); tint(255, opacity);
  image(picture, x, y, h * picture.width / picture.height, h); pop();
}
function glow(x, y) { sprite('glowing', x * width, y * height, .24, 130); }
function draw() {
  if (document.hidden) { stopSounds(); musicKey = ''; return; }
  let wanted = canvasHeight(); if (abs(height - wanted) > 2) resizeCanvas(windowWidth, wanted);
  updateCello();
  background('#eee7d8');
  let paper = pictures.paper;
  if (paper) {
    let s = max(width / paper.width, windowHeight / paper.height);
    image(paper, (width - paper.width * s) / 2, 0, paper.width * s, paper.height * s);
  }
  if (scene === 'welcome') return;
  let dt = min(deltaTime, 50); age += dt;
  for (let i = 0; i < traceX.length; i++) sprite('glowing', traceX[i] * width, traceY[i] * height, .14, 22);
  if (seen()) {
    player.follow((points[0].x + points[9].x) / 1280, (points[0].y + points[9].y) / 960, .2);
    player.size = constrain(dist(points[0].x, points[0].y, points[9].x, points[9].y) / 120, .72, 1.12);
    player.pose = stablePose;
  }
  if (scene === 'opening') drawOpening();
  else if (scene === 'reach' || scene === 'wake') drawContact(dt);
  else if (scene === 'guide') drawGuide(dt);
  else if (scene === 'elder' || scene === 'child') drawTogether(dt);
  else if (scene === 'dissolve') drawFarewell();
  else if (scene === 'birth') drawBirth();
  else if (scene === 'reveal') drawReveal();
  else if (scene === 'end') {
    image(clearWords, width * .1, height * .4, width * .8, width * .072);
    say('What stays', 'The care you received now lives in the care you give.', 'This encounter is complete. You can meet again, or open the letter.');
  }
  if (trackingVisible && scene !== 'end') drawTracking();
  setVisible('distance', false);
  if ((!seen() || distanceHint !== '') && scene !== 'opening' && scene !== 'end') {
    setText('distance', hint()); setVisible('distance', true);
  }
}
function drawOpening() {
  let start = 0;
  for (let i = 0; i < opening.length; i++) {
    if (age < start + frameTimes[i]) {
      sprite(opening[i], width * .5, height * .5, .9);
      if (i < 4) sprite(opening[i + 1], width * .5, height * .5, .9, 255 * (age - start) / frameTimes[i]);
      say('Before you', 'An older hand comes back to you.', 'This is the hand that once showed you the way.'); return;
    }
    start += frameTimes[i];
  }
  elder.pose = 'stretch'; changeScene('reach');
}
function drawContact(dt) {
  let waking = scene === 'wake';
  if (waking) {
    let inkSize = .85 + .28 * (1 - exp(-age / 10000));
    sprite('ink-4', width * .5, height * .5, inkSize);
  }
  else sprite('handB-open4', width * .5, height * .5, .9);
  if (seen()) sprite(waking ? 'reach' : 'handA-reachOut', player.x * width, player.y * height, player.size);
  say(waking ? 'What remains' : 'The older hand', waking ? 'A trace of the older hand remains.' : playerName + ', take your time. I will guide you.',
    usable() ? (waking ? 'Draw back, then reach toward the ink.' : 'Touch the waiting hand and stay briefly.') : hint());
  if (!usable()) { hold = 0; if (waking) wakeReady = true; return; }
  let near = dist(player.x * width, player.y * height, width * .5, height * .5) < min(width, height) * .2;
  if (waking && !wakeReady) { if (!near) wakeReady = true; return; }
  if (near) { hold += dt; glow(.5, .5); } else hold = 0;
  if (hold > 850) { if (waking) changeScene('birth'); else changeScene('guide'); }
}
function drawGuide(dt) {
  elder.pose = stepPoses[step]; elder.follow(stepX[step], .5, .08); elder.size = .94;
  elder.display(); if (seen()) player.display(160);
  say('The older hand', playerName + ', ' + stepWords[step], usable() ? (age < 1500 ? 'Watch me first.' : 'Move onto my hand, then hold gently.') : hint());
  if (age > 11000) setVisible('continue', true);
  let match = player.pose === stepPoses[step];
  if (step < 3) match = abs(player.x - stepX[step]) < .13;
  if (step === 4) match = player.pose === 'stretch' || player.pose === '1';
  let near = dist(player.x * width, player.y * height, elder.x * width, elder.y * height) < min(width, height) * .19;
  if (usable() && age > 1500 && match && near) { hold += dt; gestureSound(); } else hold = 0;
  if (hold > 500) { playSound(guideNotes[step], false); nextStep(); }
}
function nextStep() {
  if (scene !== 'guide') return; step++;
  if (step === stepPoses.length) { active = 0; changeScene('elder'); }
  else { age = 0; hold = 0; setVisible('continue', false); }
}
function drawTogether(dt) {
  let young = scene === 'child', companion = elder;
  if (young) companion = child;
  if (usable()) {
    active += dt; companion.follow(player.x - .025, player.y - .035, .045); companion.pose = player.pose;
    playMusic();
    if (frameCount % 90 === 0 && traceX.length < 18) { traceX.push(player.x); traceY.push(player.y); }
  }
  let growth = constrain(active / 36000, 0, 1); companion.size = player.size;
  if (young) companion.size = player.size * lerp(.55, .75, growth);
  companion.display(); player.display(220);
  if (usable()) glow((player.x + companion.x) / 2, (player.y + companion.y) / 2);
  let story = playerName + ', move on your own now. I am here.';
  if (active > 8000) story = 'Once, I held your hand while you learned.';
  if (active > 16000) story = 'One day, you will guide another.';
  if (young) {
    story = address + ', will you show me how?';
    if (active > 11000) story = address + ', I am learning from you.';
    if (active > 24000) story = 'Look, ' + address + '. I am growing. Soon I can lead, too.';
  }
  say(young ? 'The younger hand' : 'The older hand', story, usable() ?
    (young ? 'Spend a little time together. The younger hand is growing.' : 'Thumb up: laugh · Thumb down: cry · V: joy.') : hint());
  if (!young && active >= 24000) { fadeCello(); changeScene('dissolve'); }
  if (young && active >= 36000) { fadeCello(); cursorX = .1; cursorY = .45; changeScene('reveal'); }
}
function drawFarewell() {
  let t = constrain(age / 6200, 0, 1); elder.display(255 * (1 - t));
  sprite('ink-4', lerp(elder.x, .5, t) * width, lerp(elder.y, .5, t) * height, .85, 255 * t);
  if (seen()) player.display(170);
  say('A farewell', age < 3000 ? playerName + ', I cannot hold your hand forever.' : 'But the care you received does not have to end with me.', 'Something remains on the paper.');
  if (t === 1) { wakeReady = false; changeScene('wake'); }
}
function drawBirth() {
  active = 0;
  child.x = player.x - .025; child.y = player.y - .035;
  child.size = player.size * .55; child.pose = '1';
  changeScene('child');
}
//ending text
function prepareWords() {
  if (clearWords) clearWords.remove();
  clearWords = createGraphics(1000, 90); clearWords.pixelDensity(1);
  clearWords.textFont('Georgia'); clearWords.textSize(34);
  clearWords.textAlign(CENTER, CENTER); clearWords.fill('#28574f');
  clearWords.text(THEME, 500, 45); mistyWords = clearWords.get(); mistyWords.filter(BLUR, 5);
}
function drawReveal() {
  let w = width * .8, h = w * .09, left = width * .1, top = height * .4;
  if (usable()) {
    cursorX = lerp(cursorX, constrain(points[8].x / 640, 0, 1), .4);
    cursorY = lerp(cursorY, constrain(points[8].y / 480, 0, 1), .4);
    let onWords = abs(cursorY - (top + h / 2) / height) < .22;
    if (onWords && cursorX < .24) wipeStarted = true;
    if (wipeStarted && onWords) revealTarget = max(revealTarget, constrain(cursorX + .045, .1, .9));
  }
  revealEdge = lerp(revealEdge, revealTarget, .22);
  let fraction = constrain((revealEdge - .1) / .8, 0, 1);
  if (fraction < .999) image(mistyWords, left + w * fraction, top, w * (1 - fraction), h, 1000 * fraction, 0, 1000 * (1 - fraction), 90);
  if (fraction > .001) image(clearWords, left, top, w * fraction, h, 0, 0, 1000 * fraction, 90);
  child.x = map(constrain(age % 5500, 700, 4500), 700, 4500, .1, .9); child.y = .67;
  child.size = player.size * .75; child.pose = '1'; child.display();
  if (usable()) { push(); fill('#36947a'); noStroke(); circle(cursorX * width, cursorY * height, 20); pop(); }
  say('The younger hand', 'Mama, follow me. Let us see what you have left with me.',
    usable() ? (wipeStarted ? 'Gently sweep across the words.' : 'Bring the green fingertip to the left end of the words.') : hint());
  if (revealEdge > .895) { changeScene('end'); setVisible('ending-actions', true); }
}

//translating ml5
function gotHands(results) {
  let hand;
  for (let i = 0; i < results.length; i++) if (results[i].handedness === RIGHT_LABEL) hand = results[i];
  wrongHand = results.length > 0 && !hand; if (!hand) return;
  points = hand.keypoints; lastSeen = millis();
  let ratio = dist(points[0].x, points[0].y, points[9].x, points[9].y) / 480;
  distanceHint = '';
  if (ratio > .28) distanceHint = 'A little more space may help tracking. You can keep playing.';
  if (ratio < .065) distanceHint = 'You can move closer if you wish. Keep your whole hand visible.';
  let pose = readPose(points);
  if (pose !== pending) { pending = pose; pendingSince = millis(); }
  if (millis() - pendingSince > 130) stablePose = pending;
}
function readPose(p) {
  let length = max(1, dist(p[0].x, p[0].y, p[9].x, p[9].y)), fingers = [];
  for (let b = 5; b <= 17; b += 4) fingers.push(
    dist(p[0].x, p[0].y, p[b + 3].x, p[b + 3].y) > dist(p[0].x, p[0].y, p[b + 1].x, p[b + 1].y) * 1.13);
  let count = 0; for (let i = 0; i < 4; i++) if (fingers[i]) count++;
  if (fingers[0] && fingers[1] && !fingers[2] && !fingers[3]) return 'ye';
  let dx = p[4].x - p[2].x, dy = p[4].y - p[2].y;
  let straight = dist(p[2].x, p[2].y, p[4].x, p[4].y) >
    dist(p[2].x, p[2].y, p[3].x, p[3].y) * 1.55;
  let vertical = abs(dy) > abs(dx) * 1.15;
  let top = min(p[5].y, p[9].y, p[13].y, p[17].y);
  let bottom = max(p[6].y, p[10].y, p[14].y, p[18].y);
  if (count <= 1 && straight && vertical) {
    if (dy < -length * .48 && p[4].y < top - length * .18) return 'thumb';
    if (dy > length * .48 && p[4].y > bottom + length * .3) return 'down';
  }
  if (count <= 1) return 'fist';
  if (count === 0) return 'fist'; if (count < 3) return 'bend';
  // Approximate side view from the visible palm width; not a 3D angle measurement.
  let palmWidth = dist(p[5].x, p[5].y, p[17].x, p[17].y) / length;
  if (palmWidth < .3) return "'90"; if (palmWidth < .45) return "'60";
  if (palmWidth < .6) return "'30";
  if (dist(p[8].x, p[8].y, p[20].x, p[20].y) > length * 1.05) return 'stretch'; return '1';
}
function drawTracking() {
  let w = min(155, width * .2), h = w * .75, x = width - w - 16;
  push(); noStroke(); fill(242, 237, 223, 220); rect(x, 18, w, h);
  if (seen()) {
    let chains = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]];
    stroke('#36947a');
    for (let i = 0; i < chains.length; i++) for (let j = 1; j < chains[i].length; j++) {
      let a = points[chains[i][j - 1]], b = points[chains[i][j]];
      line(x + a.x / 640 * w, 18 + a.y / 480 * h, x + b.x / 640 * w, 18 + b.y / 480 * h);
    }
  }
  fill('#28574f'); noStroke(); textSize(11);
  text(seen() ? 'Right hand · ' + stablePose : 'Keep the whole hand in view', x + w / 2, h + 32); pop();
}

//replacing sounds
function playMusic() {
  let zone = constrain(floor(player.x * 3), 0, 2), notes = ['G4', 'C4', 'G2'];
  if (player.pose === 'fist') notes = ['C4', 'G2', 'C2'];
  if (player.pose === 'bend') notes = ['G4', 'A3', 'E2'];
  if (player.pose.charAt(0) === "'") notes = ['A3', 'F3', 'D3'];
  let key = notes[zone];
  if (key !== musicKey && millis() - lastNote > 950) { if (playSound(key, false)) musicKey = key; }
  gestureSound();
}
function gestureSound() {
  let key = ''; if (player.pose === 'down') key = 'cry';
  if (player.pose === 'thumb') key = 'laugh'; if (player.pose === 'ye') key = 'ye';
  if (key !== voicePose) { voicePose = key; voiceSince = millis(); voicePlayed = false; }
  if (key !== '' && !voicePlayed && millis() - voiceSince > 330) voicePlayed = playSound(key, true);
}
function playSound(key, voice) {
  let sound = sounds[key]; if (muted || !sound || !sound.isLoaded()) return false;
  if (voice && millis() - lastVoice < 2400) return false;
  if (!voice && millis() - lastNote < 800) return false;
  if (!voice && sound.isPlaying()) return false;
  if (voice) {
    lastVoice = millis();
    let level = .02; if (key === 'cry') level = .018; if (key === 'laugh') level = .014;
    sounds.cry.stop(); sounds.laugh.stop(); sounds.ye.stop();
    let duration = min(2.2, sound.duration());
    sound.play(0, 1, level, 0, duration);
    sound.setVolume(0); sound.setVolume(level, .08);
    sound.setVolume(0, .45, max(.1, duration - .45)); return true;
  }
  lastNote = millis();
  // fading out cello sounds
  for (let i = 0; i < celloVoices.length; i++) {
    if (celloVoices[i].key !== key && !celloVoices[i].fading) {
      let old = celloVoices[i];
      old.fading = true;
      old.stopAt = millis() + 950;
      sounds[old.key].setVolume(0, .9);
    }
  }

  let duration = min(4, sound.duration());
  sound.play(0, 1, .36, 0, duration);
  sound.setVolume(.36);
  sound.setVolume(0, .95, max(.05, duration - .95));

  for (let i = celloVoices.length - 1; i >= 0; i--) {
    if (celloVoices[i].key === key) {
      celloVoices.splice(i, 1);
    }
  }

  celloVoices.push({
    key: key,
    fading: false,
    stopAt: millis() + duration * 1000
  });

  return true;
}
function updateCello() {
  for (let i = celloVoices.length - 1; i >= 0; i--) {
    if (millis() >= celloVoices[i].stopAt) {
      sounds[celloVoices[i].key].stop(); celloVoices.splice(i, 1);
    }
  }
  let panel = select('#narration').elt;
  select('#ending-actions').elt.style.bottom = (panel.offsetHeight + 56) + 'px';
}
function fadeCello() {
  for (let i = 0; i < celloVoices.length; i++) {
    let note = celloVoices[i]; note.fading = true; note.stopAt = millis() + 950;
    sounds[note.key].setVolume(0, .9);
  }
}
function stopSounds() {
  celloVoices = [];
  for (let i = 0; i < noteNames.length; i++) if (sounds[noteNames[i]]) sounds[noteNames[i]].stop();
  if (sounds.cry) sounds.cry.stop(); if (sounds.laugh) sounds.laugh.stop(); if (sounds.ye) sounds.ye.stop();
}
function keyPressed() {
  if ((key === 'r' || key === 'R') && scene !== 'welcome') restart();
  if (key === 'v' || key === 'V') toggleTracking();
}
function windowResized() { resizeCanvas(windowWidth, canvasHeight()); hold = 0; }
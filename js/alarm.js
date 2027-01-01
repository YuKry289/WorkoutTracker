// ===== SOUND, VIBRATION AND KEEPING THE SCREEN ON =====

// One beep is: note(pitch, start, length, wave, loudness, slide to pitch)
function note(pitch, at, length, wave, level, slideTo) {
    return { pitch: pitch, at: at, length: length, wave: wave || "sine", level: level || 0.5, slideTo: slideTo };
}

// A bell is several pitches ringing together
function bell(at) {
    return [note(700, at, 1.1, "sine", 0.35), note(1414, at, 0.8, "sine", 0.25),
        note(1922, at, 0.6, "sine", 0.18), note(2890, at, 0.35, "sine", 0.12)];
}

// A wooden "marimba" note
function marimba(pitch, at) {
    return [note(pitch, at, 0.45, "sine", 0.6), note(pitch * 4, at, 0.08, "sine", 0.15)];
}

// every = how often the sound repeats (milliseconds)
const TONES = {
    pulse: { every: 1200, notes: [note(880, 0, 0.15, "square", 0.3), note(880, 0.25, 0.15, "square", 0.3),
        note(880, 0.5, 0.15, "square", 0.3)] },
    double: { every: 1400, notes: [note(1000, 0, 0.2), note(1300, 0.3, 0.3)] },
    chirp: { every: 1300, notes: [note(1200, 0, 0.09, "triangle", 0.7, 2200),
        note(1200, 0.16, 0.09, "triangle", 0.7, 2200), note(1200, 0.32, 0.09, "triangle", 0.7, 2200)] },
    bell: { every: 2000, notes: [].concat(bell(0), bell(0.28), bell(0.56)) },
    digital: { every: 1000, notes: [note(2048, 0, 0.07, "square", 0.25), note(2048, 0.14, 0.07, "square", 0.25),
        note(2048, 0.28, 0.07, "square", 0.25), note(2048, 0.42, 0.07, "square", 0.25)] },
    radar: { every: 1800, notes: [note(1500, 0, 0.6, "sine", 0.7), note(1500, 0.35, 0.5, "sine", 0.25),
        note(1500, 0.7, 0.4, "sine", 0.1)] },
    siren: { every: 1200, notes: [note(600, 0, 0.6, "sawtooth", 0.25, 1300), note(1300, 0.6, 0.6, "sawtooth", 0.25, 600)] },
    chime: { every: 2400, notes: [note(523, 0, 0.9, "sine", 0.3), note(659, 0.3, 0.9, "sine", 0.3),
        note(784, 0.6, 1.2, "sine", 0.3)] },
    marimba: { every: 2000, notes: [].concat(marimba(523, 0), marimba(659, 0.18), marimba(784, 0.36),
        marimba(1047, 0.54)) }
};

let audio = null;
let master = null;       // volume control for everything that is playing
let playing = [];        // sounds that can still be stopped
let alarmLoop = null;

// The uploaded sound
let customFile = null;   // { name, blob }
let customSound = null;  // the file turned into sound the browser can play

// Browsers only allow sound after a tap or key press
function unlockSound() {
    if (!audio && window.AudioContext) {
        audio = new AudioContext();
        master = audio.createGain();
        master.connect(audio.destination);
        setVolume();
        decodeCustom();
    }
    if (audio && audio.state !== "running") {
        audio.resume();
    }
}
document.addEventListener("pointerdown", unlockSound);
document.addEventListener("keydown", unlockSound);

function setVolume() {
    if (master) {
        master.gain.value = settings.volume / 100;
    }
}

function remember(source) {
    playing.push(source);
    source.addEventListener("ended", function () {
        playing = playing.filter(function (other) { return other !== source; });
    });
}

// Plays one round of a built-in tone
function playNotes(tone) {
    tone.notes.forEach(function (n) {
        const start = audio.currentTime + n.at;
        const sound = audio.createOscillator();
        const fade = audio.createGain();
        sound.type = n.wave;
        sound.frequency.setValueAtTime(n.pitch, start);
        if (n.slideTo) {
            sound.frequency.exponentialRampToValueAtTime(n.slideTo, start + n.length);
        }
        fade.gain.setValueAtTime(0.001, start);
        fade.gain.exponentialRampToValueAtTime(n.level, start + 0.01);   // no "click"
        fade.gain.exponentialRampToValueAtTime(0.001, start + n.length);
        sound.connect(fade).connect(master);
        sound.start(start);
        sound.stop(start + n.length);
        remember(sound);
    });
}

function playCustom(repeat) {
    const source = audio.createBufferSource();
    source.buffer = customSound;
    source.loop = repeat;
    source.connect(master);
    source.start();
    remember(source);
}

// The tone to use. Classic Pulse if there is no uploaded file.
function useCustom() {
    return settings.tone === "custom" && customSound !== null;
}

// Starts the chosen tone. repeat = keep going until stopSound()
function startTone(repeat) {
    if (!audio) {
        return;
    }
    if (useCustom()) {
        playCustom(repeat);
        return;
    }
    const tone = TONES[settings.tone] || TONES.pulse;
    playNotes(tone);
    if (repeat) {
        alarmLoop = setInterval(function () { playNotes(tone); }, tone.every);
    }
}

// ----- vibration -----

let vibrateLoop = null;

function vibrate() {
    if (settings.vibrate && navigator.vibrate) {
        navigator.vibrate([300, 150, 300]);
    }
}

// ----- the alarm -----

// Used when "continuous alarm" is off: sounds once
function ring() {
    stopSound();
    if (settings.sound) {
        unlockSound();
        startTone(false);
        if (useCustom()) {
            stopLater(10);     // a long song should not play forever
        }
    }
    vibrate();
}

function startAlarm() {
    stopSound();
    if (settings.sound) {
        unlockSound();
        startTone(true);
    }
    vibrate();
    vibrateLoop = setInterval(vibrate, 1500);
}

let stopTimeout = null;

function stopLater(seconds) {
    stopTimeout = setTimeout(stopSound, seconds * 1000);
}

// Silences everything right away
function stopSound() {
    clearInterval(alarmLoop);
    clearInterval(vibrateLoop);
    clearTimeout(stopTimeout);
    alarmLoop = null;
    vibrateLoop = null;
    playing.forEach(function (source) { source.stop(); });
    playing = [];
    if (navigator.vibrate) {
        navigator.vibrate(0);
    }
    showTesting(false);
}

// ----- the TEST / STOP button -----

let testing = false;

function showTesting(on) {
    testing = on;
    const button = document.getElementById("test-tone");
    if (button) {
        button.textContent = on ? "Stop" : "Test";
        button.setAttribute("aria-pressed", on);
    }
}

async function startTest() {
    stopSound();
    unlockSound();
    showTesting(true);
    if (settings.tone === "custom") {
        await decodeCustom();
        if (!testing) {
            return;            // Stop was tapped while loading
        }
        stopSound();
        showTesting(true);
    }
    startTone(true);
    stopLater(15);             // stops by itself after 15 seconds
}

function toggleTest() {
    if (testing) {
        stopSound();
    } else {
        startTest();
    }
}

// ===== UPLOADED SOUND (saved in the browser's IndexedDB) =====

function openFiles() {
    return new Promise(function (resolve, reject) {
        const request = indexedDB.open("workout-tracker", 1);
        request.onupgradeneeded = function () { request.result.createObjectStore("files"); };
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { reject(request.error); };
    });
}

// Runs one action on the saved file: get, put or delete
async function useStore(mode, action) {
    const db = await openFiles();
    return new Promise(function (resolve, reject) {
        const transaction = db.transaction("files", mode);
        const request = action(transaction.objectStore("files"));
        transaction.oncomplete = function () { db.close(); resolve(request.result); };
        transaction.onerror = transaction.onabort = function () { db.close(); reject(transaction.error); };
    });
}

// Turns the file into playable sound
async function decodeCustom() {
    if (!audio || !customFile || customSound) {
        return;
    }
    const file = customFile;
    try {
        const sound = await audio.decodeAudioData(await file.blob.arrayBuffer());
        if (customFile === file) {
            customSound = sound;
        }
    } catch (error) {
        console.log("Could not play the saved sound", error);
    }
}

async function loadCustom() {
    try {
        const saved = await useStore("readonly", function (store) { return store.get("tone"); });
        customFile = saved || null;
        decodeCustom();
    } catch (error) {
        console.log("Could not load the saved sound", error);
    }
    showCustom();
}

// Returns a message to show under the file picker ("" = all good)
async function saveCustom(file) {
    if (!/\.(mp3|wav|ogg)$/i.test(file.name)) {
        return "Please choose an .mp3, .wav or .ogg file.";
    }
    if (file.size > 10 * 1024 * 1024) {
        return "That file is too big. The limit is 10 MB.";
    }
    unlockSound();
    let sound;
    try {
        sound = await audio.decodeAudioData(await file.arrayBuffer());
    } catch (error) {
        return "This browser cannot play that file. Try an .mp3 or .wav.";
    }
    stopSound();
    customFile = { name: file.name, blob: file };
    customSound = sound;
    try {
        await useStore("readwrite", function (store) { return store.put(customFile, "tone"); });
    } catch (error) {
        return "It works for now, but could not be saved for next time.";
    }
    return "";
}

async function clearCustom() {
    stopSound();
    customFile = null;
    customSound = null;
    try {
        await useStore("readwrite", function (store) { return store.delete("tone"); });
    } catch (error) {
        console.log("Could not delete the saved sound", error);
    }
    showCustom();
}

// Shows or hides the upload area in Settings
function showCustom(message) {
    get("custom-area").classList.toggle("hidden", settings.tone !== "custom");
    get("clear-custom").classList.toggle("hidden", !customFile);
    get("custom-status").textContent = message ||
        (customFile ? "Using: " + customFile.name : "No file yet. Classic Pulse plays until you add one.");
}

// Stops the phone screen from sleeping during a workout (needs https)
let wakeLock = null;
let wantAwake = false;

async function keepAwake(on) {
    wantAwake = on;
    try {
        if (on && navigator.wakeLock && (!wakeLock || wakeLock.released)) {
            wakeLock = await navigator.wakeLock.request("screen");
        } else if (!on && wakeLock) {
            await wakeLock.release();
            wakeLock = null;
        }
    } catch (error) {
        console.log("Screen may turn off", error);
    }
}
document.addEventListener("visibilitychange", function () {
    if (wantAwake && document.visibilityState === "visible") {
        keepAwake(true);
    }
});

// ===== WORKOUT SCREEN AND TIMER =====

let currentProgram = null;
let exerciseNumber = 0;
let setNumber = 1;
let setsFinished = 0;

// Rest timer
let phase = "work";      // "work", "rest" or "alarm"
let restStarted = false;
let timerId = null;      // not null = counting down
let restEndTime = 0;
let restLeft = 0;        // milliseconds left while paused
let restTotal = 0;       // full length in milliseconds

function startWorkout(program) {
    // Never replace an unfinished workout without asking
    if (savedSession()) {
        showHome();
        get("resume-box").scrollIntoView();
        get("resume-box").querySelector("button").focus();
        return;
    }
    session = newSession();
    currentProgram = JSON.parse(JSON.stringify(program));
    exerciseNumber = 0;
    setNumber = 1;
    setsFinished = 0;
    stopTimer();
    stopSound();
    phase = "work";
    restStarted = false;
    restEndTime = restLeft = restTotal = 0;
    get("weight-input").value = "";
    openWorkoutScreen();
    saveSession();
}

function openWorkoutScreen() {
    keepAwake(true);
    get("workout-title").textContent = currentProgram.name;
    get("workout-photo").src = currentProgram.photo || "";
    askQuit(false);
    showScreen("workout-screen");
    get("reps-input").value = currentProgram.exercises[exerciseNumber].reps;
    drawWorkout();
    window.scrollTo(0, 0);
}

function formatTime(milliseconds) {
    const total = Math.ceil(milliseconds / 1000);
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

// The ring: 1 = full, 0 = empty
function setRing(amount) {
    get("ring-fill").style.strokeDashoffset = 100 - amount * 100;
}

// Updates everything on the screen
function drawWorkout() {
    const exercises = currentProgram.exercises;
    const exercise = exercises[exerciseNumber];
    const allSets = exercises.reduce(function (sum, e) { return sum + e.sets; }, 0);

    get("overall-fill").style.width = setsFinished / allSets * 100 + "%";
    get("exercise-count").textContent =
        "Exercise " + (exerciseNumber + 1) + " of " + exercises.length;

    const strip = get("pill-strip");
    strip.innerHTML = "";
    exercises.forEach(function (e, i) {
        const pill = document.createElement("span");
        pill.className = "pill";
        pill.textContent = (i + 1) + "/" + exercises.length + " " + e.name;
        if (i < exerciseNumber) {
            pill.classList.add("finished");
        }
        if (i === exerciseNumber) {
            pill.classList.add("current");
        }
        strip.appendChild(pill);
    });
    const current = strip.querySelector(".current");
    strip.scrollLeft = current.offsetLeft - strip.offsetLeft;

    // The class on the card switches its colors
    const card = get("workout-screen");
    card.classList.toggle("resting", phase === "rest");
    card.classList.toggle("alarming", phase === "alarm");
    // Settings would cover the STOP button
    get("settings-button").disabled = phase === "alarm";
    get("phase").textContent = { work: "WORK / SET", rest: "REST", alarm: "REST OVER" }[phase];
    document.title = phase === "alarm" ? "REST OVER!" : "Workout Tracker";

    get("exercise-name").textContent = exercise.name;
    get("set-info").textContent = (phase === "work" ? "" : "Next: ") +
        "Set " + setNumber + " of " + exercise.sets + " \u2022 " + exercise.reps + " reps";

    get("done-set-button").classList.toggle("hidden", phase !== "work");
    get("set-log").classList.toggle("hidden", phase !== "work");
    get("rest-controls").classList.toggle("hidden", phase !== "rest");
    get("alarm-controls").classList.toggle("hidden", phase !== "alarm");
    get("alarm-add-button").textContent = "Add " + settings.addSeconds + "s rest & stop";

    if (phase === "rest") {
        drawTimer();
    } else if (phase === "alarm") {
        get("timer").textContent = "0:00";
        get("timer-label").textContent = "time's up";
        setRing(1);
    } else {
        get("timer").textContent = exercise.reps;
        get("timer-label").textContent = "reps";
        setRing(1);
    }
}

function timeLeft() {
    return timerId ? Math.max(0, restEndTime - Date.now()) : restLeft;
}

function drawTimer() {
    const left = timeLeft();
    get("timer").textContent = formatTime(left);
    setRing(left / restTotal);

    get("timer-label").textContent = timerId ? "resting" : restStarted ? "paused" : "ready";
    get("pause-button").textContent = timerId ? "Pause" : restStarted ? "Resume" : "Start Rest";
    get("subtract-time-button").textContent = "-" + settings.subtractSeconds + "s";
    get("add-time-button").textContent = "+" + settings.addSeconds + "s";
}

function doneSet() {
    const exercise = currentProgram.exercises[exerciseNumber];
    const typedReps = parseInt(get("reps-input").value);
    const typedWeight = parseFloat(get("weight-input").value);
    const entry = {
        exercise: exercise.name,
        set: setNumber,
        reps: Number.isNaN(typedReps) ? exercise.reps : Math.min(10000, Math.max(0, typedReps)),
        weight: typedWeight >= 0 ? Math.min(10000, typedWeight) : null,
        at: Date.now()
    };
    // If saving the finished workout failed, tapping again must not add the set twice
    session.sets = session.sets.filter(function (s) { return s.index !== setsFinished; });
    entry.index = setsFinished;
    session.sets.push(entry);
    setsFinished++;

    if (setNumber < exercise.sets) {
        setNumber++;
    } else if (exerciseNumber < currentProgram.exercises.length - 1) {
        exerciseNumber++;
        setNumber = 1;
        get("weight-input").value = "";     // a new exercise, a new weight
    } else {
        if (!finishSession()) {
            setsFinished--;
            saveSession();
            return;                         // stay here, nothing is lost
        }
        showHome();
        celebrate();
        return;
    }

    get("reps-input").value = currentProgram.exercises[exerciseNumber].reps;
    if (exercise.rest > 0) {
        beginRest(exercise.rest * 1000, settings.autoStart);
    } else {
        drawWorkout();
        saveSession();
    }
}

function beginRest(milliseconds, startNow) {
    stopTimer();
    phase = "rest";
    restTotal = restLeft = milliseconds;
    restStarted = startNow;
    if (startNow) {
        runTimer();
    }
    drawWorkout();
    saveSession();
}

// Using the clock keeps the timer correct even if you switch tabs
function runTimer() {
    restStarted = true;
    restEndTime = Date.now() + restLeft;
    timerId = setInterval(tick, 200);
}

function stopTimer() {
    clearInterval(timerId);
    timerId = null;
}

function tick() {
    if (Date.now() >= restEndTime) {
        timeUp();
    } else {
        drawTimer();
    }
}

// The countdown reached 0:00
function timeUp() {
    stopTimer();
    if (!settings.continuous) {
        ring();               // one beep, then back to work
        endRest();
        return;
    }
    phase = "alarm";
    // A pop-up window would cover the STOP button, so close it
    document.querySelectorAll("dialog[open]").forEach(function (dialog) { dialog.close(); });
    drawWorkout();
    saveSession();
    startAlarm();
    get("stop-alarm-button").focus();
}

// Goes to the next set. Used by Skip Rest and Stop Alarm.
function endRest() {
    stopTimer();
    phase = "work";
    drawWorkout();
    saveSession();
}

function togglePause() {
    if (timerId) {
        restLeft = timeLeft();
        stopTimer();
    } else {
        runTimer();
    }
    drawTimer();
    saveSession();
}

// Use a positive number to add time, negative to take away
function changeTime(seconds) {
    restLeft = Math.max(0, timeLeft() + seconds * 1000);
    restTotal = Math.max(restTotal, restLeft);
    if (restLeft === 0) {
        timeUp();
        return;
    }
    if (timerId) {
        restEndTime = Date.now() + restLeft;
    }
    drawTimer();
    saveSession();
}

// Leaves the workout and turns everything off
function endWorkout() {
    session = null;
    stopTimer();
    stopSound();
    keepAwake(false);
    phase = "work";
    currentProgram = null;
    get("settings-button").disabled = false;
    document.title = "Workout Tracker";
}

// ===== QUIT (asks first) =====

function askQuit(asking) {
    get("quit-button").classList.toggle("hidden", asking);
    get("quit-confirm").classList.toggle("hidden", !asking);
}

function initWorkout() {
    get("done-set-button").onclick = doneSet;
    get("pause-button").onclick = togglePause;
    get("add-time-button").onclick = function () { changeTime(settings.addSeconds); };
    get("subtract-time-button").onclick = function () { changeTime(-settings.subtractSeconds); };
    get("skip-button").onclick = endRest;
    get("stop-alarm-button").onclick = function () {
        stopSound();
        endRest();
    };
    get("alarm-add-button").onclick = function () {
        stopSound();
        beginRest(settings.addSeconds * 1000, true);
    };
    get("quit-button").onclick = function () { askQuit(true); };
    get("keep-button").onclick = function () { askQuit(false); };
    get("confirm-quit-button").onclick = function () {
        discardSession();
        showHome();
    };
    get("set-log").addEventListener("input", saveSession);
}

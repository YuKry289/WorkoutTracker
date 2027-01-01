// ===== UNFINISHED WORKOUT (auto-save and recovery) =====
// The running workout is saved after every change, so a refresh or a closed
// tab does not lose it. It is kept apart from the finished workouts.

let session = null;     // extra facts about the running workout

function savedSession() {
    return store.read("activeWorkout", null);
}

function newSession() {
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        startedAt: Date.now(), awayMs: 0, sets: [] };
}

// Called after every change on the workout screen
function saveSession() {
    if (!currentProgram || !session) {
        return;
    }
    store.write("activeWorkout", {
        id: session.id,
        status: "active",
        program: currentProgram,      // a copy, so editing the program cannot break it
        exerciseNumber: exerciseNumber,
        setNumber: setNumber,
        setsFinished: setsFinished,
        sets: session.sets,           // reps and weight of each finished set
        reps: get("reps-input").value,
        weight: get("weight-input").value,
        phase: phase,
        restStarted: restStarted,
        running: timerId !== null,
        restEndTime: restEndTime,
        restLeft: timeLeft(),
        restTotal: restTotal,
        startedAt: session.startedAt,
        awayMs: session.awayMs,       // time the app was closed
        durationMs: Date.now() - session.startedAt - session.awayMs,
        lastSeen: Date.now()
    });
}

function discardSession() {
    store.remove("activeWorkout");
}

function resumeSession() {
    const saved = savedSession();
    if (!saved) {
        showHome();
        return;
    }
    stopTimer();
    stopSound();
    currentProgram = saved.program;
    exerciseNumber = saved.exerciseNumber;
    setNumber = saved.setNumber;
    setsFinished = saved.setsFinished;
    session = { id: saved.id, startedAt: saved.startedAt, sets: saved.sets,
        awayMs: saved.awayMs + Math.max(0, Date.now() - saved.lastSeen) };

    phase = saved.phase === "rest" ? "rest" : "work";
    restStarted = saved.restStarted;
    restTotal = saved.restTotal;
    restLeft = saved.running ? Math.max(0, saved.restEndTime - Date.now()) : saved.restLeft;
    if (phase === "rest" && restLeft <= 0) {
        phase = "work";               // the rest ended while the app was closed
    }
    openWorkoutScreen();
    get("reps-input").value = saved.reps || get("reps-input").value;
    get("weight-input").value = saved.weight || "";
    if (phase === "rest" && saved.running) {
        runTimer();
        drawTimer();
    }
    saveSession();
}

// Saves the finished workout. Returns false if it could not be saved.
function finishSession() {
    const log = store.read("workoutLog", []);
    const now = Date.now();
    if (!log.some(function (w) { return w.id === session.id; })) {     // never twice
        log.push({
            id: session.id,
            name: currentProgram.name,
            date: dateKey(new Date()),
            startedAt: session.startedAt,
            finishedAt: now,
            durationMs: now - session.startedAt - session.awayMs,
            sets: session.sets
        });
    }
    if (!store.write("workoutLog", log)) {
        return false;
    }
    if (!recordWorkout(currentProgram.name)) {
        return false;
    }
    discardSession();
    return true;
}

// The "Unfinished workout" box on the home screen
let askingDiscard = false;
let askingRestart = false;

function showResume() {
    const box = get("resume-box");
    const saved = savedSession();
    box.textContent = "";
    box.classList.toggle("hidden", !saved);
    if (!saved) {
        askingDiscard = askingRestart = false;
        return;
    }

    const title = document.createElement("h2");
    title.textContent = "Unfinished workout";
    const info = document.createElement("p");
    info.textContent = saved.program.name + " \u2022 " + plural(saved.setsFinished, "set") +
        " done \u2022 started " + new Date(saved.startedAt).toLocaleString();
    box.append(title, info);

    function redraw(discard, restart) {
        askingDiscard = discard;
        askingRestart = restart;
        showResume();
    }

    if (askingDiscard || askingRestart) {
        const question = document.createElement("p");
        question.textContent = askingDiscard
            ? "Discard it? The sets from this unfinished workout will be deleted."
            : "Restart from set 1? The sets done so far will be deleted.";
        box.append(question,
            makeButton(askingDiscard ? "Yes, discard" : "Yes, restart", "delete-button", function () {
                const restart = askingRestart;
                askingDiscard = askingRestart = false;
                discardSession();
                if (restart) {
                    startWorkout(saved.program);
                } else {
                    showHome();
                }
            }),
            makeButton("Cancel", "", function () { redraw(false, false); }));
    } else {
        box.append(
            makeButton("Resume Workout", "main-button", resumeSession),
            makeButton("Restart Workout", "", function () { redraw(false, true); }),
            makeButton("Discard Workout", "delete-button", function () { redraw(true, false); }));
    }
}

// Save once more when the page is hidden or closed
window.addEventListener("pagehide", saveSession);
document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
        saveSession();
    }
});

// ===== SAVED PROGRAMS =====

// This is the starting program. Change it if you want.
const sampleProgram = {
    name: "Full Body",
    exercises: [
        { name: "Push Ups", sets: 3, reps: 10, rest: 60 },
        { name: "Squats", sets: 3, reps: 15, rest: 60 }
    ]
};

let programs = loadPrograms();
let editingIndex = null;   // which program is being edited (null = new one)

// Workout progress
let currentProgram = null;
let exerciseNumber = 0;
let setNumber = 1;

// Timer
let timerId = null;
let restEndTime = 0;
let restTotal = 0;   // full length of the rest, for the bar

function loadPrograms() {
    try {
        const saved = JSON.parse(localStorage.getItem("programs"));
        if (saved) {
            return saved;
        }
    } catch (error) {
        console.log("Could not load programs", error);
    }
    return [sampleProgram];
}

function savePrograms() {
    try {
        localStorage.setItem("programs", JSON.stringify(programs));
    } catch (error) {
        alert("Your browser did not allow saving.");
    }
}

// Shortcut for getting something from the HTML by its id
function get(id) {
    return document.getElementById(id);
}

function showScreen(screenId) {
    get("home-screen").classList.add("hidden");
    get("editor-screen").classList.add("hidden");
    get("workout-screen").classList.add("hidden");
    get(screenId).classList.remove("hidden");
}

function makeButton(text, className, whenClicked) {
    const button = document.createElement("button");
    button.textContent = text;
    button.className = className;
    button.onclick = whenClicked;
    return button;
}

// ===== HOME SCREEN =====

function showHome() {
    const list = get("program-list");
    list.innerHTML = "";

    programs.forEach(function (program, index) {
        const box = document.createElement("div");
        box.className = "item";

        const title = document.createElement("h3");
        title.textContent = program.name;

        box.appendChild(title);
        box.appendChild(makeButton("Start", "main-button", function () {
            startWorkout(program);
        }));
        box.appendChild(makeButton("Edit", "", function () {
            openEditor(index);
        }));
        box.appendChild(makeButton("Delete", "delete-button", function () {
            if (confirm("Delete " + program.name + "?")) {
                programs.splice(index, 1);
                renameInPlan(program.name, "");
                savePrograms();
                showHome();
            }
        }));

        list.appendChild(box);
    });

    showToday();
    showWeekPlan();
    showCalendar();
    showScreen("home-screen");
}

// ===== EDITOR SCREEN =====

function openEditor(index) {
    editingIndex = index;
    get("exercise-list").innerHTML = "";

    if (index === null) {
        get("program-name").value = "";
        addExerciseBox({ name: "", sets: 3, reps: 10, rest: 60 });
    } else {
        get("program-name").value = programs[index].name;
        programs[index].exercises.forEach(addExerciseBox);
    }

    showScreen("editor-screen");
}

function addExerciseBox(exercise) {
    const box = document.createElement("div");
    box.className = "item exercise-box";
    box.innerHTML = `
        <label>Exercise name</label>
        <input class="name-input" type="text">
        <label>Sets</label>
        <input class="sets-input" type="number" min="1">
        <label>Reps</label>
        <input class="reps-input" type="number" min="1">
        <label>Rest time</label>
        <div class="rest-row">
            <input class="min-input" type="number" min="0">
            <span>min</span>
            <input class="sec-input" type="number" min="0">
            <span>sec</span>
        </div>
    `;

    box.querySelector(".name-input").value = exercise.name;
    box.querySelector(".sets-input").value = exercise.sets;
    box.querySelector(".reps-input").value = exercise.reps;
    // Rest is saved in seconds, so split it into minutes and seconds
    box.querySelector(".min-input").value = Math.floor(exercise.rest / 60);
    box.querySelector(".sec-input").value = exercise.rest % 60;

    box.appendChild(makeButton("Remove", "delete-button", function () {
        box.remove();
    }));

    get("exercise-list").appendChild(box);
}

function saveProgram() {
    const name = get("program-name").value.trim();
    const exercises = [];

    document.querySelectorAll(".exercise-box").forEach(function (box) {
        const exerciseName = box.querySelector(".name-input").value.trim();
        if (exerciseName === "") {
            return;   // skip empty exercises
        }
        const minutes = parseInt(box.querySelector(".min-input").value) || 0;
        const seconds = parseInt(box.querySelector(".sec-input").value) || 0;
        const rest = minutes * 60 + seconds;

        exercises.push({
            name: exerciseName,
            sets: Math.max(1, parseInt(box.querySelector(".sets-input").value) || 1),
            reps: Math.max(1, parseInt(box.querySelector(".reps-input").value) || 1),
            rest: Math.max(0, rest)
        });
    });

    if (name === "" || exercises.length === 0) {
        alert("Add a program name and at least one exercise.");
        return;
    }

    const sameName = programs.some(function (other, i) {
        return other.name === name && i !== editingIndex;
    });
    if (sameName) {
        alert("You already have a program with that name.");
        return;
    }

    const program = { name: name, exercises: exercises };

    if (editingIndex === null) {
        programs.push(program);
    } else {
        renameInPlan(programs[editingIndex].name, name);
        programs[editingIndex] = program;
    }

    savePrograms();
    showHome();
}

// ===== WORKOUT SCREEN =====

function startWorkout(program) {
    currentProgram = program;
    exerciseNumber = 0;
    setNumber = 1;
    stopRest();
    get("workout-title").textContent = program.name;
    showScreen("workout-screen");
    showCurrentSet();
}

function showCurrentSet() {
    const exercise = currentProgram.exercises[exerciseNumber];
    get("exercise-count").textContent =
        "Exercise " + (exerciseNumber + 1) + " of " + currentProgram.exercises.length;
    get("exercise-name").textContent = exercise.name;
    get("set-info").textContent =
        "Set " + setNumber + " of " + exercise.sets + " - " + exercise.reps + " reps";
}

function doneSet() {
    const exercise = currentProgram.exercises[exerciseNumber];
    const restSeconds = exercise.rest;

    if (setNumber < exercise.sets) {
        setNumber++;
    } else if (exerciseNumber < currentProgram.exercises.length - 1) {
        exerciseNumber++;
        setNumber = 1;
    } else {
        recordWorkout(currentProgram.name);
        showHome();
        celebrate();
        return;
    }

    showCurrentSet();   // shows what is next while you rest
    startRest(restSeconds);
}

// ===== REST TIMER =====

function startRest(seconds) {
    if (seconds <= 0) {
        return;
    }
    // Using the clock keeps the timer correct even if you switch tabs
    restEndTime = Date.now() + seconds * 1000;
    restTotal = seconds;
    get("rest-box").classList.remove("hidden");
    get("done-set-button").classList.add("hidden");
    updateTimer();
    timerId = setInterval(updateTimer, 250);
}

function updateTimer() {
    const secondsLeft = Math.ceil((restEndTime - Date.now()) / 1000);

    if (secondsLeft <= 0) {
        stopRest();
        beep();
        return;
    }

    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, "0");
    get("timer").textContent = minutes + ":" + seconds;

    const percentLeft = (restEndTime - Date.now()) / (restTotal * 1000) * 100;
    get("bar-fill").style.width = percentLeft + "%";
}

function stopRest() {
    clearInterval(timerId);
    get("rest-box").classList.add("hidden");
    get("done-set-button").classList.remove("hidden");
}

// Sound when rest is over
let audio = null;

function beep() {
    if (!audio) {
        return;
    }
    const sound = audio.createOscillator();
    sound.frequency.value = 880;   // higher number = higher pitch
    sound.connect(audio.destination);
    sound.start();
    sound.stop(audio.currentTime + 0.5);   // 0.5 seconds long
}

// ===== CONFETTI =====

function celebrate() {
    const colors = ["#a47148", "#c8a27a", "#6f4e37", "#d9d0c3", "#5c5c5c"];

    const message = document.createElement("div");
    message.className = "message";
    message.textContent = "WORKOUT COMPLETE";
    document.body.appendChild(message);
    setTimeout(function () { message.remove(); }, 3000);

    for (let i = 0; i < 80; i++) {   // 80 = how many pieces
        const piece = document.createElement("div");
        piece.className = "confetti";
        piece.style.left = Math.random() * 100 + "vw";
        piece.style.backgroundColor = colors[i % colors.length];
        piece.style.animationDelay = Math.random() + "s";
        document.body.appendChild(piece);
        setTimeout(function () { piece.remove(); }, 4000);
    }
}

// ===== BUTTONS =====

get("new-program-button").onclick = function () { openEditor(null); };
get("add-exercise-button").onclick = function () {
    addExerciseBox({ name: "", sets: 3, reps: 10, rest: 60 });
};
get("save-button").onclick = saveProgram;
get("cancel-button").onclick = showHome;

get("done-set-button").onclick = function () {
    // Browsers only allow sound after a click, so we set it up here
    if (!audio && window.AudioContext) {
        audio = new AudioContext();
    }
    doneSet();
};
get("skip-button").onclick = stopRest;
get("add-time-button").onclick = function () {
    restEndTime += 15000;
    restTotal += 15;
    updateTimer();
};
get("quit-button").onclick = function () {
    stopRest();
    showHome();
};

showHome();
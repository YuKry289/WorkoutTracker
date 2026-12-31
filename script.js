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
                savePrograms();
                showHome();
            }
        }));

        list.appendChild(box);
    });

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
        <label>Rest (seconds)</label>
        <input class="rest-input" type="number" min="0">
    `;

    box.querySelector(".name-input").value = exercise.name;
    box.querySelector(".sets-input").value = exercise.sets;
    box.querySelector(".reps-input").value = exercise.reps;
    box.querySelector(".rest-input").value = exercise.rest;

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
        exercises.push({
            name: exerciseName,
            sets: Math.max(1, parseInt(box.querySelector(".sets-input").value) || 1),
            reps: Math.max(1, parseInt(box.querySelector(".reps-input").value) || 1),
            rest: Math.max(0, parseInt(box.querySelector(".rest-input").value) || 0)
        });
    });

    if (name === "" || exercises.length === 0) {
        alert("Add a program name and at least one exercise.");
        return;
    }

    const program = { name: name, exercises: exercises };

    if (editingIndex === null) {
        programs.push(program);
    } else {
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
        alert("Workout complete! Good job!");
        showHome();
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
    updateTimer();
};
get("quit-button").onclick = function () {
    stopRest();
    showHome();
};

showHome();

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

function loadPrograms() {
    return store.read("programs", [sampleProgram]);
}

function savePrograms() {
    store.write("programs", programs);
}

// Shortcut for getting something from the HTML by its id
function get(id) {
    return document.getElementById(id);
}

function showScreen(screenId) {
    get("home-screen").classList.add("hidden");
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

let deletingProgram = null;     // program waiting for "Yes" to be deleted
let schedulingProgram = null;   // program whose days are being picked

// Shortest and longest guess for a program, like "~5\u201313 min"
function estimateTime(program) {
    let restSeconds = 0;
    program.exercises.forEach(function (exercise) {
        restSeconds += exercise.sets * (exercise.rest || 0);
    });

    const restMinutes = restSeconds / 60;
    const count = program.exercises.length;
    const shortest = Math.round(count * 1 + restMinutes);   // 1 minute per exercise
    const longest = Math.round(count * 5 + restMinutes);    // 5 minutes per exercise
    return "~" + shortest + "\u2013" + longest + " min";
}

// The Mon-Sun buttons that open when you tap "2x per week"
function makeDayPicker(program) {
    const picker = document.createElement("div");
    picker.className = "day-picker";

    [1, 2, 3, 4, 5, 6, 0].forEach(function (day) {
        const mine = weekPlan[day] === program.name;
        const button = makeButton(dayNames[day].slice(0, 3), mine ? "main-button" : "", function () {
            weekPlan[day] = mine ? "" : program.name;
            saveData("weekPlan", weekPlan);
            showHome();
        });
        button.title = dayNames[day] + ": " + planText(weekPlan[day]);
        if (!mine && weekPlan[day] !== "") {
            button.classList.add("taken");
        }
        picker.appendChild(button);
    });

    const hint = document.createElement("p");
    hint.className = "small";
    hint.textContent = "Dashed days already have a plan. Tapping one replaces it.";
    picker.appendChild(hint);
    return picker;
}

function showHome() {
    endWorkout();
    const list = get("program-list");
    list.innerHTML = "";

    assignPhotos();

    programs.forEach(function (program, index) {
        const box = document.createElement("div");
        box.className = "item";

        // How often it is planned
        const perWeek = weekPlan.filter(function (name) { return name === program.name; }).length;

        const info = document.createElement("div");
        info.className = "program-info";

        const title = document.createElement("h3");
        title.textContent = program.name;

        const details = document.createElement("p");
        details.className = "small";
        const schedule = makeButton(perWeek + "x per week", "link-button", function () {
            schedulingProgram = schedulingProgram === program ? null : program;
            showHome();
        });
        schedule.title = "Edit weekly schedule";
        details.append(schedule, " \u2022 " + plural(program.exercises.length, "exercise"));
        if (settings.showEstimate) {
            const time = document.createElement("span");
            time.className = "nowrap";    // keeps "~8-16 min" together
            time.textContent = estimateTime(program);
            details.append(" \u2022 ", time);
        }

        info.append(title, details);
        if (schedulingProgram === program) {
            info.appendChild(makeDayPicker(program));
        }
        info.appendChild(makeButton("Start", "main-button", function () {
            startWorkout(program);
        }));
        info.appendChild(makeButton("Edit", "", function () {
            openEditor(index);
        }));
        if (deletingProgram === program) {
            const question = document.createElement("span");
            question.textContent = " Delete? ";
            info.append(question,
                makeButton("Yes", "delete-button", function () {
                    programs.splice(index, 1);
                    deletingProgram = null;
                    renameInPlan(program.name, "");
                    savePrograms();
                    showHome();
                }),
                makeButton("Cancel", "", function () {
                    deletingProgram = null;
                    showHome();
                }));
        } else {
            info.appendChild(makeButton("Delete", "delete-button", function () {
                deletingProgram = program;
                showHome();
            }));
        }

        const photo = document.createElement("img");
        photo.src = program.photo;
        photo.alt = program.name;
        photo.className = "program-photo";

        const side = document.createElement("div");
        side.className = "photo";

        const shuffle = makeButton("\u21bb", "shuffle-button", function () {
            shufflePhoto(program);
        });
        shuffle.title = "Shuffle photo";
        shuffle.setAttribute("aria-label", "Shuffle photo");
        side.append(photo, shuffle);

        box.append(info, side);
        list.appendChild(box);
    });

    showResume();
    showToday();
    showWeekPlan();
    showCalendar();
    showScreen("home-screen");
}

// ===== CONFETTI =====

function celebrate() {
    const colors = ["#e5a93c", "#38a169", "#ffd27a", "#d9d0c3", "#b8741a"];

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

// ===== START THE APP =====

initSettings();
initEditor();
initWorkout();
initBackup();
showHome();

// Warns before a refresh or close would lose a workout
window.addEventListener("beforeunload", function (event) {
    if (currentProgram) {
        event.preventDefault();
        event.returnValue = "";
    }
});

// If the page stays open past midnight, show the new day
let shownDay = dateKey(new Date());

function checkNewDay() {
    const today = dateKey(new Date());
    const busy = currentProgram || document.querySelector("dialog[open]");
    if (today !== shownDay && !busy) {
        shownDay = today;
        shownMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        selectedDate = new Date();
        showHome();
    }
}
setInterval(checkNewDay, 60000);
document.addEventListener("visibilitychange", checkNewDay);

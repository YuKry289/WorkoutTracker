// ===== WEEKLY PLAN, STREAK AND CALENDAR =====

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const monthNames = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

// weekPlan: what each weekday is. 0 = Sunday, 1 = Monday...
// "" = nothing, REST = rest day, or a program name
const REST = "__rest__";
let weekPlan = loadData("weekPlan", ["", "", "", "", "", "", ""]);
// history: the days you finished a workout, like { "2027-01-04": "Pull Day" }
let history_ = loadData("history", {});
// dayChanges: single dates that are different from the weekly plan
let dayChanges = loadData("dayChanges", {});
let shownMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedDate = new Date();   // the day you tapped

function loadData(key, ifNothing) {
    return store.read(key, ifNothing);
}

function saveData(key, value) {
    store.write(key, value);
}

// Turns a date into text like "2027-01-04"
function dateKey(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
}

function recordWorkout(programName) {
    history_[dateKey(new Date())] = programName;
    return store.write("history", history_);
}

// Keeps the plan correct when a program is renamed or deleted
function renameInPlan(oldName, newName) {
    weekPlan = weekPlan.map(function (name) {
        return name === oldName ? newName : name;
    });
    saveData("weekPlan", weekPlan);

    Object.keys(dayChanges).forEach(function (key) {
        if (dayChanges[key] !== oldName) {
            return;
        }
        if (newName === "") {
            delete dayChanges[key];      // deleted: follow the weekly plan again
        } else {
            dayChanges[key] = newName;
        }
    });
    saveData("dayChanges", dayChanges);

    // A renamed program keeps its finished days
    if (newName !== "") {
        Object.keys(history_).forEach(function (key) {
            if (history_[key] === oldName) {
                history_[key] = newName;
            }
        });
        saveData("history", history_);

        // The detailed log and an unfinished workout follow the new name too
        const log = store.read("workoutLog", null);
        if (log) {
            log.forEach(function (w) {
                if (w.name === oldName) {
                    w.name = newName;
                }
            });
            store.write("workoutLog", log);
        }
        const unfinished = store.read("activeWorkout", null);
        if (unfinished && unfinished.program.name === oldName) {
            unfinished.program.name = newName;
            store.write("activeWorkout", unfinished);
        }
    }
}

// What is planned on a date. A single date change wins over the weekly plan.
function planFor(date) {
    const key = dateKey(date);
    if (key in dayChanges) {
        return dayChanges[key];
    }
    return weekPlan[date.getDay()];
}

function planText(plan) {
    if (plan === REST) {
        return "Rest day";
    }
    return plan || "No program";
}

// Fills a dropdown with "No program", "Rest day" and your programs
function addPlanOptions(select) {
    select.add(new Option("No program", ""));
    select.add(new Option("Rest day", REST));
    programs.forEach(function (program) {
        select.add(new Option(program.name, program.name));
    });
}

// Green days count. Yellow rest days are skipped. An empty day ends the streak.
function countStreak() {
    const firstDay = Object.keys(history_).sort()[0];
    if (!firstDay) {
        return 0;
    }

    let streak = 0;
    const date = new Date();
    const today = dateKey(date);

    while (dateKey(date) >= firstDay) {
        const key = dateKey(date);
        if (history_[key]) {
            streak++;
        } else if (planFor(date) !== REST && key !== today) {
            break;
        }
        date.setDate(date.getDate() - 1);   // go back one day
    }
    return streak;
}

// plural(1, "Rest Day") gives "1 Rest Day", plural(2, "Rest Day") gives "2 Rest Days"
function plural(count, word) {
    return count + " " + word + (count === 1 ? "" : "s");
}

function showToday() {
    const today = new Date();
    const planned = planFor(today);
    const program = programs.find(function (p) { return p.name === planned; });
    const done = history_[dateKey(today)];
    const streak = countStreak();

    get("today-date").textContent = today.toLocaleDateString("en-US",
        { weekday: "long", month: "long", day: "numeric", year: "numeric" }).toUpperCase();
    get("streak-number").textContent = streak + (streak === 1 ? " DAY" : " DAYS");
    get("today-text").textContent = "Today's Status: " + (done ? "Done" : planText(planned));

    // Training days show the program's photo, rest days show recovery
    const resting = planned === REST && !done;
    const shown = done ? programs.find(function (p) { return p.name === done; }) : program;
    get("today-figure").classList.toggle("hidden", !resting && !shown);
    if (resting) {
        get("today-photo").src = recoveryPhoto();
        get("today-caption").textContent = "Rest & Recovery Day";
    } else if (shown) {
        get("today-photo").src = shown.photo;
        get("today-caption").textContent = shown.name;
    }

    let message = "Nothing planned today. Set up your week in Weekly Plan.";
    if (done) {
        message = "Nice work finishing " + done + ". Now recover.";
    } else if (program) {
        message = "Today is " + program.name + ". Finish every set.";
    } else if (resting) {
        message = "Rest is part of the work. " + nextSessionText();
    }
    get("today-message").textContent = message;

    const button = get("today-button");
    button.classList.toggle("hidden", !program || Boolean(done));
    button.onclick = function () { startWorkout(program); };

    showStats();
}

// Looks up to 7 days ahead for your next workout
function nextSessionText() {
    for (let i = 1; i <= 7; i++) {
        const date = new Date();
        date.setDate(date.getDate() + i);
        const plan = planFor(date);
        if (plan !== "" && plan !== REST) {
            const when = i === 1 ? "tomorrow" : "on " + dayNames[date.getDay()];
            return "Fuel up for your " + plan + " session " + when + ".";
        }
    }
    return "Enjoy your day off.";
}

// The bar at the top: workouts, rest days and adherence for this month
function showStats() {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let workouts = 0;
    let restDays = 0;
    let planned = 0;   // planned workout days so far
    let kept = 0;      // planned days you actually did
    // Days before your first workout are not counted as missed
    const firstDay = Object.keys(history_).sort()[0];

    for (let day = 1; day <= lastDay; day++) {
        const date = new Date(now.getFullYear(), now.getMonth(), day);
        const key = dateKey(date);
        const plan = planFor(date);

        if (history_[key]) {
            workouts++;
        } else if (plan === REST) {
            restDays++;
        }

        const isProgram = plan !== "" && plan !== REST;
        const passed = key < dateKey(now) || (key === dateKey(now) && history_[key]);
        const counts = passed && key >= firstDay;
        if (isProgram && counts) {
            planned++;
            if (history_[key]) {
                kept++;
            }
        }
    }

    let adherence = "No workouts logged yet";
    if (workouts > 0) {
        adherence = planned ? Math.round(kept / planned * 100) + "% Adherence" : "No planned days yet";
    }
    get("stats-bar").textContent = "This Month: " + plural(workouts, "Workout") + " \u2022 " +
        plural(restDays, "Rest Day") + " \u2022 " + adherence;
}

function showWeekPlan() {
    const box = get("week-plan");
    box.innerHTML = "";
    let workoutDays = 0;
    let restDays = 0;

    [1, 2, 3, 4, 5, 6, 0].forEach(function (day) {   // Monday first
        const row = document.createElement("div");
        row.className = "plan-row";

        const label = document.createElement("span");
        label.textContent = dayNames[day];

        const select = document.createElement("select");
        addPlanOptions(select);
        select.value = weekPlan[day];
        select.onchange = function () {
            weekPlan[day] = select.value;
            saveData("weekPlan", weekPlan);
            showHome();
        };

        // The colored dot next to each dropdown
        const dot = document.createElement("i");
        dot.className = "dot";
        if (weekPlan[day] === REST) {
            dot.classList.add("yellow");
            restDays++;
        } else if (weekPlan[day] !== "") {
            dot.classList.add("green");
            workoutDays++;
        }

        row.append(label, dot, select);
        box.appendChild(row);
    });

    get("week-summary").textContent = "\u2713 " + plural(workoutDays, "Scheduled Workout") +
        " \u2022 " + plural(restDays, "Rest Day");
}

function showCalendar() {
    const year = shownMonth.getFullYear();
    const month = shownMonth.getMonth();
    get("month-title").textContent = monthNames[month] + " " + year;

    const grid = get("calendar");
    grid.innerHTML = "";

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(function (name) {
        const head = document.createElement("span");
        head.textContent = name;
        grid.appendChild(head);
    });

    // Empty spaces before day 1
    const firstWeekday = shownMonth.getDay();
    for (let i = 0; i < firstWeekday; i++) {
        grid.appendChild(document.createElement("span"));
    }

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const key = dateKey(date);

        const cell = document.createElement("button");
        cell.textContent = day;
        cell.className = "day";
        if (history_[key]) {
            cell.classList.add("done");       // green
        } else if (planFor(date) === REST) {
            cell.classList.add("rest");       // yellow
        }
        if (key === dateKey(new Date())) {
            cell.classList.add("today");
        }
        if (key === dateKey(selectedDate)) {
            cell.classList.add("selected");
        }
        cell.onclick = function () {
            selectedDate = date;
            showCalendar();
        };
        grid.appendChild(cell);
    }

    showSelectedDay();
}

// The box under the calendar, for changing just one date
function showSelectedDay() {
    const key = dateKey(selectedDate);
    get("day-label").textContent = "Change selected date (" +
        monthNames[selectedDate.getMonth()].slice(0, 3) + " " + selectedDate.getDate() + "):";

    const select = get("day-select");
    select.innerHTML = "";
    select.add(new Option("Weekly plan: " + planText(weekPlan[selectedDate.getDay()]), "weekly"));
    addPlanOptions(select);
    select.value = key in dayChanges ? dayChanges[key] : "weekly";

    select.onchange = function () {
        if (select.value === "weekly") {
            delete dayChanges[key];
        } else {
            dayChanges[key] = select.value;
        }
        saveData("dayChanges", dayChanges);
        showToday();
        showCalendar();
    };
}

function changeMonth(amount) {
    shownMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + amount, 1);
    selectedDate = shownMonth;
    showCalendar();
}

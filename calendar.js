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
    try {
        return JSON.parse(localStorage.getItem(key)) || ifNothing;
    } catch (error) {
        return ifNothing;
    }
}

function saveData(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        alert("Your browser did not allow saving.");
    }
}

// Turns a date into text like "2027-01-04"
function dateKey(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
}

function recordWorkout(programName) {
    history_[dateKey(new Date())] = programName;
    saveData("history", history_);
}

// Keeps the plan correct when a program is renamed or deleted
function renameInPlan(oldName, newName) {
    weekPlan = weekPlan.map(function (name) {
        return name === oldName ? newName : name;
    });
    saveData("weekPlan", weekPlan);

    Object.keys(dayChanges).forEach(function (key) {
        if (dayChanges[key] === oldName) {
            dayChanges[key] = newName;
        }
    });
    saveData("dayChanges", dayChanges);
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

function showToday() {
    const today = new Date();
    const planned = planFor(today);
    const program = programs.find(function (p) { return p.name === planned; });

    get("streak-number").textContent = countStreak();

    let text = dayNames[today.getDay()] + ": " + planText(planned);
    if (history_[dateKey(today)]) {
        text = "Done today: " + history_[dateKey(today)];
    }
    get("today-text").textContent = text;

    const button = get("today-button");
    button.classList.toggle("hidden", !program || Boolean(history_[dateKey(today)]));
    button.onclick = function () { startWorkout(program); };
}

function showWeekPlan() {
    const box = get("week-plan");
    box.innerHTML = "";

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
            showToday();
            showCalendar();
        };

        row.append(label, select);
        box.appendChild(row);
    });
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
    let info = monthNames[selectedDate.getMonth()] + " " + selectedDate.getDate() +
        " (" + dayNames[selectedDate.getDay()] + "): " + planText(planFor(selectedDate));
    if (history_[key]) {
        info += " - finished " + history_[key];
    }
    get("day-info").textContent = info;

    const select = get("day-select");
    select.innerHTML = "";
    select.add(new Option("Follow weekly plan", "weekly"));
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
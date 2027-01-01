// ===== STORAGE =====
// Everything saved in localStorage goes through here, so that damaged data is
// never silently replaced and a failed save is never silently ignored.
// NOTE: this is storage inside ONE browser on ONE device. It is not cloud sync.

const store = (function () {
    const VERSION = 2;              // version 1 = the app before this file existed
    const REST_NAME = "__rest__";
    const CATEGORIES = ["auto", "push", "pull", "legs", "fullbody", "cardio", "recovery"];
    const KEYS = ["programs", "weekPlan", "history", "dayChanges", "settings",
        "workoutLog", "activeWorkout"];

    const blocked = {};             // keys we must not write over
    let stale = false;              // another tab changed the data

    // ----- the warning bar at the top -----
    function notify(text, button, action) {
        if (!document.body) {
            document.addEventListener("DOMContentLoaded", function () { notify(text, button, action); });
            return;
        }
        let bar = document.getElementById("storage-notice");
        if (!bar) {
            bar = document.createElement("div");
            bar.id = "storage-notice";
            bar.setAttribute("role", "alert");
            document.body.prepend(bar);
        }
        if ([].some.call(bar.children, function (c) { return c.dataset.text === text; })) {
            return;                 // already showing
        }
        const line = document.createElement("p");
        line.dataset.text = text;
        line.textContent = text + " ";
        const close = document.createElement("button");
        close.textContent = button || "OK";
        close.onclick = action || function () { line.remove(); };
        line.appendChild(close);
        bar.appendChild(line);
    }

    // ----- checking the shape of data -----
    function isObject(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }
    function isWhole(value, min, max) {
        return Number.isInteger(value) && value >= min && value <= max;
    }
    function isName(value) {
        return typeof value === "string" && value.trim() !== "" && value !== REST_NAME;
    }
    function isDateKey(value) {
        return /^\d{4}-\d{2}-\d{2}$/.test(value);
    }

    // Turns numbers saved as text (older data) back into whole numbers in range
    function whole(value, min, max, ifBad) {
        const number = Math.round(Number(value));
        return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : ifBad;
    }

    function cleanExercise(e) {
        if (!isObject(e) || !isName(e.name)) {
            return null;
        }
        return { name: e.name, sets: whole(e.sets, 1, 100, 1), reps: whole(e.reps, 1, 10000, 1),
            rest: whole(e.rest, 0, 86400, 0) };
    }

    function cleanProgram(p) {
        if (!isObject(p) || !isName(p.name) || !Array.isArray(p.exercises)) {
            return null;
        }
        const exercises = p.exercises.map(cleanExercise).filter(Boolean);
        if (exercises.length === 0) {
            return null;
        }
        const result = { name: p.name, exercises: exercises };
        if (CATEGORIES.includes(p.category)) {
            result.category = p.category;
        }
        if (typeof p.photo === "string" && /^images\/[\w-]+\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(p.photo)) {
            result.photo = p.photo;
        }
        return result;
    }

    // Each rule returns a cleaned copy, or null if nothing can be used
    const clean = {
        programs: function (value) {
            return Array.isArray(value) ? value.map(cleanProgram).filter(Boolean) : null;
        },
        weekPlan: function (value) {
            if (!Array.isArray(value) || value.length !== 7) {
                return null;
            }
            return value.map(function (name) { return typeof name === "string" ? name : ""; });
        },
        history: cleanDates,
        dayChanges: cleanDates,
        settings: function (value) {
            return isObject(value) ? value : null;     // each field is checked in settings.js
        },
        workoutLog: function (value) {
            if (!Array.isArray(value)) {
                return null;
            }
            return value.filter(function (w) {
                return isObject(w) && typeof w.id === "string" && isName(w.name) && isDateKey(w.date) &&
                    Number.isFinite(w.startedAt) && Number.isFinite(w.finishedAt) &&
                    Number.isFinite(w.durationMs) && Array.isArray(w.sets) && w.sets.every(isSet);
            });
        },
        activeWorkout: function (value) {
            if (!isObject(value) || typeof value.id !== "string") {
                return null;
            }
            const program = cleanProgram(value.program);
            if (!program || !isWhole(value.exerciseNumber, 0, program.exercises.length - 1) ||
                !isWhole(value.setNumber, 1, program.exercises[value.exerciseNumber].sets) ||
                !isWhole(value.setsFinished, 0, 100000) ||
                !Array.isArray(value.sets) || !value.sets.every(isSet) ||
                !["work", "rest", "alarm"].includes(value.phase) ||
                ![value.startedAt, value.lastSeen, value.awayMs, value.restEndTime,
                    value.restLeft, value.restTotal].every(Number.isFinite)) {
                return null;
            }
            return Object.assign({}, value, { program: program });
        }
    };

    function cleanDates(value) {
        if (!isObject(value)) {
            return null;
        }
        const result = {};
        Object.keys(value).forEach(function (key) {
            if (isDateKey(key) && typeof value[key] === "string") {
                result[key] = value[key];
            }
        });
        return result;
    }

    // One completed set
    function isSet(s) {
        return isObject(s) && typeof s.exercise === "string" && isWhole(s.set, 1, 100) &&
            isWhole(s.reps, 0, 10000) &&
            (s.weight === null || (Number.isFinite(s.weight) && s.weight >= 0 && s.weight <= 10000));
    }

    // Keeps a copy of data we could not fully read. Never deletes anything.
    function keepCopy(key, text) {
        const prefix = "damaged:" + key + ":";
        try {
            const already = Object.keys(localStorage).some(function (name) {
                return name.startsWith(prefix) && localStorage.getItem(name) === text;
            });
            if (!already) {
                localStorage.setItem(prefix + Date.now(), text);
            }
            notify("Some saved data (" + key + ") was damaged. The original was kept, " +
                "and Export Backup includes it.");
        } catch (error) {
            blocked[key] = true;
            notify("Some saved data (" + key + ") is damaged and could not be copied. " +
                "It will not be changed, so new changes to it will not be saved.");
        }
    }

    function read(key, ifNothing) {
        let text = null;
        try {
            text = localStorage.getItem(key);
        } catch (error) {
            blocked[key] = true;
            notify("This browser is blocking storage. Changes will not be saved.");
            return ifNothing;
        }
        if (text === null) {
            return ifNothing;
        }
        let value = null;
        try {
            value = clean[key](JSON.parse(text));
        } catch (error) {
            console.log("Could not read " + key, error);
        }
        if (value === null) {
            keepCopy(key, text);
            return ifNothing;
        }
        // Something had to be left out: keep the original before it is saved over
        const parsed = JSON.parse(text);
        const lost = Array.isArray(parsed)
            ? parsed.length !== value.length || (key === "programs" && parsed.some(function (p, i) {
                return p.exercises.length !== value[i].exercises.length;
            }))
            : (key === "history" || key === "dayChanges") &&
                Object.keys(parsed).length !== Object.keys(value).length;
        if (lost) {
            keepCopy(key, text);
        }
        return value;
    }

    // Returns true if the value is safely saved
    function write(key, value) {
        if (blocked[key] || stale) {
            return false;
        }
        try {
            const text = JSON.stringify(value);
            if (localStorage.getItem(key) !== text) {     // skip pointless writes
                localStorage.setItem(key, text);
            }
            return true;
        } catch (error) {
            console.log("Could not save " + key, error);
            notify("Saving failed: browser storage is full or blocked. " +
                "Your latest change is NOT saved. Export a backup from Settings.");
            return false;
        }
    }

    function remove(key) {
        if (blocked[key] || stale) {
            return false;
        }
        try {
            localStorage.removeItem(key);
            return true;
        } catch (error) {
            notify("This browser is blocking storage.");
            return false;
        }
    }

    // Replaces all app data at once. If any write fails, the old data is put back.
    function replaceAll(data) {
        const old = {};
        KEYS.forEach(function (key) { old[key] = localStorage.getItem(key); });
        function put(key, text) {
            if (text === null) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, text);
            }
        }
        try {
            KEYS.forEach(function (key) { localStorage.removeItem(key); });
            KEYS.forEach(function (key) {
                if (data[key] !== undefined && data[key] !== null) {
                    put(key, JSON.stringify(data[key]));
                }
            });
        } catch (error) {
            KEYS.forEach(function (key) { localStorage.removeItem(key); });
            KEYS.forEach(function (key) { put(key, old[key]); });
            throw error;
        }
        stale = true;       // nothing in memory may overwrite this before the reload
    }

    function damagedCopies() {
        const result = {};
        Object.keys(localStorage).forEach(function (name) {
            if (name.startsWith("damaged:")) {
                result[name] = localStorage.getItem(name);
            }
        });
        return result;
    }

    // Upgrades data from older versions. The old keys keep their old format,
    // so there is nothing to convert from 1 to 2: only the number is recorded.
    // Data from a NEWER version is left alone.
    try {
        const saved = Number(localStorage.getItem("storageVersion")) || 1;
        if (saved > VERSION) {
            KEYS.forEach(function (key) { blocked[key] = true; });
            notify("This data was saved by a newer version of the app. Nothing will be changed.");
        } else if (saved < VERSION) {
            localStorage.setItem("storageVersion", String(VERSION));
        }
    } catch (error) {
        console.log("Could not check the storage version", error);
    }

    // Two open tabs would overwrite each other, so the older one stops saving
    window.addEventListener("storage", function (event) {
        if (event.key !== null && !KEYS.includes(event.key)) {
            return;
        }
        const workout = document.getElementById("workout-screen");
        if (!workout) {
            return;         // still loading: the newest data is about to be read anyway
        }
        const busy = !workout.classList.contains("hidden") ||
            document.querySelector("dialog[open]");
        if (!busy) {
            stale = true;
            location.reload();
        } else {
            stale = true;
            notify("Your data changed in another tab. This tab has stopped saving.",
                "Reload", function () { location.reload(); });
        }
    });

    return { read: read, write: write, remove: remove, replaceAll: replaceAll, notify: notify,
        damagedCopies: damagedCopies, clean: clean, isObject: isObject, isName: isName,
        VERSION: VERSION };
})();

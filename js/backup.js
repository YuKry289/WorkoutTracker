// ===== BACKUP: export and import a JSON file =====

const BACKUP_VERSION = 1;
const MAX_BACKUP = 20 * 1024 * 1024;     // 20 MB
const BACKUP_KEYS = ["programs", "weekPlan", "history", "dayChanges", "settings",
    "workoutLog", "activeWorkout"];
const REQUIRED_KEYS = ["programs", "weekPlan", "history", "dayChanges", "settings", "workoutLog"];

function toDataUrl(blob) {
    return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = function () { reject(reader.error); };
        reader.readAsDataURL(blob);
    });
}

async function makeBackup() {
    // Start from what is on screen, then let saved data win
    const data = { programs: programs, weekPlan: weekPlan, history: history_,
        dayChanges: dayChanges, settings: settings,
        workoutLog: store.read("workoutLog", []),
        activeWorkout: savedSession() };

    let customSound = null;
    let soundMissing = false;
    try {
        const saved = await useStore("readonly", function (s) { return s.get("tone"); });
        if (saved) {
            customSound = { name: saved.name, dataUrl: await toDataUrl(saved.blob) };
        }
    } catch (error) {
        soundMissing = true;
    }
    return { backup: { app: "WorkoutTracker", backupVersion: BACKUP_VERSION,
        exportedAt: new Date().toISOString(), data: data, customSound: customSound,
        damaged: store.damagedCopies() }, soundMissing: soundMissing };
}

// Throws an Error with a readable message if anything is wrong.
// The whole file is rejected: we never import half a backup.
function checkBackup(text) {
    let backup;
    try {
        backup = JSON.parse(text);
    } catch (error) {
        throw new Error("This is not a valid JSON file.");
    }
    if (!store.isObject(backup) || backup.app !== "WorkoutTracker" || !store.isObject(backup.data)) {
        throw new Error("This is not a WorkoutTracker backup.");
    }
    if (backup.backupVersion !== BACKUP_VERSION) {
        throw new Error("This backup version is not supported by this copy of the app.");
    }

    // Compares the file with its cleaned copy: any difference in count is an error
    const data = {};
    BACKUP_KEYS.forEach(function (key) {
        const value = backup.data[key];
        if ((value === null || value === undefined) && !REQUIRED_KEYS.includes(key)) {
            return;
        }
        const cleaned = store.clean[key](value);
        const size = function (v) { return Object.keys(v).length; };
        if (cleaned === null || (key !== "activeWorkout" && size(cleaned) !== size(value))) {
            throw new Error("The backup has damaged or missing data: " + key + ".");
        }
        data[key] = cleaned;
    });

    const names = data.programs.map(function (p) { return p.name; });
    const exercisesLost = data.programs.some(function (p, i) {
        return p.exercises.length !== backup.data.programs[i].exercises.length;
    });
    if (exercisesLost || new Set(names).size !== names.length) {
        throw new Error("The backup has invalid exercises or duplicate program names.");
    }

    const sound = backup.customSound;
    if (sound && !(typeof sound.name === "string" && typeof sound.dataUrl === "string" &&
        /^data:[^,]*;base64,/.test(sound.dataUrl))) {
        throw new Error("The custom sound in this backup is damaged.");
    }
    return { data: data, sound: sound || null, exportedAt: String(backup.exportedAt) };
}

async function restoreBackup(checked) {
    // Decode the sound first, so a bad one stops the import before anything changes
    let blob = null;
    if (checked.sound) {
        blob = dataUrlToBlob(checked.sound.dataUrl);
    }
    store.replaceAll(checked.data);
    try {
        await useStore("readwrite", function (s) {
            return blob ? s.put({ name: checked.sound.name, blob: blob }, "tone") : s.delete("tone");
        });
    } catch (error) {
        return "Data restored, but the custom alarm sound could not be saved.";
    }
    return "";
}

// fetch() does not work on data: URLs everywhere, so decode by hand
function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(",");
    const bytes = Uint8Array.from(atob(parts[1]), function (c) { return c.charCodeAt(0); });
    return new Blob([bytes], { type: parts[0].slice(5).replace(";base64", "") });
}

function initBackup() {
    const status = get("backup-status");
    const confirmBox = get("import-confirm");
    let waiting = null;      // a checked backup waiting for "Yes"

    function reset(message) {
        waiting = null;
        confirmBox.classList.add("hidden");
        get("import-file").value = "";
        status.textContent = message || "";
    }

    get("export-button").onclick = async function () {
        try {
            const result = await makeBackup();
            const url = URL.createObjectURL(new Blob([JSON.stringify(result.backup)],
                { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = "workouttracker-backup-" + dateKey(new Date()) + ".json";
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            reset(result.soundMissing
                ? "Backup downloaded WITHOUT the custom sound, which could not be read."
                : "Backup downloaded. Check your Downloads folder.");
        } catch (error) {
            console.log(error);
            reset("Could not create the backup.");
        }
    };

    get("import-button").onclick = function () {
        if (currentProgram) {
            reset("Finish or quit your workout before importing.");
            return;
        }
        reset();
        get("import-file").click();
    };

    get("import-file").onchange = async function () {
        const file = get("import-file").files[0];
        if (!file) {
            return;
        }
        try {
            if (file.size > MAX_BACKUP) {
                throw new Error("That file is too big to be a backup.");
            }
            waiting = checkBackup(await file.text());
            status.textContent = "";
            get("import-summary").textContent = "Replace ALL data in this browser with this backup? " +
                "It has " + plural(waiting.data.programs.length, "program") + " and " +
                plural(Object.keys(waiting.data.history).length, "workout day") +
                ". Export your current data first if you want to keep it.";
            confirmBox.classList.remove("hidden");
        } catch (error) {
            reset(error.message);
        }
        get("import-file").value = "";
    };

    get("import-yes").onclick = async function () {
        if (!waiting) {
            return;
        }
        try {
            const warning = await restoreBackup(waiting);
            if (warning) {
                alert(warning);
            }
            location.reload();
        } catch (error) {
            console.log(error);
            reset("Import failed. Your old data was not replaced.");
        }
    };
    get("import-no").onclick = function () { reset("Import cancelled."); };
    get("settings-dialog").addEventListener("close", function () { reset(); });
}

// ===== SETTINGS AND THEME =====

// These are the starting settings. Change them if you want.
const defaultSettings = {
    theme: "system",       // "system", "dark" or "light"
    defaultRest: 60,       // seconds, used for new exercises
    addSeconds: 15,        // the "+" button on the rest timer
    subtractSeconds: 15,   // the "-" button on the rest timer
    autoStart: true,       // start resting right after a set
    sound: true,
    vibrate: true,
    continuous: true,      // alarm rings until you stop it
    tone: "pulse",         // a name from TONES in alarm.js, or "custom"
    volume: 70,            // 0 to 100
    showEstimate: true     // time range on program cards
};

// Keeps a number of seconds between 1 and 600
function clampSeconds(value, ifBlank) {
    const number = parseInt(value);
    return Number.isNaN(number) ? ifBlank : Math.min(600, Math.max(1, number));
}

function loadSettings() {
    const saved = store.read("settings", {});
    const result = Object.assign({}, defaultSettings);
    // Older versions had one "increment" value
    if (saved.increment && !saved.addSeconds) {
        saved.addSeconds = saved.increment;
    }
    // Only take values of the right kind
    Object.keys(defaultSettings).forEach(function (name) {
        const value = saved[name];
        if (typeof defaultSettings[name] === "number") {
            if (Number.isFinite(Number(value)) && value !== null && value !== "" && Number(value) >= 0) {
                result[name] = Number(value);
            }
        } else if (typeof value === typeof defaultSettings[name]) {
            result[name] = value;
        }
    });
    result.volume = Math.min(100, result.volume);
    return result;
}

const settings = loadSettings();
const deviceLight = window.matchMedia("(prefers-color-scheme: light)");

// The colors for each theme are at the top of css/style.css
function applyTheme() {
    let theme = settings.theme;
    if (theme !== "light" && theme !== "dark") {
        theme = deviceLight.matches ? "light" : "dark";
    }
    document.documentElement.classList.toggle("light", theme === "light");
}

function saveSettings() {
    store.write("settings", settings);
}

// Runs first, so the page does not flash the wrong color
applyTheme();
deviceLight.addEventListener("change", applyTheme);

// Connects the Settings window (called from script.js)
function initSettings() {
    const dialog = get("settings-dialog");
    const restMin = get("set-rest-min");
    const restSec = get("set-rest-sec");

    // id in the HTML : name of the setting
    const checkboxes = { "set-auto": "autoStart", "set-sound": "sound", "set-vibrate": "vibrate",
        "set-continuous": "continuous", "set-estimate": "showEstimate" };
    const dropdowns = { "set-theme": "theme", "set-tone": "tone" };
    const seconds = { "set-add": "addSeconds", "set-subtract": "subtractSeconds" };

    function showVolume() {
        get("set-volume").value = settings.volume;
        get("volume-text").textContent = settings.volume + "%";
    }

    function fill() {
        showVolume();
        showCustom();
        Object.keys(checkboxes).forEach(function (id) { get(id).checked = settings[checkboxes[id]]; });
        Object.keys(dropdowns).forEach(function (id) { get(id).value = settings[dropdowns[id]] || "system"; });
        Object.keys(seconds).forEach(function (id) { get(id).value = settings[seconds[id]]; });
        restMin.value = Math.floor(settings.defaultRest / 60);
        restSec.value = settings.defaultRest % 60;
    }

    function change(name, value) {
        settings[name] = value;
        saveSettings();
    }

    Object.keys(checkboxes).forEach(function (id) {
        get(id).onchange = function () {
            change(checkboxes[id], get(id).checked);
            // Update the program cards behind the window right away
            if (id === "set-estimate" && !get("home-screen").classList.contains("hidden")) {
                showHome();
            }
        };
    });
    Object.keys(dropdowns).forEach(function (id) {
        get(id).onchange = function () {
            change(dropdowns[id], get(id).value);
            applyTheme();
            if (id === "set-tone") {
                const wasTesting = testing;
                stopSound();
                showCustom();
                if (wasTesting) {
                    startTest();     // preview the new tone
                }
            }
        };
    });
    Object.keys(seconds).forEach(function (id) {
        const input = get(id);
        input.onchange = function () {
            change(seconds[id], clampSeconds(input.value, settings[seconds[id]]));
            input.value = settings[seconds[id]];
        };
        // Shortcut buttons under the box
        [5, 10, 15, 30, 60].forEach(function (amount) {
            get(id + "-chips").appendChild(makeButton(amount + "s", "chip", function () {
                input.value = amount;
                input.onchange();
            }));
        });
    });

    restMin.onchange = restSec.onchange = function () {
        const total = (parseInt(restMin.value) || 0) * 60 + (parseInt(restSec.value) || 0);
        change("defaultRest", Math.max(0, total));
    };

    get("settings-button").onclick = function () {
        fill();
        dialog.showModal();
        dialog.querySelector(".dialog-body").scrollTop = 0;
    };
    get("test-tone").onclick = toggleTest;
    get("set-volume").oninput = function () {
        change("volume", Number(get("set-volume").value));
        showVolume();
        setVolume();
    };
    get("set-file").onchange = async function () {
        const file = get("set-file").files[0];
        if (file) {
            get("custom-status").textContent = "Loading...";
            showCustom(await saveCustom(file));
        }
        get("set-file").value = "";    // lets you pick the same file again
    };
    get("clear-custom").onclick = clearCustom;
    loadCustom();
    get("close-settings").onclick = function () { dialog.close(); };

    // Show the new settings on whatever screen is open
    dialog.addEventListener("close", function () {
        // Stops the test tone, but never a ringing alarm
        if (phase !== "alarm") {
            stopSound();
        }
        if (!get("home-screen").classList.contains("hidden")) {
            showHome();
        } else if (currentProgram) {
            drawWorkout();
        }
    });
}

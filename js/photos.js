// ===== PHOTOS =====
// A website cannot look inside a folder by itself,
// so every photo must be listed here.
// To add one: put the file in the folder, then add its name below.

const PHOTOS = {
    push: ["images/push/push-1.jpg", "images/push/push-2.jpg", "images/push/push-3.jpg"],
    pull: ["images/pull/pull-1.jpg", "images/pull/pull-2.jpg", "images/pull/pull-3.jpg"],
    legs: ["images/legs/legs-1.jpg", "images/legs/legs-2.jpg", "images/legs/legs-3.jpg"],
    fullbody: ["images/fullbody/fullbody-1.jpg", "images/fullbody/fullbody-2.jpg", "images/fullbody/fullbody-3.jpg"],
    cardio: ["images/cardio/cardio-1.jpg", "images/cardio/cardio-2.jpg", "images/cardio/cardio-3.jpg"],
    recovery: ["images/recovery/recovery-1.jpg", "images/recovery/recovery-2.jpg", "images/recovery/recovery-3.jpg"]
};

// Words in a program name that point to a category (add your own)
const KEYWORDS = {
    cardio: ["cardio", "run", "hiit", "bike", "cycl", "tread", "jog"],
    legs: ["leg", "squat", "lower", "glute"],
    pull: ["pull", "back", "bicep"],
    push: ["push", "chest", "tricep", "shoulder"],
    recovery: ["recovery", "rest", "stretch", "mobility"],
    fullbody: ["full"]
};

// The category you chose, or a guess from the program name
function categoryOf(program) {
    if (PHOTOS[program.category]) {
        return program.category;
    }
    const name = program.name.toLowerCase();
    const found = Object.keys(KEYWORDS).find(function (category) {
        return KEYWORDS[category].some(function (word) {
            return new RegExp("\\b" + word).test(name);   // word must start like this
        });
    });
    return found || "fullbody";
}

// Picks a random photo, using photos no other program has first
function pickPhoto(program) {
    const pool = PHOTOS[categoryOf(program)];

    function timesUsed(photo) {
        return programs.filter(function (other) {
            return other !== program && other.photo === photo;
        }).length;
    }

    const fewest = Math.min(...pool.map(timesUsed));
    let choices = pool.filter(function (photo) { return timesUsed(photo) === fewest; });

    // When shuffling, try not to give back the same photo
    const different = choices.filter(function (photo) { return photo !== program.photo; });
    if (different.length > 0) {
        choices = different;
    }
    return choices[Math.floor(Math.random() * choices.length)];
}

// Gives a photo to any program that has none (or changed category)
function assignPhotos() {
    let changed = false;
    programs.forEach(function (program) {
        if (!PHOTOS[categoryOf(program)].includes(program.photo)) {
            program.photo = pickPhoto(program);
            changed = true;
        }
    });
    if (changed) {
        savePrograms();
    }
}

function shufflePhoto(program) {
    const newPhoto = pickPhoto(program);
    if (newPhoto === program.photo) {
        alert("The other photos in this category are used by other programs.");
        return;
    }
    program.photo = newPhoto;
    savePrograms();
    showHome();
}

// Rest days: the same photo all day, a different one the next day
function recoveryPhoto() {
    return PHOTOS.recovery[new Date().getDate() % PHOTOS.recovery.length];
}

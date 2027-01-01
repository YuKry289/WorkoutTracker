// ===== EDIT PROGRAM WINDOW =====

let draggedBox = null;   // exercise being dragged

function openEditor(index) {
    editingIndex = index;
    get("exercise-list").innerHTML = "";
    get("editor-title").textContent = index === null ? "New Program" : "Edit Program";

    if (index === null) {
        get("program-name").value = "";
        get("program-category").value = "auto";
        addExerciseBox(newExercise());
    } else {
        get("program-name").value = programs[index].name;
        get("program-category").value = programs[index].category || "auto";
        programs[index].exercises.forEach(addExerciseBox);
    }

    updateEditorEstimate();
    get("editor-dialog").showModal();
    get("editor-dialog").querySelector(".dialog-body").scrollTop = 0;
}

function newExercise() {
    return { name: "", sets: 3, reps: 10, rest: settings.defaultRest };
}

function addExerciseBox(exercise) {
    const box = document.createElement("div");
    box.className = "exercise-box";
    box.innerHTML = `
        <div class="exercise-top">
            <span class="drag-handle" draggable="true" title="Drag to reorder">&#8801;</span>
            <strong class="exercise-number"></strong>
            <button class="up-button" title="Move up" aria-label="Move up">&uarr;</button>
            <button class="down-button" title="Move down" aria-label="Move down">&darr;</button>
        </div>
        <label>Exercise name <input class="name-input" type="text"></label>
        <div class="two-columns">
            <label>Sets <input class="sets-input" type="number" min="1"></label>
            <label>Reps <input class="reps-input" type="number" min="1"></label>
        </div>
        <p class="field-title">Rest time</p>
        <div class="rest-row">
            <input class="min-input" type="number" min="0" aria-label="Rest minutes">
            <span>min</span>
            <input class="sec-input" type="number" min="0" aria-label="Rest seconds">
            <span>sec</span>
        </div>
        <div class="chips"></div>
        <button class="remove-button">Remove</button>
    `;

    function find(selector) {
        return box.querySelector(selector);
    }

    function setRest(seconds) {
        find(".min-input").value = Math.floor(seconds / 60);
        find(".sec-input").value = seconds % 60;
        updateEditorEstimate();
    }

    find(".name-input").value = exercise.name;
    find(".sets-input").value = exercise.sets;
    find(".reps-input").value = exercise.reps;
    find(".min-input").value = Math.floor(exercise.rest / 60);
    find(".sec-input").value = exercise.rest % 60;

    // Quick rest buttons (add more numbers if you like)
    [60, 90, 120].forEach(function (seconds) {
        find(".chips").appendChild(makeButton(seconds + "s", "chip", function () {
            setRest(seconds);
        }));
    });

    find(".up-button").onclick = function () {
        if (box.previousElementSibling) {
            box.parentNode.insertBefore(box, box.previousElementSibling);
            updateEditorEstimate();
        }
    };
    find(".down-button").onclick = function () {
        if (box.nextElementSibling) {
            box.parentNode.insertBefore(box.nextElementSibling, box);
            updateEditorEstimate();
        }
    };

    // Dragging with a mouse (on phones, use the arrows)
    find(".drag-handle").ondragstart = function (event) {
        draggedBox = box;
        event.dataTransfer.setData("text/plain", "");
        event.dataTransfer.setDragImage(box, 20, 20);
    };
    find(".drag-handle").ondragend = function () {
        draggedBox = null;
        updateEditorEstimate();
    };
    box.ondragover = function (event) {
        if (!draggedBox || draggedBox === box) {
            return;
        }
        event.preventDefault();
        const middle = box.getBoundingClientRect().top + box.offsetHeight / 2;
        const before = event.clientY < middle ? box : box.nextSibling;
        box.parentNode.insertBefore(draggedBox, before);
    };
    box.ondrop = function (event) { event.preventDefault(); };

    // Remove needs two taps
    const remove = find(".remove-button");
    let armed = null;
    remove.onclick = function () {
        if (armed) {
            clearTimeout(armed);
            box.remove();
            updateEditorEstimate();
            return;
        }
        remove.textContent = "Tap again to remove";
        remove.classList.add("delete-button");
        armed = setTimeout(function () {
            armed = null;
            remove.textContent = "Remove";
            remove.classList.remove("delete-button");
        }, 3000);
    };

    get("exercise-list").appendChild(box);
}

// Reads every exercise that has a name
function readExercises() {
    const exercises = [];
    document.querySelectorAll(".exercise-box").forEach(function (box) {
        function number(selector) {
            return parseInt(box.querySelector(selector).value) || 0;
        }
        const name = box.querySelector(".name-input").value.trim();
        if (!store.isName(name)) {
            return;
        }
        exercises.push({
            name: name,
            sets: Math.min(100, Math.max(1, number(".sets-input"))),
            reps: Math.min(10000, Math.max(1, number(".reps-input"))),
            rest: Math.min(86400, Math.max(0, number(".min-input") * 60 + number(".sec-input")))
        });
    });
    return exercises;
}

// The time pill at the top, and the "Exercise 1, 2, 3" numbers
function updateEditorEstimate() {
    document.querySelectorAll(".exercise-number").forEach(function (label, i) {
        label.textContent = "Exercise " + (i + 1);
    });

    const exercises = readExercises();
    get("editor-estimate").textContent = exercises.length
        ? "Estimated time: " + estimateTime({ exercises: exercises })
        : "Name an exercise to see the time";
}

function saveProgram() {
    const name = get("program-name").value.trim();
    const exercises = readExercises();

    if (!store.isName(name) || exercises.length === 0) {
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
    program.category = get("program-category").value;

    if (editingIndex === null) {
        programs.push(program);
    } else {
        program.photo = programs[editingIndex].photo;   // keep the same photo
        renameInPlan(programs[editingIndex].name, name);
        programs[editingIndex] = program;
    }

    savePrograms();
    get("editor-dialog").close();
    showHome();
}

function initEditor() {
    get("new-program-button").onclick = function () { openEditor(null); };
    get("add-exercise-button").onclick = function () {
        addExerciseBox(newExercise());
        updateEditorEstimate();
    };
    get("save-button").onclick = saveProgram;
    get("cancel-button").onclick = function () { get("editor-dialog").close(); };
    get("exercise-list").addEventListener("input", updateEditorEstimate);
}

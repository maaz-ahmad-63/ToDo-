// ── DOM Elements ──
const addTaskBtn = document.getElementById("add-task-btn");
const modalOverlay = document.getElementById("modal-overlay");
const modalClose = document.getElementById("modal-close");
const btnCancel = document.getElementById("btn-cancel");
const btnSave = document.getElementById("btn-save");
const taskTitleInput = document.getElementById("task-title");
const taskDescInput = document.getElementById("task-desc");
const taskPrioritySelect = document.getElementById("task-priority");

const todoList = document.getElementById("todo-list");
const inProgressList = document.getElementById("in-progress-list");
const doneList = document.getElementById("done-list");

const dropZones = document.querySelectorAll(".task_list");

// ── State ──
let tasks = JSON.parse(localStorage.getItem("kanban-tasks")) || [];
let draggedCard = null;

// ── Save & Render ──
function saveTasks() {
    localStorage.setItem("kanban-tasks", JSON.stringify(tasks));
}

function updateCounts() {
    document.querySelector("#todo .count").textContent = todoList.children.length;
    document.querySelector("#in-progress .count").textContent = inProgressList.children.length;
    document.querySelector("#done .count").textContent = doneList.children.length;
}

function getListByStatus(status) {
    if (status === "todo") return todoList;
    if (status === "in-progress") return inProgressList;
    if (status === "done") return doneList;
    return todoList;
}

function createCardElement(task) {
    const card = document.createElement("div");
    card.classList.add("task_card");
    card.setAttribute("draggable", "true");
    card.dataset.id = task.id;

    card.innerHTML = `
        <div class="card-header">
            <span class="card-title">${escapeHTML(task.title)}</span>
            <button class="btn-delete" title="Delete">&times;</button>
        </div>
        ${task.desc ? `<p class="card-desc">${escapeHTML(task.desc)}</p>` : ""}
        <div class="card-footer">
            <span class="priority-badge ${task.priority}">${task.priority}</span>
        </div>
    `;

    // Delete
    card.querySelector(".btn-delete").addEventListener("click", () => {
        tasks = tasks.filter((t) => t.id !== task.id);
        saveTasks();
        card.remove();
        updateCounts();
    });

    // ── Drag Events on Card ──
    card.addEventListener("dragstart", (e) => {
        draggedCard = card;
        card.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        // Small delay so the browser captures the ghost image first
        setTimeout(() => card.style.display = "block", 0);
    });

    card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
        draggedCard = null;
        removePlaceholders();
        removeColumnHighlights();
        // Update status in state based on new parent column
        const newStatus = card.closest(".task_column")?.dataset.status;
        if (newStatus) {
            const t = tasks.find((t) => t.id === task.id);
            if (t) t.status = newStatus;
            saveTasks();
        }
        updateCounts();
    });

    return card;
}

function renderTasks() {
    todoList.innerHTML = "";
    inProgressList.innerHTML = "";
    doneList.innerHTML = "";

    tasks.forEach((task) => {
        const card = createCardElement(task);
        getListByStatus(task.status).appendChild(card);
    });

    updateCounts();
}

// ── Utility ──
function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ── Modal ──
function openModal() {
    modalOverlay.classList.add("active");
    taskTitleInput.value = "";
    taskDescInput.value = "";
    taskPrioritySelect.value = "medium";
    setTimeout(() => taskTitleInput.focus(), 100);
}

function closeModal() {
    modalOverlay.classList.remove("active");
}

addTaskBtn.addEventListener("click", openModal);
modalClose.addEventListener("click", closeModal);
btnCancel.addEventListener("click", closeModal);

modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
});

// Save new task
btnSave.addEventListener("click", () => {
    const title = taskTitleInput.value.trim();
    if (!title) {
        taskTitleInput.style.borderColor = "#f85149";
        taskTitleInput.focus();
        return;
    }

    const newTask = {
        id: generateId(),
        title,
        desc: taskDescInput.value.trim(),
        priority: taskPrioritySelect.value,
        status: "todo",
    };

    tasks.push(newTask);
    saveTasks();

    const card = createCardElement(newTask);
    todoList.appendChild(card);
    updateCounts();
    closeModal();
});

taskTitleInput.addEventListener("input", () => {
    taskTitleInput.style.borderColor = "#30363d";
});

// Enter key to save
taskTitleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") btnSave.click();
});

// ── Drag & Drop on Columns ──
function removePlaceholders() {
    document.querySelectorAll(".drop-placeholder").forEach((el) => el.remove());
}

function removeColumnHighlights() {
    document.querySelectorAll(".task_column").forEach((col) => col.classList.remove("drag-over"));
}

function getDropPosition(list, y) {
    const cards = [...list.querySelectorAll(".task_card:not(.dragging)")];
    let closest = null;
    let closestOffset = Number.NEGATIVE_INFINITY;

    cards.forEach((card) => {
        const box = card.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closestOffset) {
            closestOffset = offset;
            closest = card;
        }
    });

    return closest; // null means append at end
}

dropZones.forEach((zone) => {
    zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";

        if (!draggedCard) return;

        const column = zone.closest(".task_column");
        removeColumnHighlights();
        column.classList.add("drag-over");

        // Show placeholder
        removePlaceholders();
        const placeholder = document.createElement("div");
        placeholder.classList.add("drop-placeholder");

        const afterElement = getDropPosition(zone, e.clientY);
        if (afterElement) {
            zone.insertBefore(placeholder, afterElement);
        } else {
            zone.appendChild(placeholder);
        }
    });

    zone.addEventListener("dragleave", (e) => {
        // Only remove if we actually left the zone
        if (!zone.contains(e.relatedTarget)) {
            const column = zone.closest(".task_column");
            column.classList.remove("drag-over");
            removePlaceholders();
        }
    });

    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        if (!draggedCard) return;

        removePlaceholders();
        removeColumnHighlights();

        const afterElement = getDropPosition(zone, e.clientY);
        if (afterElement) {
            zone.insertBefore(draggedCard, afterElement);
        } else {
            zone.appendChild(draggedCard);
        }

        // Update task order in the state array
        reorderTasks();
        updateCounts();
    });
});

function reorderTasks() {
    const newTasks = [];
    ["todo-list", "in-progress-list", "done-list"].forEach((listId) => {
        const list = document.getElementById(listId);
        const status = list.closest(".task_column").dataset.status;
        [...list.querySelectorAll(".task_card")].forEach((card) => {
            const task = tasks.find((t) => t.id === card.dataset.id);
            if (task) {
                task.status = status;
                newTasks.push(task);
            }
        });
    });
    tasks = newTasks;
    saveTasks();
}

// ── Touch Drag & Drop (Mobile Support) ──
let touchDragCard = null;
let touchClone = null;
let touchOffsetX = 0;
let touchOffsetY = 0;

document.addEventListener("touchstart", (e) => {
    const card = e.target.closest(".task_card");
    if (!card) return;

    touchDragCard = card;
    const rect = card.getBoundingClientRect();
    touchOffsetX = e.touches[0].clientX - rect.left;
    touchOffsetY = e.touches[0].clientY - rect.top;

    // Create a floating clone
    touchClone = card.cloneNode(true);
    touchClone.style.position = "fixed";
    touchClone.style.width = rect.width + "px";
    touchClone.style.zIndex = "999";
    touchClone.style.opacity = "0.85";
    touchClone.style.pointerEvents = "none";
    touchClone.style.transform = "rotate(2deg)";
    touchClone.style.left = rect.left + "px";
    touchClone.style.top = rect.top + "px";
    document.body.appendChild(touchClone);

    card.classList.add("dragging");
}, { passive: true });

document.addEventListener("touchmove", (e) => {
    if (!touchDragCard || !touchClone) return;
    e.preventDefault();

    const x = e.touches[0].clientX - touchOffsetX;
    const y = e.touches[0].clientY - touchOffsetY;
    touchClone.style.left = x + "px";
    touchClone.style.top = y + "px";

    // Highlight target column
    removeColumnHighlights();
    const target = document.elementFromPoint(e.touches[0].clientX, e.touches[0].clientY);
    const zone = target?.closest(".task_list");
    if (zone) {
        zone.closest(".task_column").classList.add("drag-over");
    }
}, { passive: false });

document.addEventListener("touchend", (e) => {
    if (!touchDragCard) return;

    touchDragCard.classList.remove("dragging");

    if (touchClone) {
        document.body.removeChild(touchClone);
        touchClone = null;
    }

    const touch = e.changedTouches[0];
    const target = document.elementFromPoint(touch.clientX, touch.clientY);
    const zone = target?.closest(".task_list");

    if (zone) {
        const afterElement = getDropPosition(zone, touch.clientY);
        if (afterElement) {
            zone.insertBefore(touchDragCard, afterElement);
        } else {
            zone.appendChild(touchDragCard);
        }
        reorderTasks();
    }

    removeColumnHighlights();
    touchDragCard = null;
    updateCounts();
});

// ── Init ──
renderTasks();

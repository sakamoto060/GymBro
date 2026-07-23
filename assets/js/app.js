/* ========================================
   GymBro - Application Logic v4
   ======================================== */

(function () {
    'use strict';

    const STORAGE_KEY = 'gymbro_data';
    const CATEGORY_ICONS = {
        'Peito': '🫁', 'Costas': '🔙', 'Ombros': '🏋️', 'Bíceps': '💪',
        'Tríceps': '🦾', 'Pernas': '🦵', 'Glúteos': '🍑', 'Abdômen': '🧱',
        'Antebraço': '🤲', 'Panturrilha': '🦶', 'Cardio': '❤️', 'Outro': '⚡'
    };
    const DEFAULT_REST = 60;

    let data = { workouts: [] };
    let currentWorkoutId = null;
    let editingExerciseId = null;
    let trainingState = null;
    let timerInterval = null;
    let timerRemaining = 0;
    let timerRunning = false;
    let timerTotal = 60;
    let pendingDelete = null;
    let currentImageBase64 = null;
    let audioCtx = null;
    let pendingImportData = null;

    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const views = {
        home: $('#view-home'),
        workout: $('#view-workout'),
        exerciseForm: $('#view-exercise-form'),
        training: $('#view-training')
    };

    const els = {
        btnBack: $('#btn-back'),
        btnShare: $('#btn-share'),
        appBarTitle: $('#app-bar-title'),
        workoutsList: $('#workouts-list'),
        emptyHome: $('#empty-home'),
        btnAddWorkout: $('#btn-add-workout'),
        workoutTitle: $('#workout-title'),
        workoutGroup: $('#workout-group'),
        exercisesList: $('#exercises-list'),
        emptyWorkout: $('#empty-workout'),
        btnAddExercise: $('#btn-add-exercise'),
        btnStartTraining: $('#btn-start-training'),
        exerciseFormTitle: $('#exercise-form-title'),
        exerciseForm: $('#exercise-form'),
        exerciseId: $('#exercise-id'),
        exerciseName: $('#exercise-name'),
        exerciseCategory: $('#exercise-category'),
        exerciseWeight: $('#exercise-weight'),
        exerciseSeries: $('#exercise-series'),
        exerciseReps: $('#exercise-reps'),
        exerciseRest: $('#exercise-rest'),
        exerciseImageInput: $('#exercise-image-input'),
        exerciseImageUrl: $('#exercise-image-url'),
        imageUploadArea: $('#image-upload-area'),
        imagePreviewContainer: $('#image-preview-container'),
        imagePreview: $('#image-preview'),
        imagePlaceholder: $('#image-placeholder'),
        btnRemoveImage: $('#btn-remove-image'),
        btnCancelExercise: $('#btn-cancel-exercise'),
        trainingTitle: $('#training-title'),
        trainingSubtitle: $('#training-subtitle'),
        trainingExercises: $('#training-exercises'),
        btnFinishTraining: $('#btn-finish-training'),
        timerValue: $('#timer-value'),
        timerLabel: $('#timer-label'),
        btnTimerStart: $('#btn-timer-start'),
        btnTimerPause: $('#btn-timer-pause'),
        btnTimerReset: $('#btn-timer-reset'),
        timerCustom: $('#timer-custom'),
        modalOverlay: $('#modal-overlay'),
        modalTitle: $('#modal-title'),
        modalMessage: $('#modal-message'),
        btnModalCancel: $('#btn-modal-cancel'),
        btnModalConfirm: $('#btn-modal-confirm'),
        toastContainer: $('#toast-container'),
        bottomNav: $('#bottom-nav'),
        modalNewWorkout: $('#modal-new-workout'),
        formNewWorkout: $('#form-new-workout'),
        newWorkoutTitle: $('#new-workout-title'),
        newWorkoutGroup: $('#new-workout-group'),
        btnCancelNewWorkout: $('#btn-cancel-new-workout'),
        modalExport: $('#modal-export'),
        exportWorkoutSelect: $('#export-workout-select'),
        exportInfo: $('#export-info'),
        btnCloseExport: $('#btn-close-export'),
        btnShareExport: $('#btn-share-export'),
        btnDownloadExport: $('#btn-download-export'),
        modalImport: $('#modal-import'),
        importDropzone: $('#import-dropzone'),
        importFileInput: $('#import-file-input'),
        importFileInfo: $('#import-file-info'),
        importFileName: $('#import-file-name'),
        importHintText: $('#import-hint-text'),
        btnCancelImport: $('#btn-cancel-import'),
        btnConfirmImport: $('#btn-confirm-import'),
        modalConflict: $('#modal-conflict'),
        conflictTitle: $('#conflict-title'),
        conflictMessage: $('#conflict-message'),
        btnConflictReplace: $('#btn-conflict-replace'),
        btnConflictCopy: $('#btn-conflict-copy'),
        btnConflictCancel: $('#btn-conflict-cancel'),
        modalImportSummary: $('#modal-import-summary'),
        summaryWorkoutName: $('#summary-workout-name'),
        summaryExerciseCount: $('#summary-exercise-count'),
        summaryImageCount: $('#summary-image-count'),
        summaryStatusText: $('#summary-status-text'),
        btnCloseSummary: $('#btn-close-summary')
    };

    /* ============ PERSISTENCE ============ */
    function loadData() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) data = JSON.parse(raw);
            if (!data.workouts) data.workouts = [];
        } catch (e) { data = { workouts: [] }; }
    }

    function saveData() {
        const json = JSON.stringify(data);
        try {
            localStorage.setItem(STORAGE_KEY, json);
        } catch (e) {
            showToast('Erro ao salvar dados.', 'error');
            return false;
        }
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved !== json) {
            showToast('Falha ao persistir dados.', 'error');
            return false;
        }
        return true;
    }

    /* ============ UTILITIES ============ */
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    }

    function escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function showToast(message, type) {
        const toast = document.createElement('div');
        toast.className = 'toast' + (type ? ' ' + type : '');
        toast.textContent = message;
        els.toastContainer.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    function showModal(title, message, onConfirm) {
        els.modalTitle.textContent = title;
        els.modalMessage.textContent = message;
        els.modalOverlay.classList.remove('hidden');
        pendingDelete = onConfirm;
    }

    function hideModal() {
        els.modalOverlay.classList.add('hidden');
        pendingDelete = null;
    }

    /* ============ AUDIO ============ */
    function getAudioContext() {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        return audioCtx;
    }

    function playBeep(freq, dur, count) {
        const ctx = getAudioContext();
        let t = ctx.currentTime;
        for (let i = 0; i < count; i++) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.value = freq;
            osc.type = 'sine';
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.start(t);
            osc.stop(t + dur);
            t += dur + 0.08;
        }
    }

    function vibrate(pattern) { if ('vibrate' in navigator) navigator.vibrate(pattern); }
    function playTimerEnd() { playBeep(880, 0.15, 3); vibrate([200, 100, 200]); }
    function playClick() { playBeep(600, 0.05, 1); }

    /* ============ NAVIGATION ============ */
    function navigateTo(viewName) {
        Object.values(views).forEach(v => v.classList.remove('active'));
        views[viewName].classList.add('active');
        window.scrollTo(0, 0);
        const isHome = viewName === 'home';
        els.btnBack.classList.toggle('hidden', isHome);
        $$('.nav-item').forEach(item => item.classList.remove('active'));
        if (isHome) {
            const homeNav = document.querySelector('.nav-item[data-view="home"]');
            if (homeNav) homeNav.classList.add('active');
            els.appBarTitle.querySelector('h1').textContent = 'GymBro';
        }
    }

    /* ============ RENDER: HOME ============ */
    function renderHome() {
        els.workoutsList.innerHTML = '';
        if (data.workouts.length === 0) {
            els.emptyHome.classList.remove('hidden');
            return;
        }
        els.emptyHome.classList.add('hidden');

        data.workouts.forEach(workout => {
            const card = document.createElement('div');
            card.className = 'workout-card';
            const exCount = workout.exercises ? workout.exercises.length : 0;
            const icon = exCount > 0 ? CATEGORY_ICONS[workout.exercises[0].category] || '🏋️' : '🏋️';

            card.innerHTML = `
                <div class="workout-card-icon">${icon}</div>
                <div class="workout-card-info">
                    <h3>${escapeHtml(workout.title)}</h3>
                    <p>${escapeHtml(workout.group)}</p>
                </div>
                <span class="workout-card-badge">${exCount} ex.</span>
                <div class="workout-card-actions">
                    <button class="icon-btn" data-action="edit" data-id="${workout.id}" aria-label="Editar">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    </button>
                    <button class="icon-btn danger" data-action="delete-workout" data-id="${workout.id}" aria-label="Excluir">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                </div>
            `;

            card.addEventListener('click', (e) => {
                const actionBtn = e.target.closest('[data-action]');
                if (actionBtn) {
                    e.stopPropagation();
                    const action = actionBtn.dataset.action;
                    const id = actionBtn.dataset.id;
                    if (action === 'delete-workout') {
                        showModal('Excluir Treino', 'Tem certeza que deseja excluir este treino e todos os seus exercícios?', () => {
                            const backup = data.workouts;
                            data.workouts = data.workouts.filter(w => w.id !== id);
                            if (saveData()) {
                                renderHome();
                                showToast('Treino excluído', 'success');
                            } else {
                                data.workouts = backup;
                                renderHome();
                            }
                        });
                    } else if (action === 'edit') {
                        promptEditWorkout(id);
                    }
                    return;
                }
                openWorkout(workout.id);
            });

            els.workoutsList.appendChild(card);
        });
    }

    function promptEditWorkout(id) {
        const workout = data.workouts.find(w => w.id === id);
        if (!workout) return;
        const newTitle = prompt('Nome do treino:', workout.title);
        if (newTitle !== null && newTitle.trim()) {
            workout.title = newTitle.trim();
            const newGroup = prompt('Grupo muscular:', workout.group);
            if (newGroup !== null && newGroup.trim()) workout.group = newGroup.trim();
            saveData();
            renderHome();
            showToast('Treino atualizado', 'success');
        }
    }

    /* ============ RENDER: WORKOUT DETAIL ============ */
    function openWorkout(workoutId) {
        currentWorkoutId = workoutId;
        const workout = data.workouts.find(w => w.id === workoutId);
        if (!workout) return;
        navigateTo('workout');
        els.appBarTitle.querySelector('h1').textContent = workout.title;
        els.workoutTitle.textContent = workout.title;
        els.workoutGroup.textContent = workout.group;
        renderExercises();
    }

    function renderExercises() {
        const workout = data.workouts.find(w => w.id === currentWorkoutId);
        if (!workout) return;
        els.exercisesList.innerHTML = '';
        if (!workout.exercises || workout.exercises.length === 0) {
            els.emptyWorkout.classList.remove('hidden');
            els.btnStartTraining.classList.add('hidden');
            return;
        }
        els.emptyWorkout.classList.add('hidden');
        els.btnStartTraining.classList.remove('hidden');

        workout.exercises.forEach(ex => {
            const card = document.createElement('div');
            card.className = 'exercise-card';
            const imgHtml = ex.image
                ? `<img class="exercise-card-img" src="${ex.image}" alt="${escapeHtml(ex.name)}" loading="lazy">`
                : `<div class="exercise-card-img-placeholder">${(CATEGORY_ICONS[ex.category] || '🏋️').slice(0, 2)}</div>`;

            card.innerHTML = `
                <div class="exercise-card-top">
                    ${imgHtml}
                    <div class="exercise-card-info">
                        <h3>${escapeHtml(ex.name)}</h3>
                        <span class="exercise-card-category">${escapeHtml(ex.category)}</span>
                        <div class="exercise-card-stats">
                            <span><strong>${ex.weight}</strong> kg</span>
                            <span><strong>${ex.series}x${ex.reps}</strong></span>
                            <span><strong>${ex.rest}s</strong> desc.</span>
                        </div>
                    </div>
                </div>
                <div class="exercise-card-bottom">
                    <button data-action="edit-exercise" data-id="${ex.id}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                        Editar
                    </button>
                    <button class="danger" data-action="delete-exercise" data-id="${ex.id}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        Excluir
                    </button>
                </div>
            `;

            card.addEventListener('click', (e) => {
                const actionBtn = e.target.closest('[data-action]');
                if (!actionBtn) return;
                e.stopPropagation();
                if (actionBtn.dataset.action === 'edit-exercise') {
                    openExerciseForm(actionBtn.dataset.id);
                } else if (actionBtn.dataset.action === 'delete-exercise') {
                    showModal('Excluir Exercício', 'Tem certeza que deseja excluir este exercício?', () => {
                        const backup = [...workout.exercises];
                        workout.exercises = workout.exercises.filter(e2 => e2.id !== actionBtn.dataset.id);
                        if (saveData()) {
                            renderExercises();
                            showToast('Exercício excluído', 'success');
                        } else {
                            workout.exercises = backup;
                            renderExercises();
                        }
                    });
                }
            });

            els.exercisesList.appendChild(card);
        });
    }

    /* ============ EXERCISE FORM ============ */
    function openExerciseForm(exerciseId) {
        editingExerciseId = exerciseId || null;
        currentImageBase64 = null;
        els.exerciseForm.reset();
        hideImagePreview();

        if (exerciseId) {
            const workout = data.workouts.find(w => w.id === currentWorkoutId);
            const ex = workout.exercises.find(e => e.id === exerciseId);
            if (!ex) return;
            els.exerciseFormTitle.textContent = 'Editar Exercício';
            els.exerciseId.value = ex.id;
            els.exerciseName.value = ex.name;
            els.exerciseCategory.value = ex.category;
            els.exerciseWeight.value = ex.weight;
            els.exerciseSeries.value = ex.series;
            els.exerciseReps.value = ex.reps;
            els.exerciseRest.value = ex.rest;
            if (ex.image) { currentImageBase64 = ex.image; showImagePreview(ex.image); }
        } else {
            els.exerciseFormTitle.textContent = 'Novo Exercício';
            els.exerciseId.value = '';
        }
        navigateTo('exerciseForm');
        els.appBarTitle.querySelector('h1').textContent = exerciseId ? 'Editar' : 'Novo Exercício';
    }

    function showImagePreview(src) {
        els.imagePreview.src = src;
        els.imagePreviewContainer.classList.remove('hidden');
        els.imagePlaceholder.classList.add('hidden');
    }

    function hideImagePreview() {
        els.imagePreviewContainer.classList.add('hidden');
        els.imagePlaceholder.classList.remove('hidden');
        els.imagePreview.src = '';
        currentImageBase64 = null;
        els.exerciseImageInput.value = '';
        if (els.exerciseImageUrl) els.exerciseImageUrl.value = '';
    }

    function handleImageFile(file) {
        if (!file || !file.type.startsWith('image/')) return;
        if (file.size > 500 * 1024) { showToast('Imagem muito grande. Máx 500KB.', 'error'); return; }
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let w = img.width, h = img.height;
                if (w > 400) { h = h * 400 / w; w = 400; }
                if (h > 400) { w = w * 400 / h; h = 400; }
                canvas.width = Math.round(w);
                canvas.height = Math.round(h);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                currentImageBase64 = canvas.toDataURL('image/jpeg', 0.6);
                showImagePreview(currentImageBase64);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function handleImageUrl(url) {
        if (!url) return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let w = img.width, h = img.height;
            if (w > 400) { h = h * 400 / w; w = 400; }
            if (h > 400) { w = w * 400 / h; h = 400; }
            canvas.width = Math.round(w);
            canvas.height = Math.round(h);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            currentImageBase64 = canvas.toDataURL('image/jpeg', 0.6);
            showImagePreview(currentImageBase64);
        };
        img.onerror = () => showToast('Não foi possível carregar a imagem.', 'error');
        img.src = url;
    }

    function saveExercise(e) {
        e.preventDefault();
        const workout = data.workouts.find(w => w.id === currentWorkoutId);
        if (!workout) return;

        const name = els.exerciseName.value.trim();
        const category = els.exerciseCategory.value;
        const weight = parseFloat(els.exerciseWeight.value) || 0;
        const series = parseInt(els.exerciseSeries.value) || 4;
        const reps = parseInt(els.exerciseReps.value) || 12;
        const rest = parseInt(els.exerciseRest.value) || DEFAULT_REST;

        if (!name || !category) { showToast('Preencha nome e categoria.', 'error'); return; }
        if (!workout.exercises) workout.exercises = [];

        if (editingExerciseId) {
            const ex = workout.exercises.find(e2 => e2.id === editingExerciseId);
            if (ex) {
                Object.assign(ex, { name, category, weight, series, reps, rest });
                if (currentImageBase64 !== null) ex.image = currentImageBase64;
                else if (els.exerciseImageUrl && els.exerciseImageUrl.value.trim() === '' && !ex.image) ex.image = null;
            }
            showToast('Exercício atualizado!', 'success');
        } else {
            workout.exercises.push({ id: generateId(), name, category, weight, series, reps, rest, image: currentImageBase64 || null });
            showToast('Exercício adicionado!', 'success');
        }
        saveData();
        editingExerciseId = null;
        currentImageBase64 = null;
        openWorkout(currentWorkoutId);
    }

    /* ============ TRAINING MODE ============ */
    function startTraining() {
        const workout = data.workouts.find(w => w.id === currentWorkoutId);
        if (!workout || !workout.exercises || workout.exercises.length === 0) return;
        trainingState = {
            workoutId: workout.id,
            exercises: workout.exercises.map(ex => ({ ...ex, currentWeight: ex.weight, completed: false }))
        };
        navigateTo('training');
        els.appBarTitle.querySelector('h1').textContent = 'Modo Treino';
        els.trainingTitle.textContent = workout.title;
        els.trainingSubtitle.textContent = workout.group;
        resetTimer();
        setTimerPreset(60);
        renderTrainingCards();
    }

    function renderTrainingCards() {
        els.trainingExercises.innerHTML = '';
        if (!trainingState) return;
        trainingState.exercises.forEach((ex, index) => {
            const card = document.createElement('div');
            card.className = 'training-card' + (ex.completed ? ' completed' : '');
            const imgHtml = ex.image
                ? `<img class="training-card-img" src="${ex.image}" alt="${escapeHtml(ex.name)}" loading="lazy">`
                : `<div class="training-card-img-placeholder">${(CATEGORY_ICONS[ex.category] || '🏋️').slice(0, 2)}</div>`;

            card.innerHTML = `
                <div class="training-card-top">
                    ${imgHtml}
                    <div class="training-card-info">
                        <h3>${escapeHtml(ex.name)}</h3>
                        <span class="exercise-card-category">${escapeHtml(ex.category)}</span>
                        <div class="training-card-reps"><strong>${ex.series}x${ex.reps}</strong></div>
                    </div>
                    <button class="training-card-check" data-action="toggle-complete" data-index="${index}" aria-label="Marcar como feito">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    </button>
                </div>
                <div class="weight-control">
                    <span class="weight-label">Carga</span>
                    <button class="weight-btn" data-action="weight-minus" data-index="${index}">-</button>
                    <span class="weight-value" data-weight-display="${index}">${ex.currentWeight} kg</span>
                    <button class="weight-btn" data-action="weight-plus" data-index="${index}">+</button>
                </div>
            `;

            card.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-action]');
                if (!btn) return;
                e.stopPropagation();
                const idx = parseInt(btn.dataset.index);
                if (btn.dataset.action === 'weight-minus') {
                    trainingState.exercises[idx].currentWeight = Math.max(0, parseFloat((trainingState.exercises[idx].currentWeight - 2.5).toFixed(1)));
                    updateWeightDisplay(idx);
                    playClick();
                } else if (btn.dataset.action === 'weight-plus') {
                    trainingState.exercises[idx].currentWeight = parseFloat((trainingState.exercises[idx].currentWeight + 2.5).toFixed(1));
                    updateWeightDisplay(idx);
                    playClick();
                } else if (btn.dataset.action === 'toggle-complete') {
                    trainingState.exercises[idx].completed = !trainingState.exercises[idx].completed;
                    renderTrainingCards();
                    if (trainingState.exercises[idx].completed) {
                        setTimerPreset(ex.rest || DEFAULT_REST);
                        showToast('Descanse!', 'success');
                    }
                }
            });

            els.trainingExercises.appendChild(card);
        });
    }

    function updateWeightDisplay(index) {
        const display = document.querySelector(`[data-weight-display="${index}"]`);
        if (display && trainingState) display.textContent = trainingState.exercises[index].currentWeight + ' kg';
    }

    function finishTraining() {
        if (trainingState.exercises.every(ex => ex.completed)) { doFinishTraining(); return; }
        showModal('Finalizar Treino', 'Nem todos os exercícios foram concluídos. Deseja finalizar?', doFinishTraining);
    }

    function doFinishTraining() {
        if (!trainingState) return;
        const workout = data.workouts.find(w => w.id === trainingState.workoutId);
        if (workout) {
            trainingState.exercises.forEach(ex => {
                const orig = workout.exercises.find(e => e.id === ex.id);
                if (orig) orig.weight = ex.currentWeight;
            });
            saveData();
        }
        trainingState = null;
        resetTimer();
        showToast('Treino finalizado! Parabéns!', 'success');
        playBeep(523, 0.1, 5);
        vibrate([100, 50, 100, 50, 100]);
        openWorkout(currentWorkoutId);
    }

    /* ============ REST TIMER ============ */
    function setTimerPreset(seconds) {
        timerTotal = seconds;
        timerRemaining = seconds;
        updateTimerDisplay();
        $$('.timer-preset').forEach(btn => btn.classList.remove('active'));
        const match = document.querySelector(`.timer-preset[data-time="${seconds}"]`);
        if (match) match.classList.add('active');
        els.timerCustom.value = '';
    }

    function startTimer() {
        if (timerRunning) return;
        if (timerRemaining <= 0) timerRemaining = timerTotal;
        timerRunning = true;
        els.timerLabel.textContent = 'Descanso';
        els.timerValue.className = 'running';
        els.btnTimerStart.classList.add('hidden');
        els.btnTimerPause.classList.remove('hidden');
        timerInterval = setInterval(() => {
            timerRemaining--;
            updateTimerDisplay();
            if (timerRemaining <= 0) {
                timerRemaining = 0;
                stopTimer();
                els.timerValue.className = 'finished';
                els.timerLabel.textContent = 'Tempo!';
                playTimerEnd();
            }
        }, 1000);
    }

    function pauseTimer() {
        if (!timerRunning) return;
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        els.timerValue.className = 'paused';
        els.btnTimerPause.classList.add('hidden');
        els.btnTimerStart.classList.remove('hidden');
    }

    function resetTimer() {
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        timerRemaining = timerTotal;
        updateTimerDisplay();
        els.timerValue.className = '';
        els.btnTimerPause.classList.add('hidden');
        els.btnTimerStart.classList.remove('hidden');
        els.timerLabel.textContent = 'Descanso';
    }

    function stopTimer() {
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        els.btnTimerPause.classList.add('hidden');
        els.btnTimerStart.classList.remove('hidden');
    }

    function updateTimerDisplay() {
        const m = Math.floor(timerRemaining / 60);
        const s = timerRemaining % 60;
        els.timerValue.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    /* ============ NEW WORKOUT MODAL ============ */
    function openNewWorkoutModal() {
        els.newWorkoutTitle.value = '';
        els.newWorkoutGroup.value = '';
        els.modalNewWorkout.classList.remove('hidden');
        setTimeout(() => els.newWorkoutTitle.focus(), 100);
    }

    function closeNewWorkoutModal() {
        els.modalNewWorkout.classList.add('hidden');
    }

    function submitNewWorkout(e) {
        e.preventDefault();
        const title = els.newWorkoutTitle.value.trim();
        const group = els.newWorkoutGroup.value.trim();
        if (!title || !group) { showToast('Preencha todos os campos.', 'error'); return; }
        data.workouts.push({ id: generateId(), title, group, exercises: [] });
        saveData();
        closeNewWorkoutModal();
        renderHome();
        showToast('Treino criado!', 'success');
    }

    /* ============ EXPORT .gymbro FILE ============ */
    function buildGymBroPayload(workout) {
        return {
            app: 'GymBro',
            version: '1.0',
            created_at: new Date().toISOString(),
            workout: {
                title: workout.title,
                group: workout.group,
                exercises: (workout.exercises || []).map(ex => ({
                    name: ex.name,
                    category: ex.category,
                    weight: ex.weight,
                    series: ex.series,
                    reps: ex.reps,
                    rest: ex.rest,
                    image: ex.image || null
                }))
            }
        };
    }

    function buildGymBroBlob(workout) {
        const payload = buildGymBroPayload(workout);
        const json = JSON.stringify(payload, null, 2);
        return new Blob([json], { type: 'application/json' });
    }

    function getSafeFileName(title) {
        return title.replace(/[^a-zA-Z0-9À-ú\s-_]/g, '').replace(/\s+/g, '_');
    }

    function openExportModal() {
        els.exportWorkoutSelect.innerHTML = '<option value="">Selecione um treino...</option>';
        data.workouts.forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.id;
            opt.textContent = w.title + ' - ' + w.group;
            els.exportWorkoutSelect.appendChild(opt);
        });
        els.btnDownloadExport.disabled = true;
        els.exportInfo.style.display = 'none';
        els.modalExport.classList.remove('hidden');
    }

    function closeExportModal() {
        els.modalExport.classList.add('hidden');
    }

    function downloadGymBro() {
        const workoutId = els.exportWorkoutSelect.value;
        if (!workoutId) return;
        const workout = data.workouts.find(w => w.id === workoutId);
        if (!workout) return;

        const blob = buildGymBroBlob(workout);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = getSafeFileName(workout.title) + '.gymbro';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 100);

        closeExportModal();
        showToast('Arquivo .gymbro baixado!', 'success');
    }

    async function shareGymBro(workoutId) {
        const workout = data.workouts.find(w => w.id === workoutId);
        if (!workout) return;

        if (!navigator.share) {
            downloadGymBro();
            return;
        }

        const blob = buildGymBroBlob(workout);
        const fileName = getSafeFileName(workout.title) + '.gymbro';
        const file = new File([blob], fileName, { type: 'application/json' });

        try {
            const shareData = {
                files: [file],
                title: 'Treino: ' + workout.title,
                text: 'Confira este treino do GymBro!'
            };

            if (navigator.canShare && navigator.canShare(shareData)) {
                await navigator.share(shareData);
                showToast('Compartilhado!', 'success');
                closeExportModal();
                return;
            }
        } catch (e) {
            if (e.name === 'AbortError') {
                closeExportModal();
                return;
            }
        }

        try {
            await navigator.share({
                title: 'Treino: ' + workout.title,
                text: 'Confira este treino do GymBro!\n\n' + workout.title + ' - ' + workout.group + '\n' + (workout.exercises || []).length + ' exercícios'
            });
            showToast('Compartilhado!', 'success');
            closeExportModal();
        } catch (e) {
            if (e.name !== 'AbortError') {
                downloadGymBro();
            }
        }
    }

    /* ============ IMPORT .gymbro FILE ============ */
    function openImportModal() {
        pendingImportData = null;
        els.importFileInput.value = '';
        els.importFileInfo.style.display = 'none';
        els.importDropzone.style.display = '';
        els.btnConfirmImport.disabled = true;
        els.importHintText.textContent = 'Selecione um arquivo .gymbro para importar o treino com todos os dados e imagens.';
        els.importHintText.style.color = '';
        els.modalImport.classList.remove('hidden');
    }

    function closeImportModal() {
        els.modalImport.classList.add('hidden');
        pendingImportData = null;
    }

    function handleImportFile(file) {
        if (!file) return;

        if (!file.name.endsWith('.gymbro')) {
            showToast('Arquivo inválido. Selecione um arquivo .gymbro', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const payload = JSON.parse(e.target.result);

                if (!payload.app || payload.app !== 'GymBro') {
                    showToast('Arquivo não pertence ao GymBro.', 'error');
                    return;
                }

                if (!payload.version || !payload.workout) {
                    showToast('Formato de arquivo inválido.', 'error');
                    return;
                }

                if (!payload.workout.title || !payload.workout.group) {
                    showToast('Dados do treino incompletos.', 'error');
                    return;
                }

                pendingImportData = payload;
                els.importFileInfo.style.display = '';
                els.importFileName.textContent = file.name;
                els.importDropzone.style.display = 'none';
                els.btnConfirmImport.disabled = false;
                els.importHintText.textContent = 'Arquivo validado com sucesso. Clique em "Importar" para continuar.';
                els.importHintText.style.color = 'var(--cor-destaque)';
            } catch (err) {
                showToast('Erro ao ler o arquivo.', 'error');
            }
        };
        reader.readAsText(file);
    }

    function processImport() {
        if (!pendingImportData) return;

        const workoutData = pendingImportData.workout;
        const existingWorkout = data.workouts.find(
            w => w.title.toLowerCase() === workoutData.title.toLowerCase()
        );

        if (existingWorkout) {
            showConflictModal(workoutData.title, existingWorkout.id);
        } else {
            finalizeImport(workoutData, false);
        }
    }

    function showConflictModal(workoutName, existingId) {
        els.conflictTitle.textContent = 'Treino já existe';
        els.conflictMessage.textContent = `Já existe um treino chamado "${workoutName}". O que deseja fazer?`;
        els.modalConflict.classList.remove('hidden');

        els.btnConflictReplace.onclick = () => {
            closeConflictModal();
            finalizeImport(pendingImportData.workout, false, existingId);
        };
        els.btnConflictCopy.onclick = () => {
            closeConflictModal();
            finalizeImport(pendingImportData.workout, true);
        };
        els.btnConflictCancel.onclick = () => {
            closeConflictModal();
        };
    }

    function closeConflictModal() {
        els.modalConflict.classList.add('hidden');
    }

    function finalizeImport(workoutData, asCopy, replaceId) {
        const title = asCopy ? workoutData.title + ' (Cópia)' : workoutData.title;

        if (replaceId) {
            const idx = data.workouts.findIndex(w => w.id === replaceId);
            if (idx !== -1) {
                data.workouts[idx].title = workoutData.title;
                data.workouts[idx].group = workoutData.group;
                data.workouts[idx].exercises = (workoutData.exercises || []).map(ex => ({
                    id: generateId(),
                    name: ex.name || 'Exercício',
                    category: ex.category || 'Outro',
                    weight: ex.weight || 0,
                    series: ex.series || 4,
                    reps: ex.reps || 12,
                    rest: ex.rest || 60,
                    image: ex.image || null
                }));
            }
        } else {
            data.workouts.push({
                id: generateId(),
                title: title,
                group: workoutData.group,
                exercises: (workoutData.exercises || []).map(ex => ({
                    id: generateId(),
                    name: ex.name || 'Exercício',
                    category: ex.category || 'Outro',
                    weight: ex.weight || 0,
                    series: ex.series || 4,
                    reps: ex.reps || 12,
                    rest: ex.rest || 60,
                    image: ex.image || null
                }))
            });
        }

        saveData();
        closeImportModal();
        renderHome();

        const exCount = (workoutData.exercises || []).length;
        const imgCount = (workoutData.exercises || []).filter(ex => ex.image).length;
        showImportSummary(title, exCount, imgCount);
    }

    function showImportSummary(name, exCount, imgCount) {
        els.summaryWorkoutName.textContent = name;
        els.summaryExerciseCount.textContent = exCount;
        els.summaryImageCount.textContent = imgCount;
        els.summaryStatusText.textContent = 'Importado com sucesso!';
        els.modalImportSummary.classList.remove('hidden');
    }

    function closeImportSummary() {
        els.modalImportSummary.classList.add('hidden');
    }

    /* ============ EVENT BINDINGS ============ */
    function bindEvents() {
        els.btnBack.addEventListener('click', () => {
            if (trainingState) {
                showModal('Sair do Treino', 'Deseja sair? O progresso será perdido.', () => {
                    trainingState = null;
                    resetTimer();
                    openWorkout(currentWorkoutId);
                });
            } else if (views.exerciseForm.classList.contains('active')) {
                openWorkout(currentWorkoutId);
            } else {
                navigateTo('home');
                renderHome();
            }
        });

        els.btnShare.addEventListener('click', openExportModal);

        els.btnAddWorkout.addEventListener('click', openNewWorkoutModal);
        els.formNewWorkout.addEventListener('submit', submitNewWorkout);
        els.btnCancelNewWorkout.addEventListener('click', closeNewWorkoutModal);
        els.modalNewWorkout.addEventListener('click', (e) => { if (e.target === els.modalNewWorkout) closeNewWorkoutModal(); });

        els.btnAddExercise.addEventListener('click', () => openExerciseForm(null));

        els.btnStartTraining.addEventListener('click', startTraining);
        els.btnFinishTraining.addEventListener('click', finishTraining);

        els.exerciseForm.addEventListener('submit', saveExercise);
        els.btnCancelExercise.addEventListener('click', () => openWorkout(currentWorkoutId));

        els.imageUploadArea.addEventListener('click', (e) => {
            if (e.target.closest('#btn-remove-image')) return;
            els.exerciseImageInput.click();
        });
        els.exerciseImageInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) handleImageFile(e.target.files[0]);
        });
        els.btnRemoveImage.addEventListener('click', (e) => { e.stopPropagation(); hideImagePreview(); });
        if (els.exerciseImageUrl) {
            els.exerciseImageUrl.addEventListener('change', (e) => {
                const url = e.target.value.trim();
                if (url) handleImageUrl(url);
            });
        }

        els.btnTimerStart.addEventListener('click', startTimer);
        els.btnTimerPause.addEventListener('click', pauseTimer);
        els.btnTimerReset.addEventListener('click', resetTimer);
        $$('.timer-preset[data-time]').forEach(btn => {
            btn.addEventListener('click', () => { pauseTimer(); setTimerPreset(parseInt(btn.dataset.time)); });
        });
        els.timerCustom.addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            if (val && val >= 10 && val <= 600) { pauseTimer(); setTimerPreset(val); }
        });

        els.btnModalCancel.addEventListener('click', hideModal);
        els.btnModalConfirm.addEventListener('click', () => { if (pendingDelete) pendingDelete(); hideModal(); });
        els.modalOverlay.addEventListener('click', (e) => { if (e.target === els.modalOverlay) hideModal(); });

        els.exportWorkoutSelect.addEventListener('change', () => {
            const hasSelection = !!els.exportWorkoutSelect.value;
            els.btnDownloadExport.disabled = !hasSelection;
            els.btnShareExport.style.display = hasSelection ? 'inline-flex' : 'none';
            els.exportInfo.style.display = hasSelection ? 'block' : 'none';
        });
        els.btnDownloadExport.addEventListener('click', downloadGymBro);
        els.btnShareExport.addEventListener('click', () => {
            const workoutId = els.exportWorkoutSelect.value;
            if (workoutId) shareGymBro(workoutId);
        });
        els.btnCloseExport.addEventListener('click', closeExportModal);
        els.modalExport.addEventListener('click', (e) => { if (e.target === els.modalExport) closeExportModal(); });

        els.importDropzone.addEventListener('click', () => els.importFileInput.click());
        els.importFileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) handleImportFile(e.target.files[0]);
        });
        els.btnCancelImport.addEventListener('click', closeImportModal);
        els.btnConfirmImport.addEventListener('click', processImport);
        els.modalImport.addEventListener('click', (e) => { if (e.target === els.modalImport) closeImportModal(); });

        els.importDropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            els.importDropzone.classList.add('dragover');
        });
        els.importDropzone.addEventListener('dragleave', () => {
            els.importDropzone.classList.remove('dragover');
        });
        els.importDropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            els.importDropzone.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                handleImportFile(e.dataTransfer.files[0]);
            }
        });

        els.btnCloseSummary.addEventListener('click', closeImportSummary);
        els.modalImportSummary.addEventListener('click', (e) => { if (e.target === els.modalImportSummary) closeImportSummary(); });

        $$('.nav-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.view === 'home') {
                    if (trainingState) {
                        showModal('Sair do Treino', 'Deseja sair? O progresso será perdido.', () => {
                            trainingState = null;
                            resetTimer();
                            navigateTo('home');
                            renderHome();
                        });
                    } else {
                        navigateTo('home');
                        renderHome();
                    }
                } else if (item.dataset.action === 'add-workout-nav') {
                    openNewWorkoutModal();
                } else if (item.dataset.action === 'import-nav') {
                    openImportModal();
                }
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (!els.modalOverlay.classList.contains('hidden')) hideModal();
                if (!els.modalNewWorkout.classList.contains('hidden')) closeNewWorkoutModal();
                if (!els.modalExport.classList.contains('hidden')) closeExportModal();
                if (!els.modalImport.classList.contains('hidden')) closeImportModal();
                if (!els.modalConflict.classList.contains('hidden')) closeConflictModal();
                if (!els.modalImportSummary.classList.contains('hidden')) closeImportSummary();
            }
        });
    }

    /* ============ SERVICE WORKER ============ */
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;

        navigator.serviceWorker.register('sw.js').then((reg) => {
            console.log('SW registered');

            reg.addEventListener('updatefound', () => {
                const newWorker = reg.installing;
                if (!newWorker) return;
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'activated') {
                        showToast('Atualização disponível! Recarregando...', 'success');
                        setTimeout(() => window.location.reload(), 1000);
                    }
                });
            });

            if (reg.waiting) {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
        }).catch(err => console.warn('SW failed:', err));

        navigator.serviceWorker.addEventListener('controllerchange', () => {
            window.location.reload();
        });
    }

    /* ============ INIT ============ */
    function init() {
        loadData();
        bindEvents();
        renderHome();
        navigateTo('home');
        registerServiceWorker();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

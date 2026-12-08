(function () {
    'use strict';

    /* ── 数据 ── */
    const ASSETS = window.DUNGEON_ASSETS || {};
    const TAGS = window.DUNGEON_TAGS || {};

    const PLATE = '空';
    const BOSS = '魔王居所';
    const ASPECT = 194 / 130;          // 单格素材的宽高比
    const STEPS = [
        { rows: 3, cols: 3 },
        { rows: 3, cols: 4 },
        { rows: 4, cols: 4 },
        { rows: 4, cols: 5 },
        { rows: 5, cols: 5 }
    ];
    const TYPES = ['陷阱', '狩猎场', '设备'];
    const RARITIES = ['普通', '稀有', '史诗', '传奇'];
    const RARITY_CLASS = { '普通': 'comm', '稀有': 'rare', '史诗': 'epic', '传奇': 'lege', '英雄': 'hero' };
    const SIZE_FILTERS = [
        { id: '1x1', label: '1×1' },
        { id: '1x2', label: '1×2' },
        { id: '2x1', label: '2×1' },
        { id: '2x2', label: '2×2' }
    ];
    const els = {
        stage: document.getElementById('stage'),
        arena: document.getElementById('arena'),
        bossSlot: document.getElementById('bossSlot'),
        bossImg: document.getElementById('bossImg'),
        dungeon: document.getElementById('dungeon'),
        slider: document.getElementById('sizeSlider'),
        sizeLabel: document.getElementById('sizeLabel'),
        resetBtn: document.getElementById('resetBtn'),
        bossToggle: document.getElementById('bossToggle'),
        exportBtn: document.getElementById('exportBtn'),
        importBtn: document.getElementById('importBtn'),
        importFile: document.getElementById('importFile'),
        infoBody: document.getElementById('infoBody'),
        filters: document.getElementById('filters'),
        items: document.getElementById('items'),
        ghost: document.getElementById('ghost')
    };

    const state = {
        step: 0,
        rows: 3,
        cols: 3,
        placements: [],
        selected: null,
        bossHidden: false
    };
    const filter = { size: 'all', type: 'all', rarity: 'all', q: '' };

    let uidSeq = 0;
    let cw = 120;
    let ch = 120 / ASPECT;
    let gap = 0;
    let drag = null;

    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.hidden = true;
    els.dungeon.appendChild(hint);

    const BUILDINGS = Object.keys(ASSETS)
        .filter(function (k) { return k !== PLATE && k !== BOSS; })
        .sort(function (a, b) {
            const fa = footprint(a), fb = footprint(b);
            return (fa.rows * 8 + fa.cols) - (fb.rows * 8 + fb.cols) || a.localeCompare(b, 'zh-Hans-CN');
        });

    /* ── 小工具 ── */
    function footprint(key) {
        const a = ASSETS[key];
        if (!a) return { cols: 1, rows: 1 };
        return { cols: a.w >= 380 ? 2 : 1, rows: a.h >= 250 ? 2 : 1 };
    }

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function tagOf(key) { return TAGS[key] || {}; }

    function overlaps(p, r, c, w, h) {
        const fp = footprint(p.key);
        return p.r < r + h && r < p.r + fp.rows && p.c < c + w && c < p.c + fp.cols;
    }

    function fitsGrid(r, c, w, h) {
        return r >= 0 && c >= 0 && r + h <= state.rows && c + w <= state.cols;
    }

    function placementByUid(uid) {
        return state.placements.filter(function (p) { return p.uid === uid; })[0] || null;
    }

    function spriteEl(uid) {
        return els.dungeon.querySelector('.placed[data-uid="' + uid + '"]');
    }

    /* ── 尺寸计算 ── */
    function readGap() {
        const v = parseFloat(getComputedStyle(els.dungeon).getPropertyValue('--gap'));
        gap = isFinite(v) ? v : 0;
    }

    function fit() {
        readGap();
        const boss = state.bossHidden ? 0 : 1.2;
        const arenaGap = state.bossHidden ? 0 : 10;
        const gapX = (state.cols - 1) * gap;
        const gapY = (state.rows - 1) * gap;
        const availW = els.stage.clientWidth - 32;
        const availH = els.stage.clientHeight - 32;
        let size = Math.min((availW - arenaGap - gapX) / (state.cols + boss),
            ((availH - gapY) * ASPECT) / state.rows);
        if (!isFinite(size) || size <= 0) size = 60;
        size = Math.floor(clamp(size, 40, 190));
        cw = size;
        ch = size / ASPECT;
        els.arena.style.setProperty('--cw', cw + 'px');
        els.dungeon.style.setProperty('--cols', state.cols);
        els.dungeon.style.setProperty('--rows', state.rows);
    }

    /* ── 渲染 ── */
    function renderGrid() {
        els.dungeon.querySelectorAll('.cell').forEach(function (n) { n.remove(); });
        const frag = document.createDocumentFragment();
        for (let r = 0; r < state.rows; r++) {
            for (let c = 0; c < state.cols; c++) {
                const d = document.createElement('div');
                d.className = 'cell';
                d.dataset.r = r;
                d.dataset.c = c;
                frag.appendChild(d);
            }
        }
        els.dungeon.appendChild(frag);
        els.dungeon.appendChild(hint);
    }

    function renderPlaced() {
        els.dungeon.querySelectorAll('.placed').forEach(function (n) { n.remove(); });
        state.placements.forEach(function (p) {
            const fp = footprint(p.key);
            const el = document.createElement('div');
            el.className = 'placed' + (p.uid === state.selected ? ' selected' : '');
            el.dataset.uid = p.uid;
            el.style.setProperty('--r', p.r);
            el.style.setProperty('--c', p.c);
            el.style.setProperty('--w', fp.cols);
            el.style.setProperty('--h', fp.rows);
            const img = document.createElement('img');
            img.src = ASSETS[p.key].src;
            img.alt = p.key;
            img.draggable = false;
            el.appendChild(img);
            els.dungeon.appendChild(el);
        });
        markOccupied();
        els.dungeon.appendChild(hint);
    }

    function markOccupied() {
        const taken = new Set();
        state.placements.forEach(function (p) {
            const fp = footprint(p.key);
            for (let r = p.r; r < p.r + fp.rows; r++) {
                for (let c = p.c; c < p.c + fp.cols; c++) taken.add(r * state.cols + c);
            }
        });
        els.dungeon.querySelectorAll('.cell').forEach(function (cell) {
            const key = Number(cell.dataset.r) * state.cols + Number(cell.dataset.c);
            cell.classList.toggle('covered', taken.has(key));
        });
    }

    function renderInfo() {
        const p = state.selected ? placementByUid(state.selected) : null;
        if (!p) {
            els.infoBody.innerHTML = '<div class="info-empty">点击已放置的建筑查看</div>';
            return;
        }
        const fp = footprint(p.key);
        const t = tagOf(p.key);
        const cls = RARITY_CLASS[t.rarity] || 'comm';
        const meta = [fp.rows + '×' + fp.cols, t.type, t.rarity].filter(Boolean).map(esc).join(' / ');
        els.infoBody.innerHTML =
            '<div class="info-name ' + cls + '">' + esc(p.key) + '</div>' +
            '<div class="info-meta">' + meta + '</div>' +
            '<button id="removeBtn" class="danger">移除</button>';
    }

    function renderFilters() {
        const groups = [
            { key: 'size', label: '尺寸', options: SIZE_FILTERS.map(function (s) { return { value: s.id, label: s.label }; }) },
            { key: 'type', label: '类型', options: TYPES.map(function (t) { return { value: t, label: t }; }) },
            {
                key: 'rarity', label: '稀有度',
                options: RARITIES.map(function (r) { return { value: r, label: r, cls: RARITY_CLASS[r] }; })
            }
        ];
        let html = '';
        groups.forEach(function (g) {
            html += '<div class="fgroup"><span class="label">' + g.label + '</span>' +
                '<button class="chip" data-group="' + g.key + '" data-value="all">全部</button>';
            g.options.forEach(function (o) {
                html += '<button class="chip' + (o.cls ? ' ' + o.cls : '') + '" data-group="' + g.key +
                    '" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>';
            });
            html += '</div>';
        });
        html += '<div class="fgroup"><input id="search" type="search" placeholder="搜索名称" value="' + esc(filter.q) + '"></div>';
        els.filters.innerHTML = html;
        syncFilterChips();
    }

    function syncFilterChips() {
        els.filters.querySelectorAll('.chip').forEach(function (b) {
            b.classList.toggle('active', filter[b.dataset.group] === b.dataset.value);
        });
    }

    function matchesFilter(key) {
        const fp = footprint(key);
        // 尺寸按“高×宽”书写，与地牢尺寸滑块一致
        if (filter.size !== 'all' && filter.size !== fp.rows + 'x' + fp.cols) return false;
        const t = tagOf(key);
        if (filter.type !== 'all' && t.type !== filter.type) return false;
        if (filter.rarity !== 'all' && t.rarity !== filter.rarity) return false;
        if (filter.q && key.indexOf(filter.q) === -1) return false;
        return true;
    }

    function renderItems() {
        let html = '';
        BUILDINGS.forEach(function (key) {
            if (!matchesFilter(key)) return;
            const fp = footprint(key);
            const t = tagOf(key);
            const cls = RARITY_CLASS[t.rarity] || 'comm';
            //const meta = [fp.rows + '×' + fp.cols, t.type].filter(Boolean).join(' / ');
            html += '<div class="item" data-key="' + esc(key) + '" title="' + esc(key) + '"' +
                ' style="--ar:' + (fp.cols * ASPECT / fp.rows).toFixed(4) +
                ';--iw:' + (fp.cols === 1 ? 52.5 : 113) + 'px">' +
                '<div class="thumb"><img src="' + ASSETS[key].src + '" alt=""></div>' +
                '<div class="name ' + cls + '">' + esc(key) + '</div>' +
                //'<div class="meta">' + esc(meta) + '</div>' +
                '</div>';
        });
        els.items.innerHTML = html || '<div class="info-empty">没有符合条件的建筑</div>';
    }

    function renderAll() {
        fit();
        renderGrid();
        renderPlaced();
        renderInfo();
        renderItems();
    }

    function renderBoard() {
        fit();
        renderGrid();
        renderPlaced();
        renderInfo();
    }

    /* ── 放置逻辑 ── */
    function place(key, r, c, fromUid) {
        const fp = footprint(key);
        state.placements = state.placements.filter(function (p) {
            if (p.uid === fromUid) return false;
            return !overlaps(p, r, c, fp.cols, fp.rows);
        });
        let uid = fromUid;
        if (!uid) uid = 'p' + (++uidSeq);
        state.placements.push({ uid: uid, key: key, r: r, c: c });
        state.selected = uid;
    }

    function removePlacement(uid) {
        state.placements = state.placements.filter(function (p) { return p.uid !== uid; });
        if (state.selected === uid) state.selected = null;
    }

    function select(uid) {
        state.selected = uid;
        renderPlaced();
        renderInfo();
    }

    /* ── 尺寸变更 ── */
    function setStep(step) {
        const prev = { rows: state.rows, cols: state.cols };
        const next = STEPS[step];
        let shift = 0;
        if (next.rows > prev.rows) {
            // 3→4 向下扩展，4→5 向上扩展（已有建筑整体下移一行）
            if (next.rows === 5) shift = 1;
        } else if (next.rows < prev.rows) {
            // 5→4 去掉上方一行（整体上移），4→3 去掉下方一行
            if (next.rows === 4) shift = -1;
        }
        state.placements.forEach(function (p) { p.r += shift; });
        state.step = step;
        state.rows = next.rows;
        state.cols = next.cols;
        state.placements = state.placements.filter(function (p) {
            const fp = footprint(p.key);
            return fitsGrid(p.r, p.c, fp.cols, fp.rows);
        });
        const sel = state.selected ? placementByUid(state.selected) : null;
        if (!sel) state.selected = null;
        els.sizeLabel.textContent = state.rows + ' × ' + state.cols;
        renderBoard();
    }

    /* ── 拖拽 ── */
    function beginDrag(key, fromUid, srcEl, ev) {
        const rect = srcEl.getBoundingClientRect();
        const fp = footprint(key);
        drag = {
            key: key,
            fromUid: fromUid,
            w: fp.cols,
            h: fp.rows,
            fracX: clamp((ev.clientX - rect.left) / rect.width, 0, 1),
            fracY: clamp((ev.clientY - rect.top) / rect.height, 0, 1),
            startX: ev.clientX,
            startY: ev.clientY,
            moved: false,
            target: null,
            outside: false,
            ghostW: fp.cols * cw + (fp.cols - 1) * gap,
            ghostH: fp.rows * ch + (fp.rows - 1) * gap
        };
        if (fromUid) {
            const el = spriteEl(fromUid);
            if (el) el.classList.add('dragging');
        }
        window.addEventListener('pointermove', onDragMove);
        window.addEventListener('pointerup', onDragUp);
        window.addEventListener('pointercancel', cancelDrag);
        window.addEventListener('keydown', onDragKey);
    }

    function showGhost() {
        els.ghost.innerHTML = '<img src="' + ASSETS[drag.key].src + '" alt="">';
        els.ghost.style.width = drag.ghostW + 'px';
        els.ghost.style.height = drag.ghostH + 'px';
        els.ghost.hidden = false;
    }

    function onDragMove(ev) {
        if (!drag) return;
        if (!drag.moved) {
            if (Math.abs(ev.clientX - drag.startX) + Math.abs(ev.clientY - drag.startY) < 5) return;
            drag.moved = true;
            showGhost();
        }
        ev.preventDefault();
        els.ghost.style.left = (ev.clientX - drag.fracX * drag.ghostW) + 'px';
        els.ghost.style.top = (ev.clientY - drag.fracY * drag.ghostH) + 'px';
        updateTarget(ev);
    }

    function updateTarget(ev) {
        const gr = els.dungeon.getBoundingClientRect();
        const gx = ev.clientX - drag.fracX * drag.ghostW;
        const gy = ev.clientY - drag.fracY * drag.ghostH;
        // +0.5 容差：拖影位置是浮点数，落在格子边界时会被 floor 判到相邻格
        const c = Math.floor((gx - gr.left + 0.5) / (cw + gap));
        const r = Math.floor((gy - gr.top + 0.5) / (ch + gap));
        drag.outside = ev.clientX < gr.left - 12 || ev.clientX > gr.right + 12 ||
            ev.clientY < gr.top - 12 || ev.clientY > gr.bottom + 12;
        const valid = !drag.outside && fitsGrid(r, c, drag.w, drag.h);
        drag.target = valid ? { r: r, c: c } : null;

        if (drag.outside) {
            hint.hidden = true;
            return;
        }
        hint.hidden = false;
        hint.classList.toggle('bad', !valid);
        hint.style.setProperty('--r', clamp(r, 0, Math.max(0, state.rows - drag.h)));
        hint.style.setProperty('--c', clamp(c, 0, Math.max(0, state.cols - drag.w)));
        hint.style.setProperty('--w', drag.w);
        hint.style.setProperty('--h', drag.h);
    }

    function endDragListeners() {
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragUp);
        window.removeEventListener('pointercancel', cancelDrag);
        window.removeEventListener('keydown', onDragKey);
    }

    function clearDragVisuals() {
        els.ghost.hidden = true;
        els.ghost.innerHTML = '';
        hint.hidden = true;
        els.dungeon.querySelectorAll('.placed.dragging').forEach(function (n) {
            n.classList.remove('dragging');
        });
    }

    function onDragUp() {
        if (!drag) return;
        const d = drag;
        drag = null;
        endDragListeners();
        clearDragVisuals();

        if (!d.moved) {
            if (d.fromUid) select(d.fromUid);
            return;
        }
        if (d.target) {
            place(d.key, d.target.r, d.target.c, d.fromUid);
        } else if (d.fromUid && d.outside) {
            removePlacement(d.fromUid);
        }
        renderPlaced();
        renderInfo();
    }

    function cancelDrag() {
        if (!drag) return;
        drag = null;
        endDragListeners();
        clearDragVisuals();
    }

    function onDragKey(ev) {
        if (ev.key === 'Escape') cancelDrag();
    }

    /* ── 事件绑定 ── */
    els.items.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        const item = ev.target.closest('.item');
        if (!item) return;
        ev.preventDefault();
        beginDrag(item.dataset.key, null, item, ev);
    });

    els.dungeon.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        const el = ev.target.closest('.placed');
        if (!el) {
            if (state.selected) select(null);
            return;
        }
        ev.preventDefault();
        const p = placementByUid(el.dataset.uid);
        if (!p) return;
        beginDrag(p.key, p.uid, el, ev);
    });

    els.infoBody.addEventListener('click', function (ev) {
        if (ev.target.id !== 'removeBtn' || !state.selected) return;
        removePlacement(state.selected);
        renderPlaced();
        renderInfo();
    });

    els.filters.addEventListener('click', function (ev) {
        const chip = ev.target.closest('.chip');
        if (!chip) return;
        filter[chip.dataset.group] = chip.dataset.value;
        syncFilterChips();
        renderItems();
    });

    els.filters.addEventListener('input', function (ev) {
        if (ev.target.id !== 'search') return;
        filter.q = ev.target.value.trim();
        renderItems();
    });

    els.slider.addEventListener('input', function () {
        setStep(Number(els.slider.value));
    });

    els.bossToggle.addEventListener('change', function () {
        state.bossHidden = !els.bossToggle.checked;
        els.bossSlot.hidden = state.bossHidden;
        fit();
    });

    els.resetBtn.addEventListener('click', function () {
        if (state.placements.length && !confirm('清空所有已放置的建筑？')) return;
        state.placements = [];
        state.selected = null;
        renderBoard();
    });

    document.addEventListener('keydown', function (ev) {
        if (drag) return;
        const tag = (ev.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selected) {
            ev.preventDefault();
            removePlacement(state.selected);
            renderPlaced();
            renderInfo();
        }
    });

    window.addEventListener('resize', fit);

    /* ── 导入 / 导出 ── */
    els.exportBtn.addEventListener('click', function () {
        const data = {
            version: 1,
            rows: state.rows,
            cols: state.cols,
            bossHidden: state.bossHidden,
            placements: state.placements.map(function (p) {
                return { key: p.key, r: p.r, c: p.c };
            })
        };
        download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
            'dungeon-' + state.rows + 'x' + state.cols + '.json');
    });

    els.importBtn.addEventListener('click', function () { els.importFile.click(); });

    els.importFile.addEventListener('change', function () {
        const file = els.importFile.files && els.importFile.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
            els.importFile.value = '';
            try {
                applyLayout(JSON.parse(String(reader.result)));
            } catch (e) {
                alert('导入失败：' + e.message);
            }
        };
        reader.readAsText(file);
    });

    function applyLayout(data) {
        if (!data || !Array.isArray(data.placements)) throw new Error('文件格式不正确');
        const step = STEPS.findIndex(function (s) {
            return s.rows === data.rows && s.cols === data.cols;
        });
        if (step === -1) throw new Error('不支持的地牢尺寸（' + data.rows + '×' + data.cols + '）');

        state.step = step;
        state.rows = data.rows;
        state.cols = data.cols;
        state.bossHidden = !!data.bossHidden;
        els.bossToggle.checked = !state.bossHidden;
        els.bossSlot.hidden = state.bossHidden;
        els.slider.value = step;
        els.sizeLabel.textContent = state.rows + ' × ' + state.cols;

        const placements = [];
        data.placements.forEach(function (raw) {
            const key = raw && raw.key;
            if (!ASSETS[key] || key === PLATE || key === BOSS) return;
            const fp = footprint(key);
            const r = Number(raw.r), c = Number(raw.c);
            if (!Number.isInteger(r) || !Number.isInteger(c)) return;
            if (!fitsGrid(r, c, fp.cols, fp.rows)) return;
            placements.push({ uid: 'p' + (++uidSeq), key: key, r: r, c: c });
        });
        state.placements = placements;
        state.selected = null;
        renderBoard();
    }

    /* ── 下载 ── */
    function download(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }

    /* ── 初始化 ── */
    function init() {
        if (!Object.keys(ASSETS).length) {
            document.body.innerHTML = '<p style="padding:24px">assets.js 缺失或为空，请先运行 <code>python tools/gen_assets.py</code>。</p>';
            return;
        }
        document.documentElement.style.setProperty('--plate', 'url("' + ASSETS[PLATE].src + '")');
        els.bossImg.src = ASSETS[BOSS].src;
        renderFilters();
        els.slider.value = state.step;
        els.sizeLabel.textContent = state.rows + ' × ' + state.cols;
        renderAll();
    }

    init();
})();

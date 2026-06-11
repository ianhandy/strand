(() => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');

    const COLORS = {
        bg: '#06080f',
        nodeA: '#00e5ff',
        nodeB: '#ff006e',
        strand: '#00e5ff',
        strandHot: '#ff006e',
        enemy: '#ff6b35',
        enemyFast: '#ff3d00',
        enemyTank: '#b44dff',
        enemyShield: '#44ff88',
        orb: '#ffd700',
        particle: '#ffd700',
        gridLine: 'rgba(20, 24, 40, 0.6)',
        arena: 'rgba(15, 18, 30, 1)'
    };

    const NODE_RADIUS = 14;
    const NODE_SPEED = 4.5;
    const MAX_STRAND_LEN = 320;
    const SNAP_DIST = 400;
    const SNAP_RECOVER_TIME = 1500;
    const ORB_RADIUS = 8;
    const ENEMY_BASE_SPEED = 1.2;

    let W, H;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const LEVELS = [
        {
            name: 'AWAKENING',
            waves: [
                { count: 6, type: 'basic', delay: 800 },
                { count: 8, type: 'basic', delay: 600 },
                { count: 5, type: 'basic', delay: 400 }
            ]
        },
        {
            name: 'TENSION',
            waves: [
                { count: 6, type: 'basic', delay: 500 },
                { count: 4, type: 'fast', delay: 600 },
                { count: 8, type: 'mixed', delay: 400 }
            ]
        },
        {
            name: 'CONVERGENCE',
            waves: [
                { count: 5, type: 'fast', delay: 400 },
                { count: 3, type: 'tank', delay: 800 },
                { count: 10, type: 'mixed', delay: 300 }
            ]
        },
        {
            name: 'FRACTURE',
            waves: [
                { count: 4, type: 'tank', delay: 500 },
                { count: 6, type: 'shield', delay: 400 },
                { count: 12, type: 'mixed', delay: 250 }
            ]
        },
        {
            name: 'SEVERANCE',
            waves: [
                { count: 8, type: 'fast', delay: 300 },
                { count: 5, type: 'tank', delay: 400 },
                { count: 6, type: 'shield', delay: 350 },
                { count: 15, type: 'mixed', delay: 200 }
            ]
        }
    ];

    let state = {
        phase: 'title',
        nodeA: { x: 0, y: 0 },
        nodeB: { x: 0, y: 0 },
        health: 100,
        score: 0,
        level: 0,
        waveIndex: 0,
        spawnQueue: [],
        spawnTimer: 0,
        enemies: [],
        orbs: [],
        particles: [],
        strandSnapped: false,
        snapTimer: 0,
        chainKills: 0,
        chainTimer: 0,
        keys: {},
        mouse: { x: 0, y: 0 },
        touches: {},
        isMobile: false,
        levelTransition: false,
        levelBannerTimer: 0,
        pulseA: 0,
        pulseB: 0,
        screenShake: 0,
        time: 0,
        waveClearPause: 0
    };

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function resetGame() {
        const cx = W / 2;
        const cy = H / 2;
        state.nodeA = { x: cx - 40, y: cy };
        state.nodeB = { x: cx + 40, y: cy };
        state.health = 100;
        state.score = 0;
        state.level = 0;
        state.waveIndex = 0;
        state.spawnQueue = [];
        state.spawnTimer = 0;
        state.enemies = [];
        state.orbs = [];
        state.particles = [];
        state.strandSnapped = false;
        state.snapTimer = 0;
        state.chainKills = 0;
        state.chainTimer = 0;
        state.levelTransition = false;
        state.levelBannerTimer = 0;
        state.pulseA = 0;
        state.pulseB = 0;
        state.screenShake = 0;
        state.waveClearPause = 0;
        state.mouse = { x: cx + 40, y: cy };
        startLevel(0);
    }

    function startLevel(lvl) {
        state.level = lvl;
        state.waveIndex = 0;
        state.levelTransition = true;
        state.levelBannerTimer = 2000;
        const level = LEVELS[lvl];
        document.getElementById('level-label').textContent = 'LEVEL ' + (lvl + 1);
        showLevelBanner(lvl + 1, level.name);
        queueWave(lvl, 0);
    }

    function showLevelBanner(num, name) {
        const banner = document.getElementById('level-banner');
        document.getElementById('level-banner-text').textContent = 'LEVEL ' + num;
        document.getElementById('level-banner-sub').textContent = name;
        banner.classList.remove('hidden');
        banner.style.opacity = '1';
        setTimeout(() => {
            banner.style.opacity = '0';
            setTimeout(() => banner.classList.add('hidden'), 400);
        }, 1800);
    }

    function queueWave(lvl, waveIdx) {
        const level = LEVELS[lvl];
        if (waveIdx >= level.waves.length) return;
        const wave = level.waves[waveIdx];
        state.spawnQueue = [];
        for (let i = 0; i < wave.count; i++) {
            let type;
            if (wave.type === 'mixed') {
                const r = Math.random();
                if (r < 0.4) type = 'basic';
                else if (r < 0.65) type = 'fast';
                else if (r < 0.85) type = 'tank';
                else type = 'shield';
            } else {
                type = wave.type;
            }
            state.spawnQueue.push({ type, delay: wave.delay * i });
        }
        state.spawnTimer = 0;
    }

    function spawnEnemy(type) {
        const margin = 40;
        const side = Math.floor(Math.random() * 4);
        let x, y;
        switch (side) {
            case 0: x = Math.random() * W; y = -margin; break;
            case 1: x = W + margin; y = Math.random() * H; break;
            case 2: x = Math.random() * W; y = H + margin; break;
            case 3: x = -margin; y = Math.random() * H; break;
        }

        const configs = {
            basic: { radius: 10, hp: 1, speed: 1, color: COLORS.enemy, score: 10 },
            fast: { radius: 7, hp: 1, speed: 2, color: COLORS.enemyFast, score: 15 },
            tank: { radius: 18, hp: 3, speed: 0.6, color: COLORS.enemyTank, score: 30 },
            shield: { radius: 12, hp: 2, speed: 1.2, color: COLORS.enemyShield, score: 25 }
        };
        const c = configs[type] || configs.basic;
        const speedMult = 1 + state.level * 0.12;

        state.enemies.push({
            x, y,
            vx: 0, vy: 0,
            radius: c.radius,
            hp: c.hp,
            maxHp: c.hp,
            speed: ENEMY_BASE_SPEED * c.speed * speedMult,
            color: c.color,
            score: c.score,
            type,
            flash: 0,
            angle: 0
        });
    }

    function dist(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function pointToSegDist(px, py, ax, ay, bx, by) {
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) return dist({ x: px, y: py }, { x: ax, y: ay });
        let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + t * dx;
        const cy = ay + t * dy;
        return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
    }

    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 3;
            state.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 0.6 + Math.random() * 0.4,
                maxLife: 0.6 + Math.random() * 0.4,
                color,
                radius: 1.5 + Math.random() * 2.5
            });
        }
    }

    function spawnOrb(x, y) {
        if (Math.random() < 0.3) {
            state.orbs.push({
                x, y,
                radius: ORB_RADIUS,
                life: 6,
                pulse: 0
            });
        }
    }

    function update(dt) {
        if (state.phase !== 'playing') return;
        state.time += dt;

        if (state.waveClearPause > 0) {
            state.waveClearPause -= dt;
            return;
        }

        updateNodes(dt);
        updateStrand(dt);
        updateSpawner(dt);
        updateEnemies(dt);
        updateOrbs(dt);
        updateParticles(dt);
        checkCollisions();
        checkWaveProgress();

        if (state.chainTimer > 0) {
            state.chainTimer -= dt;
            if (state.chainTimer <= 0) state.chainKills = 0;
        }

        if (state.screenShake > 0) state.screenShake -= dt;
        if (state.pulseA > 0) state.pulseA -= dt * 3;
        if (state.pulseB > 0) state.pulseB -= dt * 3;
        if (state.levelBannerTimer > 0) state.levelBannerTimer -= dt * 1000;

        document.getElementById('score-value').textContent = state.score;
        document.getElementById('health-fill').style.width = Math.max(0, state.health) + '%';

        const strandLen = dist(state.nodeA, state.nodeB);
        const tension = Math.min(1, Math.max(0, (strandLen - MAX_STRAND_LEN * 0.5) / (SNAP_DIST - MAX_STRAND_LEN * 0.5)));
        document.getElementById('tension-fill').style.width = (tension * 100) + '%';

        if (state.health <= 0) {
            gameOver();
        }
    }

    function updateNodes(dt) {
        const speed = NODE_SPEED;
        const k = state.keys;

        let dxA = 0, dyA = 0;
        if (k['w'] || k['arrowup']) dyA -= 1;
        if (k['s'] || k['arrowdown']) dyA += 1;
        if (k['a'] || k['arrowleft']) dxA -= 1;
        if (k['d'] || k['arrowright']) dxA += 1;

        if (dxA || dyA) {
            const len = Math.sqrt(dxA * dxA + dyA * dyA);
            dxA /= len; dyA /= len;
            state.nodeA.x += dxA * speed;
            state.nodeA.y += dyA * speed;
        }

        if (state.isMobile) {
            const touchIds = Object.keys(state.touches);
            for (const id of touchIds) {
                const t = state.touches[id];
                if (t.side === 'left') {
                    const dx = t.x - t.startX;
                    const dy = t.y - t.startY;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d > 5) {
                        const s = Math.min(d / 60, 1) * speed;
                        state.nodeA.x += (dx / d) * s;
                        state.nodeA.y += (dy / d) * s;
                    }
                } else if (t.side === 'right') {
                    const dx = t.x - t.startX;
                    const dy = t.y - t.startY;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d > 5) {
                        const s = Math.min(d / 60, 1) * speed;
                        state.nodeB.x += (dx / d) * s;
                        state.nodeB.y += (dy / d) * s;
                    }
                }
            }
        } else {
            const lerpFactor = 0.08;
            state.nodeB.x += (state.mouse.x - state.nodeB.x) * lerpFactor;
            state.nodeB.y += (state.mouse.y - state.nodeB.y) * lerpFactor;
        }

        const pad = NODE_RADIUS + 4;
        state.nodeA.x = Math.max(pad, Math.min(W - pad, state.nodeA.x));
        state.nodeA.y = Math.max(pad, Math.min(H - pad, state.nodeA.y));
        state.nodeB.x = Math.max(pad, Math.min(W - pad, state.nodeB.x));
        state.nodeB.y = Math.max(pad, Math.min(H - pad, state.nodeB.y));
    }

    function updateStrand(dt) {
        if (state.strandSnapped) {
            state.snapTimer -= dt * 1000;
            if (state.snapTimer <= 0) {
                state.strandSnapped = false;
            }
            return;
        }

        const d = dist(state.nodeA, state.nodeB);
        if (d > SNAP_DIST) {
            state.strandSnapped = true;
            state.snapTimer = SNAP_RECOVER_TIME;
            state.screenShake = 0.3;
            spawnParticles(
                (state.nodeA.x + state.nodeB.x) / 2,
                (state.nodeA.y + state.nodeB.y) / 2,
                '#ff006e', 20
            );
        }
    }

    function updateSpawner(dt) {
        if (state.spawnQueue.length === 0) return;
        state.spawnTimer += dt * 1000;

        const toSpawn = [];
        state.spawnQueue = state.spawnQueue.filter(item => {
            if (state.spawnTimer >= item.delay) {
                toSpawn.push(item);
                return false;
            }
            return true;
        });

        toSpawn.forEach(item => spawnEnemy(item.type));
    }

    function updateEnemies(dt) {
        const centerX = (state.nodeA.x + state.nodeB.x) / 2;
        const centerY = (state.nodeA.y + state.nodeB.y) / 2;

        for (const e of state.enemies) {
            let targetX, targetY;
            const dA = dist(e, state.nodeA);
            const dB = dist(e, state.nodeB);
            if (dA < dB) {
                targetX = state.nodeA.x;
                targetY = state.nodeA.y;
            } else {
                targetX = state.nodeB.x;
                targetY = state.nodeB.y;
            }

            const dx = targetX - e.x;
            const dy = targetY - e.y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d > 1) {
                e.vx = (dx / d) * e.speed;
                e.vy = (dy / d) * e.speed;
            }

            e.x += e.vx;
            e.y += e.vy;
            e.angle += dt * 2;

            if (e.flash > 0) e.flash -= dt * 5;
        }
    }

    function updateOrbs(dt) {
        for (const o of state.orbs) {
            o.life -= dt;
            o.pulse += dt * 4;
        }
        state.orbs = state.orbs.filter(o => o.life > 0);
    }

    function updateParticles(dt) {
        for (const p of state.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vx *= 0.96;
            p.vy *= 0.96;
            p.life -= dt;
        }
        state.particles = state.particles.filter(p => p.life > 0);
    }

    function checkCollisions() {
        if (!state.strandSnapped) {
            const ax = state.nodeA.x, ay = state.nodeA.y;
            const bx = state.nodeB.x, by = state.nodeB.y;
            const strandLen = dist(state.nodeA, state.nodeB);
            const damageMultiplier = 1 + Math.max(0, (strandLen - 80) / MAX_STRAND_LEN) * 2;

            for (let i = state.enemies.length - 1; i >= 0; i--) {
                const e = state.enemies[i];
                const d = pointToSegDist(e.x, e.y, ax, ay, bx, by);
                if (d < e.radius + 3) {
                    e.hp -= damageMultiplier;
                    e.flash = 1;
                    if (e.hp <= 0) {
                        killEnemy(i);
                    }
                }
            }
        }

        for (let i = state.enemies.length - 1; i >= 0; i--) {
            const e = state.enemies[i];
            const dA = dist(e, state.nodeA);
            const dB = dist(e, state.nodeB);

            if (dA < e.radius + NODE_RADIUS) {
                state.pulseA = 1;
                e.hp -= 0.5;
                e.flash = 1;
                state.health -= 0.3;
                const pushDx = e.x - state.nodeA.x;
                const pushDy = e.y - state.nodeA.y;
                const pushD = Math.sqrt(pushDx * pushDx + pushDy * pushDy) || 1;
                e.x += (pushDx / pushD) * 8;
                e.y += (pushDy / pushD) * 8;
                if (e.hp <= 0) killEnemy(i);
            }
            if (dB < e.radius + NODE_RADIUS && state.enemies[i]) {
                state.pulseB = 1;
                e.hp -= 0.5;
                e.flash = 1;
                state.health -= 0.3;
                const pushDx = e.x - state.nodeB.x;
                const pushDy = e.y - state.nodeB.y;
                const pushD = Math.sqrt(pushDx * pushDx + pushDy * pushDy) || 1;
                e.x += (pushDx / pushD) * 8;
                e.y += (pushDy / pushD) * 8;
                if (e.hp <= 0) killEnemy(i);
            }
        }

        for (let i = state.orbs.length - 1; i >= 0; i--) {
            const o = state.orbs[i];
            if (dist(o, state.nodeA) < o.radius + NODE_RADIUS ||
                dist(o, state.nodeB) < o.radius + NODE_RADIUS) {
                state.health = Math.min(100, state.health + 8);
                state.score += 5;
                spawnParticles(o.x, o.y, COLORS.orb, 6);
                state.orbs.splice(i, 1);
            }
        }
    }

    function killEnemy(idx) {
        const e = state.enemies[idx];
        state.chainKills++;
        state.chainTimer = 1.5;
        const multiplier = Math.min(state.chainKills, 8);
        state.score += e.score * multiplier;
        spawnParticles(e.x, e.y, e.color, 8 + multiplier * 2);
        spawnOrb(e.x, e.y);
        state.screenShake = Math.max(state.screenShake, 0.1);
        state.enemies.splice(idx, 1);
    }

    function checkWaveProgress() {
        if (state.enemies.length === 0 && state.spawnQueue.length === 0 && !state.levelTransition) {
            const level = LEVELS[state.level];
            state.waveIndex++;
            if (state.waveIndex >= level.waves.length) {
                if (state.level >= LEVELS.length - 1) {
                    winGame();
                } else {
                    state.waveClearPause = 1.5;
                    setTimeout(() => startLevel(state.level + 1), 1500);
                }
            } else {
                state.waveClearPause = 0.8;
                queueWave(state.level, state.waveIndex);
            }
        }
        if (state.levelTransition && state.levelBannerTimer <= 0) {
            state.levelTransition = false;
        }
    }

    function gameOver() {
        state.phase = 'gameover';
        document.getElementById('final-score').textContent = state.score;
        document.getElementById('final-level').textContent = state.level + 1;
        document.getElementById('game-over').classList.remove('hidden');
    }

    function winGame() {
        state.phase = 'win';
        document.getElementById('win-score').textContent = state.score;
        document.getElementById('win-screen').classList.remove('hidden');
    }

    function draw() {
        ctx.fillStyle = COLORS.bg;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        if (state.screenShake > 0) {
            const intensity = state.screenShake * 6;
            ctx.translate(
                (Math.random() - 0.5) * intensity,
                (Math.random() - 0.5) * intensity
            );
        }

        drawGrid();

        if (state.phase === 'playing' || state.phase === 'gameover' || state.phase === 'win') {
            drawOrbs();
            drawStrand();
            drawNodes();
            drawEnemies();
            drawParticles();
            drawChainIndicator();
        }

        ctx.restore();
    }

    function drawGrid() {
        ctx.strokeStyle = COLORS.gridLine;
        ctx.lineWidth = 0.5;
        const spacing = 50;
        for (let x = 0; x < W; x += spacing) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
            ctx.stroke();
        }
        for (let y = 0; y < H; y += spacing) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        }
    }

    function drawStrand() {
        const a = state.nodeA;
        const b = state.nodeB;
        const d = dist(a, b);

        if (state.strandSnapped) {
            ctx.globalAlpha = 0.3 + Math.sin(state.time * 12) * 0.15;
            ctx.strokeStyle = '#ff006e';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 10]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            return;
        }

        const tension = Math.min(1, d / SNAP_DIST);
        const width = 3 + (1 - tension) * 5;

        const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, COLORS.nodeA);
        grad.addColorStop(0.5, lerpColor(COLORS.nodeA, COLORS.nodeB, tension));
        grad.addColorStop(1, COLORS.nodeB);

        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = grad;
        ctx.lineWidth = width + 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.globalAlpha = 0.35;
        ctx.lineWidth = width + 6;
        ctx.stroke();

        ctx.globalAlpha = 0.7;
        ctx.lineWidth = width + 2;
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.lineWidth = width;
        ctx.stroke();

        const segs = 12;
        for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const px = a.x + (b.x - a.x) * t;
            const py = a.y + (b.y - a.y) * t;
            const sparkAlpha = 0.15 + Math.sin(state.time * 6 + t * 20) * 0.1;
            ctx.globalAlpha = sparkAlpha;
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(px, py, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (tension > 0.5) {
            const midX = (a.x + b.x) / 2;
            const midY = (a.y + b.y) / 2;
            ctx.globalAlpha = (tension - 0.5) * 1.5;
            const glow = ctx.createRadialGradient(midX, midY, 0, midX, midY, 50);
            glow.addColorStop(0, 'rgba(255, 0, 110, 0.35)');
            glow.addColorStop(0.5, 'rgba(255, 0, 110, 0.1)');
            glow.addColorStop(1, 'rgba(255, 0, 110, 0)');
            ctx.fillStyle = glow;
            ctx.fillRect(midX - 50, midY - 50, 100, 100);
            ctx.globalAlpha = 1;
        }
    }

    function drawNodes() {
        drawNode(state.nodeA, COLORS.nodeA, state.pulseA);
        drawNode(state.nodeB, COLORS.nodeB, state.pulseB);
    }

    function drawNode(node, color, pulse) {
        const glowSize = NODE_RADIUS * 3 + pulse * 20;
        const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, glowSize);
        glow.addColorStop(0, color + '40');
        glow.addColorStop(0.5, color + '10');
        glow.addColorStop(1, color + '00');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.x, node.y, glowSize, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.15;
        ctx.beginPath();
        ctx.arc(node.x, node.y, NODE_RADIUS + 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.arc(node.x - 3, node.y - 3, NODE_RADIUS * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    function drawEnemies() {
        for (const e of state.enemies) {
            ctx.save();
            ctx.translate(e.x, e.y);

            const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, e.radius * 2.5);
            glow.addColorStop(0, e.color + '30');
            glow.addColorStop(1, e.color + '00');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius * 2.5, 0, Math.PI * 2);
            ctx.fill();

            if (e.flash > 0) {
                ctx.fillStyle = '#fff';
                ctx.globalAlpha = e.flash;
            } else {
                ctx.fillStyle = e.color;
                ctx.globalAlpha = 0.9;
            }

            if (e.type === 'tank') {
                ctx.rotate(e.angle);
                ctx.beginPath();
                const sides = 6;
                for (let i = 0; i < sides; i++) {
                    const a = (Math.PI * 2 / sides) * i;
                    const px = Math.cos(a) * e.radius;
                    const py = Math.sin(a) * e.radius;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
            } else if (e.type === 'shield') {
                ctx.rotate(e.angle * 0.5);
                ctx.beginPath();
                const sides = 4;
                for (let i = 0; i < sides; i++) {
                    const a = (Math.PI * 2 / sides) * i + Math.PI / 4;
                    const px = Math.cos(a) * e.radius;
                    const py = Math.sin(a) * e.radius;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
            } else if (e.type === 'fast') {
                ctx.rotate(Math.atan2(e.vy, e.vx));
                ctx.beginPath();
                ctx.moveTo(e.radius, 0);
                ctx.lineTo(-e.radius * 0.7, -e.radius * 0.7);
                ctx.lineTo(-e.radius * 0.3, 0);
                ctx.lineTo(-e.radius * 0.7, e.radius * 0.7);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            if (e.maxHp > 1 && e.hp > 0) {
                ctx.globalAlpha = 0.4;
                ctx.fillStyle = '#fff';
                const hpRatio = e.hp / e.maxHp;
                ctx.fillRect(-e.radius, e.radius + 4, e.radius * 2 * hpRatio, 2);
            }

            ctx.globalAlpha = 1;
            ctx.restore();
        }
    }

    function drawOrbs() {
        for (const o of state.orbs) {
            const alpha = Math.min(1, o.life / 1.5);
            const pulseR = ORB_RADIUS + Math.sin(o.pulse) * 2;

            ctx.globalAlpha = alpha * 0.15;
            const glow = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, pulseR * 3);
            glow.addColorStop(0, COLORS.orb + '60');
            glow.addColorStop(1, COLORS.orb + '00');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(o.x, o.y, pulseR * 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            ctx.fillStyle = COLORS.orb;
            ctx.beginPath();
            ctx.arc(o.x, o.y, pulseR, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }
    }

    function drawParticles() {
        for (const p of state.particles) {
            const alpha = p.life / p.maxLife;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function drawChainIndicator() {
        if (state.chainKills > 1 && state.chainTimer > 0) {
            const alpha = Math.min(1, state.chainTimer);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ffd700';
            ctx.font = '20px "Courier New", monospace';
            ctx.textAlign = 'center';
            ctx.fillText('x' + state.chainKills, W / 2, H - 40);
            ctx.globalAlpha = 1;
        }
    }

    function lerpColor(a, b, t) {
        const ar = parseInt(a.slice(1, 3), 16);
        const ag = parseInt(a.slice(3, 5), 16);
        const ab = parseInt(a.slice(5, 7), 16);
        const br = parseInt(b.slice(1, 3), 16);
        const bg = parseInt(b.slice(3, 5), 16);
        const bb = parseInt(b.slice(5, 7), 16);
        const r = Math.round(ar + (br - ar) * t);
        const g = Math.round(ag + (bg - ag) * t);
        const bl = Math.round(ab + (bb - ab) * t);
        return '#' + [r, g, bl].map(c => c.toString(16).padStart(2, '0')).join('');
    }

    let lastTime = 0;
    function loop(ts) {
        const dt = Math.min((ts - lastTime) / 1000, 0.05);
        lastTime = ts;
        resize();
        update(dt);
        draw();
        requestAnimationFrame(loop);
    }

    function setupInput() {
        state.isMobile = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

        document.addEventListener('keydown', e => {
            state.keys[e.key.toLowerCase()] = true;
        });
        document.addEventListener('keyup', e => {
            state.keys[e.key.toLowerCase()] = false;
        });

        canvas.addEventListener('mousemove', e => {
            state.mouse.x = e.clientX;
            state.mouse.y = e.clientY;
        });

        canvas.addEventListener('touchstart', e => {
            e.preventDefault();
            for (const touch of e.changedTouches) {
                const side = touch.clientX < W / 2 ? 'left' : 'right';
                state.touches[touch.identifier] = {
                    x: touch.clientX,
                    y: touch.clientY,
                    startX: touch.clientX,
                    startY: touch.clientY,
                    side
                };
            }
        }, { passive: false });

        canvas.addEventListener('touchmove', e => {
            e.preventDefault();
            for (const touch of e.changedTouches) {
                if (state.touches[touch.identifier]) {
                    state.touches[touch.identifier].x = touch.clientX;
                    state.touches[touch.identifier].y = touch.clientY;
                }
            }
        }, { passive: false });

        canvas.addEventListener('touchend', e => {
            for (const touch of e.changedTouches) {
                delete state.touches[touch.identifier];
            }
        });

        canvas.addEventListener('touchcancel', e => {
            for (const touch of e.changedTouches) {
                delete state.touches[touch.identifier];
            }
        });
    }

    function setupUI() {
        document.getElementById('start-btn').addEventListener('click', () => {
            document.getElementById('title-screen').classList.add('hidden');
            state.phase = 'playing';
            resetGame();
        });

        document.getElementById('restart-btn').addEventListener('click', () => {
            document.getElementById('game-over').classList.add('hidden');
            state.phase = 'playing';
            resetGame();
        });

        document.getElementById('win-restart-btn').addEventListener('click', () => {
            document.getElementById('win-screen').classList.add('hidden');
            state.phase = 'playing';
            resetGame();
        });

        document.getElementById('help-btn').addEventListener('click', () => {
            document.getElementById('help-panel').classList.toggle('hidden');
        });

        document.getElementById('help-close').addEventListener('click', () => {
            document.getElementById('help-panel').classList.add('hidden');
        });
    }

    resize();
    setupInput();
    setupUI();
    requestAnimationFrame(loop);
})();

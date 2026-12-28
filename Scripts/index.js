/* index.js — VSM intro. Colours are in member order: Kai, Polaris, Orion, Lilly. */
(() => {
    const NEXT = 'main.html';
    const COLORS = ['#4da6ff', '#a78bfa', '#9db45f', '#ff6eb4'];
    const TAU = Math.PI * 2;
    const RADAR_BEAM_START = .86;
    const RADAR_BEAM_WIDTH = (1 - RADAR_BEAM_START) * TAU;
    const RADAR_BLIP_LIFETIME = 4600;
    const RADAR_BLIP_FADE_ANGLE = .06;
    const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sky = document.getElementById('sky'), word = document.getElementById('word');
    const s = sky.getContext('2d'), w = word.getContext('2d');
    let W = 0, H = 0, ww = 0, wh = 0, stars = [], network = [], dots = [], corners = [];
    const RGB = COLORS.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
    let focus = -1, mouse = null, leftAt = null, waveOrigin = -1;
    let networkPointerX = .5, networkPointerY = .3;
    let nextRadarContactAngle = null, lastRadarMember = -1, radarBlips = [];
    const t0 = performance.now();
    let focusChangedAt = t0;
    const size = [15, 15, 15, 15];
    const WORD_GLOW_PADDING = 40;

    function fit(cv, ctx, padding = 0) {
        const r = devicePixelRatio || 1, width = cv.clientWidth, height = cv.clientHeight;
        const cw = width - padding * 2, ch = height - padding * 2;
        cv.width = width * r; cv.height = height * r;
        ctx.setTransform(r, 0, 0, r, padding * r, padding * r);
        return [cw, ch];
    }

    function setFocus(index) {
        if (index !== focus) {
            waveOrigin = index >= 0 ? index : focus >= 0 ? focus : waveOrigin;
            focusChangedAt = performance.now();
            for (const d of dots) d.fromRgb = [...d.rgb];
        }
        focus = index;
        if (index < 0) {
            word.removeAttribute('data-cursor-hover');
            word.style.removeProperty('--c');
            return;
        }
        word.setAttribute('data-cursor-hover', '');
        word.style.setProperty('--c', COLORS[index]);
    }

    /* four-pointed star, the VSM member mark */
    function star(ctx, x, y, r, color, alpha = 1) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = r * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        [[x + r, y], [x, y + r], [x - r, y], [x, y - r]].forEach(([px, py]) => ctx.quadraticCurveTo(x, y, px, py));
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    /* sample the letters VSM into dots */
    function build() {
        [W, H] = fit(sky, s);
        [ww, wh] = fit(word, w, WORD_GLOW_PADDING);
        stars = Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: .4 + Math.random() * 1.3, p: Math.random() * 6 }));
        network = Array.from({ length: innerWidth < 700 ? 36 : 85 }, () => ({
            x: Math.random() * W,
            y: Math.random() * H,
            vx: RM ? 0 : (Math.random() - .5) * .12,
            vy: RM ? 0 : (Math.random() - .5) * .12
        }));

        const off = document.createElement('canvas');
        off.width = ww; off.height = wh;
        const o = off.getContext('2d', { willReadFrequently: true });
        const size = Math.min(ww / 3.4, wh * .9);
        o.font = `900 ${size}px Orbitron, sans-serif`;
        o.textAlign = 'center';
        o.textBaseline = 'middle';
        o.fillText('VSM', ww / 2, wh / 2);
        const ink = o.getImageData(0, 0, ww, wh).data, gap = Math.max(3, Math.round(size / 34));
        const left = ww / 2 - o.measureText('VSM').width / 2, span = o.measureText('VSM').width;
        // one star on each corner of the lettering: Kai, Polaris, Orion, Lilly
        const pad = Math.min(size * .28, (ww - span) / 2 - 20), top = wh / 2 - size * .52, bottom = wh / 2 + size * .52;
        corners = [[left - pad, top], [left + span + pad, top], [left - pad, bottom], [left + span + pad, bottom]];
        waveOrigin = focus >= 0 ? focus : waveOrigin;
        focusChangedAt = performance.now();
        dots = [];
        for (let y = 0; y < wh; y += gap) {
            for (let x = 0; x < ww; x += gap) {
                if (ink[(y * ww + x) * 4 + 3] < 128) continue;
                const band = Math.max(0, Math.min(3, Math.floor((x - left) / span * 4 + (Math.random() - .5) * .8)));
                dots.push({ tx: x, ty: y, x: ww / 2, y: wh / 2, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, c: band, rgb: [...RGB[band]], fromRgb: [...RGB[band]], s: gap * .72 });
            }
        }
    }

    function frame(now) {
        const t = RM ? 1e5 : now - t0, warp = leftAt ? (now - leftAt) / 700 : 0;

        /* space for the collective: grid, radar sweep, and member blips */
        s.clearRect(0, 0, W, H);
        s.strokeStyle = 'rgba(77,166,255,.06)';
        s.lineWidth = 1;
        s.beginPath();
        for (let x = (W / 2) % 64; x < W; x += 64) { s.moveTo(x, 0); s.lineTo(x, H); }
        for (let y = (H / 2) % 64; y < H; y += 64) { s.moveTo(0, y); s.lineTo(W, y); }
        s.stroke();
        const scanAngle = RM ? 0 : now / 2600;
        const sweep = RM ? 0 : scanAngle % TAU, R = Math.min(W, H) * .48;
        if (!RM) {
            if (nextRadarContactAngle === null) {
                nextRadarContactAngle = scanAngle + .35 + Math.random() * .65;
            } else if (scanAngle >= nextRadarContactAngle) {
                const lag = .04 + Math.random() * (RADAR_BEAM_WIDTH - .44);
                const choices = COLORS.map((_, member) => member)
                    .filter(member => COLORS.length === 1 || member !== lastRadarMember);
                const member = choices[Math.floor(Math.random() * choices.length)];
                lastRadarMember = member;
                radarBlips.push({
                    member,
                    bearing: (sweep - lag + TAU) % TAU,
                    range: .22 + Math.random() * .72,
                    detectedAt: now
                });
                nextRadarContactAngle = scanAngle + 1.25 + Math.random() * 1.4;
            }
        }
        const g = s.createConicGradient(sweep, W / 2, H / 2);
        g.addColorStop(0, 'rgba(243,246,255,0)');
        g.addColorStop(RADAR_BEAM_START, 'rgba(243,246,255,0)');
        g.addColorStop(1, 'rgba(243,246,255,.13)');
        s.fillStyle = g;
        s.beginPath(); s.arc(W / 2, H / 2, R, 0, Math.PI * 2); s.fill();
        s.strokeStyle = 'rgba(243,246,255,.14)';
        [.5, 1].forEach(k => { s.beginPath(); s.arc(W / 2, H / 2, R * k, 0, Math.PI * 2); s.stroke(); });
        for (let i = radarBlips.length - 1; i >= 0; i--) {
            const blip = radarBlips[i], age = now - blip.detectedAt;
            if (age >= RADAR_BLIP_LIFETIME) {
                radarBlips.splice(i, 1);
                continue;
            }
            const trailAngle = (sweep - blip.bearing + TAU) % TAU;
            const beamAlpha = trailAngle <= RADAR_BEAM_WIDTH
                ? 1
                : Math.max(0, 1 - (trailAngle - RADAR_BEAM_WIDTH) / RADAR_BLIP_FADE_ANGLE);
            const alpha = Math.min(1, age / 90, (RADAR_BLIP_LIFETIME - age) / 1400, beamAlpha);
            if (alpha <= 0) continue;
            const distance = R * blip.range;
            const x = W / 2 + Math.cos(blip.bearing) * distance, y = H / 2 + Math.sin(blip.bearing) * distance;
            const color = COLORS[blip.member];
            s.globalAlpha = alpha;
            s.fillStyle = color;
            s.shadowColor = color;
            s.shadowBlur = 9;
            s.beginPath();
            s.arc(x, y, 3, 0, TAU);
            s.fill();
            s.shadowBlur = 0;
            s.globalAlpha = 1;
        }
        for (const p of stars) {
            const push = 1 + warp * warp * 1.6;
            const x = W / 2 + (p.x - W / 2) * push, y = H / 2 + (p.y - H / 2) * push;
            s.fillStyle = `rgba(225,220,255,${.35 + .3 * Math.sin((RM ? 0 : now / 700) + p.p)})`;
            s.fillRect(x, y, p.r * (1 + warp * 2), p.r * (1 + warp * 2));
        }

        /* faint white network from the Kill3rKai backdrop */
        const pointerX = networkPointerX * W, pointerY = networkPointerY * H;
        const repelRadius2 = 160 * 160, linkRadius = 150, linkRadius2 = linkRadius * linkRadius;
        const nearRadius2 = (linkRadius * .5) ** 2, near = [], far = [];
        for (let i = 0; i < network.length; i++) {
            const a = network[i];
            if (!RM) {
                const dx = a.x - pointerX, dy = a.y - pointerY, distance2 = dx * dx + dy * dy;
                if (distance2 < repelRadius2) {
                    const distance = Math.sqrt(distance2) || 1;
                    a.x += dx / distance * .35;
                    a.y += dy / distance * .35;
                }
                a.x += a.vx; a.y += a.vy;
                if (a.x < 0 || a.x > W) a.vx *= -1;
                if (a.y < 0 || a.y > H) a.vy *= -1;
            }
            s.fillStyle = 'rgba(243,246,255,.3)';
            s.fillRect(a.x, a.y, 1.8, 1.8);
            for (let j = i + 1; j < network.length; j++) {
                const b = network[j], dx = a.x - b.x, dy = a.y - b.y, distance2 = dx * dx + dy * dy;
                if (distance2 < linkRadius2) (distance2 < nearRadius2 ? near : far).push(a.x, a.y, b.x, b.y);
            }
        }
        [[far, .06], [near, .13]].forEach(([segments, alpha]) => {
            if (!segments.length) return;
            s.strokeStyle = `rgba(243,246,255,${alpha})`;
            s.lineWidth = 1;
            s.beginPath();
            for (let i = 0; i < segments.length; i += 4) {
                s.moveTo(segments[i], segments[i + 1]);
                s.lineTo(segments[i + 2], segments[i + 3]);
            }
            s.stroke();
        });

        /* the four members fly in from the corners and meet in the middle */
        if (t < 1500) {
            const k = (t / 1500) ** 2;
            [[0, 0], [W, 0], [0, H], [W, H]].forEach(([x, y], i) => {
                for (let tail = 0; tail < 7; tail++) {
                    const q = Math.max(0, k - tail * .025);
                    star(s, x + (W / 2 - x) * q, y + (H * .4 - y) * q, 22 - tail * 2.4, COLORS[i], 1 - tail * .13);
                }
            });
        } else if (t < 2100) {
            const k = (t - 1500) / 600;
            star(s, W / 2, H * .4, 30 + k * Math.max(W, H) * .5, '#f3f6ff', (1 - k) * .7);
        }

        /* ...and their dust settles into VSM */
        w.clearRect(-WORD_GLOW_PADDING, -WORD_GLOW_PADDING, ww + WORD_GLOW_PADDING * 2, wh + WORD_GLOW_PADDING * 2);
        if (t > 1500) {
            const origin = corners[waveOrigin] || [ww / 2, wh / 2];
            const waveRange = Math.hypot(ww, wh) || 1;
            for (const d of dots) {
                if (RM) { d.x = d.tx; d.y = d.ty; }
                else {
                    d.vx += (d.tx - d.x) * .014; d.vy += (d.ty - d.y) * .014;
                    if (mouse) {
                        const dx = d.x - mouse[0], dy = d.y - mouse[1], dist = Math.hypot(dx, dy) || 1;
                        if (dist < 80) { d.vx += dx / dist * (80 - dist) / 12; d.vy += dy / dist * (80 - dist) / 12; }
                    }
                    d.vx *= .85; d.vy *= .85;
                    d.x += d.vx; d.y += d.vy;
                }
                // ease towards the hovered member's colour, or back to the blend
                const goal = RGB[focus < 0 ? d.c : focus];
                const delay = RM ? 0 : Math.hypot(d.tx - origin[0], d.ty - origin[1]) / waveRange * 150;
                const progress = RM ? 1 : Math.max(0, Math.min(1, (now - focusChangedAt - delay) / 220));
                const eased = progress * progress * (3 - 2 * progress);
                for (let n = 0; n < 3; n++) d.rgb[n] = d.fromRgb[n] + (goal[n] - d.fromRgb[n]) * eased;
                w.fillStyle = `rgb(${d.rgb[0] | 0},${d.rgb[1] | 0},${d.rgb[2] | 0})`;
                w.fillRect(d.x, d.y, d.s, d.s);
            }
            const beat = RM ? 0 : Math.sin(now / 500);
            corners.forEach(([x, y], i) => {
                size[i] += ((focus === i ? 28 : 15) - size[i]) * .15;
                star(w, x, y, size[i] + beat * 1.5, COLORS[i]);
            });
        }
        requestAnimationFrame(frame);
    }

    /* which corner star is under the pointer? -1 for none */
    function starAt(e) {
        const r = word.getBoundingClientRect(), x = e.clientX - r.left - WORD_GLOW_PADDING, y = e.clientY - r.top - WORD_GLOW_PADDING;
        mouse = [x, y];
        return corners.findIndex(([cx, cy]) => Math.hypot(x - cx, y - cy) < 45);
    }
    word.addEventListener('pointermove', e => { setFocus(starAt(e)); });
    word.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { mouse = null; setFocus(-1); } });
    addEventListener('pointermove', e => {
        const r = sky.getBoundingClientRect();
        networkPointerX = (e.clientX - r.left) / r.width;
        networkPointerY = (e.clientY - r.top) / r.height;
    }, { passive: true });

    function enter() {
        if (leftAt) return;
        leftAt = performance.now();
        document.body.classList.add('leaving');
        setTimeout(() => { location.href = NEXT; }, RM ? 0 : 800);
    }
    let touch = false;
    addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; });
    addEventListener('click', e => {
        e.preventDefault();
        // on touch screens, tapping a star shows its colour instead of entering
        if (touch && e.target === word) {
            const i = starAt(e);
            mouse = null;
            if (i >= 0) { setFocus(i); return; }
        }
        enter();
    });
    addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); }
    });
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

    document.fonts.load('900 100px Orbitron').finally(() => {
        build();
        addEventListener('resize', build);
        requestAnimationFrame(frame);
    });
})();
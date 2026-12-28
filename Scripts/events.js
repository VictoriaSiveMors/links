/* ============================================================
   events.js — VSM events page
   To add an event, add an object to the EVENTS list below. Nothing else
   needs touching: the page works out upcoming / live / past by itself,
   sorts them, builds the countdown and the filter chips.

   {
     start:  "2027-01-02T19:00:00Z",  // when it starts. Use a time zone (Z = UTC, or +01:00),
                                      // so every viewer sees their own local time.
                                      // A plain "2027-01-02" makes it an all-day event.
     end:    "2027-01-02T22:00:00Z",  // optional (defaults to 2 hours after start)
     who:    "vsm",                   // vsm | kill3rkai | polaris | orion | lillyai
     type:   "Stream",                // short label: Stream, Collab, Special, Announcement...
     title:  "Headline",              // required
     body:   "One or two sentences.",
     where:  "Twitch",                // optional, shown with the date
     img:    "Images/events/x.png",   // optional poster. Without one, the member's logo is used.
     link:   { href: "https://twitch.tv/...", label: "Watch on Twitch" }   // optional
   }

   Upcoming events get an "Add to calendar" button automatically.
   Visiting events.html#polaris opens the page already filtered to that member.
   ============================================================ */
(function () {
    "use strict";

    /* crop = how much of the (square) logo image to keep as a circle, same trick as main.css */
    var MEMBERS = {
        vsm: { name: "VSM", c: "#c8cffa", rgb: "200,207,250", img: "Images/vsm.png", crop: "46.5%" },
        kill3rkai: { name: "Kill3rKai", c: "#4da6ff", rgb: "77,166,255", img: "Images/kill3rkai.png", crop: "48.5%" },
        polaris: { name: "Polaris", c: "#a78bfa", rgb: "167,139,250", img: "Images/polaris.png", crop: "48%" },
        orion: { name: "Orion", c: "#93a866", rgb: "147,168,102", img: "Images/orion.png", crop: "46.3%" },
        lillyai: { name: "LillyAI", c: "#ff6eb4", rgb: "255,110,180", img: "Images/lilly.png", crop: "50%" }
    };

    /*  the events list — order doesn't matter, the page sorts it  */
    var EVENTS = [
        {
            start: "2027-01-02T22:00:00Z",
            who: "polaris",
            type: "Debut",
            title: "Polaris — New VT Model Debut",
            body: "A new look, a new chapter, and a fresh start. Join us as Polaris unveils their brand-new VT model for the first time. Come celebrate this exciting milestone and welcome Polaris into their next chapter!",
            where: "Twitch",
            link: {
                href: "https://www.twitch.tv/polarisvt_",
                label: "Watch Polaris Live"
            }
        },
        {
            start: "2026-09-26T22:00:00Z",
            who: "lillyai",
            type: "Debut",
            title: "LillyAI — New VT Model Debut",
            body: "A new look, a new chapter, and a fresh start. Join us as LillyAI unveils her brand-new VT model for the first time during Polaris's Minecraft tournament. Come celebrate this exciting milestone and welcome LillyAI into her next chapter!",
            where: "Twitch",
            link: {
                href: "https://www.twitch.tv/kill3rkai",
                label: "Watch LillyAI Live"
            }
        },
        {
            start: "2027-01-08T22:00:00Z",
            who: "orion",
            type: "Debut",
            title: "Orion — New PNGTuber Model Debut",
            body: "A new look, a new chapter, and a fresh start. Join us as Orion unveils his brand-new PNG model for the first time during stream. Come celebrate this exciting milestone and welcome Orion into his next chapter!",
            where: "Twitch",
            link: {
                href: "https://www.twitch.tv/orion1367",
                label: "Watch Orion Live"
            }
        }
    ];

    var root = document.getElementById("eventsRoot");
    var chipBox = document.getElementById("filters");
    var whenBox = document.getElementById("when");
    var nextBox = document.getElementById("nextUp");
    if (!root || !chipBox || !whenBox || !nextBox) return;

    var who = "all";      /* member filter */
    var when = "all";     /* all | up | end */
    var settled = false;  /* true once the page-load intro is over */

    /* ── helpers ── */
    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
        });
    }

    function safeHref(h) {
        h = String(h || "").trim();
        return /^(javascript|data|vbscript):/i.test(h) ? "#" : h;
    }

    function pad(n) { return (n < 10 ? "0" : "") + n; }

    var DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

    /* "2026-12-27" → local midnight (parsed by hand so time zones can't shift the day) */
    function parseDay(s) {
        var m = DATE_ONLY.exec(String(s));
        return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    }

    function endOfDay(d) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    }

    function parseEvent(x) {
        if (!x || !x.title || !MEMBERS[x.who]) return null;
        var allDay = DATE_ONLY.test(String(x.start));
        var s = allDay ? parseDay(x.start) : new Date(x.start);
        if (!s || isNaN(s)) return null;
        var e = null;
        if (x.end) e = DATE_ONLY.test(String(x.end)) ? endOfDay(parseDay(x.end)) : new Date(x.end);
        if (!e || isNaN(e)) e = allDay ? endOfDay(s) : new Date(s.getTime() + 2 * 3600000);
        return { x: x, s: s, e: e, allDay: allDay };
    }

    var events = EVENTS.map(parseEvent).filter(Boolean);
    events.forEach(function (ev, i) { ev.id = "ev-" + i; });

    function status(ev, now) {
        return now < ev.s ? "up" : (now <= ev.e ? "live" : "end");
    }

function fmtDate(d) {
    return d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC"
    });
}

function fmtTime(d) {
    return d.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC"
    }) + " GMT";
}


    /* "Starts in 3d 4h" / "Live now" / "Ended 2 days ago" */
    function rel(ev, now) {
        var st = status(ev, now);
        if (st === "live") return "Live now";
        var ms, d, h, m;
        if (st === "up") {
            ms = ev.s - now;
            d = Math.floor(ms / 864e5); h = Math.floor(ms % 864e5 / 36e5); m = Math.floor(ms % 36e5 / 6e4);
            return "Starts in " + (d ? d + "d " + h + "h" : (h ? h + "h " + m + "m" : Math.max(m, 1) + "m"));
        }
        ms = now - ev.e;
        d = Math.floor(ms / 864e5);
        if (d < 1) return "Ended today";
        if (d === 1) return "Ended yesterday";
        if (d < 14) return "Ended " + d + " days ago";
        if (d < 60) return "Ended " + Math.floor(d / 7) + " weeks ago";
        return "Ended " + Math.floor(d / 30) + " months ago";
    }

    /* "Add to calendar" file, built right in the link (no server needed) */
    function icsHref(ev) {
        function z(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
        function d8(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
        function t(s) { return String(s).replace(/\\/g, "\\\\").replace(/[,;]/g, "\\$&").replace(/\r?\n/g, "\\n"); }
        var m = MEMBERS[ev.x.who];
        var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VSM//Events//EN", "BEGIN:VEVENT",
            "UID:" + ev.id + "-" + ev.s.getTime() + "@vsm", "DTSTAMP:" + z(new Date())];
        if (ev.allDay) {
            L.push("DTSTART;VALUE=DATE:" + d8(ev.s));
            L.push("DTEND;VALUE=DATE:" + d8(new Date(ev.s.getFullYear(), ev.s.getMonth(), ev.s.getDate() + 1)));
        } else {
            L.push("DTSTART:" + z(ev.s), "DTEND:" + z(ev.e));
        }
        L.push("SUMMARY:" + t(m.name + ": " + ev.x.title));
        if (ev.x.body) L.push("DESCRIPTION:" + t(ev.x.body));
        if (ev.x.link && ev.x.link.href && /^https?:/i.test(ev.x.link.href)) L.push("URL:" + ev.x.link.href);
        L.push("END:VEVENT", "END:VCALENDAR");
        return "data:text/calendar;charset=utf-8," + encodeURIComponent(L.join("\r\n"));
    }

    function linkIcon(href) {
        if (/twitch\.tv/i.test(href)) return "fa-brands fa-twitch";
        if (/youtu/i.test(href)) return "fa-brands fa-youtube";
        return "fa-solid fa-arrow-right";
    }

    /* ── one event ── */
    var RATIOS = ["r0", "r1", "r2", "r3"];   /* poster shapes: wide, squarer, wide, tall — gives the staggered look */
    var ALIGNS = ["a0", "a1", "a2"];         /* poster sits at the top, middle or bottom of its row */

    function card(ev, i, now, nextId) {
        var x = ev.x, m = MEMBERS[x.who], st = status(ev, now);
        var ribbon = st === "live" ? "Live now" : (st === "up" ? (ev.id === nextId ? "Next up" : "Upcoming") : "Ended");

        var art = x.img
            ? '<img class="poster" src="' + esc(x.img) + '" alt="">'
            : '<div class="art" style="--crop:' + m.crop + '"><img src="' + esc(m.img) + '" alt=""></div>';

        var meta = '<span><i class="fa-regular fa-calendar"></i>' + esc(ev.allDay ? fmtDate(ev.s) : fmtDate(ev.s)) + "</span>" +
            (ev.allDay ? '<span><i class="fa-regular fa-clock"></i>All day</span>'
                : '<span><i class="fa-regular fa-clock"></i>' + esc(fmtTime(ev.s)) + "</span>") +
            (x.where ? '<span><i class="fa-solid fa-location-dot"></i>' + esc(x.where) + "</span>" : "") +
            '<span class="rel" data-id="' + ev.id + '"><i class="fa-solid fa-hourglass-half"></i><b>' + esc(rel(ev, now)) + "</b></span>";

        var btns = "";
        if (x.link && x.link.href) {
            var h = safeHref(x.link.href);
            btns += '<a class="btn primary" href="' + esc(h) + '"' + (/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : "") + ">" +
                '<i class="' + linkIcon(h) + '"></i>' + esc(x.link.label || "Details") + "</a>";
        }
        if (st !== "end") {
            btns += '<a class="btn" href="' + icsHref(ev) + '" download="vsm-event.ics"><i class="fa-regular fa-calendar-plus"></i>Add to calendar</a>';
        }

        return '<article class="ev ' + st + (i % 2 ? " flip" : "") + " " + RATIOS[i % 4] + " " + ALIGNS[i % 3] + (ev.id === nextId ? " next" : "") +
            '" id="' + ev.id + '" data-who="' + x.who + '" style="--c:' + m.c + ";--rgb:" + m.rgb + '">' +
            '<div class="vis"><div class="frame">' + art +
            '<span class="ghost" aria-hidden="true">' + esc(m.name) + "</span>" +
            '<span class="sheen" aria-hidden="true"></span>' +
            '<span class="ribbon">' + ribbon + "</span>" +
            '<span class="stamp"><b>' + pad(ev.s.getDate()) + "</b><i>" + esc(ev.s.toLocaleDateString("en-GB", { month: "short" })) + "</i></span>" +
            "</div></div>" +
            '<div class="info">' +
            '<span class="idx" aria-hidden="true">' + pad(i + 1) + "</span>" +
            '<div class="ev-top">' +
            '<span class="who"><span class="av"><img src="' + esc(m.img) + '" alt=""></span>' + esc(m.name) + "</span>" +
            (x.type ? '<span class="tagpill">' + esc(x.type) + "</span>" : "") +
            "</div>" +
            '<h3 class="ev-title">' + esc(x.title) + "</h3>" +
            '<div class="meta">' + meta + "</div>" +
            (x.body ? '<p class="ev-body">' + esc(x.body) + "</p>" : "") +
            (btns ? '<div class="cta">' + btns + "</div>" : "") +
            "</div>" +
            "</article>";
    }

    /* ── the feed for the current filters ── */
    var renderedSig = "";

    function sig(now) {
        return events.map(function (ev) { return status(ev, now); }).join("");
    }

    function render() {
        var now = new Date();
        renderedSig = sig(now);

        var list = events.filter(function (ev) { return who === "all" || ev.x.who === who; });
        var ups = list.filter(function (ev) { return status(ev, now) !== "end"; })
            .sort(function (a, b) { return a.s - b.s; });
        var ends = list.filter(function (ev) { return status(ev, now) === "end"; })
            .sort(function (a, b) { return b.s - a.s; });
        if (when === "up") ends = [];
        if (when === "end") ups = [];

        var nextEv = events.filter(function (ev) { return status(ev, now) === "up"; })
            .sort(function (a, b) { return a.s - b.s; })[0];
        var nextId = nextEv ? nextEv.id : "";

        if (!ups.length && !ends.length) {
            var m = MEMBERS[who] || { name: "this filter", c: "#8891b8", rgb: "140,150,220" };
            root.innerHTML = '<div class="empty" style="--c:' + m.c + ";--rgb:" + m.rgb + '">' +
                '<i class="fa-solid fa-calendar-xmark"></i><div><div class="ce-name">No events here yet</div>' +
                '<div class="ce-note">Nothing' + (when === "up" ? " upcoming" : when === "end" ? " in the past" : "") +
                (who === "all" ? "" : " for " + esc(m.name)) + ". Check back soon</div></div></div>";
            return;
        }

        var html = "", i = 0;
        if (ups.length) {
            html += '<section class="group"><h2 class="label">// upcoming</h2>';
            ups.forEach(function (ev) { html += card(ev, i++, now, nextId); });
            html += "</section>";
        }
        if (ends.length) {
            html += '<section class="group past"><h2 class="label">// past events</h2>';
            ends.forEach(function (ev) { html += card(ev, i++, now, nextId); });
            html += "</section>";
        }
        root.innerHTML = html;
        reveal();
    }

    /* fade each event in as it scrolls into view */
    var io = null;
    function reveal() {
        var els = root.querySelectorAll(".ev");
        if (!("IntersectionObserver" in window)) {
            Array.prototype.forEach.call(els, function (el) { el.classList.add("in"); });
            return;
        }
        if (io) io.disconnect();
        io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
        Array.prototype.forEach.call(els, function (el) { io.observe(el); });
    }

    /* ── "next up" countdown ── */
    var nuKey = "";

    function renderNext(now) {
        var cand = events.filter(function (ev) { return status(ev, now) !== "end"; })
            .sort(function (a, b) { return a.s - b.s; })[0];
        if (!cand) {
            if (nuKey !== "none") { nuKey = "none"; nextBox.innerHTML = ""; }
            return;
        }
        var live = status(cand, now) === "live";
        var key = cand.id + (live ? "L" : "U");
        var m = MEMBERS[cand.x.who];

        if (key !== nuKey) {
            nuKey = key;
            nextBox.innerHTML = '<div class="nu ' + (live ? "live" : "") + '" style="--c:' + m.c + ";--rgb:" + m.rgb + '">' +
                '<div class="nu-l">' +
                '<span class="nu-k"><i></i>' + (live ? "// live now" : "// next up") + "</span>" +
                '<a class="nu-t" href="#' + cand.id + '">' + esc(cand.x.title) + "</a>" +
                '<div class="nu-m">' + esc(m.name) + " · " + esc(fmtDate(cand.s)) + " · " + esc(cand.allDay ? "All day" : fmtTime(cand.s)) + "</div>" +
                "</div>" +
                (live ? '<span class="nu-live">Live now</span>'
                    : '<div class="nu-clock" role="timer" aria-label="Time until the event starts">' +
                    '<div class="cu"><b data-u="d">00</b><span>days</span></div>' +
                    '<div class="cu"><b data-u="h">00</b><span>hrs</span></div>' +
                    '<div class="cu"><b data-u="m">00</b><span>min</span></div>' +
                    '<div class="cu"><b data-u="s">00</b><span>sec</span></div></div>') +
                "</div>";
        }
        if (!live) {
            var ms = Math.max(0, cand.s - now);
            var v = { d: Math.floor(ms / 864e5), h: Math.floor(ms % 864e5 / 36e5), m: Math.floor(ms % 36e5 / 6e4), s: Math.floor(ms % 6e4 / 1000) };
            Array.prototype.forEach.call(nextBox.querySelectorAll("[data-u]"), function (el) {
                el.textContent = pad(v[el.getAttribute("data-u")]);
            });
        }
    }

    function tick() {
        var now = new Date();
        renderNext(now);
        /* an event started or ended since we last drew the page → redraw */
        if (sig(now) !== renderedSig) { render(); return; }
        if (now.getSeconds() % 30 === 0) {
            Array.prototype.forEach.call(root.querySelectorAll(".rel"), function (el) {
                var ev = events.filter(function (e) { return e.id === el.getAttribute("data-id"); })[0];
                if (ev) el.querySelector("b").textContent = rel(ev, now);
            });
        }
    }

    /* ── filter chips ── */
    function chips() {
        var c = { all: events.length };
        events.forEach(function (ev) { c[ev.x.who] = (c[ev.x.who] || 0) + 1; });
        var h = '<button class="chip" type="button" data-who="all" aria-pressed="false" style="--c:#f3f6ff">All <small>' + c.all + "</small></button>";
        Object.keys(MEMBERS).forEach(function (k) {
            var m = MEMBERS[k];
            h += '<button class="chip" type="button" data-who="' + k + '" aria-pressed="false" style="--c:' + m.c + '">' +
                "<i></i>" + esc(m.name) + " <small>" + (c[k] || 0) + "</small></button>";
        });
        chipBox.innerHTML = h;

        whenBox.innerHTML =
            '<button class="seg" type="button" data-when="all" aria-pressed="false">All</button>' +
            '<button class="seg" type="button" data-when="up" aria-pressed="false">Upcoming</button>' +
            '<button class="seg" type="button" data-when="end" aria-pressed="false">Past</button>';
    }

    function mark() {
        Array.prototype.forEach.call(chipBox.querySelectorAll(".chip"), function (b) {
            var on = b.getAttribute("data-who") === who;
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
        });
        Array.prototype.forEach.call(whenBox.querySelectorAll(".seg"), function (b) {
            var on = b.getAttribute("data-when") === when;
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
        });
    }

    chipBox.addEventListener("click", function (e) {
        var b = e.target.closest(".chip");
        if (!b) return;
        who = b.getAttribute("data-who");
        mark(); render();
    });

    whenBox.addEventListener("click", function (e) {
        var b = e.target.closest(".seg");
        if (!b) return;
        when = b.getAttribute("data-when");
        mark(); render();
    });

    /* ── start ── */
    var fromHash = location.hash.replace("#", "").toLowerCase();
    if (MEMBERS[fromHash]) who = fromHash;

    chips();
    mark();
    renderNext(new Date());
    /* hold the first fade-ins until the page-wipe curtain has lifted */
    var wait = Math.max(0, 1000 - (window.performance ? performance.now() : 0));
    setTimeout(function () { render(); settled = true; }, wait);
    root.className = "";
    setInterval(tick, 1000);
})();
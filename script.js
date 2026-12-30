"use strict";

(() => {
    const get = id => document.getElementById(id);
    const pages = [get("scene1"), get("scene2"), get("scene3")];
    const cover = pages[0];
    const automatic = document.body.getAttribute("data-open") === "auto";
    const picture = get("walkArt");
    const source = picture.getAttribute("src");
    const message = get("letterMessage");
    const fullText = message.textContent.trim();
    const letters = Array.from(fullText);
    const skip = get("skipButton");
    const repeat = get("typeAgain");
    const signature = get("signature");
    const bottom = get("letterBottom");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animationTime = 5760;
    const pauses = { ".": 290, ",": 135, "!": 340, "?": 300, "\n": 130 };
    let scene = 0;
    let generation = 0;
    let walkTimer, typeTimer, observer, framesBlob, objectURL;
    let ready = false;
    let typing = false;
    let follow = false;
    let index = 0;
    let lastHeight = 0;

    function cancel() {
        generation++;
        clearTimeout(walkTimer);
        clearTimeout(typeTimer);
        if (observer) observer.disconnect();
        observer = null;
        picture.onload = picture.onerror = null;
        typing = false;
        message.classList.remove("typing");
    }

    function show(which) {
        cancel();
        scene = which;
        pages.forEach((el, i) => el.classList.toggle("active", i === scene));
        window.scrollTo(0, 0);
        get(["introTitle", "letterTitle", "endingTitle"][which]).focus({ preventScroll: true });
    }

    function finish() {
        if (!typing) return;
        clearTimeout(typeTimer);
        typing = false;
        message.textContent = fullText;
        message.classList.remove("typing");
        repeat.hidden = false;
        if (document.activeElement === skip) repeat.focus({ preventScroll: true });
        skip.hidden = true;
        signature.hidden = false;
        bottom.hidden = false;
    }

    // Follow new lines until the reader starts scrolling independently.
    function followLine() {
        if (!follow || reduced.matches || message.offsetHeight === lastHeight) return;
        lastHeight = message.offsetHeight;
        const edge = message.getBoundingClientRect().bottom;
        if (edge > window.innerHeight - 68) {
            window.scrollBy({ top: edge - window.innerHeight + 100, behavior: "smooth" });
        }
    }

    function write(run) {
        if (run !== generation || !typing || document.hidden) return;
        if (index >= letters.length) return finish();
        const character = letters[index++];
        message.textContent += character;
        followLine();
        typeTimer = setTimeout(() => write(run), pauses[character] || 32);
    }

    function openLetter() {
        message.textContent = "";
        skip.hidden = false;
        repeat.hidden = signature.hidden = bottom.hidden = true;
        show(1);
        index = lastHeight = 0;
        typing = follow = true;
        message.classList.add("typing");
        const run = generation;
        // Let the paper settle before writing the first character.
        typeTimer = setTimeout(() => write(run), 540);
    }

    // Replaying the same one-shot WebP URL can leave it on its final frame.
    function freshWalk() {
        if (!framesBlob) {
            const binary = atob(source.slice(source.indexOf(",") + 1));
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
            framesBlob = new Blob([bytes], { type: "image/webp" });
        }
        const previous = objectURL;
        objectURL = URL.createObjectURL(framesBlob);
        if (previous) URL.revokeObjectURL(previous);
        return objectURL;
    }

    function play() {
        ready = false;
        cover.classList.remove("ready");
        show(0);
        const run = generation;
        const current = () => run === generation && scene === 0 && !document.hidden;
        if (!current()) return;

        function presentEnvelope() {
            if (!current()) return;
            ready = true;
            cover.classList.add("ready");
            if (automatic) walkTimer = setTimeout(() => {
                if (current()) openLetter();
            }, 420);
        }

        function loaded() {
            if (!current()) return;
            picture.onload = picture.onerror = null;
            clearTimeout(walkTimer);
            walkTimer = setTimeout(presentEnvelope, animationTime);
        }

        function useEmbeddedImage() {
            if (!current()) return;
            picture.onerror = () => {
                picture.onload = picture.onerror = null;
                presentEnvelope();
            };
            picture.onload = loaded;
            picture.src = source.replace(";base64,", ";run=" + run + ";base64,");
        }

        function begin() {
            if (!current()) return;
            if (observer) observer.disconnect();
            observer = null;
            picture.onload = loaded;
            picture.onerror = useEmbeddedImage;
            try { picture.src = freshWalk(); }
            catch (_) { useEmbeddedImage(); }
        }

        requestAnimationFrame(() => {
            if (!current()) return;
            const bounds = picture.getBoundingClientRect();
            if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) {
                picture.scrollIntoView({ block: "center" });
            }
            if (!("IntersectionObserver" in window)) return begin();
            const view = new IntersectionObserver(entries => {
                if (observer === view && entries[entries.length - 1].isIntersecting) begin();
            });
            observer = view;
            view.observe(picture);
        });
    }

    function bind(id, onClick) {
        get(id).addEventListener("click", event => {
            event.preventDefault();
            onClick();
        });
    }

    function openFromCover() {
        if (scene === 0 && (ready || automatic)) openLetter();
    }

    bind("kittyButton", openFromCover);
    bind("openNow", openFromCover);
    bind("skipButton", finish);
    bind("typeAgain", openLetter);
    bind("continueButton", () => show(2));
    bind("replayButton", openLetter);
    ["startWalk", "topReplay", "backButton", "introAgain"].forEach(id => bind(id, play));

    document.addEventListener("visibilitychange", () => {
        if (scene === 0) {
            // Once the envelope is ready, a tab change must not replay the walk.
            if (ready && !automatic) return;
            if (document.hidden) cancel();
            else if (ready) openLetter();
            else play();
        } else if (typing) {
            clearTimeout(typeTimer);
            if (!document.hidden) write(generation);
        }
    });
    window.addEventListener("pageshow", event => {
        if (event.persisted && scene === 0 && !ready && !document.hidden) play();
    });
    for (const action of ["wheel", "touchmove"]) {
        document.addEventListener(action, () => { follow = false; }, { passive: true });
    }
    document.addEventListener("keydown", event => {
        if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) follow = false;
        if (event.key !== "Escape" || event.repeat || scene === 0) return;
        if (typing) finish();
        else play();
    });

    document.body.classList.add("interactive");
    if (location.hash === "#scene2") openLetter();
    else if (location.hash === "#scene3") show(2);
    else play();

    const petals = get("petals");
    for (let i = 0; i < (window.innerWidth < 600 ? 13 : 23); i++) {
        const item = document.createElement("span");
        item.className = "petal";
        const size = 7 + Math.random() * 9;
        item.style.cssText = "left:" + Math.random() * 100 + "%;width:" + size + "px;height:" +
            size * 1.5 + "px;animation-duration:" + (12 + Math.random() * 9) + "s;animation-delay:-" +
            Math.random() * 17 + "s";
        petals.appendChild(item);
    }
    const music = get("bgMusic");
    if (music && music.querySelector("source")) {
        music.volume = .3;
        document.addEventListener("click", () => music.play().catch(() => {}), { once: true });
    }
})();

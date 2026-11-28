import { apiUrl } from "./utils/api.js";

function initializeNavigation() {
    const burger = document.querySelector(".burger");
    const navigation = document.querySelector(".nav-links");
    if (!burger || !navigation) {
        return;
    }

    const setOpen = isOpen => {
        burger.setAttribute("aria-expanded", String(isOpen));
        burger.setAttribute("aria-label", isOpen ? "Fermer le menu" : "Ouvrir le menu");
        navigation.classList.toggle("nav-active", isOpen);
    };

    burger.addEventListener("click", () => {
        setOpen(burger.getAttribute("aria-expanded") !== "true");
    });
    navigation.addEventListener("click", event => {
        if (event.target.closest("a")) {
            setOpen(false);
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            setOpen(false);
        }
    });
}

function initializeRevealAnimations() {
    const elements = document.querySelectorAll(
        ".section-heading, .project-card, .studio-banner, .detail-panel, .project-meta, " +
        ".update-card, .contact-channel, .contact-form-panel, .player-community"
    );
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });

    elements.forEach((element, index) => {
        element.classList.add("reveal");
        element.style.setProperty("--reveal-delay", `${Math.min(index % 4, 3) * 70}ms`);
        observer.observe(element);
    });
}

async function submitContactForm(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = document.getElementById("contact-result");
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    result.textContent = "Envoi du message…";
    result.classList.remove("is-error");

    try {
        const response = await fetch(apiUrl("/api/contact"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });
        const responseText = await response.text();
        let payload;
        try {
            payload = responseText ? JSON.parse(responseText) : null;
        } catch {
            throw new Error(`Le serveur a renvoyé une réponse invalide (HTTP ${response.status}).`);
        }
        if (!response.ok) {
            throw new Error(payload?.error || `Le serveur n’a pas traité le message (HTTP ${response.status}).`);
        }
        if (typeof payload?.message !== "string") {
            throw new Error(`Le serveur n’a pas confirmé l’envoi (HTTP ${response.status}).`);
        }
        result.textContent = payload.message;
        form.reset();
    } catch (error) {
        result.textContent = error.message || "Impossible d’envoyer le message. Réessaie.";
        result.classList.add("is-error");
    } finally {
        submitButton.disabled = false;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initializeNavigation();
    initializeRevealAnimations();

    const contactForm = document.getElementById("contact-form");
    contactForm?.addEventListener("submit", submitContactForm);
});

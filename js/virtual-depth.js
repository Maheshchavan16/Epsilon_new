const scenes = document.querySelectorAll(".hero, .page-hero, .property-hero");
const depthSurfaces = document.querySelectorAll([
  ".experience-card",
  ".featured-stays__card",
  ".setting-card",
  ".destination-card__image",
  ".value-card",
  ".contact-card",
  ".membership-card",
  ".membership-notice",
  ".membership-how__grid article",
  ".payment-plan-card",
  ".employee-card",
  ".member-access-card",
  ".city-benefit",
  ".city-place",
  ".intro__image-wrap",
  ".story-layout > img",
  ".closing__image",
].join(", "));
const supportsHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (supportsHover && !prefersReducedMotion) {
  depthSurfaces.forEach((surface) => {
    surface.addEventListener("pointermove", (event) => {
      const bounds = surface.getBoundingClientRect();
      const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
      const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;

      surface.style.setProperty("--depth-rotate-x", `${vertical * -4}deg`);
      surface.style.setProperty("--depth-rotate-y", `${horizontal * 5}deg`);
    });

    surface.addEventListener("pointerleave", () => {
      surface.style.setProperty("--depth-rotate-x", "0deg");
      surface.style.setProperty("--depth-rotate-y", "0deg");
    });
  });

  scenes.forEach((scene) => {
    scene.addEventListener("pointermove", (event) => {
      const bounds = scene.getBoundingClientRect();
      const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
      const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;

      const isHomepageHero = scene.classList.contains("hero");
      scene.style.setProperty("--depth-image-x", `${horizontal * (isHomepageHero ? -24 : -10)}px`);
      scene.style.setProperty("--depth-image-y", `${vertical * (isHomepageHero ? -16 : -7)}px`);
      scene.style.setProperty("--depth-copy-x", `${horizontal * (isHomepageHero ? 10 : 4)}px`);
      scene.style.setProperty("--depth-copy-y", `${vertical * (isHomepageHero ? 8 : 3)}px`);

      if (isHomepageHero) {
        scene.style.setProperty("--depth-image-tilt-x", `${vertical * -1.5}deg`);
        scene.style.setProperty("--depth-image-tilt-y", `${horizontal * 2}deg`);
        scene.style.setProperty("--depth-card-x", `${horizontal * -30}px`);
        scene.style.setProperty("--depth-card-y", `${vertical * -22}px`);
        scene.style.setProperty("--depth-card-rotate-x", `${vertical * -8}deg`);
        scene.style.setProperty("--depth-card-rotate-y", `${horizontal * 12}deg`);
      }
    });

    scene.addEventListener("pointerleave", () => {
      scene.style.setProperty("--depth-image-x", "0px");
      scene.style.setProperty("--depth-image-y", "0px");
      scene.style.setProperty("--depth-copy-x", "0px");
      scene.style.setProperty("--depth-copy-y", "0px");

      if (scene.classList.contains("hero")) {
        scene.style.setProperty("--depth-image-tilt-x", "0deg");
        scene.style.setProperty("--depth-image-tilt-y", "0deg");
        scene.style.setProperty("--depth-card-x", "0px");
        scene.style.setProperty("--depth-card-y", "0px");
        scene.style.setProperty("--depth-card-rotate-x", "0deg");
        scene.style.setProperty("--depth-card-rotate-y", "0deg");
      }
    });
  });
}

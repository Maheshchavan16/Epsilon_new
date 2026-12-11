const scene = document.querySelector("[data-virtual-scene]");
const supportsHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (scene && supportsHover && !prefersReducedMotion) {
  scene.addEventListener("pointermove", (event) => {
    const bounds = scene.getBoundingClientRect();
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;

    scene.style.setProperty("--tilt-x", `${horizontal * -7}deg`);
    scene.style.setProperty("--tilt-y", `${vertical * 5}deg`);
  });

  scene.addEventListener("pointerleave", () => {
    scene.style.setProperty("--tilt-x", "0deg");
    scene.style.setProperty("--tilt-y", "0deg");
  });
}

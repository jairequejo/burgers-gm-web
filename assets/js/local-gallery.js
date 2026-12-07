const track = document.querySelector("#localPhotos");
const slides = [...track.children];
const controls = document.querySelector(".gallery-controls");
const thumbs = controls.querySelector(".gallery-thumbs");
const count = document.querySelector("#photoCount");
const status = document.querySelector("#galleryStatus");
let activeIndex = -1;
let destination = null;

for (const [index, slide] of slides.entries()) {
  const title = slide.querySelector("figcaption").textContent;
  const thumbnail = slide.querySelector("img").cloneNode();
  thumbnail.alt = "";
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Ver foto " + (index + 1) + ", " + title);
  button.setAttribute("aria-controls", track.id);
  button.append(thumbnail);
  button.addEventListener("click", () => showSlide(index));
  thumbs.append(button);
}

function syncSelection() {
  if (!track.clientWidth) return;
  const index = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
  if (index === activeIndex) return;
  activeIndex = index;
  const position = (index + 1) + " / " + slides.length;
  count.textContent = position;
  status.textContent = "Foto " + position + ". " + slides[index].querySelector("figcaption").textContent;
  [...thumbs.children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
}

function showSlide(index) {
  destination = (index + slides.length) % slides.length;
  track.scrollTo({ left: destination * track.clientWidth });
}

function advance(step) {
  showSlide((destination ?? activeIndex) + step);
}

controls.querySelectorAll("[data-step]").forEach((button) => {
  button.addEventListener("click", () => advance(Number(button.dataset.step)));
});
track.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    advance(event.key === "ArrowRight" ? 1 : -1);
  }
});
track.addEventListener("scroll", syncSelection, { passive: true });
for (const eventName of ["pointerdown", "wheel", "scrollend"]) {
  track.addEventListener(eventName, () => { destination = null; }, { passive: true });
}
new ResizeObserver(syncSelection).observe(track);
syncSelection();
controls.hidden = false;

const photo = document.querySelector("[data-photo]");
const formats = ["webp", "png", "jpg"];
function tryNext() {
  if (formats.length)
    photo.src =
      "/images/products/" + photo.dataset.photo + "." + formats.shift();
}
photo.onload = () => {
  photo.hidden = false;
};
photo.onerror = tryNext;
tryNext();

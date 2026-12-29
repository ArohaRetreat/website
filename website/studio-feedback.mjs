// The status text is the accessible fallback. Decorative rows never enter the live announcement.
export function studioSkeleton(shape = "list") {
  const layout = ["desk", "detail", "calendar"].includes(shape) ? shape : "list";
  return `<span class="studio-skeleton" data-layout="${layout}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
}

export function studioStatus(element, message, pending = false, shape) {
  element.toggleAttribute("data-studio-progress", pending);
  element.textContent = message;
  if (pending && shape) element.insertAdjacentHTML("beforeend", studioSkeleton(shape));
}

export function openStudioDialog(dialog) {
  const pointer = dialog.ownerDocument.documentElement.hasAttribute("data-studio-pointer");
  dialog.toggleAttribute("data-studio-enter", pointer);
  dialog.showModal();
}

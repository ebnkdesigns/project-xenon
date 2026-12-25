/* Toast notifications */
window.Xenon = window.Xenon || {};

Xenon.toast = {
  show(message, type = "info", durationMs = 3400) {
    const layer = document.getElementById("toast-layer");
    if (!layer) return;
    const node = Xenon.dom.el("div", { class: `toast ${type}`, text: message });
    layer.appendChild(node);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
    setTimeout(() => {
      node.classList.add("leaving");
      setTimeout(() => node.remove(), 220);
    }, durationMs);
  }
};

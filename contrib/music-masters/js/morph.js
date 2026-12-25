/* Kleiner DOM-Abgleich: neues HTML einspielen, ohne vorhandene Elemente (und deren Animationen, Fokus, Eingaben) zu ersetzen.
   data-k = Schlüssel eines Elements, data-keep = Inhalt gehört einem Skript und bleibt unangetastet. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const key = (n) => (n.nodeType === 1 ? n.getAttribute("data-k") : null);
  function patch(a, b) {
    if (a.nodeType !== 1) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      return;
    }
    if (b.hasAttribute("data-keep") && a.hasAttribute("data-keep")) return;
    for (const { name, value } of [...b.attributes])
      if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    if (a.nodeName === "INPUT") {
      if (a.type === "checkbox" || a.type === "radio") a.checked = b.hasAttribute("checked");
      else if (
        a.type !== "file" &&
        a !== document.activeElement &&
        a.value !== (b.getAttribute("value") || "")
      )
        a.value = b.getAttribute("value") || "";
    }
    kids(a, b);
    if (a.nodeName === "SELECT") {
      const o = [...a.options].findIndex((x) => x.hasAttribute("selected"));
      if (o >= 0 && a.selectedIndex !== o) a.selectedIndex = o;
    }
  }
  function kids(a, b) {
    const keyed = new Map();
    for (const c of a.children) if (key(c)) keyed.set(key(c), c);
    let cur = a.firstChild;
    for (const n of [...b.childNodes]) {
      const k = key(n),
        hit = k ? keyed.get(k) : null;
      if (hit && hit.nodeName === n.nodeName) {
        if (hit === cur) cur = cur.nextSibling;
        else a.insertBefore(hit, cur);
        patch(hit, n);
      } else if (!k && cur && !key(cur) && cur.nodeName === n.nodeName) {
        const c = cur;
        cur = cur.nextSibling;
        patch(c, n);
      } else a.insertBefore(n, cur);
    }
    while (cur) {
      const c = cur;
      cur = cur.nextSibling;
      c.remove();
    }
  }
  MM.morph = function (el, html) {
    const t = document.createElement("template");
    t.innerHTML = html;
    kids(el, t.content);
  };
})();

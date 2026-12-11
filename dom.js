/**
 * Utilidades de DOM sin dependencias:
 *  - html``  : plantillas con escape automático de los valores (evita inyección de HTML).
 *  - icon()  : <svg> que reutiliza un símbolo del sprite de index.html.
 *  - patch() : actualiza un contenedor con el HTML nuevo tocando solo lo que cambió,
 *              así se conservan el foco, el cursor de los inputs y las transiciones CSS.
 */
'use strict';

const DOM = (() => {
  class SafeHtml {
    constructor(value) { this.value = value; }
    toString() { return this.value; }
  }

  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

  function toHtml(value) {
    if (value === null || value === undefined) return '';
    if (value instanceof SafeHtml) return value.value;
    if (Array.isArray(value)) return value.map(toHtml).join('');
    return escape(value);
  }

  /** Plantilla etiquetada: html`<p>${texto}</p>` */
  function html(strings, ...values) {
    let out = strings[0];
    values.forEach((value, i) => { out += toHtml(value) + strings[i + 1]; });
    return new SafeHtml(out);
  }

  /** Une clases ignorando las vacías: cx('a', cond && 'b') */
  const cx = (...names) => names.filter(Boolean).join(' ');

  /**
   * Ícono del sprite.
   * @param {string} name   id del símbolo sin el prefijo "icon-"
   * @param {number} size   ancho y alto en px
   * @param {object} opts   { stroke, cap, join, cls }
   */
  function icon(name, size, { stroke = 1.8, cap = 'round', join = '', cls = '' } = {}) {
    return html`<svg${cls ? html` class="${cls}"` : ''} width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}"${cap ? html` stroke-linecap="${cap}"` : ''}${join ? html` stroke-linejoin="${join}"` : ''} aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
  }

  /* ---------- Actualización del DOM ---------- */

  function syncAttributes(current, next) {
    for (const { name } of [...current.attributes]) {
      if (!next.hasAttribute(name)) current.removeAttribute(name);
    }
    for (const { name, value } of [...next.attributes]) {
      if (current.getAttribute(name) !== value) current.setAttribute(name, value);
    }
  }

  function patchNode(current, next) {
    const sameKind = current.nodeType === next.nodeType && current.nodeName === next.nodeName
      && (current.nodeType !== 1 || current.getAttribute('data-key') === next.getAttribute('data-key'));

    if (!sameKind) {
      current.replaceWith(next);
      return;
    }
    if (current.nodeType !== 1) {
      if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
      return;
    }

    syncAttributes(current, next);

    if (current.tagName === 'TEXTAREA') {
      if (current.value !== next.value) current.value = next.value;
      return;
    }
    if (current.tagName === 'INPUT') {
      const value = next.getAttribute('value') ?? '';
      if (current.value !== value) current.value = value;
      current.checked = next.hasAttribute('checked');
    }

    patchChildren(current, next);

    if (current.tagName === 'SELECT') {
      const value = next.getAttribute('data-value') ?? '';
      if (current.value !== value) current.value = value;
    }
  }

  function patchChildren(current, next) {
    const oldNodes = [...current.childNodes];
    const newNodes = [...next.childNodes];
    newNodes.forEach((node, i) => {
      if (i < oldNodes.length) patchNode(oldNodes[i], node);
      else current.appendChild(node);
    });
    oldNodes.slice(newNodes.length).forEach((node) => node.remove());
  }

  /** Pinta `markup` dentro de `container` reutilizando los nodos existentes. */
  function patch(container, markup) {
    const template = document.createElement('template');
    template.innerHTML = toHtml(markup);
    patchChildren(container, template.content);
    // Los <select> recién creados toman el valor de data-value
    container.querySelectorAll('select[data-value]').forEach((select) => {
      if (select.value !== select.dataset.value) select.value = select.dataset.value;
    });
  }

  return { html, cx, icon, patch, raw: (value) => new SafeHtml(value) };
})();

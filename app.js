/**
 * Gestión académica · lógica de la interfaz.
 *
 * Organización:
 *   1. Utilidades de dominio
 *   2. Estado y acciones
 *   3. Vistas (plantillas HTML)
 *   4. Render y eventos
 */
'use strict';

(() => {
  const { html, cx, icon, patch } = DOM;
  const D = DATA;
  const STORAGE_KEY = 'zegel.permisos.formVariant';
  const TOAST_MS = 2600;

  /* ==========================================================================
     1. Utilidades de dominio
     ========================================================================== */

  const sedeCode = (name) => (D.SEDES.find((s) => s.name === name) || D.SEDES[0]).code;
  const codeOf = (p) => `${p.producto}-${p.periodo.replace('-', '')}-${sedeCode(p.sede)}-${p.ciclo}`;
  const productName = (code) => (D.PRODUCTOS.find((x) => x.code === code) || {}).name;
  const percent = (mat, cap) => (cap ? Math.round((mat / cap) * 100) : 0);
  const meterLevel = (pct) => (pct >= 95 ? 'high' : pct >= 80 ? 'mid' : 'low');
  const plural = (n, one, many) => n + (n === 1 ? one : many);

  function sectionsFor(p) {
    const n = Math.max(1, p.secciones);
    return Array.from({ length: n }, (_, i) => {
      const cap = Math.round(p.cap / n);
      const mat = Math.min(cap, Math.floor(p.mat / n) + (i < p.mat % n ? 1 : 0));
      const short = `S${String(i + 1).padStart(2, '0')}`;
      return {
        code: `${codeOf(p)}-${short}`,
        short,
        turnoIdx: i % 3,
        turno: D.TURNOS[i % 3][0],
        aula: `A-${100 + ((p.id * 7 + i * 13) % 60)}`,
        docente: D.DOCENTES[(p.id + i * 3) % D.DOCENTES.length],
        mat,
        cap,
      };
    });
  }

  function initialsOf(name, isAlumno) {
    if (isAlumno) {
      const [last = '', first = ''] = name.split(',');
      return ((last.trim()[0] || '') + (first.trim()[0] || '')).toUpperCase();
    }
    return name.split(' ').filter((w) => /^[A-ZÁÉÍÓÚÑ]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
  }

  function loadVariant() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (D.VARIANTS.some((x) => x.id === v)) return v;
    } catch (e) { /* localStorage no disponible */ }
    return 'asistente';
  }

  /* ==========================================================================
     2. Estado y acciones
     ========================================================================== */

  const ALL_OPEN = { sol: true, acad: true, perms: true, obs: true };
  const CLOSED_MENUS = { notifOpen: false, appsOpen: false, userOpen: false };

  const state = {
    tab: 'Matrícula',
    collapsed: false,
    ...CLOSED_MENUS,
    unread: 3,
    toast: '',

    // Programación
    view: 'promos',
    promos: D.PROMOS,
    nextId: 11,
    fPeriodo: 'Todos', fProducto: 'Todos', fEstado: 'Todos', search: '',
    secPromo: 'Todas',
    horPromo: 1,
    modal: null, editId: null, form: null, formError: '',

    // Matrícula
    mview: 'list',
    permisos: D.PERMISOS,
    nextPermId: 8,
    pTipo: 'Todos', pPeriodo: 'Todos', pSede: 'Todas', pSearch: '',
    wiz: null,
    delId: null,
    formVariant: loadVariant(),
  };

  let toastTimer;

  function setState(change) {
    Object.assign(state, typeof change === 'function' ? change(state) : change);
    render();
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    setState({ toast: message });
    toastTimer = setTimeout(() => setState({ toast: '' }), TOAST_MS);
  }

  /* ---------- Variantes del formulario de permisos ---------- */

  const isPageMode = () => ['pagina', 'asistentePagina'].includes(state.formVariant);
  const isWizardVariant = () => ['asistente', 'asistentePagina'].includes(state.formVariant);

  function setVariant(variant) {
    try { localStorage.setItem(STORAGE_KEY, variant); } catch (e) { /* sin persistencia */ }
    setState({ formVariant: variant, wiz: null, mview: 'list' });
    showToast('Diseño del formulario actualizado');
  }

  /* ---------- Asistente / formulario de permisos ---------- */

  function openPermitForm(permit) {
    const d = permit
      ? {
        tipo: permit.tipo, sol: { code: permit.solCode, name: permit.solName }, sede: permit.sede,
        division: permit.division, programa: permit.programa, periodo: permit.periodo,
        perms: permit.permisos.map((x) => x.code), obs: permit.obs,
      }
      : { tipo: 'Alumno', sol: null, sede: '', division: '', programa: '', periodo: '', perms: [], obs: '' };
    const startAtReview = Boolean(permit) || !isWizardVariant();
    setState({
      tab: 'Matrícula',
      mview: isPageMode() ? 'form' : 'list',
      wiz: {
        step: startAtReview ? 4 : 1, max: startAtReview ? 4 : 1, tried: false, open: { ...ALL_OPEN },
        addSel: '', editId: permit ? permit.id : null, d, q: '', err: '',
      },
    });
  }

  const updateWizard = (change) => setState((s) => ({ wiz: { ...s.wiz, ...change, err: '' } }));
  const updateDraft = (change) => setState((s) => ({ wiz: { ...s.wiz, err: '', d: { ...s.wiz.d, ...change } } }));

  function stepError(step) {
    const d = state.wiz.d;
    if (step === 1 && !d.sol) {
      return d.tipo === 'Alumno' ? 'Selecciona al alumno que recibirá el permiso.' : 'Selecciona la empresa que solicita el permiso.';
    }
    if (step === 2 && (!d.sede || !d.division || !d.programa || !d.periodo)) return 'Completa sede, periodo, división y programa.';
    if (step === 3 && !d.perms.length) return 'Selecciona al menos un permiso.';
    return '';
  }

  function savePermit() {
    const w = state.wiz;
    const d = w.d;
    const prev = w.editId ? state.permisos.find((p) => p.id === w.editId) : null;
    const stamp = `${D.USER} (${D.HOY})`;
    const permisos = d.perms.map((code) => (prev && prev.permisos.find((x) => x.code === code)) || { code, name: D.catName(code), user: D.USER });
    const record = {
      ...(prev || {}), tipo: d.tipo, solCode: d.sol.code, solName: d.sol.name, sede: d.sede, division: d.division,
      programa: d.programa, periodo: d.periodo, obs: d.obs, permisos, actPor: stamp,
    };

    if (prev) {
      setState({ permisos: state.permisos.map((p) => (p.id === prev.id ? record : p)), mview: 'list', wiz: null });
      showToast(`Permiso ${prev.numero} actualizado`);
      return;
    }
    const id = state.nextPermId;
    const numero = D.permNumero(id);
    setState({
      permisos: [{ ...record, id, numero, fecha: D.HOY, creadoPor: stamp }, ...state.permisos],
      nextPermId: id + 1, mview: 'list', wiz: null,
    });
    showToast(`Permiso ${numero} registrado`);
  }

  function wizardNext() {
    const w = state.wiz;
    if (w.step < 4) {
      const err = stepError(w.step);
      if (err) return setState({ wiz: { ...w, err } });
      return setState({ wiz: { ...w, step: w.step + 1, max: Math.max(w.max, w.step + 1), err: '' } });
    }
    for (let step = 1; step <= 3; step++) {
      const err = stepError(step);
      if (err) return setState({ wiz: { ...w, step, err } });
    }
    return savePermit();
  }

  function sectionsSave() {
    const w = state.wiz;
    const d = w.d;
    if (!d.sol || !d.division || !d.programa || !d.periodo || !d.sede || !d.perms.length) {
      return setState({ wiz: { ...w, tried: true, open: { ...ALL_OPEN } } });
    }
    return wizardNext();
  }

  /* ---------- Promociones ---------- */

  function openPromoForm(promo) {
    setState({
      modal: promo ? 'edit' : 'new',
      editId: promo ? promo.id : null,
      formError: '',
      form: promo
        ? { ...promo }
        : { producto: 'DSI', periodo: '2027-I', ciclo: 'I', sede: 'Lima Centro', curr: 'Currículo 2025 v2', secciones: 3, cap: 120, mat: 0, estado: 'Borrador' },
    });
  }

  function savePromo() {
    const { form, promos, editId, modal } = state;
    const secciones = parseInt(form.secciones, 10);
    const cap = parseInt(form.cap, 10);
    if (!secciones || secciones < 1) return setState({ formError: 'Ingresa al menos una sección.' });
    if (!cap || cap < 1) return setState({ formError: 'Ingresa una capacidad válida.' });
    const code = codeOf(form);
    if (promos.some((p) => p.id !== editId && codeOf(p) === code)) return setState({ formError: `Ya existe la promoción ${code}.` });

    const clean = { ...form, secciones, cap, mat: Math.min(form.mat || 0, cap) };
    if (modal === 'edit') {
      setState({ promos: promos.map((p) => (p.id === editId ? { ...clean, id: editId } : p)), modal: null });
      return showToast(`Promoción ${code} actualizada`);
    }
    const id = state.nextId;
    setState({ promos: [{ ...clean, id }, ...promos], nextId: id + 1, modal: null });
    return showToast(`Promoción ${code} creada`);
  }

  function duplicatePromo(promo) {
    const idx = D.CICLOS.indexOf(promo.ciclo);
    const copy = { ...promo, mat: 0, estado: 'Borrador' };
    for (let k = 1; k <= D.CICLOS.length; k++) {
      copy.ciclo = D.CICLOS[(idx + k) % D.CICLOS.length];
      if (!state.promos.some((q) => codeOf(q) === codeOf(copy))) break;
    }
    const id = state.nextId;
    const promos = [...state.promos];
    promos.splice(promos.findIndex((q) => q.id === promo.id) + 1, 0, { ...copy, id });
    setState({ promos, nextId: id + 1 });
    showToast(`Duplicada como ${codeOf(copy)} (borrador)`);
  }

  /* ---------- Mapa de acciones (data-action="...") ---------- */

  const findPermit = (id) => state.permisos.find((p) => p.id === Number(id));
  const findPromo = (id) => state.promos.find((p) => p.id === Number(id));

  const actions = {
    // Estructura
    toggleSidebar: () => setState({ collapsed: !state.collapsed }),
    backToMalla: () => showToast('Volviendo a la malla curricular…'),
    goDashboard: () => setState({ tab: 'Dashboard', ...CLOSED_MENUS }),
    setTab: ({ tab }) => setState({ tab }),
    toggleMenu: ({ menu }) => {
      const key = `${menu}Open`;
      setState({ ...CLOSED_MENUS, [key]: !state[key] });
    },
    closeMenus: () => setState(CLOSED_MENUS),
    markRead: () => setState({ unread: 0 }),
    logout: () => { setState(CLOSED_MENUS); showToast('Sesión cerrada (demo)'); },

    // Programación
    goPromos: () => setState({ view: 'promos', tab: 'Programación' }),
    goSecs: () => setState({ view: 'secs', tab: 'Programación' }),
    goHors: () => setState({ view: 'hors', tab: 'Programación' }),
    openSecs: ({ id }) => setState({ view: 'secs', secPromo: String(id), tab: 'Programación' }),
    openSchedule: ({ id }) => setState({ view: 'hors', horPromo: Number(id), tab: 'Programación' }),
    newPromo: () => openPromoForm(null),
    editPromo: ({ id }) => openPromoForm(findPromo(id)),
    duplicatePromo: ({ id }) => duplicatePromo(findPromo(id)),
    clearFilters: () => setState({ fPeriodo: 'Todos', fProducto: 'Todos', fEstado: 'Todos', search: '' }),
    closePromoModal: () => setState({ modal: null }),
    savePromo,

    // Matrícula · listado
    goPermList: () => setState({ tab: 'Matrícula', mview: 'list', wiz: null }),
    goConfig: () => setState({ tab: 'Configuración' }),
    newPermit: () => openPermitForm(null),
    openPermit: ({ id }) => openPermitForm(findPermit(id)),
    askDelete: ({ id }) => setState({ delId: Number(id) }),
    cancelDelete: () => setState({ delId: null }),
    confirmDelete: () => {
      const permit = findPermit(state.delId);
      setState({ permisos: state.permisos.filter((p) => p.id !== state.delId), delId: null });
      showToast(`Permiso ${permit ? permit.numero : ''} eliminado`);
    },
    setTipoFilter: ({ tipo }) => setState({ pTipo: tipo }),
    clearPermitFilters: () => setState({ pTipo: 'Todos', pPeriodo: 'Todos', pSede: 'Todas', pSearch: '' }),

    // Matrícula · formulario
    wizardCancel: () => setState({ mview: 'list', wiz: null }),
    wizardBack: () => updateWizard({ step: state.wiz.step - 1 }),
    wizardNext,
    wizardGoTo: ({ step }) => {
      const n = Number(step);
      if (n <= state.wiz.max) updateWizard({ step: n });
    },
    pickRequester: ({ code }) => {
      const isAlumno = state.wiz.d.tipo === 'Alumno';
      const item = (isAlumno ? D.ALUMNOS : D.EMPRESAS).find((x) => x.code === code);
      const sol = { code: item.code, name: item.name };
      updateDraft(isAlumno ? { sol, sede: item.sede, division: item.division, programa: item.programa } : { sol });
    },
    clearRequester: () => updateDraft({ sol: null }),
    addPermission: () => {
      const code = state.wiz.addSel;
      if (!code) return;
      setState((s) => ({
        wiz: { ...s.wiz, addSel: '', err: '', d: { ...s.wiz.d, perms: s.wiz.d.perms.includes(code) ? s.wiz.d.perms : [...s.wiz.d.perms, code] } },
      }));
    },
    removePermission: ({ code }) => setState((s) => ({ wiz: { ...s.wiz, d: { ...s.wiz.d, perms: s.wiz.d.perms.filter((x) => x !== code) } } })),
    toggleSection: ({ section }) => setState((s) => {
      const open = s.wiz.open[section] !== false;
      return { wiz: { ...s.wiz, open: { ...s.wiz.open, [section]: !open } } };
    }),
    sectionsSave,

    // Configuración
    pickVariant: ({ variant }) => setVariant(variant),
    tryVariant: () => openPermitForm(null),
  };

  /* ---------- Campos de formulario (data-model="...") ---------- */

  const models = {
    pPeriodo: (v) => setState({ pPeriodo: v }),
    pSede: (v) => setState({ pSede: v }),
    pSearch: (v) => setState({ pSearch: v }),
    fPeriodo: (v) => setState({ fPeriodo: v }),
    fProducto: (v) => setState({ fProducto: v }),
    fEstado: (v) => setState({ fEstado: v }),
    search: (v) => setState({ search: v }),
    secPromo: (v) => setState({ secPromo: v }),
    horPromo: (v) => setState({ horPromo: Number(v) }),
    variant: (v) => setVariant(v),

    // Formulario de permisos
    tipo: (v) => {
      if (state.wiz.d.tipo !== v) setState((s) => ({ wiz: { ...s.wiz, q: '', err: '', d: { ...s.wiz.d, tipo: v, sol: null } } }));
    },
    query: (v) => updateWizard({ q: v }),
    sede: (v) => updateDraft({ sede: v }),
    periodo: (v) => updateDraft({ periodo: v }),
    division: (v) => updateDraft({ division: v, programa: '' }),
    programa: (v) => updateDraft({ programa: v }),
    obs: (v) => updateDraft({ obs: v }),
    addSel: (v) => updateWizard({ addSel: v }),
    perm: (code) => setState((s) => {
      const perms = s.wiz.d.perms;
      return { wiz: { ...s.wiz, err: '', d: { ...s.wiz.d, perms: perms.includes(code) ? perms.filter((x) => x !== code) : [...perms, code] } } };
    }),

    // Formulario de promoción
    promoField: (v, el) => setState((s) => ({ form: { ...s.form, [el.dataset.field]: v }, formError: '' })),
  };

  /* ==========================================================================
     3. Vistas
     ========================================================================== */

  /* ---------- Piezas comunes ---------- */

  const required = html`<span class="req" aria-hidden="true"> *</span>`;

  function breadcrumb(items, { textSeparator = false, faint = false } = {}) {
    const separator = textSeparator
      ? html`<span class="breadcrumb__sep" aria-hidden="true">›</span>`
      : icon('chevron-right', 12, { stroke: 2.2, cls: 'breadcrumb__sep' });
    const last = items.length - 1;
    return html`
      <nav class="${cx('breadcrumb', faint && 'breadcrumb--faint-sep')}" aria-label="Ruta de navegación">
        <ol class="breadcrumb__list">${items.map((item, i) => html`<li class="breadcrumb__item">${i > 0 ? separator : ''}${
          i === last
            ? html`<span class="breadcrumb__current" aria-current="page">${item.label}</span>`
            : item.action
              ? html`<button type="button" class="breadcrumb__link" data-action="${item.action}">${item.label}</button>`
              : html`<span>${item.label}</span>`
        }</li>`)}</ol>
      </nav>`;
  }

  const options = (list, selected) => list.map((o) => {
    const { value, label } = typeof o === 'string' ? { value: o, label: o } : o;
    return html`<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`;
  });

  function selectEl({ model, value, list, cls = '', placeholder, disabled = false, attrs = '' }) {
    return html`<select class="${cx('select', cls)}" data-model="${model}" data-value="${value}"${disabled ? ' disabled' : ''}${DOM.raw(attrs)}>${
      placeholder !== undefined ? html`<option value="${placeholder.value ?? ''}">${placeholder.label}</option>` : ''
    }${options(list, value)}</select>`;
  }

  const searchIcon = () => icon('search', 17, { cls: 'search__icon' });
  const alertIcon = () => icon('alert', 16, { stroke: 2 });
  const closeIcon = () => icon('close', 18, { stroke: 2 });

  function meter(mat, cap, { rounded = false } = {}) {
    const pct = percent(mat, cap);
    return html`
      <div class="${cx('meter', rounded && 'meter--rounded')}">
        <div class="meter__track" role="progressbar" aria-label="Ocupación" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pct, 100)}">
          <div class="meter__fill meter__fill--${meterLevel(pct)}" style="--meter-value: ${Math.min(pct, 100)}%"></div>
        </div>
        <span class="meter__text">${mat} / ${cap} · ${pct}%</span>
      </div>`;
  }

  /* ---------- Barra lateral y superior ---------- */

  function sidebarNav() {
    const item = ({ action, label, iconName, iconOpts, active, cls }) => html`
      <button type="button" class="${cx('side-nav__item', cls, active && 'side-nav__item--active')}" title="${label}" data-action="${action}"${active ? html` aria-current="page"` : ''}>
        ${icon(iconName, 18, iconOpts)}<span class="side-nav__label">${label}</span>
      </button>`;

    if (state.tab === 'Matrícula') {
      return item({ action: 'goPermList', label: 'Registro de permisos de matrícula', iconName: 'clipboard-check', iconOpts: { join: 'round' }, active: true, cls: 'side-nav__item--multiline' });
    }
    if (state.tab === 'Configuración') {
      return item({ action: 'goConfig', label: 'Formularios', iconName: 'sliders', active: true, cls: 'side-nav__item--multiline' });
    }
    const on = (view) => state.tab === 'Programación' && state.view === view;
    return [
      item({ action: 'goPromos', label: 'Promociones', iconName: 'layers', iconOpts: { join: 'round' }, active: on('promos'), cls: 'side-nav__item--bright' }),
      item({ action: 'goSecs', label: 'Secciones', iconName: 'users', iconOpts: { join: 'round' }, active: on('secs') }),
      item({ action: 'goHors', label: 'Horarios', iconName: 'clock', iconOpts: { join: 'round' }, active: on('hors') }),
    ];
  }

  const sidebarTitle = () => (state.tab === 'Matrícula' ? 'Matrícula' : state.tab === 'Configuración' ? 'Configuración' : 'Programación');

  const topbarTabs = () => D.TABS.map((tab) => html`
    <button type="button" class="tab" data-action="setTab" data-tab="${tab}"${state.tab === tab ? html` aria-current="page"` : ''}>${tab}</button>`);

  const notificationItems = () => D.NOTIFICACIONES.map((n, i) => html`
    <li class="${cx('notification', i < state.unread && 'notification--unread')}">
      <span class="notification__dot" aria-hidden="true"></span>
      <div class="notification__body">
        <span class="notification__text">${n.text}</span>
        <span class="notification__time">${n.time}</span>
      </div>
    </li>`);

  /* ---------- Matrícula · listado ---------- */

  function permitListView() {
    const s = state;
    const q = s.pSearch.trim().toLowerCase();
    const rows = s.permisos.filter((p) => (s.pTipo === 'Todos' || p.tipo === s.pTipo)
      && (s.pPeriodo === 'Todos' || p.periodo === s.pPeriodo)
      && (s.pSede === 'Todas' || p.sede === s.pSede)
      && (!q || [p.numero, p.solCode, p.solName, p.programa, p.sede].join(' ').toLowerCase().includes(q)));
    const hasFilters = s.pTipo !== 'Todos' || s.pPeriodo !== 'Todos' || s.pSede !== 'Todas' || Boolean(s.pSearch);

    const row = (p) => {
      const n = p.permisos.length;
      return html`
        <tr class="table__row table__row--hover">
          <td class="permits__number-cell">
            <button type="button" class="cell-link permits__number" data-action="openPermit" data-id="${p.id}">
              <span class="cell-link__title">${p.numero}</span>
              <span class="permits__date">${p.fecha}</span>
            </button>
          </td>
          <td class="permits__requester-cell">
            <div class="permits__requester">
              <span class="permits__requester-name">${p.solName}</span>
              <span class="permits__requester-meta">
                <span class="tag tag--${p.tipo.toLowerCase()}">${p.tipo}</span>
                <span class="permits__code">${p.solCode}</span>
              </span>
            </div>
          </td>
          <td class="permits__program-cell">
            <div class="table__stack">
              <span class="table__primary">${p.programa}</span>
              <span class="table__secondary">${p.division}</span>
            </div>
          </td>
          <td class="table__td-text">${p.periodo}</td>
          <td class="table__td-text permits__sede-cell">${p.sede}</td>
          <td class="permits__perms-cell">
            <div class="table__stack">
              <span class="permits__perm">${n ? p.permisos[0].name : '—'}</span>
              ${n > 1 ? html`<span class="permits__more">+${n - 1}${n > 2 ? ' permisos más' : ' permiso más'}</span>` : ''}
            </div>
          </td>
          <td class="permits__actions-cell">
            <div class="row-actions">
              <button type="button" class="row-action row-action--info" title="Ver / editar" aria-label="Ver o editar ${p.numero}" data-action="openPermit" data-id="${p.id}">${icon('edit', 17, { join: 'round' })}</button>
              <button type="button" class="row-action row-action--danger" title="Eliminar" aria-label="Eliminar ${p.numero}" data-action="askDelete" data-id="${p.id}">${icon('trash', 17, { join: 'round' })}</button>
            </div>
          </td>
        </tr>`;
    };

    return html`
      <section data-key="permit-list" aria-labelledby="page-title">
        ${breadcrumb([{ label: 'Inicio' }, { label: 'Matrícula' }, { label: 'Registro de permisos' }])}
        <div class="page-header">
          <div class="page-header__text">
            <h1 class="page-title" id="page-title">Registro de permisos de matrícula</h1>
            <p class="page-desc">Permisos asignados a un alumno o empresa para habilitar el registro de su matrícula.</p>
          </div>
          <button type="button" class="btn btn--primary page-header__action" data-action="newPermit">${icon('plus', 16, { stroke: 2.2 })}Nuevo permiso</button>
        </div>

        <div class="filters">
          <div class="field">
            <span id="filter-tipo">Solicitante</span>
            <div class="segmented" role="group" aria-labelledby="filter-tipo">
              ${['Todos', 'Alumno', 'Empresa'].map((t) => html`<button type="button" class="segmented__option" aria-pressed="${s.pTipo === t}" data-action="setTipoFilter" data-tipo="${t}">${t}</button>`)}
            </div>
          </div>
          <label class="field">Periodo${selectEl({ model: 'pPeriodo', value: s.pPeriodo, list: D.PERIODOS_M, cls: 'select--w180', placeholder: { value: 'Todos', label: 'Todos' } })}</label>
          <label class="field">Sede${selectEl({ model: 'pSede', value: s.pSede, list: D.SEDES_M, cls: 'select--w220', placeholder: { value: 'Todas', label: 'Todas' } })}</label>
          ${hasFilters ? html`<button type="button" class="link-btn link-btn--filter" data-action="clearPermitFilters">Limpiar filtros</button>` : ''}
        </div>

        <div class="card card--flush">
          <div class="card__toolbar">
            <div class="search search--toolbar">
              ${searchIcon()}
              <input class="input search__input" type="text" placeholder="Buscar por número, alumno, empresa..." aria-label="Buscar permisos" value="${s.pSearch}" data-model="pSearch">
            </div>
            <span class="card__count" aria-live="polite">${rows.length} de ${s.permisos.length} registros</span>
          </div>
          <table class="table table--fixed table--bordered-head">
            <colgroup>
              <col class="col-numero"><col class="col-solicitante"><col class="col-programa"><col class="col-periodo"><col class="col-sede"><col class="col-permisos"><col class="col-acciones">
            </colgroup>
            <thead>
              <tr class="table__head-row">
                <th scope="col" class="table__th table__th--first">Número</th>
                <th scope="col" class="table__th">Solicitante</th>
                <th scope="col" class="table__th">Programa</th>
                <th scope="col" class="table__th">Periodo</th>
                <th scope="col" class="table__th">Sede</th>
                <th scope="col" class="table__th">Permisos</th>
                <th scope="col" class="table__th table__th--actions">Acciones</th>
              </tr>
            </thead>
            <tbody>${rows.map(row)}</tbody>
          </table>
          ${rows.length ? '' : html`<p class="card__empty">No hay permisos registrados con los filtros aplicados.</p>`}
        </div>
      </section>`;
  }

  /* ---------- Matrícula · modelo del formulario ---------- */

  function permitFormModel() {
    const w = state.wiz;
    const d = w.d;
    const prev = w.editId ? state.permisos.find((p) => p.id === w.editId) : null;
    const isAlumno = d.tipo === 'Alumno';
    const source = isAlumno ? D.ALUMNOS : D.EMPRESAS;
    const q = (w.q || '').trim().toLowerCase();
    const np = d.perms.length;

    const allErrors = {
      sol: d.sol ? '' : (isAlumno ? 'Selecciona al alumno.' : 'Selecciona la empresa.'),
      division: d.division ? '' : 'Elige una división.',
      programa: d.programa ? '' : 'Elige un programa.',
      periodo: d.periodo ? '' : 'Elige un periodo.',
      sede: d.sede ? '' : 'Elige una sede.',
      perms: np ? '' : 'Agrega al menos un permiso.',
    };
    const showErrors = Boolean(w.err) || Boolean(w.tried);
    const fe = Object.fromEntries(Object.entries(allErrors).map(([k, v]) => [k, showErrors ? v : '']));
    const permUser = (code) => {
      const old = prev && prev.permisos.find((x) => x.code === code);
      return old ? old.user : D.USER;
    };

    return {
      w, d, prev, isAlumno, np, fe,
      locked: !d.sol,
      acadDone: Boolean(d.division && d.programa && d.periodo && d.sede),
      hasErrors: Object.values(fe).some(Boolean),
      matches: source.filter((x) => !q || `${x.code} ${x.name}`.toLowerCase().includes(q)).slice(0, 5),
      solRecord: d.sol ? source.find((x) => x.code === d.sol.code) : null,
      title: prev ? `Permiso ${prev.numero}` : 'Nuevo permiso de matrícula',
      crumb: prev ? prev.numero : 'Nuevo permiso',
      numero: prev ? prev.numero : 'Por asignar',
      fecha: prev ? prev.fecha : D.HOY,
      user: prev ? prev.creadoPor.split(' (')[0] : D.USER,
      perms: d.perms.map((code) => ({ code, name: D.catName(code), user: permUser(code) })),
      stepSubs: [
        d.sol ? d.sol.name : 'Alumno o empresa',
        d.programa ? d.programa + (d.periodo ? ` · ${d.periodo}` : '') : 'Sede, periodo y programa',
        np ? plural(np, ' permiso seleccionado', ' permisos seleccionados') : 'Permisos a otorgar',
        'Confirmar y grabar',
      ],
      saveLabel: prev ? 'Guardar cambios' : 'Grabar permiso',
    };
  }

  /* ---------- Matrícula · bloques del solicitante ---------- */

  function tipoChoices(m, { pills = false } = {}) {
    return D.TIPOS_SOLICITANTE.map((t) => {
      const on = m.d.tipo === t.value;
      const input = html`<input class="visually-hidden" type="radio" name="tipo-solicitante" value="${t.value}" data-model="tipo"${on ? ' checked' : ''}>`;
      return pills
        ? html`<label class="${cx('choice choice-pill', on && 'is-selected')}">${input}<span class="radio-mark" aria-hidden="true"></span>${t.value}</label>`
        : html`<label class="${cx('choice choice-card', on && 'is-selected')}">${input}<span class="radio-mark" aria-hidden="true"></span><span class="choice-card__text"><span class="choice-card__title">${t.value}</span><span class="choice-card__desc">${t.desc}</span></span></label>`;
    });
  }

  function requesterField(m, { inSection = false } = {}) {
    const { d, isAlumno } = m;
    const label = d.sol ? (isAlumno ? 'Alumno seleccionado' : 'Empresa seleccionada') : (isAlumno ? 'Buscar alumno' : 'Buscar empresa');
    const error = m.fe.sol ? html`<span class="field__error" id="sol-error">${m.fe.sol}</span>` : '';

    if (d.sol) {
      const extra = m.solRecord ? (isAlumno ? `${m.solRecord.division} · ${m.solRecord.programa}` : m.solRecord.sub) : '';
      return html`
        <div class="${cx('form-group', inSection && 'form-group--tight')}">
          <span class="form-group__label">${label}${required}</span>
          <div class="selected-entity">
            <span class="avatar avatar--lg" aria-hidden="true">${initialsOf(d.sol.name, isAlumno)}</span>
            <span class="selected-entity__text">
              <span class="selected-entity__name">${d.sol.name}</span>
              <span class="selected-entity__code">${isAlumno ? 'Código de alumno: ' : 'RUC: '}${d.sol.code}</span>
              <span class="selected-entity__extra">${extra}</span>
            </span>
            <button type="button" class="btn btn--secondary btn--sm" data-action="clearRequester">Cambiar</button>
          </div>
          ${inSection ? error : ''}
        </div>`;
    }

    const results = html`
      <div class="results">
        ${m.matches.map((x) => html`
          <button type="button" class="results__item" data-action="pickRequester" data-code="${x.code}">
            <span class="avatar avatar--neutral" aria-hidden="true">${initialsOf(x.name, isAlumno)}</span>
            <span class="results__text">
              <span class="results__name">${x.name}</span>
              <span class="results__sub">${isAlumno ? `Cód. ${x.code} · ${x.programa} · ${x.sede}` : `RUC ${x.code} · ${x.sub}`}</span>
            </span>
            <span class="results__cta">Seleccionar</span>
          </button>`)}
        ${m.matches.length ? '' : html`<p class="results__empty">Sin coincidencias para “${m.w.q || ''}”.</p>`}
      </div>`;

    return html`
      <div class="${cx('form-group', inSection && 'form-group--tight')}">
        <label class="form-group__label" for="requester-search">${label}${required}</label>
        <div class="search">
          ${searchIcon()}
          <input id="requester-search" class="${cx('input search__input', inSection && m.fe.sol && 'input--error')}" type="text" autocomplete="off"
            placeholder="${isAlumno ? 'Código de alumno o apellidos...' : 'RUC o razón social...'}" value="${m.w.q || ''}" data-model="query"${m.fe.sol ? html` aria-describedby="sol-error"` : ''}>
        </div>
        ${inSection ? '' : error}
        ${results}
        ${inSection ? error : ''}
      </div>`;
  }

  /** Campo <select> del bloque "Datos académicos" */
  function academicField(m, { key, label, list, placeholder, disabled = false, inSection = false }) {
    const error = m.fe[key];
    return html`
      <label class="field">
        <span>${label}${required}</span>
        ${selectEl({
          model: key, value: m.d[key], list, placeholder: { value: '', label: placeholder }, disabled,
          cls: cx(inSection && 'select--block', inSection && error && 'select--error'),
          attrs: error ? ` aria-describedby="${key}-error"` : '',
        })}
        ${error ? html`<span class="field__error" id="${key}-error">${error}</span>` : ''}
      </label>`;
  }

  function academicFields(m, { inSection = false } = {}) {
    const { d } = m;
    const lockedOr = (cond) => (inSection ? m.locked || cond : cond);
    const field = (opts) => academicField(m, { inSection, ...opts });
    const sede = field({ key: 'sede', label: 'Sede', list: D.SEDES_M, placeholder: 'Selecciona una sede', disabled: inSection && m.locked });
    const periodo = field({ key: 'periodo', label: 'Periodo', list: D.PERIODOS_M, placeholder: 'Selecciona un periodo', disabled: inSection && m.locked });
    const division = field({ key: 'division', label: 'División', list: Object.keys(D.DIVISIONES), placeholder: 'Selecciona una división', disabled: inSection && m.locked });
    const programa = field({
      key: 'programa', label: 'Programa', list: D.DIVISIONES[d.division] || [],
      placeholder: d.division ? 'Selecciona un programa' : 'Primero elige una división', disabled: lockedOr(!d.division),
    });
    // El asistente muestra Sede/Periodo primero; el formulario por secciones, División/Programa.
    return inSection ? [division, programa, periodo, sede] : [sede, periodo, division, programa];
  }

  function permissionsTable(m, { removable = false } = {}) {
    const thCode = removable ? 'mini-table__th-code--sm' : 'mini-table__th-code';
    const thTight = removable ? 'mini-table__th-tight' : '';
    return html`
      <div class="mini-table">
        <table class="table">
          <thead>
            <tr class="table__head-row">
              <th scope="col" class="${cx('table__th', thCode)}">Código</th>
              <th scope="col" class="${cx('table__th', thTight)}">Nombre</th>
              <th scope="col" class="${cx('table__th', thTight || 'mini-table__th-user')}">Usuario creación</th>
              ${removable ? html`<th class="mini-table__th-action"><span class="visually-hidden">Acciones</span></th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${m.perms.map((r) => html`
              <tr class="mini-table__row">
                <td class="${cx('mini-table__code', removable ? 'mini-table__td-code--sm' : 'mini-table__td-code')}">${r.code}</td>
                <td class="mini-table__name">${r.name}</td>
                <td class="${cx('mini-table__user', !removable && 'mini-table__td-user')}">${r.user}</td>
                ${removable ? html`<td class="mini-table__td-action"><button type="button" class="row-action row-action--danger row-action--sm" title="Quitar permiso" aria-label="Quitar ${r.name}" data-action="removePermission" data-code="${r.code}">${icon('close', 15, { stroke: 2 })}</button></td>` : ''}
              </tr>`)}
          </tbody>
        </table>
        ${removable && !m.np ? html`<p class="mini-table__empty">Aún no agregaste permisos.</p>` : ''}
      </div>`;
  }

  /* ---------- Matrícula · asistente por pasos ---------- */

  function stepper(m) {
    return html`
      <ol class="stepper" aria-label="Pasos del registro">
        ${D.WIZARD_STEPS.map((step, i) => {
          const n = i + 1;
          const current = n === m.w.step;
          const reachable = n <= m.w.max;
          const done = !current && n < 4 && reachable && !stepError(n);
          return html`
            <li>
              <button type="button" class="${cx('stepper__button', (done || current) && 'is-active')}" data-action="wizardGoTo" data-step="${n}"${current ? html` aria-current="step"` : ''}${reachable ? '' : html` aria-disabled="true"`}>
                <span class="stepper__circle">${done ? icon('check', 12, { stroke: 3, join: 'round' }) : n}</span>
                <span class="stepper__text">
                  <span class="stepper__title">${step.title}</span>
                  <span class="stepper__sub">${m.stepSubs[i]}</span>
                </span>
              </button>
            </li>`;
        })}
      </ol>`;
  }

  function stepRequester(m) {
    return html`
      <div class="form-group">
        <span class="form-group__label" id="tipo-label">Tipo de solicitante</span>
        <div class="grid-2" role="radiogroup" aria-labelledby="tipo-label">${tipoChoices(m)}</div>
      </div>
      ${requesterField(m)}`;
  }

  function stepAcademic(m) {
    return html`
      ${m.isAlumno && m.d.sol ? html`<p class="notice notice--info notice--roomy">Datos precargados desde la ficha del alumno. Puedes modificarlos si la matrícula se registrará en otra sede o programa.</p>` : ''}
      <div class="grid-2 grid-2--fields">${academicFields(m)}</div>`;
  }

  function stepPermissions(m) {
    return html`
      <div class="form-group">
        <div class="form-group__head">
          <span class="form-group__label" id="perms-label">Permisos disponibles${required}</span>
          <span class="form-group__count">${m.np} de ${D.CATALOGO.length} seleccionados</span>
        </div>
        <div class="grid-2 grid-2--cards" role="group" aria-labelledby="perms-label">
          ${D.CATALOGO.map((c) => {
            const on = m.d.perms.includes(c.code);
            return html`
              <label class="${cx('choice check-card', on && 'is-selected')}">
                <input class="visually-hidden" type="checkbox" value="${c.code}" data-model="perm"${on ? ' checked' : ''}>
                <span class="check-mark" aria-hidden="true">${on ? icon('check', 12, { stroke: 3, join: 'round' }) : ''}</span>
                <span class="check-card__text">
                  <span class="check-card__title">${c.name}</span>
                  <span class="check-card__desc">${c.desc}</span>
                  <span class="check-card__code">${c.code}</span>
                </span>
              </label>`;
          })}
        </div>
      </div>
      ${m.fe.perms ? html`<span class="field__error">${m.fe.perms}</span>` : ''}
      <label class="field">Observación (opcional)
        <textarea class="textarea" rows="3" placeholder="Motivo o detalle del permiso..." data-model="obs">${m.d.obs}</textarea>
      </label>`;
  }

  function stepReview(m) {
    const { d, isAlumno } = m;
    const dataItems = (items) => items.map((f) => html`<div class="data-item"><dt class="data-item__label">${f.label}</dt><dd class="data-item__value">${f.value}</dd></div>`);
    const block = (title, step, content) => html`
      <section class="form-group">
        <div class="form-group__head">
          <h3 class="review__title">${title}</h3>
          <button type="button" class="link-btn" data-action="wizardGoTo" data-step="${step}">Editar</button>
        </div>
        ${content}
      </section>`;

    return html`
      ${block('Solicitante', 1, html`<dl class="review__box review__box--requester">${dataItems([
        { label: 'Tipo', value: d.tipo },
        { label: isAlumno ? 'Código de alumno' : 'RUC', value: d.sol ? d.sol.code : '—' },
        { label: isAlumno ? 'Apellidos y nombres' : 'Razón social', value: d.sol ? d.sol.name : '—' },
      ])}</dl>`)}
      ${block('Datos académicos', 2, html`<dl class="review__box review__box--academic">${dataItems([
        { label: 'Sede', value: d.sede || '—' },
        { label: 'Periodo', value: d.periodo || '—' },
        { label: 'División', value: d.division || '—' },
        { label: 'Programa', value: d.programa || '—' },
      ])}</dl>`)}
      ${block(`Permisos (${m.np})`, 3, html`
        ${permissionsTable(m)}
        <dl class="review__box review__box--note">
          <dt class="data-item__label">Observación</dt>
          <dd class="data-item__value data-item__value--plain">${d.obs || 'Sin observaciones.'}</dd>
        </dl>`)}
      <dl class="review__audit">
        <div class="data-item"><dt class="data-item__label">Creado por</dt><dd class="data-item__value data-item__value--audit">${m.prev ? m.prev.creadoPor : `${D.USER} (${D.HOY})`}</dd></div>
        <div class="data-item"><dt class="data-item__label">Actualizado por</dt><dd class="data-item__value data-item__value--audit">${m.prev ? m.prev.actPor : `${D.USER} (${D.HOY})`}</dd></div>
      </dl>`;
  }

  function stepPanel(m, { inModal = false } = {}) {
    const step = D.WIZARD_STEPS[m.w.step - 1];
    const content = [stepRequester, stepAcademic, stepPermissions, stepReview][m.w.step - 1](m);
    return html`
      <section class="${cx('step-panel', inModal && 'step-panel--modal')}" aria-labelledby="step-title">
        <header class="step-panel__header">
          <span class="step-panel__eyebrow">Paso ${m.w.step} de 4</span>
          <h2 class="step-panel__title" id="step-title">${step.title}</h2>
          <p class="step-panel__desc">${step.desc}</p>
        </header>
        <div class="step-panel__body">${content}</div>
        <footer class="panel-footer step-panel__footer">
          ${m.w.err ? html`<p class="inline-error" role="alert">${alertIcon()}${m.w.err}</p>` : ''}
          <div class="panel-footer__actions">
            <button type="button" class="btn btn--ghost" data-action="wizardCancel">Cancelar</button>
            ${m.w.step > 1 ? html`<button type="button" class="btn btn--secondary" data-action="wizardBack">Atrás</button>` : ''}
            <button type="button" class="btn btn--primary btn--wide" data-action="wizardNext">${m.w.step < 4 ? 'Siguiente' : m.saveLabel}</button>
          </div>
        </footer>
      </section>`;
  }

  const permitCrumbs = (m) => breadcrumb([
    { label: 'Inicio' }, { label: 'Matrícula' }, { label: 'Registro de permisos', action: 'goPermList' }, { label: m.crumb },
  ]);

  function wizardPageView(m) {
    return html`
      <section data-key="wizard-page" aria-labelledby="page-title">
        ${permitCrumbs(m)}
        <div class="page-header page-header--wrap">
          <div class="page-header__text">
            <h1 class="page-title" id="page-title">${m.title}</h1>
            <p class="page-desc">Completa los pasos para asignar los permisos que habilitan la matrícula.</p>
          </div>
          <dl class="meta-box">
            <div class="meta-box__item"><dt class="meta-box__label">N.º de registro</dt><dd class="meta-box__value">${m.numero}</dd></div>
            <div class="meta-box__item"><dt class="meta-box__label">Fecha de registro</dt><dd class="meta-box__value">${m.fecha}</dd></div>
            <div class="meta-box__item"><dt class="meta-box__label">Registrado por</dt><dd class="meta-box__value">${m.user}</dd></div>
          </dl>
        </div>
        <div class="wizard">${stepper(m)}${stepPanel(m)}</div>
      </section>`;
  }

  function wizardDialog(m) {
    return html`
      <div class="overlay" data-key="wizard-dialog">
        <div class="dialog dialog--panel dialog--xl" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
          <header class="panel-header">
            <div class="panel-header__text">
              <h2 class="panel-header__title" id="dialog-title">${m.title}</h2>
              <p class="panel-header__meta">N.º ${m.numero} · Registrado el ${m.fecha} por ${m.user}</p>
            </div>
            <button type="button" class="icon-btn icon-btn--close" title="Cerrar" aria-label="Cerrar" data-action="wizardCancel">${closeIcon()}</button>
          </header>
          <div class="wizard-dialog__body">
            <div class="wizard wizard--modal">${stepper(m)}${stepPanel(m, { inModal: true })}</div>
          </div>
        </div>
      </div>`;
  }

  /* ---------- Matrícula · formulario por secciones ---------- */

  function formSection(m, { key, number, title, done, status, sub, errorKeys, collapsible, body }) {
    const open = !collapsible || m.w.open[key] !== false;
    const hasError = errorKeys.some((k) => m.fe[k]);
    const id = `section-${key}`;
    const badge = html`<span class="${cx('step-number', done && 'step-number--done')}" aria-hidden="true">${number}</span>`;
    const pill = html`<span class="${cx('pill', done && 'pill--done')}">${status}</span>`;

    const header = collapsible
      ? html`
        <button type="button" class="form-section__header form-section__header--toggle" aria-expanded="${open}" aria-controls="${id}-body" data-action="toggleSection" data-section="${key}">
          ${badge}
          <span class="form-section__heading">
            <span class="form-section__title" id="${id}-title">${title}</span>
            <span class="form-section__sub">${sub}</span>
          </span>
          ${pill}
          ${icon('chevron-down', 18, { cls: 'form-section__chevron' })}
        </button>`
      : html`
        <div class="form-section__header">
          ${badge}<h2 class="form-section__title" id="${id}-title">${title}</h2>${pill}
        </div>`;

    return html`
      <section class="${cx('form-section', hasError && 'form-section--error')}" aria-labelledby="${id}-title">
        ${header}
        ${open ? html`<div id="${id}-body">${body}</div>` : ''}
      </section>`;
  }

  const lockedNotice = (m) => (m.locked
    ? html`<p class="notice notice--locked">${icon('lock', 15)}Selecciona primero al alumno o empresa para habilitar esta sección.</p>`
    : '');

  function permitSections(m, { collapsible = false } = {}) {
    const { d, np } = m;
    const lockCls = m.locked && 'is-locked';
    const available = D.CATALOGO.filter((c) => !d.perms.includes(c.code)).map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }));

    const requesterBody = html`
      <div class="form-section__body form-section__body--requester">
        <div class="form-group">
          <span class="form-group__label" id="tipo-label">Tipo de solicitante${required}</span>
          <div class="choice-row" role="radiogroup" aria-labelledby="tipo-label">${tipoChoices(m, { pills: true })}</div>
        </div>
        ${requesterField(m, { inSection: true })}
      </div>`;

    const academicBody = html`
      <div class="form-section__body">
        ${lockedNotice(m)}
        ${m.isAlumno && d.sol ? html`<p class="notice notice--info">Datos precargados desde la ficha del alumno. Puedes modificarlos.</p>` : ''}
        <div class="${cx('grid-2 grid-2--even', lockCls)}">${academicFields(m, { inSection: true })}</div>
      </div>`;

    const permissionsBody = html`
      <div class="form-section__body">
        ${lockedNotice(m)}
        <div class="${cx('form-group form-group--loose', lockCls)}">
          <div class="form-group form-group--tight">
            <label class="form-group__label" for="add-permission">Agregar permiso${required}</label>
            <div class="add-row">
              ${selectEl({
                model: 'addSel', value: m.w.addSel || '', list: available, placeholder: { value: '', label: 'Selecciona un permiso...' },
                disabled: m.locked, cls: cx('select--grow select--block', m.fe.perms && 'select--error'), attrs: ' id="add-permission"',
              })}
              <button type="button" class="btn btn--outline" data-action="addPermission"${m.w.addSel ? '' : ' disabled'}>${icon('plus', 15, { stroke: 2.2 })}Agregar</button>
            </div>
            ${m.fe.perms ? html`<span class="field__error">${m.fe.perms}</span>` : ''}
          </div>
          ${permissionsTable(m, { removable: true })}
        </div>
      </div>`;

    const notesBody = html`
      <div class="${cx('form-section__body form-section__body--plain', lockCls)}">
        <label class="field">
          <span>Observación <span class="field__hint">(opcional)</span></span>
          <textarea class="textarea" rows="3" placeholder="Motivo o detalle del permiso..." data-model="obs"${m.locked ? ' disabled' : ''}>${d.obs}</textarea>
        </label>
      </div>`;

    return html`
      <div class="sections">
        ${formSection(m, { key: 'sol', number: 1, title: 'Solicitante', done: Boolean(d.sol), status: d.sol ? 'Completo' : 'Pendiente', sub: m.stepSubs[0], errorKeys: ['sol'], collapsible, body: requesterBody })}
        ${formSection(m, { key: 'acad', number: 2, title: 'Datos académicos', done: m.acadDone, status: m.acadDone ? 'Completo' : 'Pendiente', sub: m.stepSubs[1], errorKeys: ['division', 'programa', 'periodo', 'sede'], collapsible, body: academicBody })}
        ${formSection(m, { key: 'perms', number: 3, title: 'Permisos', done: np > 0, status: np ? plural(np, ' agregado', ' agregados') : 'Pendiente', sub: m.stepSubs[2], errorKeys: ['perms'], collapsible, body: permissionsBody })}
        ${formSection(m, { key: 'obs', number: 4, title: 'Observación', done: Boolean(d.obs), status: d.obs ? 'Con observación' : 'Opcional', sub: d.obs ? d.obs.slice(0, 70) : 'Sin observación', errorKeys: [], collapsible, body: notesBody })}
      </div>`;
  }

  const sectionsErrorMessage = () => html`<p class="inline-error" role="alert">${alertIcon()}Revisa los campos marcados en rojo.</p>`;
  const showSectionsError = (m) => Boolean(m.w.tried) && m.hasErrors;

  function sectionsSummary(m) {
    const { d, np } = m;
    return html`
      <aside class="summary" aria-labelledby="summary-title">
        <div class="summary__content">
          <h2 class="review__title" id="summary-title">Resumen del registro</h2>
          <dl class="summary__meta">
            <div class="summary__meta-row"><dt>N.º de registro</dt><dd>${m.numero}</dd></div>
            <div class="summary__meta-row"><dt>Fecha</dt><dd>${m.fecha}</dd></div>
            <div class="summary__meta-row"><dt>Registrado por</dt><dd>${m.user}</dd></div>
          </dl>
          <hr class="summary__divider">
          <div class="summary__block">
            <span class="summary__label">Solicitante</span>
            <span class="summary__value summary__value--strong">${d.sol ? d.sol.name : 'Sin seleccionar'}</span>
            <span class="summary__sub">${d.sol ? `${d.tipo} · ${d.sol.code}` : 'Elige alumno o empresa'}</span>
          </div>
          <div class="summary__block">
            <span class="summary__label">Programa y periodo</span>
            <span class="summary__value">${d.programa ? `${d.programa} · ${d.periodo || 'sin periodo'}` : 'Sin definir'}</span>
          </div>
          <div class="summary__perms">
            <span class="summary__label">Permisos agregados (${np})</span>
            <ul class="summary__list">
              ${m.perms.map((r) => html`<li class="summary__list-item">${r.name}</li>`)}
              ${np ? '' : html`<li class="summary__empty">Ninguno todavía.</li>`}
            </ul>
          </div>
        </div>
        <div class="summary__footer">
          ${showSectionsError(m) ? sectionsErrorMessage() : ''}
          <button type="button" class="btn btn--primary btn--lg" data-action="sectionsSave">${m.saveLabel}</button>
          <button type="button" class="btn btn--ghost" data-action="wizardCancel">Cancelar</button>
        </div>
      </aside>`;
  }

  function sectionsPageView(m) {
    return html`
      <section data-key="sections-page" aria-labelledby="page-title">
        ${permitCrumbs(m)}
        <div class="page-heading">
          <h1 class="page-title" id="page-title">${m.title}</h1>
          <p class="page-desc">Completa las secciones y graba el registro. Los campos con <span class="req">*</span> son obligatorios.</p>
        </div>
        <div class="sections-layout">
          ${permitSections(m)}
          ${sectionsSummary(m)}
        </div>
      </section>`;
  }

  /** Cabecera + cuerpo + pie compartidos por el panel lateral y el modal único */
  function sectionsPanel(m, { collapsible }) {
    const { d, np } = m;
    const summary = d.sol ? `${d.sol.name} · ${plural(np, ' permiso', ' permisos')}` : 'Aún no seleccionas al solicitante';
    return html`
      <header class="panel-header">
        <div class="panel-header__text">
          <h2 class="panel-header__title" id="dialog-title">${m.title}</h2>
          <p class="panel-header__meta">N.º <strong>${m.numero}</strong> · Fecha <strong>${m.fecha}</strong> · Registrado por <strong>${m.user}</strong></p>
        </div>
        <button type="button" class="icon-btn icon-btn--close" title="Cerrar" aria-label="Cerrar" data-action="wizardCancel">${closeIcon()}</button>
      </header>
      <div class="panel-body">${permitSections(m, { collapsible })}</div>
      <footer class="panel-footer">
        ${showSectionsError(m) ? sectionsErrorMessage() : html`<p class="panel-footer__summary">${summary}</p>`}
        <div class="panel-footer__actions">
          <button type="button" class="btn btn--ghost" data-action="wizardCancel">Cancelar</button>
          <button type="button" class="btn btn--primary btn--wide" data-action="sectionsSave">${m.saveLabel}</button>
        </div>
      </footer>`;
  }

  const drawerView = (m) => html`
    <div class="drawer" data-key="drawer">
      <div class="drawer__backdrop"></div>
      <div class="drawer__panel" role="dialog" aria-modal="true" aria-labelledby="dialog-title">${sectionsPanel(m, { collapsible: false })}</div>
    </div>`;

  const singleDialogView = (m) => html`
    <div class="overlay" data-key="single-dialog">
      <div class="dialog dialog--panel dialog--lg" role="dialog" aria-modal="true" aria-labelledby="dialog-title">${sectionsPanel(m, { collapsible: true })}</div>
    </div>`;

  function deleteDialog() {
    const permit = findPermit(state.delId);
    if (!permit) return '';
    return html`
      <div class="overlay overlay--top" data-key="delete-dialog">
        <div class="dialog dialog--sm" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-desc">
          <h2 class="dialog__title" id="delete-title">Eliminar permiso</h2>
          <p class="dialog__text" id="delete-desc">Se eliminará el permiso <strong>${permit.numero}</strong> de ${permit.solName}. Esta acción no se puede deshacer.</p>
          <div class="dialog__actions">
            <button type="button" class="btn btn--secondary" data-action="cancelDelete">Cancelar</button>
            <button type="button" class="btn btn--danger" data-action="confirmDelete">Eliminar</button>
          </div>
        </div>
      </div>`;
  }

  /* ---------- Configuración ---------- */

  function configView() {
    return html`
      <section data-key="config" aria-labelledby="page-title">
        ${breadcrumb([{ label: 'Inicio' }, { label: 'Configuración' }, { label: 'Formularios' }])}
        <div class="page-heading">
          <h1 class="page-title" id="page-title">Configuración</h1>
          <p class="page-desc">Preferencias de los formularios. Los cambios se guardan en este navegador.</p>
        </div>
        <section class="card settings" aria-labelledby="settings-title">
          <div class="settings__header">
            <div class="settings__heading">
              <h2 class="settings__title" id="settings-title">Diseño del formulario de permisos</h2>
              <p class="settings__desc">Define cómo se abre “Nuevo permiso de matrícula”. Se aplica al instante.</p>
            </div>
            <div class="settings__controls">
              ${selectEl({
                model: 'variant', value: state.formVariant, cls: 'select--w340', attrs: ' aria-label="Diseño del formulario"',
                list: D.VARIANTS.map((v, i) => ({ value: v.id, label: `${i + 1}. ${v.name}` })),
              })}
              <button type="button" class="btn btn--outline" data-action="tryVariant">Probar ahora</button>
            </div>
          </div>
          <div class="settings__grid">
            ${D.VARIANTS.map((v, i) => {
              const on = state.formVariant === v.id;
              return html`
                <button type="button" class="variant-card" aria-pressed="${on}" data-action="pickVariant" data-variant="${v.id}">
                  <span class="variant-card__head">
                    <span class="step-number step-number--sm" aria-hidden="true">${i + 1}</span>
                    <span class="variant-card__name">${v.name}</span>
                    ${on ? html`<span class="pill pill--primary">En uso</span>` : ''}
                  </span>
                  <span class="variant-card__desc">${v.desc}</span>
                  <span class="variant-card__benefit"><strong>Ventaja:</strong> ${v.ventaja}</span>
                </button>`;
            })}
          </div>
        </section>
      </section>`;
  }

  /* ---------- Programación ---------- */

  function promosView() {
    const s = state;
    const q = s.search.trim().toLowerCase();
    const rows = s.promos.filter((p) => (s.fPeriodo === 'Todos' || p.periodo === s.fPeriodo)
      && (s.fProducto === 'Todos' || p.producto === s.fProducto)
      && (s.fEstado === 'Todos' || p.estado === s.fEstado)
      && (!q || [codeOf(p), p.sede, p.periodo, p.curr, productName(p.producto)].join(' ').toLowerCase().includes(q)));
    const periodos = [...new Set(s.promos.map((p) => p.periodo))].sort().reverse();
    const hasFilters = s.fPeriodo !== 'Todos' || s.fProducto !== 'Todos' || s.fEstado !== 'Todos' || Boolean(s.search);
    const todos = { value: 'Todos', label: 'Todos' };

    const row = (p) => html`
      <tr class="table__row table__row--hover">
        <td class="promos__code-cell">
          <button type="button" class="cell-link promos__code" title="Ver secciones" data-action="openSecs" data-id="${p.id}">
            <span class="cell-link__title">${codeOf(p)}</span>
            <span class="table__secondary">${p.curr}</span>
          </button>
        </td>
        <td class="promos__text">${p.periodo}</td>
        <td class="promos__ciclo">${p.ciclo}</td>
        <td class="promos__text promos__sede">${p.sede}</td>
        <td class="promos__text">${p.secciones}</td>
        <td class="promos__meter">${meter(p.mat, p.cap, { rounded: true })}</td>
        <td><span class="status status--${D.ESTADO_MOD[p.estado] || 'neutral'}">${p.estado}</span></td>
        <td class="promos__actions">
          <div class="row-actions">
            <button type="button" class="row-action row-action--info" title="Ver horario" aria-label="Ver horario de ${codeOf(p)}" data-action="openSchedule" data-id="${p.id}">${icon('calendar', 17)}</button>
            <button type="button" class="row-action row-action--info" title="Duplicar" aria-label="Duplicar ${codeOf(p)}" data-action="duplicatePromo" data-id="${p.id}">${icon('copy', 17, { cap: '', join: 'round' })}</button>
            <button type="button" class="row-action row-action--info" title="Editar" aria-label="Editar ${codeOf(p)}" data-action="editPromo" data-id="${p.id}">${icon('edit', 17, { join: 'round' })}</button>
          </div>
        </td>
      </tr>`;

    return html`
      <section data-key="promos" aria-labelledby="page-title">
        ${breadcrumb([{ label: 'Inicio' }, { label: 'Programación' }, { label: 'Promociones' }])}
        <div class="page-header">
          <div class="page-header__text">
            <h1 class="page-title" id="page-title">Promociones</h1>
            <p class="page-desc">Oferta académica por periodo, producto, ciclo y sede. Desde aquí se abren las secciones y la matrícula.</p>
          </div>
          <button type="button" class="btn btn--primary page-header__action" data-action="newPromo">${icon('plus', 16, { stroke: 2.2 })}Nueva promoción</button>
        </div>

        <div class="filters">
          <label class="field">Periodo${selectEl({ model: 'fPeriodo', value: s.fPeriodo, list: periodos, cls: 'select--w200', placeholder: todos })}</label>
          <label class="field">Producto${selectEl({ model: 'fProducto', value: s.fProducto, list: D.PRODUCTOS.map((p) => ({ value: p.code, label: p.name })), cls: 'select--w200', placeholder: todos })}</label>
          <label class="field">Estado${selectEl({ model: 'fEstado', value: s.fEstado, list: D.ESTADOS, cls: 'select--w200', placeholder: todos })}</label>
          ${hasFilters ? html`<button type="button" class="link-btn link-btn--filter" data-action="clearFilters">Limpiar filtros</button>` : ''}
        </div>

        <div class="card card--flush">
          <div class="card__toolbar">
            <div class="search search--toolbar-sm">
              ${searchIcon()}
              <input class="input search__input" type="text" placeholder="Buscar promoción, sede..." aria-label="Buscar promociones" value="${s.search}" data-model="search">
            </div>
            <span class="card__count" aria-live="polite">${rows.length} de ${s.promos.length} promociones</span>
          </div>
          <table class="table table--fixed table--bordered-head">
            <colgroup>
              <col class="col-promo"><col class="col-p-periodo"><col class="col-ciclo"><col class="col-p-sede"><col class="col-secciones"><col class="col-ocupacion"><col class="col-estado"><col class="col-p-acciones">
            </colgroup>
            <thead>
              <tr class="table__head-row">
                <th scope="col" class="table__th table__th--padded">Promoción</th>
                <th scope="col" class="table__th">Periodo</th>
                <th scope="col" class="table__th">Ciclo</th>
                <th scope="col" class="table__th">Sede</th>
                <th scope="col" class="table__th">Secciones</th>
                <th scope="col" class="table__th">Ocupación</th>
                <th scope="col" class="table__th">Estado</th>
                <th scope="col" class="table__th table__th--actions">Acciones</th>
              </tr>
            </thead>
            <tbody>${rows.map(row)}</tbody>
          </table>
          ${rows.length ? '' : html`<p class="card__empty">No se encontraron promociones con los filtros aplicados.</p>`}
        </div>
      </section>`;
  }

  const promoOptions = () => state.promos.map((p) => ({ value: String(p.id), label: codeOf(p) }));

  function sectionsView() {
    const source = state.secPromo === 'Todas' ? state.promos : state.promos.filter((p) => String(p.id) === String(state.secPromo));
    const rows = source.flatMap((p) => sectionsFor(p).map((x) => ({ ...x, promo: codeOf(p), sede: p.sede })));

    return html`
      <section data-key="secs" aria-labelledby="page-title">
        ${breadcrumb([{ label: 'Inicio' }, { label: 'Programación' }, { label: 'Secciones' }], { textSeparator: true })}
        <div class="page-heading">
          <h1 class="page-title" id="page-title">Secciones</h1>
          <p class="page-desc">Grupos abiertos por promoción, con turno, aula y docente asignado.</p>
        </div>
        <div class="filters">
          <label class="field">Promoción${selectEl({ model: 'secPromo', value: String(state.secPromo), list: promoOptions(), cls: 'select--w260', placeholder: { value: 'Todas', label: 'Todas' } })}</label>
        </div>
        <div class="card card--flush card--transparent">
          <table class="table table--fixed table--underlined-head">
            <colgroup>
              <col class="col-seccion"><col class="col-s-sede"><col class="col-turno"><col class="col-aula"><col class="col-docente"><col class="col-matriculados">
            </colgroup>
            <thead>
              <tr class="table__head-row">
                <th scope="col" class="table__th table__th--padded">Sección</th>
                <th scope="col" class="table__th">Sede</th>
                <th scope="col" class="table__th">Turno</th>
                <th scope="col" class="table__th">Aula</th>
                <th scope="col" class="table__th">Docente tutor</th>
                <th scope="col" class="table__th sections-table__th-last">Matriculados</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((x) => html`
                <tr class="table__row">
                  <td class="sections-table__code-cell">
                    <div class="sections-table__code">
                      <span class="sections-table__title">${x.code}</span>
                      <span class="table__secondary">${x.promo}</span>
                    </div>
                  </td>
                  <td class="table__td-text">${x.sede}</td>
                  <td class="table__td-text">${x.turno}</td>
                  <td class="table__td-text">${x.aula}</td>
                  <td class="table__td-text">${x.docente}</td>
                  <td class="sections-table__last">${meter(x.mat, x.cap)}</td>
                </tr>`)}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  function scheduleView() {
    const hp = state.promos.find((p) => p.id === Number(state.horPromo)) || state.promos[0];
    const sections = hp ? sectionsFor(hp) : [];
    const cursos = hp ? D.CURSOS[hp.producto] : [];
    const info = hp ? `${hp.sede} · ${sections.length} secciones · ${productName(hp.producto)}` : '';

    // Reparte las secciones del turno en los días de la semana (misma regla del prototipo)
    const classesFor = (turnIdx, dayIdx) => sections
      .map((sec, si) => ({ sec, si }))
      .filter(({ sec, si }) => sec.turnoIdx === turnIdx
        && (dayIdx === 5 ? si % 2 === 1 && turnIdx === 0 : (dayIdx % 2) === (Math.floor(si / 3) % 2)))
      .map(({ sec, si }) => html`
        <div class="class-chip class-chip--${si % 4}">
          <span class="class-chip__title">${sec.short} · ${sec.aula}</span>
          <span class="class-chip__course">${cursos[(dayIdx + si) % cursos.length]}</span>
        </div>`);

    return html`
      <section data-key="hors" aria-labelledby="page-title">
        ${breadcrumb([{ label: 'Inicio' }, { label: 'Programación' }, { label: 'Horarios' }], { textSeparator: true })}
        <div class="page-heading">
          <h1 class="page-title" id="page-title">Horarios</h1>
          <p class="page-desc">Distribución semanal de clases por sección y turno.</p>
        </div>
        <div class="toolbar-row">
          <label class="field">Promoción${selectEl({ model: 'horPromo', value: String(hp ? hp.id : ''), list: promoOptions(), cls: 'select--w260' })}</label>
          <span class="toolbar-row__info">${info}</span>
        </div>
        <div class="card card--flush card--transparent schedule" role="table" aria-label="Horario semanal">
          <div class="schedule__row schedule__row--head" role="row">
            <div class="schedule__colhead schedule__colhead--first" role="columnheader">Turno</div>
            ${D.DAYS.map((day) => html`<div class="schedule__colhead" role="columnheader">${day}</div>`)}
          </div>
          ${D.TURNOS.map(([turno, hours], ti) => html`
            <div class="schedule__row" role="row">
              <div class="schedule__turn" role="rowheader">
                <span class="schedule__turn-name">${turno}</span>
                <span class="schedule__turn-hours">${hours}</span>
              </div>
              ${D.DAYS.map((_, di) => html`<div class="schedule__cell" role="cell">${classesFor(ti, di)}</div>`)}
            </div>`)}
        </div>
      </section>`;
  }

  function promoDialog() {
    const form = state.form || {};
    const isEdit = state.modal === 'edit';
    const field = (key, label, control, full = false) => html`
      <label class="${cx('field field--compact', full && 'field--full')}">${label}${control}</label>`;
    const select = (key, list) => selectEl({ model: 'promoField', value: form[key], list, cls: 'select--compact', attrs: ` data-field="${key}"` });
    const number = (key, extra) => html`<input class="input input--number" type="number" ${DOM.raw(extra)} value="${form[key]}" data-model="promoField" data-field="${key}">`;

    return html`
      <div class="overlay overlay--top" data-key="promo-dialog">
        <div class="dialog dialog--md" role="dialog" aria-modal="true" aria-labelledby="promo-title">
          <div class="dialog__header">
            <div class="dialog__heading">
              <h2 class="dialog__title" id="promo-title">${isEdit ? 'Editar promoción' : 'Nueva promoción'}</h2>
              <p class="dialog__subtitle">Código: <strong>${state.form ? codeOf(state.form) : ''}</strong></p>
            </div>
            <button type="button" class="icon-btn icon-btn--close icon-btn--close-sm" title="Cerrar" aria-label="Cerrar" data-action="closePromoModal">${closeIcon()}</button>
          </div>
          <div class="dialog__body">
            ${field('producto', 'Producto', select('producto', D.PRODUCTOS.map((p) => ({ value: p.code, label: p.name }))), true)}
            ${field('periodo', 'Periodo', select('periodo', D.PERIODOS_FORM))}
            ${field('ciclo', 'Ciclo', select('ciclo', D.CICLOS))}
            ${field('sede', 'Sede', select('sede', D.SEDES.map((x) => x.name)))}
            ${field('curr', 'Currículo', select('curr', D.CURRICULOS))}
            ${field('secciones', 'N.º de secciones', number('secciones', 'min="1" max="12"'))}
            ${field('cap', 'Capacidad total', number('cap', 'min="1"'))}
            ${field('estado', 'Estado', select('estado', D.ESTADOS), true)}
            ${state.formError ? html`<p class="notice notice--error field--full" role="alert">${state.formError}</p>` : ''}
          </div>
          <div class="dialog__footer">
            <button type="button" class="btn btn--secondary" data-action="closePromoModal">Cancelar</button>
            <button type="button" class="btn btn--primary" data-action="savePromo">${isEdit ? 'Guardar cambios' : 'Crear promoción'}</button>
          </div>
        </div>
      </div>`;
  }

  /* ---------- Módulos fuera del prototipo ---------- */

  const otherModuleView = () => html`
    <section data-key="other" aria-labelledby="page-title">
      ${breadcrumb([{ label: 'Inicio' }, { label: state.tab }], { textSeparator: true, faint: true })}
      <h1 class="page-title page-title--spaced" id="page-title">${state.tab}</h1>
      <div class="placeholder">
        <span>El módulo ${state.tab} no forma parte de este prototipo.</span>
        <button type="button" class="btn btn--primary" data-action="goPromos">Ir a Programación</button>
      </div>
    </section>`;

  /* ---------- Selección de la vista activa ---------- */

  function currentView() {
    const s = state;
    if (s.tab === 'Matrícula') {
      if (s.mview === 'list') return permitListView();
      if (s.wiz && s.formVariant === 'asistentePagina') return wizardPageView(permitFormModel());
      if (s.wiz && s.formVariant === 'pagina') return sectionsPageView(permitFormModel());
      return '';
    }
    if (s.tab === 'Configuración') return configView();
    if (s.tab === 'Programación') {
      if (s.view === 'secs') return sectionsView();
      if (s.view === 'hors') return scheduleView();
      return promosView();
    }
    return otherModuleView();
  }

  function currentOverlays() {
    const s = state;
    const inPermits = s.tab === 'Matrícula' && s.wiz;
    const m = inPermits ? permitFormModel() : null;
    return [
      s.modal ? promoDialog() : '',
      inPermits && s.formVariant === 'asistente' ? wizardDialog(m) : '',
      inPermits && s.formVariant === 'drawer' ? drawerView(m) : '',
      inPermits && s.formVariant === 'modalUnico' ? singleDialogView(m) : '',
      s.delId !== null ? deleteDialog() : '',
    ];
  }

  /* ==========================================================================
     4. Render y eventos
     ========================================================================== */

  const $ = (id) => document.getElementById(id);

  function render() {
    // Barra lateral
    $('sidebar').classList.toggle('sidebar--collapsed', state.collapsed);
    $('sidebar-toggle').setAttribute('aria-expanded', String(!state.collapsed));
    $('sidebar-title').textContent = sidebarTitle();
    patch($('sidebar-nav'), sidebarNav());

    // Barra superior
    patch($('topbar-tabs'), topbarTabs());
    const counter = $('notif-counter');
    counter.hidden = state.unread === 0;
    counter.textContent = state.unread;

    const menus = { notif: state.notifOpen, apps: state.appsOpen, user: state.userOpen };
    Object.entries(menus).forEach(([name, open]) => {
      $(`menu-${name}`).hidden = !open;
      document.querySelector(`[data-menu="${name}"]`).setAttribute('aria-expanded', String(open));
    });
    $('menu-backdrop').hidden = !Object.values(menus).some(Boolean);
    patch($('notif-list'), notificationItems());

    // Contenido (al abrir un formulario a página completa, el scroll vuelve arriba)
    const view = $('view');
    const previousKey = view.firstElementChild && view.firstElementChild.dataset.key;
    patch(view, currentView());
    const currentKey = view.firstElementChild && view.firstElementChild.dataset.key;
    if (currentKey !== previousKey && ['wizard-page', 'sections-page'].includes(currentKey)) view.parentElement.scrollTop = 0;
    patch($('overlays'), currentOverlays());

    const toast = $('toast');
    toast.hidden = !state.toast;
    toast.textContent = state.toast;
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const handler = actions[target.dataset.action];
    if (handler) handler(target.dataset, event);
  });

  /** Los <select>, radios y checkboxes responden a "change"; los textos, a "input". */
  function onFieldEvent(event) {
    const el = event.target;
    const handler = el.dataset && models[el.dataset.model];
    if (!handler) return;
    const isChoice = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio';
    if ((event.type === 'change') !== isChoice) return;
    handler(el.value, el);
  }

  document.addEventListener('input', onFieldEvent);
  document.addEventListener('change', onFieldEvent);

  // Escape cierra el menú abierto
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (state.notifOpen || state.appsOpen || state.userOpen)) setState(CLOSED_MENUS);
  });

  render();
})();

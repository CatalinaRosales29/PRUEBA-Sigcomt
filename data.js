/**
 * Datos de ejemplo del prototipo "Gestión académica".
 * Solo contiene constantes: la lógica vive en app.js.
 */
'use strict';

const DATA = (() => {
  const PRODUCTOS = [
    { code: 'DSI', name: 'Desarrollo de Sistemas de Información' },
    { code: 'ADM', name: 'Administración de Empresas' },
    { code: 'CON', name: 'Contabilidad' },
  ];

  const SEDES = [
    { code: 'LCE', name: 'Lima Centro' },
    { code: 'IND', name: 'Independencia' },
    { code: 'SJL', name: 'San Juan de Lurigancho' },
    { code: 'ATE', name: 'Ate' },
  ];

  const ESTADOS = ['En curso', 'Programada', 'Borrador', 'Cerrada'];
  const CICLOS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const PERIODOS_FORM = ['2025-II', '2026-I', '2026-II', '2027-I'];
  const CURRICULOS = ['Currículo 2025 v2', 'Currículo 2025 v1', 'Currículo 2023'];

  /** Modificador CSS del badge de estado (ver .status--*) */
  const ESTADO_MOD = {
    'En curso': 'success',
    'Programada': 'info',
    'Borrador': 'warning',
    'Cerrada': 'neutral',
  };

  const DOCENTES = ['Carla Mendoza', 'Luis Paredes', 'Rosa Quispe', 'Jorge Salazar', 'Milagros Torres', 'Diego Huamán', 'Patricia Rojas'];

  const CURSOS = {
    DSI: ['Fundamentos de programación', 'Base de datos', 'Diseño web', 'Matemática aplicada', 'Comunicación efectiva', 'Redes y conectividad'],
    ADM: ['Gestión empresarial', 'Marketing', 'Contabilidad general', 'Economía', 'Comunicación efectiva', 'Estadística'],
    CON: ['Contabilidad general', 'Tributación', 'Costos', 'Matemática financiera', 'Comunicación efectiva', 'Excel avanzado'],
  };

  const TURNOS = [['Mañana', '08:00 – 12:30'], ['Tarde', '14:00 – 18:30'], ['Noche', '19:00 – 22:30']];
  const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  const sedeName = (code) => SEDES.find((s) => s.code === code).name;
  const promo = (id, producto, periodo, ciclo, sedeCode, secciones, mat, cap, estado, curr = 'Currículo 2025 v2') => ({
    id, producto, periodo, ciclo, sede: sedeName(sedeCode), secciones, mat, cap, estado, curr,
  });

  const PROMOS = [
    promo(1, 'DSI', '2026-II', 'I', 'LCE', 4, 148, 160, 'En curso'),
    promo(2, 'DSI', '2026-II', 'III', 'LCE', 3, 104, 120, 'En curso'),
    promo(3, 'DSI', '2026-II', 'I', 'IND', 3, 108, 120, 'En curso'),
    promo(4, 'ADM', '2026-II', 'I', 'LCE', 5, 171, 200, 'En curso'),
    promo(5, 'ADM', '2026-II', 'II', 'SJL', 2, 52, 80, 'En curso'),
    promo(6, 'CON', '2026-II', 'IV', 'LCE', 2, 61, 80, 'En curso', 'Currículo 2023'),
    promo(7, 'DSI', '2027-I', 'I', 'LCE', 4, 23, 160, 'Programada'),
    promo(8, 'ADM', '2027-I', 'I', 'IND', 3, 0, 120, 'Borrador'),
    promo(9, 'DSI', '2026-I', 'II', 'LCE', 4, 152, 160, 'Cerrada'),
    promo(10, 'CON', '2026-I', 'I', 'SJL', 2, 75, 80, 'Cerrada', 'Currículo 2023'),
  ];

  /* ---------- Matrícula · permisos ---------- */

  const SEDES_M = ['Lima - Pueblo Libre', 'Lima Centro', 'Independencia', 'San Juan de Lurigancho', 'Arequipa'];

  const DIVISIONES = {
    'Carrera profesional': ['Desarrollo de Sistemas de Información', 'Administración de Empresas', 'Contabilidad', 'Marketing'],
    'Cursos y programas': ['Ofimática empresarial', 'Inglés para los negocios', 'Gestión de proyectos'],
    'Formación continua': ['Diplomado en Finanzas', 'Diplomado en Analítica de Datos'],
  };

  const PERIODOS_M = ['2026-II', '2027-I', '2027-II'];

  const ALUMNOS = [
    { code: 'U20231045', name: 'Quispe Ramos, Lucía Fernanda', sede: 'Lima - Pueblo Libre', division: 'Carrera profesional', programa: 'Desarrollo de Sistemas de Información' },
    { code: 'U20220871', name: 'Huamán Torres, Diego Armando', sede: 'Lima Centro', division: 'Carrera profesional', programa: 'Administración de Empresas' },
    { code: 'U20240312', name: 'Salazar Vega, María José', sede: 'Independencia', division: 'Carrera profesional', programa: 'Contabilidad' },
    { code: 'U20210598', name: 'Rojas Paredes, Kevin Alonso', sede: 'San Juan de Lurigancho', division: 'Carrera profesional', programa: 'Marketing' },
    { code: 'U20250044', name: 'Mendoza Chávez, Andrea Sofía', sede: 'Lima - Pueblo Libre', division: 'Cursos y programas', programa: 'Ofimática empresarial' },
    { code: 'U20230987', name: 'Flores Ccahuana, Jhon Paul', sede: 'Lima Centro', division: 'Carrera profesional', programa: 'Desarrollo de Sistemas de Información' },
    { code: 'U20220456', name: 'Castillo Núñez, Valeria', sede: 'Arequipa', division: 'Formación continua', programa: 'Diplomado en Finanzas' },
  ];

  const EMPRESAS = [
    { code: '20512345671', name: 'Inversiones Andinas S.A.C.', sub: 'Servicios financieros' },
    { code: '20601234889', name: 'Textil del Sur S.A.', sub: 'Manufactura' },
    { code: '20487654320', name: 'Grupo Logístico Pacífico S.A.C.', sub: 'Logística' },
    { code: '20555123407', name: 'Constructora Los Olivos E.I.R.L.', sub: 'Construcción' },
    { code: '20609876512', name: 'Agroexport Ica S.A.', sub: 'Agroindustria' },
  ];

  const CATALOGO = [
    { code: 'PM01', name: 'Matrícula extemporánea', desc: 'Registrar la matrícula fuera del cronograma oficial.' },
    { code: 'PM02', name: 'Matrícula con deuda pendiente', desc: 'Habilita la matrícula aunque existan cuotas vencidas.' },
    { code: 'PM03', name: 'Exceso de créditos', desc: 'Permite superar el máximo de créditos del ciclo.' },
    { code: 'PM04', name: 'Cruce de horarios', desc: 'Acepta cursos con horarios superpuestos.' },
    { code: 'PM05', name: 'Curso sin prerrequisito', desc: 'Exonera el requisito previo de un curso.' },
    { code: 'PM06', name: 'Matrícula en otra sede', desc: 'Registrar cursos en una sede distinta a la de origen.' },
    { code: 'PM07', name: 'Reincorporación', desc: 'Retorno tras retiro o reserva fuera de plazo.' },
    { code: 'PM08', name: 'Convenio empresarial', desc: 'Matrícula financiada por una empresa con convenio.' },
  ];

  const TIPOS_SOLICITANTE = [
    { value: 'Alumno', desc: 'Permiso individual para un estudiante.' },
    { value: 'Empresa', desc: 'Permiso para colaboradores de una empresa con convenio.' },
  ];

  const HOY = '10/12/2026';
  const USER = 'ARCELA ANDREA';

  const catName = (code) => (CATALOGO.find((c) => c.code === code) || {}).name || code;
  const permNumero = (id) => 'PM-' + String(id + 1180).padStart(6, '0');

  const permiso = (id, tipo, code, sede, division, programa, periodo, codes, obs, user, fecha) => {
    const sol = (tipo === 'Alumno' ? ALUMNOS : EMPRESAS).find((x) => x.code === code);
    const stamp = `${user} (${fecha})`;
    return {
      id, numero: permNumero(id), tipo, solCode: code, solName: sol.name, sede, division, programa, periodo, obs,
      permisos: codes.map((c) => ({ code: c, name: catName(c), user })),
      creadoPor: stamp, actPor: stamp, fecha,
    };
  };

  const PERMISOS = [
    permiso(7, 'Alumno', 'U20231045', 'Lima - Pueblo Libre', 'Carrera profesional', 'Desarrollo de Sistemas de Información', '2027-I', ['PM01', 'PM02'], 'Regulariza deuda hasta el 20/12.', 'ARCELA ANDREA', '09/12/2026'),
    permiso(6, 'Empresa', '20512345671', 'Lima Centro', 'Cursos y programas', 'Gestión de proyectos', '2027-I', ['PM08'], 'Convenio corporativo 2027 para 18 colaboradores.', 'MOTA LUERA JIMY', '05/12/2026'),
    permiso(5, 'Alumno', 'U20220871', 'Lima Centro', 'Carrera profesional', 'Administración de Empresas', '2026-II', ['PM03', 'PM04', 'PM05'], '', 'MOTA LUERA JIMY', '28/08/2026'),
    permiso(4, 'Alumno', 'U20240312', 'Independencia', 'Carrera profesional', 'Contabilidad', '2026-II', ['PM07'], 'Retorno tras reserva de matrícula.', 'ARCELA ANDREA', '20/08/2026'),
    permiso(3, 'Empresa', '20601234889', 'Arequipa', 'Formación continua', 'Diplomado en Finanzas', '2026-II', ['PM08', 'PM01'], '', 'ARCELA ANDREA', '14/08/2026'),
    permiso(2, 'Alumno', 'U20210598', 'San Juan de Lurigancho', 'Carrera profesional', 'Marketing', '2026-II', ['PM06'], 'Cursa dos asignaturas en Lima Centro.', 'MOTA LUERA JIMY', '10/08/2026'),
  ];

  const VARIANTS = [
    { id: 'asistente', name: 'Asistente en modal', desc: 'Cuatro pasos con la columna de pasos a la izquierda, en una ventana sobre el listado.', ventaja: 'Guía paso a paso: ideal para quien registra por primera vez.' },
    { id: 'pagina', name: 'Página completa con secciones', desc: 'Una sola vista con Solicitante, Datos académicos, Permisos y Observación, y un resumen fijo a la derecha.', ventaja: 'Todo a la vista y el botón Grabar siempre visible en el resumen.' },
    { id: 'drawer', name: 'Panel lateral ancho', desc: 'Se abre desde la derecha ocupando el 60% del ancho, con las secciones en una columna.', ventaja: 'No pierdes el contexto del listado mientras registras.' },
    { id: 'modalUnico', name: 'Modal amplio de una sola vista', desc: 'Una ventana sin columna de pasos, con secciones que se pueden plegar.', ventaja: 'Rápido para usuarios frecuentes: pliegas lo que ya completaste.' },
    { id: 'asistentePagina', name: 'Asistente en página completa', desc: 'Los mismos cuatro pasos del asistente, ocupando toda la página.', ventaja: 'Más espacio para cada paso, sin ventanas superpuestas.' },
  ];

  const WIZARD_STEPS = [
    { title: 'Solicitante', desc: 'Elige si el permiso se otorga a un alumno o a una empresa y búscalo.' },
    { title: 'Datos académicos', desc: 'Indica la sede, el periodo y el programa en que se registrará la matrícula.' },
    { title: 'Permisos', desc: 'Marca los permisos que habilitan el registro de la matrícula.' },
    { title: 'Revisión', desc: 'Verifica la información antes de grabar el registro.' },
  ];

  const NOTIFICACIONES = [
    { text: 'DSI-2026II-LCE-I alcanzó el 93% de ocupación.', time: 'Hace 12 min' },
    { text: 'Se asignó docente a la sección ADM-2026II-SJL-II-S02.', time: 'Hace 1 h' },
    { text: 'La promoción DSI-2027I-LCE-I quedó programada.', time: 'Ayer' },
  ];

  const TABS = ['Dashboard', 'Programación', 'Matrícula', 'Descuentos', 'Configuración'];

  return {
    PRODUCTOS, SEDES, ESTADOS, CICLOS, PERIODOS_FORM, CURRICULOS, ESTADO_MOD, DOCENTES, CURSOS, TURNOS, DAYS, PROMOS,
    SEDES_M, DIVISIONES, PERIODOS_M, ALUMNOS, EMPRESAS, CATALOGO, TIPOS_SOLICITANTE, HOY, USER, PERMISOS, VARIANTS,
    WIZARD_STEPS, NOTIFICACIONES, TABS, catName, permNumero,
  };
})();

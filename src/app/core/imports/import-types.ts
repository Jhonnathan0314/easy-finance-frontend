import { ImportTypeKey } from '../../shared/models';

export interface ImportColumn {
  /** Nombre técnico de la columna tal como llega en `values` de cada fila. */
  key: string;
  /** Texto para la persona usuaria. */
  label: string;
  required: boolean;
  description: string;
}

/** Configuración declarativa de un tipo de importación: la pantalla y el servicio se parametrizan con ella. */
export interface ImportTypeConfig {
  key: ImportTypeKey;
  /** Segmento del endpoint: `/accounts/{id}/imports/{path}/...`. */
  path: string;
  label: string;
  title: string;
  description: string;
  /** Si es `true`, el backend exige ser administrador de la cuenta. */
  requiresAdmin: boolean;
  templateFilename: string;
  columns: ImportColumn[];
  notes: string[];
  /** Qué se crea al confirmar (para los textos de resultado). */
  createsLabel: string;
}

const col = (key: string, required: boolean, description: string, label = key): ImportColumn => ({ key, label, required, description });

export const IMPORT_TYPES: readonly ImportTypeConfig[] = [
  {
    key: 'expenses',
    path: 'expenses',
    label: 'Gastos',
    title: 'Importar gastos',
    description: 'Registra gastos en bloque desde un archivo de Excel.',
    requiresAdmin: false,
    templateFilename: 'plantilla-importacion-gastos.xlsx',
    createsLabel: 'gastos',
    columns: [
      col('Fecha', true, 'Fecha del gasto.'),
      col('Descripción', true, 'Descripción del gasto.'),
      col('Monto', true, 'Valor mayor que cero.'),
      col('Categoría', true, 'Debe existir, estar activa y ser de gasto.'),
      col('MedioPago', true, 'Debe existir y estar activo.', 'Medio de pago'),
      col('EstadoPago', true, 'Pendiente, parcial, en bolsillo o pagado.', 'Estado de pago'),
      col('AplicaPagoDeuda', false, 'Indica si la fila es un pago de deuda.', 'Aplica pago de deuda'),
      col('Deuda', false, 'Deuda a la que se aplica el pago.'),
      col('TipoPagoDeuda', false, 'Cuota o abono a capital.', 'Tipo de pago de deuda'),
      col('NotasPagoDeuda', false, 'Notas del pago de deuda.', 'Notas del pago de deuda'),
      col('Participante', false, 'Participante de la cuenta.'),
      col('Estado', false, 'ACTIVE o CANCELLED; vacío = activo.')
    ],
    notes: [
      'La plantilla se genera con las categorías de gasto y los medios de pago activos de esta cuenta.',
      'Si una categoría o un medio de pago no existe, créalo antes en Catálogos.'
    ]
  },
  {
    key: 'incomes',
    path: 'incomes',
    label: 'Ingresos',
    title: 'Importar ingresos',
    description: 'Registra ingresos en bloque desde un archivo de Excel.',
    requiresAdmin: false,
    templateFilename: 'plantilla-importacion-ingresos.xlsx',
    createsLabel: 'ingresos',
    columns: [
      col('Fecha', true, 'Fecha del ingreso.'),
      col('Descripción', true, 'Descripción del ingreso.'),
      col('Categoría', true, 'Debe existir, estar activa y ser de ingreso.'),
      col('Monto', true, 'Valor mayor que cero.'),
      col('Participante', false, 'Participante de la cuenta.'),
      col('Cuenta financiera', false, 'Cuenta financiera de destino.'),
      col('Estado', false, 'ACTIVE o CANCELLED; vacío = activo.'),
      col('Año periodo', false, 'Período asignado (año); va junto con el mes.'),
      col('Mes periodo', false, 'Período asignado (mes); va junto con el año.')
    ],
    notes: [
      'La plantilla se genera con las categorías de ingreso activas de esta cuenta e incluye todas las columnas disponibles (también las opcionales): descárgala para ver el detalle.',
      'Las columnas opcionales pueden dejarse vacías.'
    ]
  },
  {
    key: 'debts',
    path: 'debts',
    label: 'Deudas',
    title: 'Importar deudas',
    description: 'Registra deudas manuales en bloque desde un archivo de Excel.',
    requiresAdmin: false,
    templateFilename: 'plantilla-importacion-deudas.xlsx',
    createsLabel: 'deudas',
    columns: [
      col('Nombre', true, 'Nombre de la deuda.'),
      col('Capital', true, 'Valor total prestado.'),
      col('FechaInicio', true, 'Fecha en que inició la deuda.', 'Fecha de inicio'),
      col('NumeroCuotas', false, 'Debe completarse junto con el valor de la cuota.', 'Número de cuotas'),
      col('ValorCuota', false, 'Debe completarse junto con el número de cuotas.', 'Valor de la cuota'),
      col('SaldoPendiente', false, 'Lo que queda por pagar hoy; si se deja vacío, queda el capital completo.', 'Saldo pendiente'),
      col('Modalidad', false, 'STANDARD o INTEREST_ONLY.'),
      col('TasaInteresMensual', false, 'Tasa de interés mensual (porcentaje).', 'Tasa de interés mensual'),
      col('IncluirEnPresupuesto', false, 'SI o NO.', 'Incluir en presupuesto'),
      col('CategoriaPresupuesto', false, 'Categoría de gasto si se incluye en presupuesto.', 'Categoría de presupuesto')
    ],
    notes: [
      'Solo crea deudas manuales: las derivadas de gastos en cuotas no se pueden importar.',
      'La plantilla puede incluir más columnas opcionales (descripción, vencimiento, notas).'
    ]
  },
  {
    key: 'budgets',
    path: 'budgets/annual',
    label: 'Presupuesto anual',
    title: 'Importar presupuesto anual',
    description: 'Crea los presupuestos y subpresupuestos de un año desde un archivo de Excel.',
    requiresAdmin: true,
    templateFilename: 'plantilla-importacion-presupuesto-anual.xlsx',
    createsLabel: 'presupuestos y subpresupuestos',
    columns: [
      col('Año', true, 'Año del presupuesto.'),
      col('Mes', false, 'Mes del presupuesto; «Todos» o vacío aplica a todo el año.'),
      col('NombrePresupuesto', false, 'Nombre del presupuesto.', 'Presupuesto'),
      col('Categoría', true, 'Debe existir y estar activa.'),
      col('NombreSubpresupuesto', true, 'Nombre del subpresupuesto.', 'Subpresupuesto'),
      col('Valor', true, 'Valor planeado.'),
      col('Participante', false, 'Participante de la cuenta.')
    ],
    notes: ['Si ya existe presupuesto para el año, el sistema te lo indicará al validar.']
  },
  {
    key: 'categories',
    path: 'categories',
    label: 'Categorías',
    title: 'Importar categorías',
    description: 'Crea categorías de gasto e ingreso en bloque desde un archivo de Excel.',
    requiresAdmin: true,
    templateFilename: 'plantilla-importacion-categorias.xlsx',
    createsLabel: 'categorías',
    columns: [col('Nombre', true, 'Nombre de la categoría.'), col('Tipo', true, 'Gasto o Ingreso.'), col('Descripción', false, 'Descripción opcional.'), col('Estado', false, 'ACTIVO o INACTIVO.'), col('CategoriaPadre', false, 'Categoría padre existente.', 'Categoría padre')],
    notes: ['Las categorías con un nombre que ya existe se reportan como posibles duplicados.']
  },
  {
    key: 'payment-methods',
    path: 'payment-methods',
    label: 'Medios de pago',
    title: 'Importar medios de pago',
    description: 'Crea medios de pago en bloque desde un archivo de Excel.',
    requiresAdmin: true,
    templateFilename: 'plantilla-importacion-medios-de-pago.xlsx',
    createsLabel: 'medios de pago',
    columns: [col('Nombre', true, 'Nombre del medio de pago.'), col('Tipo', true, 'Efectivo, cuenta bancaria, tarjeta, etc.'), col('Descripción', false, 'Descripción opcional.'), col('Estado', false, 'ACTIVO o INACTIVO.')],
    notes: ['Los medios de pago con un nombre que ya existe se reportan como posibles duplicados.']
  }
];

export function importTypeConfig(key: ImportTypeKey): ImportTypeConfig {
  return IMPORT_TYPES.find((type) => type.key === key) as ImportTypeConfig;
}

export const MAX_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024;

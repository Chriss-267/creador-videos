// DTE FICTICIOS para las demos de los videos (modo contador): Facturas (01) y Créditos Fiscales (03) con la
// misma forma que emite Greener, ya "sellados" con un sello inventado. Sirven para mostrar la carga de ventas
// y compras de un cliente que factura con otro sistema. Ningún dato es real: NIT, NRC, nombres y sellos son
// inventados, y el ambiente es "00" (pruebas).
import { randomBytes, randomUUID } from 'node:crypto';

const r2 = (n) => Math.round(n * 100) / 100;
const r6 = (n) => Math.round(n * 1e6) / 1e6;

/** Sello de recepción inventado, con la forma del de Hacienda (año + 36 hex en mayúscula). */
export const selloFicticio = () => `2026${randomBytes(18).toString('hex').toUpperCase()}`;

const UNIDADES = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE',
  'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS',
  'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
function menorMil(n) {
  if (n === 0) return '';
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100), resto = n % 100;
  let t = CENTENAS[c];
  if (resto) {
    const txt = resto < 30 ? UNIDADES[resto] : DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ' Y ' + UNIDADES[resto % 10] : '');
    t = (t ? t + ' ' : '') + txt;
  }
  return t;
}
/** Total en letras como lo pide el DTE: "CIENTO VEINTE 50/100 USD". */
export function enLetras(monto) {
  const entero = Math.floor(monto), cent = Math.round((monto - entero) * 100);
  const miles = Math.floor(entero / 1000), resto = entero % 1000;
  let t = miles ? (miles === 1 ? 'MIL' : menorMil(miles) + ' MIL') : '';
  t = [t, menorMil(resto)].filter(Boolean).join(' ') || 'CERO';
  return `${t} ${String(cent).padStart(2, '0')}/100 USD`;
}

const numeroControl = (tipo, correlativo) => `DTE-${tipo}-M001P001-${String(correlativo).padStart(15, '0')}`;
const hora = () => `${String(8 + Math.floor(Math.random() * 10)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`;

function bloqueEmisor(e) {
  return {
    nit: e.nit, nrc: e.nrc, correo: e.correo, nombre: e.nombre, telefono: e.telefono,
    direccion: { municipio: '23', complemento: e.direccion, departamento: '06' },
    codEstable: 'M001', codActividad: e.codActividad, codEstableMH: 'M001', codPuntoVenta: 'P001',
    descActividad: e.descActividad, codPuntoVentaMH: 'P001', nombreComercial: e.nombreComercial ?? null, tipoEstablecimiento: '02',
  };
}
const identificacion = (tipo, version, correlativo, fecha) => ({
  fecEmi: fecha, horEmi: hora(), tipoDte: tipo, version, ambiente: '00', tipoModelo: 1, tipoMoneda: 'USD', motivoContin: null,
  numeroControl: numeroControl(tipo, correlativo), tipoOperacion: 1, codigoGeneracion: randomUUID().toUpperCase(), tipoContingencia: null,
});
const extension = { docuRecibe: null, nombRecibe: null, docuEntrega: null, nombEntrega: null, observaciones: null, placaVehiculo: null };

/**
 * FACTURA (01) a consumidor final: el precio de cada línea va CON IVA y el IVA se informa por línea (`ivaItem`).
 * `lineas` = [{ descripcion, cantidad, precio }] con precio unitario con IVA.
 */
export function factura({ emisor, correlativo, fecha, lineas, receptor = null }) {
  const cuerpo = lineas.map((l, i) => {
    const venta = r2(l.cantidad * l.precio);
    return {
      psv: 0, codigo: l.codigo ?? null, ivaItem: r6(venta - venta / 1.13), numItem: i + 1, cantidad: l.cantidad, tipoItem: 1, tributos: null,
      noGravado: 0, precioUni: l.precio, uniMedida: 59, codTributo: null, montoDescu: 0, ventaNoSuj: 0, descripcion: l.descripcion,
      ventaExenta: 0, ventaGravada: venta, numeroDocumento: null,
    };
  });
  const total = r2(cuerpo.reduce((a, c) => a + c.ventaGravada, 0));
  return {
    emisor: bloqueEmisor(emisor),
    resumen: {
      pagos: [{ codigo: '01', plazo: null, periodo: null, montoPago: total, referencia: null }], ivaRete1: 0, subTotal: total,
      // La parte de IVA que viene DENTRO del gravado, como en una factura real (solo informativa).
      totalIva: r2(total - total / 1.13), tributos: null, reteRenta: 0, descuNoSuj: 0, saldoFavor: 0, totalDescu: 0, totalNoSuj: 0,
      totalPagar: total, descuExenta: 0, totalExenta: 0, totalLetras: enLetras(total), descuGravada: 0, totalGravada: total,
      subTotalVentas: total, totalNoGravado: 0, condicionOperacion: 1, numPagoElectronico: null, montoTotalOperacion: total, porcentajeDescuento: 0,
    },
    apendice: null,
    receptor: receptor ?? { nrc: null, correo: null, nombre: 'Consumidor final', telefono: null, direccion: null, codActividad: null, numDocumento: null, descActividad: null, tipoDocumento: null },
    extension, ventaTercero: null, selloRecibido: selloFicticio(),
    identificacion: identificacion('01', 1, correlativo, fecha),
    cuerpoDocumento: cuerpo, otrosDocumentos: null, documentoRelacionado: null,
  };
}

/**
 * CRÉDITO FISCAL (03): el precio va SIN IVA y el IVA sale en `resumen.tributos` (código 20). Si el receptor
 * es gran contribuyente (`retiene`) y la operación gravada llega a $100, se le retiene el 1%.
 */
export function ccf({ emisor, receptor, correlativo, fecha, lineas, credito = false }) {
  const cuerpo = lineas.map((l, i) => ({
    psv: 0, codigo: l.codigo ?? null, numItem: i + 1, cantidad: l.cantidad, tipoItem: 1, tributos: ['20'], noGravado: 0,
    precioUni: l.precio, uniMedida: 59, codTributo: null, montoDescu: 0, ventaNoSuj: 0, descripcion: l.descripcion,
    ventaExenta: 0, ventaGravada: r2(l.cantidad * l.precio), numeroDocumento: null,
  }));
  const gravada = r2(cuerpo.reduce((a, c) => a + c.ventaGravada, 0));
  const iva = r2(gravada * 0.13);
  const rete = receptor.retiene && gravada >= 100 ? r2(gravada * 0.01) : 0;
  const total = r2(gravada + iva);
  return {
    emisor: bloqueEmisor(emisor),
    resumen: {
      pagos: credito ? [{ codigo: '13', plazo: '01', periodo: 30, montoPago: r2(total - rete), referencia: null }] : [{ codigo: '01', plazo: null, periodo: null, montoPago: r2(total - rete), referencia: null }],
      ivaRete1: rete, subTotal: gravada, tributos: [{ valor: iva, codigo: '20', descripcion: 'Impuesto al Valor Agregado 13%' }],
      ivaPerci1: 0, reteRenta: 0, descuNoSuj: 0, saldoFavor: 0, totalDescu: 0, totalNoSuj: 0, totalPagar: r2(total - rete),
      descuExenta: 0, totalExenta: 0, totalLetras: enLetras(r2(total - rete)), descuGravada: 0, totalGravada: gravada,
      subTotalVentas: gravada, totalNoGravado: 0, condicionOperacion: credito ? 2 : 1, numPagoElectronico: null,
      montoTotalOperacion: total, porcentajeDescuento: 0,
    },
    apendice: null,
    receptor: {
      nit: receptor.nit, nrc: receptor.nrc, correo: receptor.correo, nombre: receptor.nombre, telefono: receptor.telefono ?? null,
      direccion: { municipio: '23', complemento: receptor.direccion, departamento: '06' },
      codActividad: receptor.codActividad, descActividad: receptor.descActividad, nombreComercial: receptor.nombreComercial ?? null,
    },
    extension, ventaTercero: null, selloRecibido: selloFicticio(),
    identificacion: identificacion('03', 3, correlativo, fecha),
    cuerpoDocumento: cuerpo, otrosDocumentos: null, documentoRelacionado: null,
  };
}

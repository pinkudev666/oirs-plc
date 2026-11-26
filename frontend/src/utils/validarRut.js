// Valida un RUT chileno en tiempo real usando el algoritmo de Módulo 11
export function validarRut(rut) {
  if (!rut || typeof rut !== 'string') return false;

  // Limpia puntos, guion y espacios, y pasa a mayúsculas por si termina en 'K'
  const limpio = rut.replace(/\./g, '').replace(/-/g, '').trim().toUpperCase();
  if (limpio.length < 2) return false;

  const cuerpo = limpio.slice(0, -1);
  const dvIngresado = limpio.slice(-1);

  // Verifica que el cuerpo contenga solo dígitos
  if (!/^\d+$/.test(cuerpo)) return false;

  let suma = 0;
  let multiplicador = 2;

  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpo[i], 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  let dvEsperado = '';
  if (resto === 11) dvEsperado = '0';
  else if (resto === 10) dvEsperado = 'K';
  else dvEsperado = String(resto);

  return dvIngresado === dvEsperado;
}
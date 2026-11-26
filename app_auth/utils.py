# Valida un RUT chileno usando el algoritmo oficial de Módulo 11
def validar_rut(rut: str) -> bool:
    if not rut or not isinstance(rut, str):
        return False

    # Limpia puntos, espacios, guion y pasa a mayúsculas (para la 'K')
    rut_limpio = rut.replace('.', '').replace('-', '').strip().upper()

    # Un RUT válido tiene al menos 2 caracteres (cuerpo + dígito verificador)
    if len(rut_limpio) < 2:
        return False

    cuerpo = rut_limpio[:-1]  # Todos los dígitos menos el último
    dv_ingresado = rut_limpio[-1]  # Último carácter (dígito verificador)

    # Verifica que el cuerpo contenga solo números
    if not cuerpo.isdigit():
        return False

    # Cálculo de Módulo 11 recorriendo el cuerpo de derecha a izquierda
    suma = 0
    multiplicador = 2

    for digito in reversed(cuerpo):
        suma += int(digito) * multiplicador
        multiplicador += 1
        # La serie de multiplicadores reinicia en 2 después del 7
        if multiplicador > 7:
            multiplicador = 2

    resto = 11 - (suma % 11)

    if resto == 11:
        dv_esperado = '0'
    elif resto == 10:
        dv_esperado = 'K'
    else:
        dv_esperado = str(resto)

    # Retorna True si coincide el dígito verificador, False si es inválido
    return dv_ingresado == dv_esperado
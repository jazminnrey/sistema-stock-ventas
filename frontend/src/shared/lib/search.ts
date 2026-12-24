/** Sin mayúsculas ni acentos: "sofia" encuentra "Sofía". */
export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Cómo suena un nombre: "Karina" y "Carina", "Cinthia" y "Sintia" o "Vanesa" y "Banessa" quedan iguales. */
const sound = (s: string) =>
  plain(s)
    .replace(/ch/g, '#')
    .replace(/h/g, '')
    .replace(/qu(?=[ei])|q/g, 'k')
    .replace(/c(?=[ei])|z/g, 's')
    .replace(/c/g, 'k')
    .replace(/v/g, 'b')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')

/**
 * Busca palabra por palabra, en cualquier orden: "cari alamo" y "karina alamo" encuentran "Carina Álamo".
 * El nombre también se compara por cómo suena; lo demás (teléfono, prenda, número), solo por cómo se escribe.
 */
export function matchesSearch(
  search: string,
  name: string,
  others: (string | null | undefined)[] = [],
) {
  const written = plain([name, ...others].join(' '))
  const spoken = sound(name)
  return plain(search)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => {
      const heard = sound(word)
      return written.includes(word) || (heard !== '' && spoken.includes(heard))
    })
}

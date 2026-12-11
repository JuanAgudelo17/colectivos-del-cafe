// Conductor, propietario o las dos cosas (conductor que también es dueño).
export const TIPOS = [
  { valor: 'conductor', texto: 'Conductor', ayuda: 'Maneja una buseta', rol: 'conductor', tambienPropietario: false },
  { valor: 'propietario', texto: 'Propietario', ayuda: 'Dueño de una o varias', rol: 'propietario', tambienPropietario: false },
  { valor: 'ambos', texto: 'Conductor y dueño', ayuda: 'Maneja una y es dueño', rol: 'conductor', tambienPropietario: true },
];
export const tipoDe = (u) => (u.rol === 'propietario' ? 'propietario' : u.tambienPropietario ? 'ambos' : 'conductor');

/**
 * Decide si una pregunta debe mostrar el acceso a documentación de apoyo.
 * Reglas:
 *  - Solo aparece si hay fragmentos verificados+autorizados, o si la pregunta
 *    declara material pendiente (needs_material), o si trae un almanaque inline.
 *  - Las preguntas sin relación documental no muestran ningún acceso.
 */
export function getQuestionDocumentationState(question = {}) {
  const hasVerifiedDocs = question._hasVerifiedDocuments === true;
  const hasMaterialRequest = Boolean(question.needs_material);
  const hasAlmanacInline = question.reference_data?.type === 'almanac';
  const visible = hasVerifiedDocs || hasMaterialRequest || hasAlmanacInline;
  return {
    visible,
    hasVerifiedDocs,
    hasMaterialRequest,
    hasAlmanacInline,
    hint: hasVerifiedDocs
      ? 'Consulta las páginas originales necesarias para este ejercicio.'
      : 'Documentación pendiente de verificar o de autorización de derechos.',
    buttonLabel: hasVerifiedDocs
      ? '📖 Consultar documentación'
      : '📖 Ver estado de la documentación',
  };
}

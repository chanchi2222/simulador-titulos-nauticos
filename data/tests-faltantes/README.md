# Plan de Extracción de Tests Faltantes

**Generado:** 2026-06-11T20:27:16.373Z
**Tests a extraer:** 62
**Preguntas estimadas:** 2790

---

## Proceso de Extracción

### Opción A: Extracción Manual (Tú)

Para cada test en `work-plan.json`:

1. Abre el PDF de enunciados
2. Busca la sección "PER - Test 03" o "PER - Test 04"
3. Copia las 45 preguntas con sus opciones
4. Abre la hoja de respuestas (.jpg)
5. Anota la respuesta correcta de cada pregunta
6. Crea el JSON con este formato:

```json
{
  "exam": {
    "title": "PER Madrid Abril 2026 - Modelo C",
    "region": "Madrid",
    "year": 2026,
    "month": "Abril",
    "license_type": "PER"
  },
  "questions": [
    {
      "question_order": 1,
      "question_text": "Pregunta aquí",
      "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "correct_index": 0,
      "module": "Tecnología naval",
      "license_type": "PER"
    }
  ]
}
```

---

### Opción B: Extracción con Claude Code (Yo)

Puedes pedirme que lea los PDFs uno por uno:

```
Lee el PDF: admin-scripts/examenes madrid/MADRID/2026/enunciados_examenes_convocatoria_abril_2026.pdf
Extrae el Test 03 de PER (45 preguntas)
Usa las respuestas de: patron_embarcaciones_recreo_madrid_abril_2026_test_03.jpg
Genera el JSON
```

---

### Opción C: Extracción con Claude API (Automatizada)

Requiere API key y costo de ~$20-40 USD:

```bash
npm install @anthropic-ai/sdk
node extract-with-api.js
```

---

## Progreso

Total: 62 tests

1. [ ] PER Madrid Abril 2026 - Modelo C
2. [ ] PER Madrid Abril 2026 - Modelo D
3. [ ] PER Madrid Abril 2025 - Modelo C
4. [ ] PER Madrid Junio 2025 - Modelo C
5. [ ] PER Madrid Noviembre 2025 - Modelo C
6. [ ] PER Madrid Abril 2025 - Modelo D
7. [ ] PER Madrid Junio 2025 - Modelo D
8. [ ] PER Madrid Noviembre 2025 - Modelo D
9. [ ] PER Madrid Abril 2024 - Modelo C
10. [ ] PER Madrid Junio 2024 - Modelo C
11. [ ] PER Madrid Noviembre 2024 - Modelo C
12. [ ] PER Madrid Abril 2024 - Modelo D
13. [ ] PER Madrid Junio 2024 - Modelo D
14. [ ] PER Madrid Noviembre 2024 - Modelo D
15. [ ] PER Madrid Abril 2023 - Modelo C
16. [ ] PER Madrid Junio 2023 - Modelo C
17. [ ] PER Madrid Noviembre 2023 - Modelo C
18. [ ] PER Madrid Abril 2023 - Modelo D
19. [ ] PER Madrid Junio 2023 - Modelo D
20. [ ] PER Madrid Noviembre 2023 - Modelo D
21. [ ] PER Madrid Abril 2022 - Modelo C
22. [ ] PER Madrid Diciembre 2022 - Modelo C
23. [ ] PER Madrid Junio 2022 - Modelo C
24. [ ] PER Madrid Abril 2022 - Modelo D
25. [ ] PER Madrid Diciembre 2022 - Modelo D
26. [ ] PER Madrid Junio 2022 - Modelo D
27. [ ] PER Madrid Octubre 2022 - Modelo D
28. [ ] PER Madrid Abril 2021 - Modelo C
29. [ ] PER Madrid Julio 2021 - Modelo C
30. [ ] PER Madrid Octubre 2021 - Modelo C
31. [ ] PER Madrid Abril 2021 - Modelo D
32. [ ] PER Madrid Febrero 2021 - Modelo D
33. [ ] PER Madrid Julio 2021 - Modelo D
34. [ ] PER Madrid Diciembre 2020 - Modelo D
35. [ ] PER Madrid Diciembre 2019 - Modelo C
36. [ ] PER Madrid Junio 2019 - Modelo C
37. [ ] PER Madrid Abril 2019 - Modelo D
38. [ ] PER Madrid Junio 2019 - Modelo D
39. [ ] PER Madrid Octubre 2019 - Modelo D
40. [ ] PER Madrid Abril 2018 - Modelo C
41. [ ] PER Madrid Abril 2018 - Modelo C
42. [ ] PER Madrid Diciembre 2018 - Modelo C
43. [ ] PER Madrid Junio 2018 - Modelo C
44. [ ] PER Madrid Octubre 2018 - Modelo C
45. [ ] PER Madrid Abril 2018 - Modelo D
46. [ ] PER Madrid Diciembre 2018 - Modelo D
47. [ ] PER Madrid Junio 2018 - Modelo D
48. [ ] PER Madrid Octubre 2018 - Modelo D
49. [ ] PER Madrid Diciembre 2017 - Modelo C
50. [ ] PER Madrid Junio 2017 - Modelo C
51. [ ] PER Madrid Marzo 2017 - Modelo C
52. [ ] PER Madrid Octubre 2017 - Modelo C
53. [ ] PER Madrid Diciembre 2017 - Modelo D
54. [ ] PER Madrid Junio 2017 - Modelo D
55. [ ] PER Madrid Marzo 2017 - Modelo D
56. [ ] PER Madrid Octubre 2017 - Modelo D
57. [ ] PER Madrid Abril 2016 - Modelo C
58. [ ] PER Madrid Junio 2016 - Modelo C
59. [ ] PER Madrid Noviembre 2016 - Modelo C
60. [ ] PER Madrid Abril 2016 - Modelo D
61. [ ] PER Madrid Junio 2016 - Modelo D
62. [ ] PER Madrid Noviembre 2016 - Modelo D

---

## Archivos Generados

Después de extraer, los JSON irán en:
`data/tests-faltantes/`

Luego usar:
```bash
node import-missing-tests.js
```

Para importar a Supabase.

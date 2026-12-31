# Instrucciones de trabajo

Reglas permanentes de Easy Finance para asistentes de código (Claude Code y Codex).

- Resolver exclusivamente el requerimiento solicitado, sin ampliar su alcance.
- Priorizar simplicidad, buenas prácticas, seguridad, mantenibilidad y reutilización; evitar sobreingeniería, abstracciones prematuras, refactorizaciones injustificadas y funcionalidades no solicitadas.
- Respetar la arquitectura, estructura, convenciones, componentes y estilos existentes de este repositorio.
- Mantener la documentación actualizada en su estructura definitiva (índice: `docs/README.md`): modificar los documentos existentes y evitar duplicidades.
- Defectos o mejoras ajenos a la petición: documentarlos en la lista única de pendientes de Easy Finance (`docs/PENDIENTES.md` del repositorio `easy-finance-backend`) y no implementarlos sin autorización.
- No acumular archivos temporales, informes de implementación, capturas, evidencias históricas, laboratorios ni worktrees innecesarios; limpiar los recursos temporales propios al terminar. Conservar respaldos, auditoría, configuraciones necesarias y pruebas reutilizables.
- Pruebas proporcionales al cambio, sin debilitar aserciones ni repetir validaciones ajenas al alcance.
- El Docker Compose operativo único vive en `easy-finance-backend`; no crear otro aquí ni recrear servicios que no requieren cambios.
- No exponer secretos, credenciales ni datos financieros privados.

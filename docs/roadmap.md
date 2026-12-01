# Fases

Trabajar en orden según [los prompts por fase](02_PROMPTS_POR_FASES.md). Cada paso requiere pruebas y una revisión de los criterios de aceptación.

| Fase | Entrega                                                     | Criterio principal                                                                 |
| ---- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 0    | Monorepo, arquitectura, esquema inicial, login y panel base | Instalación, migraciones, web/API y humo verificables.                             |
| 1    | Usuarios, permisos, catálogos, tasas y auditoría            | Acciones y datos visibles según rol, catálogos editables y cambios trazados.       |
| 2    | Compras, recepción y stock por variante                     | Compra Legend de 15 pares por USD 307, lotes FIFO y alertas por talla.             |
| 3    | POS, pagos y utilidad                                       | Cobro mixto, venta atómica y asignación FIFO frente a concurrencia.                |
| 4    | Apartados, entregas, cambios y devoluciones                 | Reserva, anticipo aplicado una vez y rectificaciones conciliadas.                  |
| 5    | Finanzas                                                    | Cuentas, gastos, transferencias y reporte diario que concilian con operaciones.    |
| 6    | Dashboard, reportes y PDF                                   | Métricas por fecha y exportación de catálogo con datos públicos.                   |
| 7    | Pruebas end-to-end, operación y despliegue                  | Flujos completos probados, seguridad operativa y backup/restauración documentados. |

## Resultado de la Fase 0

- Instalación verificada con Node.js 24.22.3 y pnpm 12.23.0, incluida la repetición con el lockfile congelado. Pasaron `pnpm lint`, `pnpm format:check`, `pnpm typecheck` y `pnpm build`.
- `pnpm db:validate` pasó. `pnpm db:migrate` aplicó la migración inicial en dos bases temporales PostgreSQL 17.12. La segunda ejecución en la base de desarrollo encontró el esquema al día.
- Pasaron 7 pruebas de humo con `pnpm test` y 3 de integración con el script `test:integration` de la API.
- `pnpm dev` levantó la web y la API. Por HTTP se verificaron `/login`, `/dashboard`, el estado de PostgreSQL y, a través del proxy de Vite, inicio de sesión, perfil y revocación al salir.
- `docker compose config --quiet` validó Compose. Docker Desktop no expuso su motor y la ejecución se comprobó con PostgreSQL nativo temporal. La revisión visual queda pendiente porque el acceso al navegador no se pudo completar.

## Resultado de la Fase 1

- Se agregaron cinco roles con permisos por acción, gestión de personal, cambio obligatorio de contraseña temporal y revocación de sesiones. La configuración de acceso a costos y utilidad queda disponible para los módulos que incorporen esos datos.
- La web ofrece marcas, modelos, variantes de tallas 28–44, clientes, proveedores, ajustes de tienda, monedas, cuentas y tasas. La auditoría registra los cambios junto con quien los realizó. Las correcciones de tasa conservan y enlazan la versión previa.
- `pnpm db:migrate` funcionó en una base nueva y en una copia de la Fase 0 con PostgreSQL 17.12. El administrador existente conservó sus credenciales y recibió los permisos del rol. Se verificaron por HTTP 13 rutas web y las consultas de datos maestros mediante el proxy de Vite.
- Pasaron `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm build` y `pnpm db:validate`. Pasaron 13 pruebas unitarias y de humo con `pnpm test` y 10 de integración con `pnpm test:integration`.
- La revisión visual quedó pendiente porque el navegador integrado no estaba disponible.

## Resultado de la Fase 2

- Compras incluye borrador, matriz de tallas 28–44, vista previa con flete y tasa, recepción, pagos a proveedores, cuentas por pagar y anulación trazable. Inventario muestra físico, reservado y disponible, alertas por talla y ajustes auditados.
- Legend produjo 15 pares en tres lotes con 1.228.000 COP y USD 307 a 4.000 COP por USD. Los costos unitarios fueron USD 20, USD 20 y USD 21. La confirmación simultánea creó una única recepción. La recompra reutilizó el modelo y sus variantes, y una corrección de tasa conservó los importes previos.
- La migración se aplicó a una base PostgreSQL 17.12 nueva y a una copia de la Fase 1. Por HTTP se comprobaron cinco rutas de la web y el flujo Legend desde el borrador hasta el pago completo, además de un ajuste de entrada.
- Pasaron 16 pruebas de humo y unitarias y 13 de integración. También pasaron lint, formato, verificación de tipos, compilación y validación del esquema Prisma.
- La revisión visual en navegador quedó pendiente porque el acceso al navegador integrado no estaba disponible.

## Resultado de la Fase 3

- El POS permite vender tallas con stock disponible, crear un cliente desde el carrito y guardar descuentos y cobros en USD, COP, VES y USDT. El historial ofrece filtros, detalle y un comprobante imprimible o descargable.
- Una venta de dos pares cobró 80.000 COP y 2.728 VES por USD 88,20 después de descuentos. El costo FIFO fue de USD 42 y la utilidad bruta de USD 46,20. Las peticiones repetidas devolvieron el mismo comprobante y dos compras concurrentes por la última unidad disponible dejaron intacta la unidad reservada.
- La migración se aplicó en PostgreSQL 17.12 tanto en una base nueva como en una copia de la Fase 2. Pasaron 20 pruebas unitarias y de humo y 17 de integración.
- Se verificaron cinco rutas web y una venta completa con reintento, historial y salida de stock a través del proxy de Vite en la base actualizada. La revisión visual quedó pendiente por indisponibilidad del navegador integrado.

## Resultado de la Fase 4

- Apartados reserva tallas, conserva el precio, acepta abonos multimoneda y registra una sola venta al entregar. En el caso USDT y COP se aplicaron USD 10 y USD 40 al comprobante y se registraron dos entradas de caja en total. La cancelación y el cierre por vencimiento liberaron las tallas con las políticas de reembolso y retención verificadas.
- La devolución parcial recuperó el costo del lote original cuando el par volvió al inventario. La devolución del par defectuoso conservó su costo y el reembolso concurrente solo se registró una vez. Los cambios de talla cobraron o devolvieron la diferencia según el precio del reemplazo.
- La migración se aplicó a una base PostgreSQL 17.12 nueva y a una copia de la Fase 3. Por HTTP se verificaron nueve rutas web y el ciclo de reserva, entrega, devolución y reingreso mediante el proxy de Vite.
- Pasaron 22 pruebas unitarias y de humo y 22 de integración. Pasaron lint, formato, verificación de tipos, compilación y validación de Prisma. La revisión visual quedó pendiente por indisponibilidad del navegador integrado.

## Resultado de la Fase 5

- Finanzas reúne movimientos de ventas, apartados, compras y devoluciones. Muestra saldos históricos por cuenta, cuentas por cobrar y pagar, gastos por categoría, rentabilidad y un reporte diario que se puede consultar e imprimir con la caja abierta.
- En la prueba de conciliación se reconocieron USD 100 de ventas netas, USD 40 de costo FIFO, USD 12 de gastos y USD 48 de utilidad neta estimada. El flujo operativo fue de USD 71. La transferencia redujo en USD 0,50 el valor histórico de los saldos consolidados.
- La migración se aplicó a una base PostgreSQL 17.12 nueva y a una copia de la Fase 4. Se verificaron por HTTP quince rutas web, saldos, deudas, reporte diario, transferencia idempotente y reverso.
- Pasaron 25 pruebas unitarias y de humo y 25 de integración. Pasaron lint, formato, verificación de tipos, compilación y validación de Prisma. El adaptador emitió un aviso de compatibilidad futura con `pg` 9 durante las pruebas. La revisión visual quedó pendiente por indisponibilidad del navegador integrado.

## Resultado de la Fase 6

- **Inicio** y **Reportes** consultan ventas, caja, inventario, compras, apartados y devoluciones en la zona horaria de la tienda. Incluyen comparación con el período anterior, series por día, semana o mes, alertas por talla y modelos agotados. Los reportes se descargan en CSV, XLSX y PDF según los permisos.
- En el caso de prueba, dos ventas con cobros separados y una devolución produjeron USD 120 de ventas netas, USD 44 de costo FIFO y USD 76 de utilidad bruta. La cuenta COP recibió 200.000 COP, equivalentes a USD 50. Se comprobaron alertas en las tallas 39 y 40, un modelo agotado y una jornada de 23 horas durante el cambio de hora.
- La migración se aplicó en una base PostgreSQL 17.12 nueva y en una copia de la Fase 5. Se comprobaron por HTTP las tres rutas web, las seis secciones, los tres formatos y una descarga histórica idéntica al catálogo que se guardó. Se revisaron los PDF generados, incluido un catálogo de cuatro páginas sin imágenes.
- Pasaron 28 pruebas unitarias y de humo y 29 de integración. Pasaron lint, formato, verificación de tipos, compilación y validación de Prisma. La integración mantiene el aviso de compatibilidad futura del adaptador con `pg` 9. La revisión visual de la web queda pendiente por indisponibilidad del navegador integrado.

## Verificación de la Fase 7

- Pasaron las dos pruebas de Playwright con Edge. El flujo combina navegador y API para recorrer compra COP, recepción idempotente, POS con COP y VES, apartado con USDT y COP, entrega, devolución, gasto, reportes y catálogo PDF. Conciliaron USD 95 de ventas netas, USD 41 de costo, USD 42 de utilidad neta estimada y USD 73 de flujo de caja. Se comprobó la descarga CSV con el nombre de la API y el alcance de datos y permisos de un vendedor.
- A 360 px se probaron el menú por teclado, el foco del enlace de salto, la matriz de tallas y las rutas principales sin desbordamiento horizontal. Se revisaron capturas de Inicio y la matriz. Se corrigieron los nombres accesibles del menú y selectores de compras y POS.
- Se aplicaron las siete migraciones en dos bases dedicadas de PostgreSQL 17.12. `pnpm test` pasó 28 pruebas unitarias y de humo, y `pnpm test:integration` pasó 29 pruebas. Pasaron `pnpm lint`, `pnpm build`, `pnpm db:validate` y la validación de Docker Compose con `.env.example`. Prettier pasó sobre los archivos del repositorio. El chequeo desde `.` encontró un directorio inaccesible de herramientas locales dentro de `.local/phase6-pdf`.
- En la API local con configuración de producción se comprobó la cookie `Secure`, `HttpOnly` y `SameSite=Lax`, el rechazo de una mutación sin el origen configurado, el acceso anónimo denegado y la revocación al cerrar sesión. Los registros observados excluyeron la contraseña y la cookie. Se mantiene el aviso de compatibilidad futura del adaptador con `pg` 9.
- Se documentaron el [despliegue y la recuperación](operations.md), la [operación diaria](operator.md) y la preparación de la base de Playwright en el [README](../README.md). El 24 de noviembre de 2026 se generó un respaldo lógico con `pg_dump` 17.12, se verificó su SHA-256 y se restauró en una base vacía de QA con `pg_restore` 17.12. Coincidieron los datos de 39 tablas, 4 secuencias y las 7 migraciones. El respaldo contiene 6 ventas, 18 saldos de variantes y 23 movimientos monetarios.
- A través de un proxy HTTPS local con certificado de prueba se comprobaron la salud de la API, el acceso y la revocación de sesión en la base restaurada. Coincidieron un comprobante de USD 90, el inventario de las tallas 38 a 40, el reporte diario con USD 285 en ventas netas, USD 138 de utilidad neta estimada y USD 201 de flujo de caja, y el PDF histórico byte por byte. Después de la comparación se revocaron las 15 sesiones históricas de la copia restaurada.
- La web migró a PrimeVue 4.5.5, Aura 2.0.3 y PrimeIcons 7.0.0 con licencia MIT. La compilación funciona sin una clave de PrimeUI y Edge cargó la interfaz sin mostrar el aviso de licencia. [Licencia y mantenimiento de PrimeVue](https://github.com/primefaces/primevue)
- Se validó la configuración con Caddy 2.11.9 y se sirvió la aplicación compilada desde un único origen HTTPS de QA. Se comprobaron la redirección 308, la carga directa de Reportes, los recursos JS y CSS, la caché y el reenvío a la API. En Edge pasaron el inicio y cierre de sesión con cookie segura y la descarga de un CSV. El certificado de QA se verificó con la CA local. Queda ejecutar la comprobación con el dominio y el servidor de despliegue. [Caddyfile](../deploy/Caddyfile)
- Después de la migración de PrimeVue se repitieron las 28 pruebas unitarias y de humo, las 29 de integración en PostgreSQL y las 2 de Playwright en Edge, todas aprobadas. Pasaron `pnpm lint` y `pnpm build`. Vite avisó que el archivo JavaScript inicial tiene 549 kB minificados y 143 kB comprimidos con gzip.
- El Chromium empaquetado por Playwright no estaba instalado en el entorno de QA. Se usó `PLAYWRIGHT_CHANNEL=msedge` y se detuvieron los dos servidores locales de prueba manualmente porque el cierre de Playwright quedó esperando en Windows.

## Acceso con usuario y contraseña

- El formulario de entrada usa el nombre de usuario y la contraseña. La marca y el texto del panel de entrada usan blanco. **Usuarios y roles** permite buscar, crear y editar por nombre de usuario. Los cambios de usuario revocan las sesiones de la cuenta.
- La octava migración se aplicó a dos bases vacías y a una copia de QA con 21 cuentas. Se verificaron los prefijos repetidos e inválidos, la unicidad y la conservación de los datos previos de usuarios y sesiones y del conteo de ventas. Prisma no detectó diferencias de esquema.
- Pasaron `pnpm lint`, `pnpm build`, `pnpm db:validate`, 28 pruebas unitarias y de humo, 30 de integración y las dos pruebas en Edge. El navegador comprobó el acceso por usuario y los dos acentos blancos en escritorio y a 360 px.
- El acceso muestra el logotipo de OM Store del JPG de la tienda. En Edge se verificó la carga del logo y el ajuste del formulario a 1366 y 360 px. Pasaron `pnpm lint`, `pnpm test` con 28 pruebas y `pnpm build`.
- El favicon usa el icono premium de OM ERP en PNG de 64 × 64 px con transparencia exterior. Edge solicitó y decodificó el icono y se comprobaron las esquinas transparentes. Pasaron `pnpm lint`, las 28 pruebas de `pnpm test` y `pnpm build`.
- El acceso combina un fondo abstracto azul con el formulario adaptable de OM ERP. En Edge se revisaron las vistas a 1680 y 360 px, el foco en los campos inválidos y la preferencia de movimiento reducido. Pasaron `pnpm lint`, las 28 pruebas de `pnpm test`, `pnpm build` y la prueba móvil de Playwright, que incluye el control de contraseña por teclado.
- Mi cuenta permite cambiar a una contraseña de al menos 6 caracteres. Pasaron lint, compilación, 28 pruebas unitarias y de humo y 30 de integración. La prueba de cambio de contraseña rechazó 5 caracteres y comprobó el inicio de sesión con 6 y la revocación de la sesión anterior.
- El acceso usa una paleta oscura de grafito y azul acero, el logo de OM Store y campos reutilizables. En Edge se revisaron las vistas a 1672 y 360 px. La prueba de acceso con PostgreSQL de QA verificó el foco de los errores, la carga, el rechazo de una clave incorrecta, la visibilidad de la clave por teclado y el inicio y cierre de sesión. Pasaron TypeScript, `pnpm lint`, las 28 pruebas de `pnpm test` y `pnpm build`.
- El editor de la ficha propia abre el formulario de cambio de contraseña de Mi cuenta. En la ficha de otra persona se puede asignar una contraseña temporal. En Edge y PostgreSQL de QA se verificaron el cambio de clave del superusuario, el regreso al inicio de sesión, el acceso con la nueva contraseña y el estado de cambio pendiente de la cuenta restablecida. Pasaron `pnpm lint`, las 28 pruebas de `pnpm test` y `pnpm build`.
- Las contraseñas temporales requieren 8 caracteres al crear cuentas y restablecer el acceso. Pasaron lint, compilación y 29 pruebas unitarias y de humo. En Edge con PostgreSQL de QA se comprobó el guardado de una contraseña temporal de 8 caracteres y el estado de cambio pendiente.
- El rediseño de acceso integra el logotipo original de OM Store con curvas SVG y un formulario compacto. Mantiene los dos paneles por encima de 860 px y muestra el logotipo sobre los campos hasta ese ancho. Los campos nativos aceptan el autorrelleno del navegador y reservan una línea para los errores de validación.
- Pasaron TypeScript, lint, compilación, 28 pruebas unitarias y de humo, 31 de integración y las 5 de Playwright en Edge. Se revisaron capturas de 1672, 1024 y 360 px y se comprobó el ajuste a 320 px y en una ventana de 360 × 430 px. La prueba de acceso cubre el teclado, la carga, una clave rechazada, el autorrelleno simulado y el cierre de sesión. El texto del botón conserva un contraste de 4,64:1 al pasar el puntero.

## Interfaz del panel de OM ERP

- El menú agrupa los enlaces en Operación, Contactos, Finanzas y reportes, y Administración según los permisos de la sesión. La cabecera usa la marca de OM ERP y muestra el módulo y la sección actuales en escritorio. Mi cuenta y Cerrar sesión permanecen al pie del menú.
- Inicio y Reportes usan una jerarquía común para los indicadores, filtros y gráficos. Los formularios y las tablas comparten estilos adaptables, y las regiones de tabla con desplazamiento se pueden enfocar con el teclado.
- Pasaron `pnpm lint`, las 28 pruebas de `pnpm test` y `pnpm build`. En PostgreSQL 17.12 de QA pasaron las pruebas de Edge de operaciones y permisos del vendedor, y de navegación por teclado y pantallas a 360 px. Se revisaron el panel y el inventario a 1440 px y el panel y su menú a 360 px. La prueba móvil se volvió a ejecutar de forma aislada después de un tiempo de espera de la API local.
- Los filtros de Apartados, Ventas y Devoluciones usan etiquetas separadas y controles de altura uniforme. Se revisó Apartados a 360 y 1440 px en Edge y se verificó el envío de búsqueda, estado y vencimiento. Pasaron lint, las 28 pruebas de `pnpm test`, la compilación y la prueba móvil.
- Inventario abre la recepción de compras desde **Agregar existencia**. La pestaña **Tallas y SKU** identifica el catálogo por talla. En Edge a 360 px se probó crear una marca y un modelo, confirmar la recepción y verificar 2 pares en talla 38 y 1 en talla 39. Pasaron lint, las 28 pruebas de `pnpm test` y la compilación.
- Existencias usa cuatro columnas. El detalle del producto reúne los saldos, los costos sujetos a permisos y los movimientos. En Edge a 360 px se comprobó la tabla sin desplazamiento horizontal y se abrió el movimiento de recepción desde el detalle.
- Reportes prioriza hasta cuatro indicadores por sección. **Ver desglose** reúne las comparaciones, las tablas y las notas del informe. En Edge a 360 px se verificó la vista de Ventas y la apertura y el cierre del desglose con el teclado. Pasaron lint, las 28 pruebas de `pnpm test` y la compilación.
- La navegación comparte la paleta del acceso. La barra lateral mide 236 px abierta y 68 px cerrada, conserva su estado al cambiar de módulo y muestra ayudas al enfocar los iconos o pasar el puntero. General, Operaciones, Contactos y Administración agrupan los módulos según los permisos. Mi cuenta y Cerrar sesión están al pie del menú y en el perfil de la cabecera. En pantallas de hasta 900 px, el menú se abre como panel lateral.
- En Edge se verificaron la barra y el perfil a 1440 px, el pie de la barra con 650 px de alto y el menú a 360 px. La prueba del vendedor comprobó los enlaces según permisos y la redirección de una ruta restringida. Pasaron TypeScript, lint, compilación, 28 pruebas unitarias y de humo, 31 de integración y los 6 casos de Playwright con PostgreSQL dedicado. La última corrida de Edge se hizo con una instancia de QA reiniciada después de que las repeticiones alcanzaran el límite normal de acceso.
- **Resumen de operaciones** muestra las fechas aplicadas y la zona horaria junto a una barra compacta de filtros. Las tarjetas usan los totales de la API y señalan si la cifra subió o bajó cuando hay dos valores comparables. Las gráficas existentes se limitan a ventas netas y flujo de caja operativo. Las ventas recientes, los modelos más vendidos y las alertas por talla quedan a la vista, y los demás indicadores y tablas se consultan en **Detalle por módulo**.
- En Edge se compararon las compilaciones anterior y nueva sobre la misma base de QA. Coincidieron los valores, comparaciones y destinos de 21 indicadores sin filtros adicionales y 19 al acotar por rango, moneda y talla. También coincidieron las fechas, la zona horaria, las filas de las 11 tablas y los puntos de las gráficas con datos. La consulta sin movimiento mostró el estado vacío.
- Se comprobó la cuadrícula de indicadores entre 320 y 1440 px, el uso de los filtros avanzados y la restauración del período al limpiar. Pasaron TypeScript, lint, compilación, 28 pruebas unitarias y de humo, 31 de integración y los 6 casos de Playwright en Edge. Después del ajuste de ancho del ranking, pasaron de nuevo la navegación responsive y el flujo de operaciones. Se revisaron capturas finales de escritorio y móvil.

## Tablas del ERP

- Los listados y las tablas de detalle comparten una altura base de fila de 50 px, encabezados grises, separadores discretos y alineación a la derecha para los importes y las cantidades. Las tablas anchas se pueden desplazar con el teclado. Las búsquedas muestran un icono y el botón **Limpiar** vuelve a ejecutar la consulta con los filtros predeterminados del módulo. La paginación muestra el total, la página y la cantidad por página.
- **Usuarios** muestra iniciales, nombre, usuario, correo, rol, estado y acceso. **Roles y permisos** usa columnas para consultar o ajustar el acceso a costos y utilidad según el permiso existente. Las acciones compactas tienen un nombre accesible y una ayuda al pasar el puntero.
- En Edge se comprobaron la búsqueda y su limpieza, la paginación, el foco, los nombres de las acciones y los estados de carga, error, reintento y vacío en Usuarios. A 360 px se verificó el ancho de Inventario y que su encabezado **Disponibles** ocupe una línea. Pasaron TypeScript, lint, compilación, 28 pruebas unitarias y de humo, 31 de integración y los 6 casos de Playwright con PostgreSQL dedicado. Usuarios e Inventario pasaron de nuevo tras el ajuste visual final.

## Formularios y diálogos del ERP

- Los formularios de trabajo usan etiquetas persistentes de 13 px, controles blancos de 42 px y estados de foco, error, deshabilitado y solo lectura. Los formularios de registros pasan de dos columnas a una en pantallas estrechas. Las áreas de texto admiten ajuste vertical y muestran el contador si tienen un límite.
- Los formularios de edición, creación y confirmación conservan sus acciones en el pie del diálogo mientras el contenido se desplaza. Los mensajes de validación de campos se asocian a sus controles en registros, cambio de contraseña, compras, pagos, ajustes, caja, apartados y devoluciones. Los errores de operación se muestran en el formulario.
- Los campos de moneda muestran USD, COP y Bs (VES) junto al importe o la tasa según la operación. Se conservan los códigos enviados, las validaciones compartidas y los cálculos existentes. El formulario de acceso mantiene la variante oscura.
- Pasaron `pnpm lint`, `pnpm build`, 28 pruebas de `pnpm test`, 31 de integración y los 6 casos de Playwright en Edge con PostgreSQL dedicado. Se comprobaron el foco y la descripción del campo inválido, el contador de caracteres, la cancelación, el bloqueo de envíos repetidos y los importes del flujo de compra en COP y cobro mixto. Se revisaron los diálogos de Usuarios a 1366 px y Proveedores a 360 px.

## Inventario, productos y compras

- Existencias reúne modelo, marca, color y SKU en una celda y muestra el saldo disponible con un indicador para stock bajo, agotado o archivado. El costo FIFO por par aparece para los perfiles autorizados. Tallas y SKU, Modelos y Marcas enlazan al inventario con los filtros existentes.
- La entrada de mercancía separa proveedor y fecha, moneda y tasa, modelos y tallas, costos y resumen. La cuadrícula cubre las tallas 28–44, muestra el saldo de las combinaciones registradas y abre una tabla editable para las seleccionadas. Los valores compartidos se aplican a las tallas marcadas y cada fila se puede ajustar por separado.
- Compras reúne proveedor, referencia y fecha en el listado y mantiene el costo visible a 360 px. Los totales muestran el importe en la moneda original y el equivalente histórico en USD cuando corresponde. Los productos y SKU figuran en el detalle, donde están disponibles en el contrato existente.
- Pasaron `pnpm lint`, `pnpm build`, 28 pruebas de `pnpm test`, 31 de integración y los 6 casos de Playwright en Edge con PostgreSQL dedicado. La entrada de 2 pares en talla 38 y 1 en talla 39 mostró 240.000 COP y 60,00 USD con la tasa registrada de 4.000 COP por USD. La reposición conservó el SKU y aumentó el saldo de uno a tres pares. Se comprobaron también la visibilidad de costos y el acceso a las acciones según el rol.
- La prueba móvil volvió a pasar tras ajustar el ancho final de Inventario. Los encabezados Talla y Disponibles caben en una línea y ambos listados se pueden leer a 360 px sin desplazamiento horizontal.

## Ventas, punto de venta y apartados

- El POS muestra búsqueda y tallas a la izquierda, y cliente, carrito y cobros a la derecha cuando hay espacio. En móvil se apilan y el listado enlaza al carrito. El resumen distingue el subtotal estimado del total calculado e indica cuándo los datos requieren volver a calcular.
- Los cobros muestran el método de la cuenta, el importe original, la tasa y su equivalente en USD. Las cifras de la vista previa se ocultan al cambiar los datos. El saldo pendiente y el vuelto se destacan junto a la acción de confirmar.
- Ventas y Apartados reúnen cliente, documento e importes en filas adaptables. En el detalle de Apartados se priorizan saldo, estado, tallas e historial de abonos. El detalle de Ventas separa los movimientos monetarios del comprobante, cuyo contenido y salida se conservan.

## Cierre visual de Finanzas, Reportes y OM ERP

- Finanzas usa tarjetas compactas y agrupa importes originales, equivalencias históricas y datos de cuenta para móvil. Reportes conserva sus datos, filtros y exportaciones en el tema común.
- La suite de Edge incluyó la revisión de 44 rutas y cinco diálogos entre 360 y 1920 px, conciliación de tarjetas financieras, descargas y paginación real de Clientes. Los resultados y pendientes están en el [informe final de interfaz](../OM-ERP-UI-UX-FINAL-REPORT.md).

## Superusuario

- El rol de superusuario se asigna desde operaciones. Solo el titular ve su ficha y sus accesos en el directorio, el selector de vendedores y la auditoría de cuentas. La interfaz de usuarios bloquea la asignación del rol y protege la ficha frente a cambios de otras cuentas.
- Se aplicaron nueve migraciones en una base de QA. Pasaron `pnpm lint`, `pnpm build`, 28 pruebas unitarias y de humo y las 31 pruebas de integración, con una segunda ejecución de la suite de acceso para verificar la privacidad y la protección del rol.

## Revisión de flujos de operación

- Compras agrupa los datos opcionales del documento y muestra la tasa cuando la moneda lo requiere. El punto de venta separa el total y el cobro del desglose. Caja agrupa los filtros adicionales y diferencia los totales de tienda de los importes filtrados por cuenta.
- Las vistas previas de venta, cambios, devoluciones y movimientos manuales ocultan los importes cuando cambian sus datos. Un reintento de apartado después de perder la respuesta usa la misma solicitud y clave de operación.
- En la inspección de producción, la base tenía cero variantes, compras, ventas, apartados y movimientos de caja. La consulta fue de solo lectura. Las pruebas de integración se ejecutaron en una base de QA con las nueve migraciones y pasaron los 31 casos.
- Pasaron lint, compilación, 28 pruebas unitarias y de humo y las dos pruebas de Edge. La prueba móvil recuperó el mismo apartado después de perder la respuesta del servidor. La prueba de operaciones verificó que el POS ocultara importes previos al cambiar un cobro y concilió USD 95 de ventas netas, USD 41 de costo de ventas, USD 12 de gastos y USD 42 de ganancia estimada. La consulta de consistencia en QA no encontró diferencias de inventario, caja, pagos a proveedores o abonos de apartados.

## Ayuda y recepción de mercancía

- Los títulos de los apartados tienen ayuda por ratón, teclado y toque. En Reportes la explicación sigue la pestaña seleccionada.
- Inventario y Compras abren el mismo formulario. En el detalle de existencias, **Agregar más pares** carga la talla y el precio de venta. Al confirmar se registra la recepción en Compras y se suman los pares en Inventario.
- Pasaron `pnpm lint`, las 28 pruebas de `pnpm test` y `pnpm build`. En Edge y la base dedicada de QA se confirmó que una reposición de dos pares sobre un par existente conservó el SKU, dejó tres pares disponibles y registró una compra nueva.
- A 360 px se verificaron la ayuda, la compra de dos tallas y los saldos resultantes. La prueba móvil completa quedó pendiente al agotar el tiempo de espera del selector de clientes en Apartados.

## Revisión adaptable del ERP

- El buscador del POS responde al ancho del panel de productos. La recepción presenta cada talla como un grupo de campos etiquetados y ajusta el resumen al ancho del área de trabajo. Compras compacta sus columnas cuando la tabla dispone de menos espacio.
- En teléfonos estrechos, Existencias muestra la talla junto al producto para dar más espacio al nombre y al precio. Los filtros de Inicio agrupan Aplicar y Limpiar. El menú y los formularios amplían sus controles en dispositivos táctiles. El desplazamiento del contenido reserva el espacio de la cabecera fija.
- Pasaron `pnpm lint`, las 29 pruebas de `pnpm test` y `pnpm build`. En PostgreSQL dedicado pasaron 30 de 31 pruebas de integración en la primera ejecución. El caso de cobro mixto agotó el límite de 5 segundos y pasó al repetirlo aisladamente con un límite de 15 segundos.
- Pasaron los seis casos seleccionados de Playwright en Edge sobre la compilación local. La matriz midió 44 rutas a diez anchos de 320 a 1920 px sin desbordamiento horizontal de página. Los cinco diálogos quedaron dentro de la ventana en las 60 comprobaciones, incluidas las dimensiones de 320 × 430 y 667 × 375 px. Las capturas y la matriz quedaron en `.local/responsive-qa/final-results`.

## Operación por modelo, talla y color

- **Inventario → Tallas** reúne los precios y alertas de cada combinación. Las pantallas operativas, los comprobantes y los reportes muestran marca, modelo, talla y color. La API genera el código interno al preparar una talla y conserva el de las reposiciones para mantener el historial.
- Pasaron `pnpm lint`, las 29 pruebas de `pnpm test` y `pnpm build`. En PostgreSQL dedicado pasaron 30 de 31 pruebas de integración en la primera ejecución. La prueba de conciliación agotó el límite de 20 segundos y pasó al repetirla con un límite de 60 segundos.
- En Edge pasó la creación de una talla desde el formulario y la reposición de una talla existente. Se comprobaron el precio, el saldo y el enlace desde Tallas a sus existencias.

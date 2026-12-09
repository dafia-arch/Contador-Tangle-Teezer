# BIC × Tangle Teezer — Contador Meta 4,000,000

Aplicación web en tiempo real con estética neón festiva para celebrar la meta de **4,000,000** de Tangle Teezer junto con el logotipo de **BIC**, conectada a **Firebase Firestore**.

## Estructura del proyecto

- `index.html`: Escenario principal (logo BIC, títulos neón, contador luminoso, barra de progreso, cepillos Tangle Teezer y modal de captura).
- `styles.css`: Estilos neón, tipografía con resplandor, reflejos y diseño responsivo.
- `firebase-config.js`: Configuración de Firebase (`apiKey`, `appId`, colección `metas` y documento `tangleTeezer4M`).
- `app.js`: Escucha en tiempo real con `onSnapshot`, animación `requestAnimationFrame` (`easeOutQuart`), formato `es-MX`, suma atómica con `increment(cantidad)`, inicialización del documento y motor visual en Canvas (rejilla 3D neón, estela luminosa, confeti y fuegos artificiales).

## Configuración rápida

1. **Agrega tu logotipo**: Coloca tu archivo `Logo.png` dentro de esta carpeta (`contador-tangle-teezer/Logo.png`). Mientras no exista, la app muestra un respaldo vectorial de BIC automáticamente.
2. **Configura Firebase**: Abre `firebase-config.js` y reemplaza `TU_API_KEY_AQUÍ` y `TU_APP_ID_AQUÍ` con los valores reales de tu proyecto `contador-tangle-teezer` en Firebase Console.
   > **Nota:** Mientras conserves los valores de ejemplo, la aplicación funcionará en **Modo Demo Local** (guardando en `localStorage`) para que puedas probar todas las animaciones y efectos de inmediato.
3. **Ejecuta un servidor local** (requerido para módulos ES):
   ```powershell
   python -m http.server 8080
   ```
   Luego abre `http://localhost:8080` en tu navegador (también puedes usar `npx serve .` o **Live Server** en VS Code).
4. **Inicializa Firestore**: Si el documento `metas/tangleTeezer4M` aún no existe, haz clic en **+ Sumar** → **Inicializar documento** para crear `{ total: 0, meta: 4000000 }`.

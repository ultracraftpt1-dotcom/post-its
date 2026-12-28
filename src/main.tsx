import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './style.css'
import { App } from './App'
import { cleanImages, loadFolders } from './storage'

// Sem isto, o Safari do iPhone não aplica :active aos toques.
document.addEventListener('touchstart', () => {}, { passive: true })

const root = createRoot(document.getElementById('root')!)

loadFolders().then(
  (folders) => {
    void cleanImages(folders).catch(() => {})
    root.render(<StrictMode><App initial={folders} /></StrictMode>)
  },
  (e) =>
    root.render(
      <StrictMode>
        <App
          initial={[]}
          loadError={`Não foi possível abrir as notas guardadas (${e instanceof Error ? e.message : e}). Nesta sessão nada é guardado: exporta uma cópia do que fizeres.`}
        />
      </StrictMode>,
    ),
)

// Só existe quando a app está alojada; aberta como ficheiro não é preciso.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
  void navigator.serviceWorker.register('./sw.js')
}
// Pede ao navegador que não apague as notas para libertar espaço.
void navigator.storage?.persist?.().catch(() => {})

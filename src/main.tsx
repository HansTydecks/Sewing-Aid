import '@fontsource-variable/familjen-grotesk/wght.css'
import '@fontsource-variable/figtree/wght.css'
import { createRoot } from 'react-dom/client'
import { useApp } from './app/store'
import './ui/styles.css'
import { App } from './ui/App'

const start = () => createRoot(document.getElementById('root')!).render(<App />)

// Inside a Claude preview, a new version reloads the page: carry everything over that the person entered.
interface Hot { snapshot(f: () => object): void; ready(f: (data: { app?: object }) => void): void }
const hot = (window as { claude?: { hot?: Hot } }).claude?.hot
if (hot?.ready) {
  hot.snapshot(() => {
    const { people, current, shirt, look, lang, machine, paper, fabricWidth, step } = useApp.getState()
    return { app: { people, current, shirt, look, lang, machine, paper, fabricWidth, step } }
  })
  hot.ready((data) => { if (data?.app) useApp.setState(data.app); start() })
} else start()

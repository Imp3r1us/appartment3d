import { useEffect, useState } from 'react'
import { Plan2D } from './components/Plan2D'
import { Sidebar } from './components/Sidebar'
import { View3D } from './components/View3D'

type Layout = 'split' | '2d' | '3d'

const isNarrow = () => window.matchMedia('(max-width: 800px)').matches

export default function App() {
  const [narrow, setNarrow] = useState(isNarrow)
  const [layout, setLayout] = useState<Layout>(isNarrow() ? '2d' : 'split')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 800px)')
    const on = () => {
      setNarrow(mq.matches)
      if (mq.matches) setLayout((l) => (l === 'split' ? '2d' : l))
    }
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const layouts: Layout[] = narrow ? ['2d', '3d'] : ['2d', 'split', '3d']
  return (
    <div className={`app ${narrow ? 'narrow' : ''}`}>
      {(!narrow || menu) && <Sidebar onClose={narrow ? () => setMenu(false) : undefined} />}
      <main className={`views ${layout}`}>
        <div className="layout-switch">
          {narrow && (
            <button className="menu-btn" onClick={() => setMenu(true)}>
              ☰ Menu
            </button>
          )}
          {layouts.map((l) => (
            <button key={l} className={layout === l ? 'active' : ''} onClick={() => setLayout(l)}>
              {l === 'split' ? '2D + 3D' : l.toUpperCase()}
            </button>
          ))}
        </div>
        {layout !== '3d' && <Plan2D />}
        {layout !== '2d' && (
          <div className="view3d">
            <View3D />
          </div>
        )}
      </main>
    </div>
  )
}

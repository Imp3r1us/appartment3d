import { useState } from 'react'
import { Plan2D } from './components/Plan2D'
import { Sidebar } from './components/Sidebar'
import { View3D } from './components/View3D'

type Layout = 'split' | '2d' | '3d'

export default function App() {
  const [layout, setLayout] = useState<Layout>('split')
  return (
    <div className="app">
      <Sidebar />
      <main className={`views ${layout}`}>
        <div className="layout-switch">
          {(['2d', 'split', '3d'] as Layout[]).map((l) => (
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

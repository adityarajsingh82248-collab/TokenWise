import { Route, Routes, Link } from 'react-router-dom'
import { Header, Footer, RoutePosition } from './components/common/Layout'
import Landing from './pages/Landing'
import Calculator from './pages/Calculator'

export default function App() {
  return <><a className="skip" href="#main">Skip to content</a><Header/><RoutePosition/><Routes>
    <Route path="/" element={<Landing/>}/>
    <Route path="/calculator" element={<Calculator/>}/>
    <Route path="*" element={<main className="section wrap" id="main"><h1>Page unavailable</h1><Link to="/">Return home</Link></main>}/>
  </Routes><Footer/></>
}

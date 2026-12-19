import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Brand } from './Brand'

const links = [['How It Works', 'how-it-works'], ['Methodology', 'methodology'], ['FAQ', 'faq']]

export function Header() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  return <header className="topbar"><div className="wrap topbar-inner">
    <div className="brand-row"><Brand /><span className="byline">by Meterline</span></div>
    <nav className={open ? 'nav-links expanded' : 'nav-links'} id="primary-links" aria-label="Main">
      {links.map(([label, id]) => <Link key={id} to={'/#' + id} onClick={() => setOpen(false)}>{label}</Link>)}
    </nav>
    <div className="nav-actions">
      <Link className="button small" to="/calculator" onClick={() => setOpen(false)}>{pathname === '/calculator' ? 'Calculator' : 'Analyze My Costs'}<ArrowUpRight size={16}/></Link>
      <button className="menu" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="primary-links" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
    </div>
  </div></header>
}

export function Footer() {
  return <footer><div className="wrap footer-inner"><div><Brand/><small>Meterline is a fictional company for this project.</small></div>
    <nav aria-label="Footer"><Link to="/#methodology">Methodology</Link><Link to="/#faq">FAQ</Link></nav>
  </div></footer>
}

export function RoutePosition() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    const titles = { '/calculator': 'Workload Calculator', '/results': 'Savings Report' }
    document.title = (titles[pathname] || 'LLM Cost Optimizer') + ' · TokenWise'
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash, key])
  return null
}

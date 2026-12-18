import { ArrowRight, ChartNoAxesColumnIncreasing, Check, CirclePlay } from 'lucide-react'
import { Link } from 'react-router-dom'
import ExampleReport from '../components/landing/ExampleReport'
import { FAQ, HowItWorks, Methodology, Providers } from '../components/landing/Sections'

export default function Landing() {
  return <main id="main"><section className="hero"><div className="wrap hero-inner">
    <div className="hero-copy"><span className="product-tag"><ChartNoAxesColumnIncreasing size={14}/> LLM COST OPTIMIZER</span>
      <h1>Stop <span>overpaying</span><br/>for AI.</h1>
      <p className="hero-lede">Discover cheaper models, unlock hidden pricing discounts, and reduce your LLM costs without compromising quality.</p>
      <div className="hero-actions"><Link to="/calculator" className="button">Analyze My Costs <ArrowRight size={17}/></Link><a href="#how-it-works" className="button secondary"><CirclePlay size={17}/>How it works</a></div>
      <p className="trust"><Check size={14}/>No signup required. Transparent pricing. Free to use.</p>
    </div>
    <ExampleReport/>
  </div></section><Providers/><HowItWorks/><Methodology/><FAQ/></main>
}

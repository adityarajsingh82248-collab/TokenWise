import { Link } from 'react-router-dom'

export function Brand() {
  return <Link className="brand" aria-label="TokenWise home" to="/">
    <img src="/tokenwise.svg" alt="" width="32" height="32" />
    <span>TokenWise</span>
  </Link>
}

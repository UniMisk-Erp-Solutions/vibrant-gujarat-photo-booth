import './Viewfinder.css';

// Four corner brackets, like a camera viewfinder.
export default function Viewfinder({ className = '' }) {
  return (
    <div className={`viewfinder ${className}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

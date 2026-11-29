import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4">
      <div className="text-center">
        <div className="font-display text-5xl font-semibold text-accent num">404</div>
        <p className="mt-2 text-sm text-lab-muted">This experiment does not exist (yet).</p>
        <Link to="/" className="mt-4 inline-block text-sm text-accent hover:underline">Back to the dashboard</Link>
      </div>
    </div>
  );
}

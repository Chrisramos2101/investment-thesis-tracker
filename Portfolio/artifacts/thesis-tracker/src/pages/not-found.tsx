import { Link } from 'wouter';
import { ArrowLeft, BookOpen } from 'lucide-react';

export default function NotFound() {
  return <main className="not-found-page">
    <div className="not-found-brand"><span>THESIS / TRACKER</span><BookOpen size={18} /></div>
    <div className="not-found-copy"><span className="eyebrow">404 / PAGE NOT FOUND</span><h1 className="font-display">This page isn’t<br /><em>in the record.</em></h1><p>The address may have changed, or the page may no longer be available.</p><Link href="/" className="btn btn-primary"><ArrowLeft size={15} /> Return to the workspace</Link></div>
  </main>;
}

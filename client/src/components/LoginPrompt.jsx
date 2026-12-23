import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';

export function LoginPrompt({ children }) {
  const { pathname } = useLocation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">{children}</p>
      <Button asChild variant="outline"><Link to="/login" state={{ from: pathname }}>Log in</Link></Button>
    </div>
  );
}

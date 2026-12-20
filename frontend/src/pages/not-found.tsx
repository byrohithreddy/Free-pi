import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-6 font-sans">
      <div className="w-full max-w-md rounded-xl bg-card border border-border p-8 text-center">
        <p className="text-xs font-mono font-medium text-primary mb-2">404</p>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Page not found</h1>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="flex items-center justify-center gap-2.5 mt-6">
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
          </Button>
          <Button asChild size="sm" className="h-9">
            <Link href="/dashboard">Open dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

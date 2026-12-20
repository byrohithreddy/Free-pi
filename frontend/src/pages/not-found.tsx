import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-6 font-sans">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border p-8 text-center">
        <p className="text-xs font-mono font-semibold text-primary mb-2">404</p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Page not found</h1>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Button asChild variant="outline" size="default" className="w-full">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              <span>Home</span>
            </Link>
          </Button>
          <Button asChild size="default" className="w-full">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import {
  LayoutDashboard,
  Receipt,
  Settings,
  KeySquare,
  LogOut,
  Loader2,
  Headphones,
  TrendingUp,
  Moon,
  Sun,
  Heart,
  Copy,
  Check,
  FlaskConical,
  Repeat,
} from "lucide-react";
import { BsQrCode } from "react-icons/bs";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarProvider,
  SidebarGroup,
  SidebarGroupContent,
  SidebarFooter,
  SidebarGroupLabel,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AppLayoutProps {
  children: ReactNode;
}

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/transactions": "Transactions",
  "/analytics": "Analytics",
  "/upi-rotation": "UPI Rotation",
  "/api-keys": "API Keys",
  "/playground": "API Playground",
  "/settings": "Settings",
};

function getInitials(name?: string) {
  if (!name) return "M";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "M";
}

function MobileDrawerAutoClose({ location }: { location: string }) {
  const { setOpenMobile } = useSidebar();
  useEffect(() => {
    setOpenMobile(false);
  }, [location, setOpenMobile]);
  return null;
}

const MOBILE_NAV_ITEMS = [
  { label: "Home", href: "/dashboard", icon: LayoutDashboard },
  { label: "Txns", href: "/transactions", icon: Receipt },
  { label: "Rotate", href: "/upi-rotation", icon: Repeat },
  { label: "Keys", href: "/api-keys", icon: KeySquare },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function AppLayout({ children }: AppLayoutProps) {
  const { merchant, isLoading, logout } = useAuth();
  const [location] = useLocation();
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem("fp_theme");
      if (saved === "light") return false;
    } catch {
      // ignore storage access issues
    }
    return true;
  });
  const [supportOpen, setSupportOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    const theme = isDarkMode ? "dark" : "light";
    try {
      localStorage.setItem("fp_theme", theme);
    } catch {
      // ignore storage access issues
    }
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);

  const copyEmail = () => {
    navigator.clipboard.writeText("rohith2005hyd@gmail.com");
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-background gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
          <BsQrCode className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (!merchant) {
    return null;
  }

  const navItems = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Transactions", href: "/transactions", icon: Receipt },
    { label: "Analytics", href: "/analytics", icon: TrendingUp },
    { label: "UPI Rotation", href: "/upi-rotation", icon: Repeat },
  ];

  const devItems = [
    { label: "API Keys", href: "/api-keys", icon: KeySquare },
    { label: "API Playground", href: "/playground", icon: FlaskConical },
    { label: "Settings", href: "/settings", icon: Settings },
  ];

  const currentTitle =
    Object.entries(ROUTE_TITLES).find(
      ([path]) => location === path || location.startsWith(`${path}/`)
    )?.[1] ?? "Workspace";

  return (
    <SidebarProvider>
      <MobileDrawerAutoClose location={location} />
      <div className="flex min-h-svh w-full bg-background font-sans text-foreground">
        <Sidebar className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground w-[244px] flex-shrink-0">
          <SidebarHeader className="px-4 pt-5 pb-4 border-b border-sidebar-border/70">
            <Link href="/dashboard" className="flex items-center gap-2.5 group">
              <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <BsQrCode className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[15px] font-bold tracking-tight text-sidebar-foreground block leading-none">
                  Free Pi
                </span>
                <span className="text-[11px] text-muted-foreground block mt-1 leading-none">
                  Merchant console
                </span>
              </div>
            </Link>
          </SidebarHeader>

          <SidebarContent className="px-2.5 py-4">
            <SidebarGroup className="p-0">
              <SidebarGroupLabel className="text-muted-foreground text-[11px] font-medium px-2.5 mb-1 h-auto">
                Workspace
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="space-y-0.5">
                  {navItems.map((item) => {
                    const isActive = location === item.href || location.startsWith(`${item.href}/`);
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          className={`h-9 px-2.5 rounded-lg text-[13px] transition-colors ${
                            isActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground border border-primary/30 font-semibold"
                              : "text-muted-foreground font-medium border border-transparent hover:text-sidebar-foreground hover:bg-secondary"
                          }`}
                        >
                          <Link href={item.href} className="flex items-center gap-2.5 w-full">
                            <item.icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? "text-sidebar-primary" : "text-muted-foreground"
                              }`}
                            />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="p-0 mt-6">
              <SidebarGroupLabel className="text-muted-foreground text-[11px] font-medium px-2.5 mb-1 h-auto">
                Developers
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="space-y-0.5">
                  {devItems.map((item) => {
                    const isActive = location === item.href;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          className={`h-9 px-2.5 rounded-lg text-[13px] transition-colors ${
                            isActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground border border-primary/30 font-semibold"
                              : "text-muted-foreground font-medium border border-transparent hover:text-sidebar-foreground hover:bg-secondary"
                          }`}
                        >
                          <Link href={item.href} className="flex items-center gap-2.5 w-full">
                            <item.icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? "text-sidebar-primary" : "text-muted-foreground"
                              }`}
                            />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter className="p-2.5 border-t border-sidebar-border/70 space-y-1">
            <Link
              href="/donate"
              className="flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors"
            >
              <Heart className="h-4 w-4 shrink-0" />
              <span>Support Free Pi</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsDarkMode((prev) => !prev)}
              className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors text-left cursor-pointer"
            >
              {isDarkMode ? (
                <Sun className="h-4 w-4 shrink-0" />
              ) : (
                <Moon className="h-4 w-4 shrink-0" />
              )}
              <span>{isDarkMode ? "Light mode" : "Dark mode"}</span>
            </button>

            <button
              type="button"
              onClick={() => logout()}
              className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors text-left cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign out</span>
            </button>
          </SidebarFooter>
        </Sidebar>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 border-b border-border bg-background/95 backdrop-blur-sm sticky top-0 z-20 flex items-center justify-between px-3.5 sm:px-6 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <SidebarTrigger className="md:hidden h-9 w-9 shrink-0" />
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-muted-foreground truncate">
                  {merchant.businessName}
                </span>
                <span className="hidden sm:inline text-border">/</span>
                <span className="font-semibold text-foreground truncate">{currentTitle}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSupportOpen(true)}
                className="h-8 px-3"
              >
                <Headphones className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Support</span>
              </Button>

              <div className="h-5 w-px bg-border hidden sm:block" />

              <Link href="/settings" className="flex items-center gap-2.5 group">
                <div className="text-right hidden sm:block leading-tight">
                  <p className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                    {merchant.businessName}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                    {merchant.upiId}
                  </p>
                </div>
                <Avatar className="h-8 w-8 border border-border">
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                    {getInitials(merchant.businessName)}
                  </AvatarFallback>
                </Avatar>
              </Link>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto overflow-x-clip bg-background pb-20 md:pb-0">
            <div className="min-h-full">{children}</div>
          </main>

          {/* Mobile bottom navigation */}
          <nav
            aria-label="Mobile workspace navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
          >
            <div className="grid grid-cols-5 h-16">
              {MOBILE_NAV_ITEMS.map((item) => {
                const isActive =
                  location === item.href || location.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                      isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <item.icon className="h-4.5 w-4.5 shrink-0" />
                    <span className="truncate max-w-full px-1">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </div>

      <Dialog open={supportOpen} onOpenChange={setSupportOpen}>
        <DialogContent className="sm:max-w-md bg-card border-border rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Developer Support</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Questions about API integration, redirect URLs, or UTR verification? Reach out directly by email.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/60 border border-border">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground">Direct email</p>
                <p className="text-sm font-mono text-foreground truncate">rohith2005hyd@gmail.com</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={copyEmail}
                className="gap-1.5 text-xs h-8 shrink-0"
              >
                {copiedEmail ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedEmail ? "Copied" : "Copy"}</span>
              </Button>
            </div>
          </div>

          <Button asChild className="w-full h-9 text-sm font-medium">
            <a href="mailto:rohith2005hyd@gmail.com?subject=Free%20Pi%20Support%20Inquiry">
              Open email client
            </a>
          </Button>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}

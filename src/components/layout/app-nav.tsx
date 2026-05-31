import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";

export async function AppNav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/board" className="font-semibold text-primary">
            Cover Coordinator
          </Link>
          {user && (
            <nav className="flex gap-4 text-sm">
              <Link href="/board" className="text-muted-foreground hover:text-foreground">
                Board
              </Link>
              <Link href="/doctors" className="text-muted-foreground hover:text-foreground">
                Doctors
              </Link>
            </nav>
          )}
        </div>
        {user && (
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="ghost" size="sm">
              Sign out ({user.email})
            </Button>
          </form>
        )}
      </div>
    </header>
  );
}

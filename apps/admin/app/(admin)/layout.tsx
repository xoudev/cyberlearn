import React, { Suspense } from "react";
import { unstable_cache } from "next/cache";
import { requireAdminPage } from "@/lib/auth";
import { env } from "@/lib/env";
import { resolveAvatarSrc } from "@/lib/avatar";
import {
  contentReportRepository,
  messageRepository,
  statsRepository,
  ticketRepository,
  userRepository,
} from "@cyberlearn/db";
import { Toaster } from "@/components/ui/sonner";
import { AdminTopbar } from "./_components/admin-topbar";
import { AdminSidebar } from "./_components/admin-sidebar";
import { AdminShellClient } from "./_components/admin-shell-client";
import { SavedNoticeToast } from "./_components/saved-notice-toast";

// No metadata here: the title and its admin template are the root
// layout's. Declared again on this segment, the default went through the
// root's template and the tab read "Admin · Cyber Learn · Admin".

// Sidebar counts are informative badges - a 30s cache keeps every navigation
// from paying seven count queries while staying fresh enough for admin work.
const getSidebarCounts = unstable_cache(
  async () => {
    const [content, tickets, reports, messages] = await Promise.all([
      statsRepository.findSidebarCounts(),
      // What the team owes: new tickets, and the ones whose requester wrote
      // back after an answer - a reply on a ticket in progress changes no
      // status, so counting OPEN alone never showed it.
      ticketRepository.countNeedingTeam(),
      // Contents learners reported and nobody has read yet.
      contentReportRepository.countOpenContents(),
      // Learners who answered the team and are waiting to be read.
      messageRepository.teamUnreadCount(),
    ]);
    return { ...content, tickets, reports, messages };
  },
  ["admin-sidebar-counts"],
  { revalidate: 30 },
);

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  // The check every page repeats (see requireAdminPage): the layout alone is
  // not a gate, since a client navigation can render a page without it.
  const admin = await requireAdminPage();
  const [dbUser, counts] = await Promise.all([
    userRepository.findShellIdentity(admin.id),
    getSidebarCounts(),
  ]);

  const emailPrefix = (admin.email ?? "admin").split("@")[0] ?? "admin";
  const displayHandle = dbUser?.username ?? emailPrefix;
  const handle = `@${displayHandle}`;
  // The name the initials come from when there is no picture to show.
  const displayName = dbUser?.displayName.trim() ?? "";
  const name = displayName !== "" ? displayName : displayHandle;
  const avatarSrc = await resolveAvatarSrc(dbUser?.avatarUrl);

  return (
    <div className="admin-console" style={{ background: "var(--a-bg)", minHeight: "100vh" }}>
      <a href="#contenu" className="a-skip-link">
        Aller au contenu
      </a>
      <AdminShellClient>
        <AdminTopbar
          avatarSrc={avatarSrc}
          name={name}
          handle={handle}
          siteUrl={env.NEXT_PUBLIC_SITE_URL}
        />
        <Toaster />
        <Suspense fallback={null}>
          <SavedNoticeToast />
        </Suspense>
        <AdminSidebar
          avatarSrc={avatarSrc}
          name={name}
          handle={handle}
          email={admin.email ?? ""}
          counts={counts}
        />
        <div id="contenu" tabIndex={-1} className="admin-content-area">
          {children}
        </div>
      </AdminShellClient>
    </div>
  );
}

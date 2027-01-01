import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const profile = await requireRole(["customer"], "/account/profile");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Profile">
        <Link href="/account/password" className="btn-secondary">Change password</Link>
      </PageHeader>
      <p className="text-sm text-slate-600">Signed in as {profile.email}</p>
      <ProfileForm profile={profile} />
    </div>
  );
}

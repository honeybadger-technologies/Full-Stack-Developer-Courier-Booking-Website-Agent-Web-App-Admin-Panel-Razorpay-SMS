import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Change password" };

// Any signed-in role lands here from a password-reset email.
export default async function PasswordPage() {
  if (!(await getProfile())) redirect("/login?next=/account/password");
  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1>Change password</h1>
      <PasswordForm />
    </div>
  );
}

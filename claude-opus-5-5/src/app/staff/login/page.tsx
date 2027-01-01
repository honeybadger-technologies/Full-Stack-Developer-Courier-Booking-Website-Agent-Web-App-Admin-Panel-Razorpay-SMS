import { signIn } from "@/app/(auth)/actions";
import { AuthForm } from "@/app/(auth)/auth-form";

export const metadata = { title: "Staff sign in" };

export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-sm">
      <div className="card space-y-5">
        <h1>Staff sign in</h1>
        <p className="text-sm text-slate-600">For pickup agents and administrators.</p>
        <AuthForm
          action={signIn}
          next={next}
          submit="Sign in"
          fields={[
            { name: "email", label: "Email", type: "email", autoComplete: "username" },
            { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
          ]}
        />
      </div>
    </div>
  );
}

import Link from "next/link";
import { signUp } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-sm">
      <div className="card space-y-5">
        <h1>Create your account</h1>
        <AuthForm
          action={signUp}
          next={next}
          submit="Create account"
          fields={[
            { name: "full_name", label: "Full name", autoComplete: "name" },
            { name: "phone", label: "Mobile number", type: "tel", autoComplete: "tel" },
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "password", label: "Password (8+ characters)", type: "password", autoComplete: "new-password" },
          ]}
        />
        <p className="text-sm">
          Already registered? <Link href="/login" className="link">Sign in</Link>
        </p>
      </div>
    </div>
  );
}

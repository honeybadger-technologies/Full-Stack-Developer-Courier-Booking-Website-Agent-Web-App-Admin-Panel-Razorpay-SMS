import { LoginForm } from "@/lib/ui/auth";

export default function AdminLogin() {
  return <LoginForm title="Admin sign-in" onDone="/admin" />;
}

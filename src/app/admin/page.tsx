import { AdminApp } from "@/components/admin/AdminApp";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <AdminApp />;
}

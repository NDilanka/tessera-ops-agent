import { redirect } from "next/navigation";

// The dashboard opens on the customers list.
export default function Home() {
  redirect("/customers");
}

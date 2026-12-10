import { redirect } from "next/navigation";

export default function Clearance() {
  redirect("/sell?service=clearance");
}

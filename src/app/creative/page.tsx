import { redirect } from "next/navigation";

/** Dead legacy path → studio */
export default function CreativeRedirect() {
  redirect("/media");
}

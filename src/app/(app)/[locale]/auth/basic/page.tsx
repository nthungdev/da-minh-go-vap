import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { applyRouteLocale, type LocaleParams } from "@/i18n/server";
import {
  resolveSignInRedirect,
  SIGN_IN_RETURN_COOKIE,
} from "@/utils/sign-in-redirect";

export default async function AuthBasicPage(props: {
  params: Promise<LocaleParams>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  applyRouteLocale((await props.params).locale);
  const { nextUrl } = await props.searchParams;

  const signInReturn = (await cookies()).get(SIGN_IN_RETURN_COOKIE)?.value;

  redirect(resolveSignInRedirect(nextUrl, signInReturn));
}
